// The ground: what nature made, what the player moved, and what roads and building plots cut into it.
// Old, level maps stay pure functions until something disturbs them; then everything lives on a 4 m grid.
import { dip, HALF, height, inMap, shore, SIZE, type MapId } from './map';

export const STEP = 4, LN = SIZE / STEP + 1, EN = SIZE / 8 + 1;
/** Every triangle of the grid that touches a road or a plot has its corners within this distance of it. */
const NEAR = STEP * Math.SQRT2 + .1, FILL_SLOPE = .55, CUT_SLOPE = .95, LOW = -3.4, HIGH = 140;
export type Rect = [number, number, number, number];   // x0, z0, x1, z1
/** Something that levels the ground: a stretch of road (a line with a height at both ends) or a plot (a turned rectangle). */
export type Pad = { x0: number; z0: number; y0: number; x1: number; z1: number; y1: number; r: number } | { x: number; z: number; y: number; w: number; d: number; c: number; s: number };
/** Who is asked for the pads that touch an area. */
export type Works = (r: Rect) => Iterable<Pad>;
export type Brush = 'emel' | 'suly' | 'simit' | 'szint';

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export class Land {
  /** False while the map is an untouched plain. */
  on = false; hilly: boolean; version = 0;
  /** Player's changes on an 8 m grid, natural ground and finished ground on the 4 m grid. */
  edit = new Float32Array(0); raw = new Float32Array(0); top = new Float32Array(0); private view = new Float32Array(0); private viewV = -1;
  works?: Works; private todo: Rect[] = [];
  /** Areas whose surface has changed since the renderer last looked. */
  changed: Rect[] = [];
  constructor(public map: MapId) { this.hilly = map === 'dombos'; if (this.hilly) this.wake(); }
  /** Starts keeping the ground on a grid. */
  wake() {
    if (this.on) return; this.on = true; this.edit = new Float32Array(EN * EN); this.raw = base(this.map).slice(); this.top = this.raw.slice(); this.version++; this.changed = [[-HALF, -HALF, HALF, HALF]]; if (this.works) this.touch([-HALF, -HALF, HALF, HALF]);
  }

  // ---- reading ------------------------------------------------------------------
  private sample(G: Float32Array, x: number, z: number): number {
    const u = (x + HALF) / STEP, v = (z + HALF) / STEP, i = Math.min(LN - 2, Math.floor(u)), j = Math.min(LN - 2, Math.floor(v)), f = u - i, g = v - j, k = j * LN + i, a = G[k], b = G[k + 1], c = G[k + LN], d = G[k + LN + 1];
    return f + g <= 1 ? a + (b - a) * f + (c - a) * g : d + (c - d) * (1 - f) + (b - d) * (1 - g);   // the same triangles as the mesh
  }
  private out(x: number, z: number) { return !this.on || Math.abs(x) >= HALF || Math.abs(z) >= HALF; }
  /** Finished ground, as drawn. */
  y(x: number, z: number): number { return this.out(x, z) ? height(this.map, x, z) : this.sample(this.top, x, z); }
  /** Ground before roads and plots were cut in. */
  nat(x: number, z: number): number { return this.out(x, z) ? height(this.map, x, z) : this.sample(this.raw, x, z); }
  /** Level on which things are built: the ground, or the usual bank level above water. */
  deck(x: number, z: number): number { return shore(this.map, x, z) < 14 ? Math.max(0, this.y(x, z)) : this.y(x, z); }
  wet(x: number, z: number, by = -.6) { return dip(this.map, x, z) < by; }
  /** Whether houses can stand beside a road at this height: not along a bridge or a deep cutting. */
  beside(x: number, z: number, y: number) { const d = y - this.nat(x, z); return d < 3 && d > -5; }
  /** Slope of the natural ground, metre per metre. */
  slope(x: number, z: number, e = 8) { return Math.hypot(this.nat(x + e, z) - this.nat(x - e, z), this.nat(x, z + e) - this.nat(x, z - e)) / (2 * e); }
  /** How far a place looks over its surroundings, 0..1. */
  panorama(x: number, z: number): number {
    if (!this.on) return 0; if (this.viewV !== this.version) { this.viewV = this.version; const N = 64, C = SIZE / N; this.view = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const X = (i + .5) * C - HALF, Z = (j + .5) * C - HALF, h = this.nat(X, Z); let s = 0; for (let a = 0; a < 12; a++) for (const r of [170, 360]) s += Math.max(0, h - Math.max(0, this.nat(X + Math.cos(a / 12 * 6.283) * r, Z + Math.sin(a / 12 * 6.283) * r))); this.view[j * N + i] = clamp(s / 24 / 17, 0, 1); } }
    const i = clamp(Math.floor((x + HALF) / 48), 0, 63), j = clamp(Math.floor((z + HALF) / 48), 0, 63); return this.view[j * 64 + i];
  }

  // ---- the player's digger ----------------------------------------------------------
  /** Moves earth under a round brush; `fixed` tells how much of the change a place may take (0 next to roads and houses). Returns the cubic metres moved. */
  dig(x: number, z: number, r: number, mode: Brush, power: number, level: number, fixed: (x: number, z: number) => number): number {
    this.wake(); const i0 = Math.max(1, Math.ceil((x - r + HALF) / 8)), i1 = Math.min(EN - 2, Math.floor((x + r + HALF) / 8)), j0 = Math.max(1, Math.ceil((z - r + HALF) / 8)), j1 = Math.min(EN - 2, Math.floor((z + r + HALF) / 8)), E = this.edit; let vol = 0; const set: [number, number][] = [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const X = i * 8 - HALF, Z = j * 8 - HALF, d = Math.hypot(X - x, Z - z) / r; if (d >= 1 || !inMap(X, Z, 24)) continue; const f = (1 - d * d) ** 2 * clamp((shore(this.map, X, Z) - 18) / 24, 0, 1) * fixed(X, Z); if (f <= 0) continue;
      const k = j * EN + i, n = height(this.map, X, Z), h = n + E[k]; let t = h;
      if (mode === 'emel') t = h + power * f; else if (mode === 'suly') t = h - power * f; else { const to = mode === 'szint' ? level : (this.eh(i - 1, j) + this.eh(i + 1, j) + this.eh(i, j - 1) + this.eh(i, j + 1) + this.eh(i - 1, j - 1) + this.eh(i + 1, j + 1) + this.eh(i - 1, j + 1) + this.eh(i + 1, j - 1)) / 8; t = h + (to - h) * Math.min(1, f * power * .45); }
      t = clamp(t, LOW, HIGH); if (Math.abs(t - h) < .004) continue; vol += Math.abs(t - h) * 64; set.push([k, t - n]);
    }
    for (const [k, v] of set) E[k] = v; if (set.length) this.rebase([x - r - 8, z - r - 8, x + r + 8, z + r + 8]); return vol;
  }
  private eh(i: number, j: number) { return height(this.map, i * 8 - HALF, j * 8 - HALF) + this.edit[j * EN + i]; }
  /** Puts back an earlier state of the player's changes. */
  restore(e: Float32Array) { this.wake(); this.edit.set(e); this.rebase([-HALF, -HALF, HALF, HALF]); }
  private rebase(R: Rect) {
    const B = base(this.map), E = this.edit, [i0, j0, i1, j1] = cells(R); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const a = i >> 1, b = j >> 1, a1 = Math.min(EN - 1, a + (i & 1)), b1 = Math.min(EN - 1, b + (j & 1)); this.raw[j * LN + i] = B[j * LN + i] + (E[b * EN + a] + E[b * EN + a1] + E[b1 * EN + a] + E[b1 * EN + a1]) / 4; }
    this.version++; this.touch(R);
  }
  pack(): number[] | undefined { if (!this.on) return undefined; const o: number[] = [], E = this.edit; let any = false; for (let i = 0; i < E.length;) { const v = Math.round(E[i] * 10); let j = i; while (j < E.length && Math.round(E[j] * 10) === v) j++; if (v) any = true; o.push(v, j - i); i = j; } return any ? o : []; }
  unpack(a: number[]) { this.wake(); let k = 0; for (let i = 0; i < a.length; i += 2) { this.edit.fill(a[i] / 10, k, k + a[i + 1]); k += a[i + 1]; } if (a.length) this.rebase([-HALF, -HALF, HALF, HALF]); }

  // ---- roads and plots cut into the ground ----------------------------------------------
  touch(r: Rect) { if (this.on) this.todo.push(r); }
  /** Reshapes the ground wherever something changed. */
  settle() {
    if (!this.on || !this.todo.length || !this.works) { this.todo.length = 0; return; } let L = this.todo; this.todo = [];
    if (L.length > 40) { const u: Rect = [1e9, 1e9, -1e9, -1e9]; for (const r of L) { u[0] = Math.min(u[0], r[0]); u[1] = Math.min(u[1], r[1]); u[2] = Math.max(u[2], r[2]); u[3] = Math.max(u[3], r[3]); } L = [u]; }
    for (const r of L) { const R: Rect = [r[0] - 26, r[1] - 26, r[2] + 26, r[3] + 26]; this.shape(R); this.changed.push(R); } if (this.changed.length > 60) this.changed = [[-HALF, -HALF, HALF, HALF]];
  }
  private shape(R: Rect) {
    const [i0, j0, i1, j1] = cells(R), W = i1 - i0 + 1, H = j1 - j0 + 1; if (W < 1 || H < 1) return; const hard = new Float32Array(W * H).fill(1e6), up = new Float32Array(W * H).fill(1e6), dn = new Float32Array(W * H).fill(-1e6);
    const put = (x: number, z: number, d: number, y: number, k: number) => { if (d <= NEAR) { if (y < hard[k]) hard[k] = y; } else { const u = y + (d - NEAR) * CUT_SLOPE, l = y - (d - NEAR) * FILL_SLOPE; if (u < up[k]) up[k] = u; if (l > dn[k]) dn[k] = l; } }, FAR = 30;
    for (const p of this.works!([R[0] - FAR, R[1] - FAR, R[2] + FAR, R[3] + FAR])) {
      const box: Rect = 'r' in p ? [Math.min(p.x0, p.x1) - p.r - FAR, Math.min(p.z0, p.z1) - p.r - FAR, Math.max(p.x0, p.x1) + p.r + FAR, Math.max(p.z0, p.z1) + p.r + FAR] : [p.x - p.w - p.d - FAR, p.z - p.w - p.d - FAR, p.x + p.w + p.d + FAR, p.z + p.w + p.d + FAR], [a0, b0, a1, b1] = cells(box);
      for (let j = Math.max(j0, b0); j <= Math.min(j1, b1); j++) for (let i = Math.max(i0, a0); i <= Math.min(i1, a1); i++) {
        const x = i * STEP - HALF, z = j * STEP - HALF, k = (j - j0) * W + i - i0;
        if ('r' in p) { const ux = p.x1 - p.x0, uz = p.z1 - p.z0, t = clamp(((x - p.x0) * ux + (z - p.z0) * uz) / (ux * ux + uz * uz || 1), 0, 1), d = Math.hypot(p.x0 + ux * t - x, p.z0 + uz * t - z) - p.r; if (d < FAR) put(x, z, d, p.y0 + (p.y1 - p.y0) * t - (d < -1 ? .22 : 0), k); }
        else { const dx = x - p.x, dz = z - p.z, u = Math.max(0, Math.abs(dx * p.c - dz * p.s) - p.w), v = Math.max(0, Math.abs(dx * p.s + dz * p.c) - p.d), d = Math.hypot(u, v); if (d < FAR) put(x, z, d, p.y - .06, k); }
      }
    }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i, q = (j + j0) * LN + i + i0; this.top[q] = hard[k] < 1e5 ? hard[k] : Math.min(up[k], Math.max(dn[k], this.raw[q])); }
  }
}
function cells(R: Rect): Rect { const c = (v: number, f: (n: number) => number) => clamp(f((v + HALF) / STEP), 0, LN - 1); return [c(R[0], Math.ceil), c(R[1], Math.ceil), c(R[2], Math.floor), c(R[3], Math.floor)]; }
const BASES = new Map<MapId, Float32Array>();
/** Natural heights on the grid, worked out once per map. */
function base(map: MapId): Float32Array { let g = BASES.get(map); if (!g) { g = new Float32Array(LN * LN); for (let j = 0; j < LN; j++) for (let i = 0; i < LN; i++) g[j * LN + i] = height(map, i * STEP - HALF, j * STEP - HALF); BASES.set(map, g); } return g; }

