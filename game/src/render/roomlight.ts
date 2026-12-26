// Light in a room. On the processor: the room as small cubes, rays from a grid of points to windows, lamps and walls, and light handed on from wall to wall.
// The result is a small 3D texture with the light that arrives from all sides, which every material indoors looks up (`ROOM` in material.ts), and one that says which lamp is seen from where.
import * as THREE from 'three';
import { MEAN, U } from './material';
import type { Packed } from '../geo/geo';

/** A hole in an outer wall: the wall, where along it, from which height to which. */
export interface Pane { side: 0 | 1 | 2 | 3 /* -x +x -z +z */; a: number; b: number; y0: number; y1: number }
export interface Lamp { x: number; y: number; z: number; /** shines downwards only */ down?: boolean; k: number; c: [number, number, number] }
export interface Shell { X: number; Z: number; H: number; panes: Pane[]; wall: number[]; floor: (x: number, z: number) => number[]; /** thin walls inside: middle, along z (true) or x, from, to, and doorways */ inner: { at: number; z: boolean; a: number; b: number; gaps: [number, number, number][] }[] }
const F = .125, C = .25, DIRS = 48, SETS = 4, PI = Math.PI, HIT = -1, OPEN = -2;
const mean = (l: number) => MEAN[l] ?? [.5, .5, .5];