// ---- longitudinal section of a road ------------------------------------------------------
export const DECK = 4.4, DEEP_CUT = -6.4;   // above this a bridge, below this a tunnel
/** Steepest gradient a kind of road may have. */
export const gradeOf = (t: { cat: string; rail?: boolean; speed: number; fwd: number; back: number }) => t.rail ? .045 : t.cat === 'palya' ? .065 : t.cat === 'kotott' ? .08 : t.cat === 'gyalogos' && !t.fwd ? .2 : t.speed >= 70 ? .08 : .125;
/** Heights along a road that follows the ground as closely as its gradient allows. `g` are ground heights at even spacing `ds`; pins are fixed heights by index. Null when the ends cannot be joined. */
export function profile(g: number[], ds: number, G: number, pins: [number, number][], soft: number): number[] | null {
  const n = g.length - 1, lo = new Float64Array(n + 1).fill(-1e9), hi = new Float64Array(n + 1).fill(1e9);
  for (const [k, y] of pins) for (let i = 0; i <= n; i++) { const d = Math.max(0, Math.abs(i - k) * ds - 6) * G; lo[i] = Math.max(lo[i], y - d); hi[i] = Math.min(hi[i], y + d); }
  for (let i = 0; i <= n; i++) if (lo[i] > hi[i] + .02) return null;
  const w = Math.max(1, Math.round(soft / ds)); let t = g.map((_v, i) => { let s = 0, m = 0; for (let k = -w; k <= w; k++) { const q = i + k, f = w + 1 - Math.abs(k); s += g[clamp(q, 0, n)] * f; m += f; } return clamp(s / m, lo[i], Math.max(lo[i], hi[i])); });
  const up = t.slice(), dn = t.slice(); for (let i = 1; i <= n; i++) { up[i] = Math.min(up[i], up[i - 1] + G * ds); dn[i] = Math.max(dn[i], dn[i - 1] - G * ds); } for (let i = n - 1; i >= 0; i--) { up[i] = Math.min(up[i], up[i + 1] + G * ds); dn[i] = Math.max(dn[i], dn[i + 1] - G * ds); }
  t = t.map((_v, i) => clamp((up[i] + dn[i]) / 2, lo[i], Math.max(lo[i], hi[i]))); const fix = new Map(pins); for (let r = 0; r < 4; r++) t = t.map((v, i) => fix.has(i) || !i || i === n ? v : (t[i - 1] + 2 * v + t[i + 1]) / 4); for (const [k, y] of pins) t[k] = y; return t;
}