export class RoomLight {
  readonly nx: number; readonly ny: number; readonly nz: number; private fx: number; private fy: number; private fz: number; private vox!: Uint8Array; private alb!: Float32Array; private np: number;
  /** what the rays of each point meet, light of the sky and of the ground through windows, whether each lamp is seen */ private hit!: Int32Array; private sky!: Float32Array; private vis!: Uint8Array; private solid!: Uint8Array; private lampSh!: Float32Array;
  private face = new Map<number, number>(); private fp: number[] = []; private fa: number[] = []; private fprobe: number[] = []; private fN = 0; private fl = new Float32Array(0); private lit: number[] = []; /** patches of sunlight: middle, which way they face, and how much they hand on */ private spots: number[][] = [];
  private sh: Float32Array; private half: Uint16Array; private dirs = new Float32Array(SETS * DIRS * 3); tex: THREE.Data3DTexture; see: THREE.Data3DTexture; ready = false; /** Mean light in the room, for the exposure of the picture. */ level = .3; private sum = 0; private cnt = 0; private sweeps = 0; private at = 0; private job: Generator<void> | null = null;
  /** what shines now */ private skyC = [0, 0, 0]; private gndC = [0, 0, 0]; private sunC = [0, 0, 0]; private sunD = [0, 1, 0]; private on: number[] = []; private last = '';
  constructor(public shell: Shell, public lamps: Lamp[]) {
    const { X, Z } = shell; this.fx = Math.round(2 * X / F); this.fz = Math.ceil(2 * Z / F / 2 - .01) * 2; this.fy = 22; this.nx = this.fx / 2; this.ny = this.fy / 2; this.nz = this.fz / 2; this.np = this.nx * this.ny * this.nz; this.sh = new Float32Array(this.np * 12); this.half = new Uint16Array(this.np * 12);
    for (let s = 0; s < SETS; s++) for (let i = 0; i < DIRS; i++) { const y = 1 - 2 * (i + .5) / DIRS, r = Math.sqrt(1 - y * y), a = i * 2.39996323 + s * 1.7, o = (s * DIRS + i) * 3, t = s * .9, c = Math.cos(t), q = Math.sin(t), x = Math.cos(a) * r, z = Math.sin(a) * r; this.dirs[o] = x * c - y * q; this.dirs[o + 1] = x * q + y * c; this.dirs[o + 2] = z; }
    const mk = (d: Uint16Array | Uint8Array, h: number, type: THREE.TextureDataType) => { const t = new THREE.Data3DTexture(d as Uint8Array<ArrayBuffer>, this.nx, h, this.nz); t.format = THREE.RGBAFormat; t.type = type; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
    this.half.fill(THREE.DataUtils.toHalfFloat(.12)); this.tex = mk(this.half, this.ny * 3, THREE.HalfFloatType); this.vis = new Uint8Array(this.np * 4).fill(255); this.see = mk(this.vis, this.ny, THREE.UnsignedByteType);
    U.uRoomA.value.set(-X, 0, -Z); U.uRoomB.value.set(1 / (this.nx * C), 1 / (this.ny * C), 1 / (this.nz * C)); U.uRoomN.value.set(this.nx, this.ny, this.nz); U.tRoom.value = this.tex; U.tVis.value = this.see; this.on = lamps.map(() => 0);
  }
  /** Works out the shape of the room anew. `now` does it at once, otherwise a little with every picture. */
  build(parts: { p: Packed; m: THREE.Matrix4 }[], now: boolean) { this.job = this.bake(parts); if (now) { for (const _ of this.job) void _; this.job = null; } }

  // ---- shape -----------------------------------------------------------------------------------
  private inPane(side: number, a: number, y: number): boolean { for (const q of this.shell.panes) if (q.side === side && a > q.a && a < q.b && y > q.y0 && y < q.y1) return true; return false; }
  /** Goes from a point in a direction. HIT: something is in the way within `far`; OPEN: out through a window or that far. Otherwise, with `mark`, the number of the face that was met. */
  private ray(x: number, y: number, z: number, dx: number, dy: number, dz: number, far: number, mark: boolean): number {
    const { X, Z, H } = this.shell, V = this.vox, nx = this.fx, ny = this.fy, nz = this.fz; let px = (x + X) / F, py = y / F, pz = (z + Z) / F, i = Math.floor(px), j = Math.floor(py), k = Math.floor(pz); const max = far / F;
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, tx = Math.abs(1 / (dx || 1e-9)), ty = Math.abs(1 / (dy || 1e-9)), tz = Math.abs(1 / (dz || 1e-9)); let ax = (dx > 0 ? i + 1 - px : px - i) * tx, ay = (dy > 0 ? j + 1 - py : py - j) * ty, az = (dz > 0 ? k + 1 - pz : pz - k) * tz; if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return HIT; let o = (k * ny + j) * nx + i;
    for (;;) {
      let t: number, d: number, side = -1; if (ax < ay && ax < az) { t = ax; d = dx > 0 ? 1 : 0; i += sx; ax += tx; if (i < 0 || i >= nx) side = d; } else if (ay < az) { t = ay; d = dy > 0 ? 3 : 2; j += sy; ay += ty; if (j < 0 || j >= ny) side = d; } else { t = az; d = dz > 0 ? 5 : 4; k += sz; az += tz; if (k < 0 || k >= nz) side = d; }
      if (t >= max) return OPEN; if (side >= 0) { const w = t * F, hy = y + dy * w; if (side < 2 && this.inPane(side, z + dz * w, hy)) return OPEN; if (side > 3 && this.inPane(side - 2, x + dx * w, hy)) return OPEN; if (!mark) return HIT; const c = side === 2 ? this.shell.floor(x + dx * w, z + dz * w) : side === 3 || hy > H ? [.84, .83, .81] : this.shell.wall; return this.id(o, d, c); }
      const q = (k * ny + j) * nx + i; if (V[q]) return mark ? this.id(o, d, null, q) : HIT; o = q;
    }
  }
  private id(o: number, d: number, c: number[] | null, q = 0): number {
    const key = o * 6 + d; let f = this.face.get(key); if (f !== undefined) return f; f = this.fN++; this.face.set(key, f); const i = o % this.fx, j = Math.floor(o / this.fx) % this.fy, k = Math.floor(o / this.fx / this.fy), s = d & 1 ? 1 : -1, ax = d >> 1, P = [(i + .5) * F - this.shell.X, (j + .5) * F, (k + .5) * F - this.shell.Z]; P[ax] += s * F * .48; this.fp.push(P[0], P[1], P[2], ax === 0 ? -s : 0, ax === 1 ? -s : 0, ax === 2 ? -s : 0); const A = c ?? [this.alb[q * 3], this.alb[q * 3 + 1], this.alb[q * 3 + 2]]; this.fa.push(A[0], A[1], A[2]); this.fprobe.push(((k >> 1) * this.ny + (j >> 1)) * this.nx + (i >> 1)); return f;
  }
  private *bake(parts: { p: Packed; m: THREE.Matrix4 }[]): Generator<void> {
    const { X, Z, H, panes, inner } = this.shell, nx = this.fx, ny = this.fy, nz = this.fz, V = new Uint8Array(nx * ny * nz), A = new Float32Array(V.length * 3), N = new Uint16Array(V.length); let t0 = performance.now(); const rest = () => { if (performance.now() - t0 < 5) return false; t0 = performance.now(); return true; };
    const put = (x: number, y: number, z: number, r: number, g: number, b: number) => { const i = Math.floor((x + X) / F), j = Math.floor(y / F), k = Math.floor((z + Z) / F); if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return; const o = (k * ny + j) * nx + i; if (N[o] > 60000) return; N[o]++; A[o * 3] += r; A[o * 3 + 1] += g; A[o * 3 + 2] += b; };
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (const { p, m } of parts) for (let i = 0; i < p.idx.length; i += 3) {
      const [u, v, w] = [p.idx[i], p.idx[i + 1], p.idx[i + 2]]; a.fromArray(p.pos, u * 3).applyMatrix4(m); b.fromArray(p.pos, v * 3).applyMatrix4(m); c.fromArray(p.pos, w * 3).applyMatrix4(m); const n = Math.min(24, Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / .09))), M = mean(p.aM[u * 4]), k = [0, 1, 2].map(q => p.col[u * 4 + q] / 255 * (p.aM[u * 4] ? M[q] : 1));
      for (let s = 0; s < n; s++) for (let t = 0; t < n - s; t++) { const e = (s + .33) / n, f = (t + .33) / n, g = 1 - e - f; put(a.x * g + b.x * e + c.x * f, a.y * g + b.y * e + c.y * f, a.z * g + b.z * e + c.z * f, k[0], k[1], k[2]); } if (i % 96 === 0 && rest()) yield;
    }
    for (let i = 0; i < V.length; i++) if (N[i]) { V[i] = 1; for (let q = 0; q < 3; q++) A[i * 3 + q] = Math.min(.85, A[i * 3 + q] / N[i]); }
    for (const w of inner) for (let y = F / 2; y < H; y += F) for (let s = w.a + F / 2; s < w.b; s += F) { if (w.gaps.some(q => s > q[0] && s < q[1] && y < q[2])) continue; const x = w.z ? w.at : s, z = w.z ? s : w.at, o = (Math.floor((z + Z) / F) * ny + Math.floor(y / F)) * nx + Math.floor((x + X) / F); V[o] = 1; A.set(this.shell.wall, o * 3); }
    // rays
    const hit = new Int32Array(this.np * DIRS), sky = new Float32Array(this.np * 8), vis = new Uint8Array(this.np * 4), solid = new Uint8Array(this.np), L = this.lamps, lampSh = new Float32Array(this.np * L.length); this.vox = V; this.alb = A; this.face = new Map(); this.fp = []; this.fa = []; this.fprobe = []; this.fN = 0;
    const wins = panes.map(q => { const w = q.b - q.a, h = q.y1 - q.y0, n = Math.max(2, Math.round(w / .55)), m = Math.max(1, Math.round(h / .6)); return { ...q, n, m, dA: w * h / n / m }; });
    for (let k = 0, o = 0; k < this.nz; k++) for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nx; i++, o++) {
      const x = (i + .5) * C - X + 1e-4, y = (j + .5) * C + 1e-4, z = (k + .5) * C - Z + 1e-4, v = (((k * 2 + 1) * ny + j * 2 + 1) * nx) + i * 2 + 1; if (V[v]) { solid[o] = 1; continue; }
      const set = ((i & 1) + (k & 1) * 2) * DIRS * 3; for (let r = 0; r < DIRS; r++) { const q = set + r * 3; hit[o * DIRS + r] = this.ray(x, y, z, this.dirs[q], this.dirs[q + 1], this.dirs[q + 2], 99, true); }
      for (const w of wins) for (let u = 0; u < w.n; u++) for (let e = 0; e < w.m; e++) { const s = w.a + (w.b - w.a) * (u + .25 + .5 * ((i * 7 + k * 3 + e) % 4) / 3) / w.n, h = w.y0 + (w.y1 - w.y0) * (e + .25 + .5 * ((j * 5 + i + u) % 4) / 3) / w.m, qx = w.side === 0 ? -X : w.side === 1 ? X : s, qz = w.side === 2 ? -Z : w.side === 3 ? Z : s; let dx = qx - x, dy = h - y, dz = qz - z; const d = Math.hypot(dx, dy, dz) || 1e-3; dx /= d; dy /= d; dz /= d; const cw = w.side < 2 ? Math.abs(dx) : Math.abs(dz), g = cw * w.dA / Math.max(d * d, .12); if (g < 1e-4 || this.ray(x, y, z, dx, dy, dz, d - .07, false) !== OPEN) continue; const p = o * 8 + (dy > -.02 ? 0 : 4); sky[p] += g * .25; sky[p + 1] += g * .5 * dx; sky[p + 2] += g * .5 * dy; sky[p + 3] += g * .5 * dz; }
      L.forEach((l, n) => { let s = 0; for (let e = 0; e < 3; e++) { const qx = l.x + [.07, -.05, -.02][e], qy = l.y + [.03, -.05, .06][e], qz = l.z + [-.03, -.06, .07][e], dx = qx - x, dy = qy - y, dz = qz - z, d = Math.hypot(dx, dy, dz) || 1e-3; if (d < .32 || this.ray(x, y, z, dx / d, dy / d, dz / d, d - .27, false) === OPEN) s++; } if (n < 4) vis[o * 4 + n] = s * 85; lampSh[o * L.length + n] = s / 3; });
      if (rest()) yield;
    }
    // points inside of furniture take over from their neighbours
    this.patch(vis, solid, 4); this.hit = hit; this.sky = sky; this.solid = solid; this.lampSh = lampSh; this.links = null; const vf = Float32Array.from(vis); this.soften(vf, vf, 4); this.vis.set(vf); this.see.needsUpdate = true; this.fl = new Float32Array(this.fN * 3); this.last = ''; this.sweeps = 0; this.ready = true;
  }
  private patch(D: Uint8Array | Float32Array, solid: Uint8Array, w: number) { const S = solid.slice(), { nx, ny, nz } = this, near = [1, -1, nx, -nx, nx * ny, -nx * ny]; for (let n = 0; n < 2; n++) { const add: number[] = []; for (let o = 0; o < this.np; o++) { if (!S[o]) continue; let k = 0; const s = new Array(w).fill(0); for (const d of near) { const q = o + d; if (q < 0 || q >= this.np || S[q]) continue; if (Math.abs(d) === 1 && Math.floor(q / nx) !== Math.floor(o / nx)) continue; k++; for (let e = 0; e < w; e++) s[e] += D[q * w + e]; } if (k) { for (let e = 0; e < w; e++) D[o * w + e] = s[e] / k; add.push(o); } } for (const o of add) S[o] = 0; } void nz; }

  // ---- light ------------------------------------------------------------------------------------
  /** Sky seen through the windows, the ground out there, the sun (where it stands, how strong) and how bright each lamp burns. */
  shine(sky: number[], ground: number[], sun: number[], dir: THREE.Vector3, lamps: number[]) {
    const D = [dir.x, dir.y, dir.z], key = [...sky, ...ground, ...sun].map(v => Math.round(Math.log2(v + .01) * 8)).join() + D.map(v => Math.round(v * 40)).join() + lamps.map(v => v < .004 ? 'x' : Math.round(v * 12)).join(); if (key === this.last || !this.ready) return; const moved = !this.last || D.some((v, i) => Math.abs(v - this.sunD[i]) > .012) || (this.sunC[0] > 0) !== (sun[0] > 0); this.last = key; this.skyC = [...sky]; this.gndC = [...ground]; this.sunC = [...sun]; this.on = [...lamps]; if (moved) { this.sunD = D; this.patches(); } this.sweeps = 6;
  }
  /** The places the sun reaches. */
  private patches() { this.lit = []; this.spots = []; const [x, y, z] = this.sunD, P = this.fp; if (this.sunC[0] <= 0 || y <= .01) return; for (let f = 0; f < this.fN; f++) { const o = f * 6, c = P[o + 3] * x + P[o + 4] * y + P[o + 5] * z; if (c > .02 && this.ray(P[o], P[o + 1], P[o + 2], x, y, z, 99, false) === OPEN) this.lit.push(f, c); }
    const M = new Map<string, number[]>(); for (let i = 0; i < this.lit.length; i += 2) { const f = this.lit[i], c = this.lit[i + 1], o = f * 6, k = [P[o], P[o + 1], P[o + 2]].map(v => Math.floor(v / .55)).join() + [P[o + 3], P[o + 4], P[o + 5]].map(v => Math.round(v)).join(); let q = M.get(k); if (!q) M.set(k, q = [0, 0, 0, P[o + 3], P[o + 4], P[o + 5], 0, 0, 0, 0]); q[0] += P[o] * c; q[1] += P[o + 1] * c; q[2] += P[o + 2] * c; q[6] += c; for (let e = 0; e < 3; e++) q[7 + e] += c * this.fa[f * 3 + e]; } this.spots = [...M.values()].map(q => [q[0] / q[6] + q[3] * .04, q[1] / q[6] + q[4] * .04, q[2] / q[6] + q[5] * .04, ...q.slice(3)]); }
  /** Does a part of the work with every picture; returns whether the light has just changed. */
  step(share = 6): boolean {
    if (this.job) { const r = this.job.next(); if (r.done) this.job = null; if (!this.ready) return false; } if (!this.ready || this.sweeps <= 0) return false; const n = Math.ceil(this.np / share), a = this.at, b = Math.min(this.np, a + n); if (!a) this.faces(); this.gather(a, b); this.at = b; if (b < this.np) return false; this.at = 0; this.sweeps--; this.upload(); return true;
  }
  /** All at once, for the first picture. */
  settle(n = 5) { if (!this.ready) return; this.sweeps = 0; for (let i = 0; i < n; i++) { this.faces(); this.gather(0, this.np); } this.at = 0; this.upload(); }
  /** What each face gives back of the light that falls on it. */
  private faces() {
    const P = this.fp, A = this.fa, S = this.sh, L = this.lamps, fl = this.fl; for (let f = 0; f < this.fN; f++) { const o = f * 6, q = this.fprobe[f] * 12, x = P[o + 3], y = P[o + 4], z = P[o + 5]; for (let c = 0; c < 3; c++) { const e = S[q + c * 4] + S[q + c * 4 + 1] * x + S[q + c * 4 + 2] * y + S[q + c * 4 + 3] * z; fl[f * 3 + c] = Math.max(e, S[q + c * 4] * .15) * A[f * 3 + c] / PI; } }
    L.forEach((l, n) => { const I = this.on[n] * l.k; if (n > 3 || I <= 0) return; for (let f = 0; f < this.fN; f++) { const v = this.vis[this.fprobe[f] * 4 + n]; if (!v) continue; const o = f * 6, dx = l.x - P[o], dy = l.y - P[o + 1], dz = l.z - P[o + 2], d2 = Math.max(.06, dx * dx + dy * dy + dz * dz), d = Math.sqrt(d2), q = (dx * P[o + 3] + dy * P[o + 4] + dz * P[o + 5]) / d; if (q <= 0) continue; const e = I * v / 255 * q / d2 * (l.down ? Math.min(1, Math.max(.06, dy / d * 2.2 + .2)) : 1) / PI; for (let c = 0; c < 3; c++) fl[f * 3 + c] += e * l.c[c] * A[f * 3 + c]; } });   // the shader draws these four itself, but the walls still hand their light on
  }
  private gather(a: number, b: number) {
    const { hit, sky, dirs, sh, fl, nx, ny } = this, L = this.lamps, { X, Z } = this.shell, w = PI / DIRS; let mean = 0, cnt = 0;
    for (let o = a; o < b; o++) {
      if (this.solid[o]) continue; const i = o % nx, j = Math.floor(o / nx) % ny, k = Math.floor(o / nx / ny), set = ((i & 1) + (k & 1) * 2) * DIRS * 3, x = (i + .5) * C - X, y = (j + .5) * C, z = (k + .5) * C - Z, R = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      for (let r = 0; r < DIRS; r++) { const f = hit[o * DIRS + r]; if (f < 0) continue; const q = set + r * 3, dx = dirs[q] * 2, dy = dirs[q + 1] * 2, dz = dirs[q + 2] * 2; for (let c = 0; c < 3; c++) { const l = fl[f * 3 + c] * w; R[c * 4] += l; R[c * 4 + 1] += l * dx; R[c * 4 + 2] += l * dy; R[c * 4 + 3] += l * dz; } }
      for (let c = 0; c < 3; c++) for (let e = 0; e < 4; e++) R[c * 4 + e] += sky[o * 8 + e] * this.skyC[c] + sky[o * 8 + 4 + e] * this.gndC[c];
      for (let n = 0; n < L.length; n++) { const s = this.on[n] * this.lampSh[o * L.length + n]; if (s <= 0) continue; const l = L[n]; let dx = l.x - x, dy = l.y - y, dz = l.z - z; const d2 = Math.max(.09, dx * dx + dy * dy + dz * dz), d = Math.sqrt(d2); dx /= d; dy /= d; dz /= d; const g = s * l.k / d2 * (l.down ? Math.min(1, Math.max(.06, dy * 2.2 + .2)) : 1) * (n < 4 ? 0 : 1); if (g > 0) for (let c = 0; c < 3; c++) { const v = g * l.c[c]; R[c * 4] += v * .25; R[c * 4 + 1] += v * .5 * dx; R[c * 4 + 2] += v * .5 * dy; R[c * 4 + 3] += v * .5 * dz; } }
      for (const q of this.spots) { let dx = q[0] - x, dy = q[1] - y, dz = q[2] - z; const d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2) || .01; dx /= d; dy /= d; dz /= d; const cf = -(dx * q[3] + dy * q[4] + dz * q[5]); if (cf <= .02 || (d > .3 && this.ray(x, y, z, dx, dy, dz, d - .2, false) !== OPEN)) continue; const g = cf * F * F / Math.max(d2, .16) / PI; for (let c = 0; c < 3; c++) { const v = this.sunC[c] * q[7 + c] * g; R[c * 4] += v * .25; R[c * 4 + 1] += v * .5 * dx; R[c * 4 + 2] += v * .5 * dy; R[c * 4 + 3] += v * .5 * dz; } }
      // lamps that the shader draws itself still have to reach the walls that hand their light on
      const q = o * 12; for (let e = 0; e < 12; e++) sh[q + e] = R[e]; mean += R[4]; cnt++;
    }
    this.sum += mean; this.cnt += cnt; if (b >= this.np) { this.level = this.sum / Math.max(1, this.cnt); this.sum = this.cnt = 0; }
  }
  private upload() {
    const { nx, ny, nz, sh, half } = this, S = sh.slice(), H = THREE.DataUtils.toHalfFloat, T = S; this.patch(S, this.solid, 12);
    this.soften(S, T, 12);
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = ((k * ny + j) * nx + i) * 12; for (let c = 0; c < 3; c++) { const q = ((k * ny * 3 + c * ny + j) * nx + i) * 4; for (let e = 0; e < 4; e++) half[q + e] = H(T[o + c * 4 + e]); } }
    this.tex.needsUpdate = true;
  }
  private links: Int32Array | null = null;
  /** Neighbours share what their different rays have found, along each axis in turn, but not through walls. */
  private soften(D: Float32Array, T: Float32Array, w: number) {
    const { nx, ny, nz, np } = this, step = [1, nx * ny, nx]; let K = this.links; if (!K) { K = this.links = new Int32Array(np * 6).fill(-1); for (let o = 0; o < np; o++) { const c = [o % nx, Math.floor(o / nx / ny), Math.floor(o / nx) % ny], N = [nx, nz, ny]; for (let a = 0; a < 3; a++) for (let e = 0; e < 2; e++) { if (e ? c[a] >= N[a] - 1 : c[a] < 1) continue; const q = o + (e ? step[a] : -step[a]); if (!this.solid[q] && this.same(o, q)) K[o * 6 + a * 2 + e] = q; } } }
    let a: Float32Array = D, b: Float32Array = new Float32Array(D.length); for (const ax of [0, 1, 0, 1, 2, 2]) { for (let o = 0; o < np; o++) { const p = K[o * 6 + ax * 2], q = K[o * 6 + ax * 2 + 1], d = o * w; if (p < 0 && q < 0) { for (let e = 0; e < w; e++) b[d + e] = a[d + e]; continue; } const P = (p < 0 ? o : p) * w, Q = (q < 0 ? o : q) * w; for (let e = 0; e < w; e++) b[d + e] = a[d + e] * .5 + (a[P + e] + a[Q + e]) * .25; } const t = a; a = b; b = t; } if (a !== T) T.set(a);
  }
  /** Nothing solid stands between two points next to each other. */
  private same(a: number, b: number) { const { nx, ny, fx, fy } = this, P = (o: number) => [o % nx * 2 + 1, Math.floor(o / nx) % ny * 2 + 1, Math.floor(o / nx / ny) * 2 + 1], A = P(a), B = P(b), d = [0, 1, 2].map(i => Math.sign(B[i] - A[i])), c = [A[0], A[1], A[2]]; for (let i = 0; i < 2; i++) { if (this.vox[(c[2] * fy + c[1]) * fx + c[0]] && i) return false; for (let e = 0; e < 3; e++) c[e] += d[e]; } return !this.vox[((A[2] + d[2]) * fy + A[1] + d[1]) * fx + A[0] + d[0]]; }
  /** Light around a place, what the eye gets used to; the rest of the home counts a little too. */
  around(x: number, z: number): number { let s = 0, w = 0; const R = 9; for (let k = -R; k <= R; k += 2) for (let i = -R; i <= R; i += 2) { const a = Math.floor((x + this.shell.X) / C) + i, c = Math.floor((z + this.shell.Z) / C) + k; if (a < 0 || c < 0 || a >= this.nx || c >= this.nz) continue; const q = Math.exp(-(i * i + k * k) / 34); for (const j of [2, 5]) { const o = ((c * this.ny + j) * this.nx + a) * 12; s += Math.log(this.sh[o] * .3 + this.sh[o + 4] * .6 + this.sh[o + 8] * .1 + .004) * q; w += q; } } return w ? Math.exp(s / w) * .85 + this.level * .15 : this.level; }
  /** For tests: the light that arrives at a point on a surface turned to n. */
  arrives(x: number, y: number, z: number, n: number[]): number[] { const i = Math.floor((x + this.shell.X) / C), j = Math.floor(y / C), k = Math.floor((z + this.shell.Z) / C), o = ((k * this.ny + j) * this.nx + i) * 12; return [0, 1, 2].map(c => this.sh[o + c * 4] + this.sh[o + c * 4 + 1] * n[0] + this.sh[o + c * 4 + 2] * n[1] + this.sh[o + c * 4 + 3] * n[2]); }
}
