// Geometry builder. Authoring space: x right, y INTO the building (front faces -y), z up, metres.
// finish() converts to three.js space (x, z, -y), so a building's front faces +Z there.

import { stamp } from './kit';

export const LAYERS = ['plain', 'brick_red', 'brick_yellow', 'brick_dark', 'plaster', 'concrete', 'stone', 'slate', 'seam', 'corrugated', 'tile_red',
  'tile_brown', 'wood_warm', 'wood_grey', 'asphalt', 'pavers', 'grass', 'gravel', 'bark', 'solar', 'cobble', 'sand', 'crops', 'panel', 'alu', 'tile_light', 'brick_white', 'rock', 'veneer', 'quartz', 'linen'];
const TILE: Record<string, number> = {
  brick_red: 2.1, brick_yellow: 2.1, brick_dark: 2.1, brick_white: 2.1, plaster: 4, concrete: 6, stone: 3.2, slate: 3.2, seam: 3, corrugated: 2.4, tile_red: 3.6,
  tile_brown: 3.6, tile_light: 3.6, wood_warm: 1.4, wood_grey: 1.4, asphalt: 6, pavers: 3, grass: 9, gravel: 3, bark: 1.2, solar: 1.7, cobble: 2.6, sand: 6, crops: 9, panel: 5.8, alu: 3.6, veneer: 1.05, quartz: 1.8, linen: .26,
};
/** Side of one tile of a pattern, metres. */
export const tileSize = (n: string) => TILE[n] ?? 1;
const METAL: Record<string, number> = { seam: 0.55, corrugated: 0.4, alu: 0.35 };
export const WIN_HOME = 100, WIN_OFFICE = 101, SIGN = 102;

// linear colour, roughness, metalness, glow
type Flat = [number, number, number, number, number, number];
const FLAT: Record<string, Flat> = {
  skin: [.66, .40, .27, .55, 0, 0], hair: [.09, .05, .03, .62, 0, 0], bottom: [.04, .06, .10, .86, 0, 0], accent: [.60, .38, .09, .8, 0, 0],
  paint: [1, 1, 1, .28, .1, 0], dye: [1, 1, 1, .86, 0, 0], head: [1, .95, .85, .3, 0, 1], tail: [1, .05, .03, .4, 0, .8],
  white: [.82, .82, .80, .45, 0, 0], offwhite: [.70, .66, .58, .55, 0, 0], frame_dark: [.052, .06, .07, .45, .1, 0], frame_brown: [.12, .062, .035, .5, 0, 0],
  frame_green: [.05, .11, .085, .45, 0, 0], black: [.03, .035, .042, .35, .1, 0], steel: [.52, .53, .54, .35, .8, 0], steel_dark: [.11, .12, .135, .5, .15, 0],
  copper: [.27, .47, .40, .62, .2, 0], gold: [.72, .50, .20, .3, .9, 0], rubber: [.02, .02, .02, .85, 0, 0], paint_white: [.78, .78, .75, .7, 0, 0],
  paint_yellow: [.75, .52, .06, .7, 0, 0], red: [.65, .085, .055, .4, 0, 0], blue: [.06, .24, .56, .4, 0, 0], green: [.09, .34, .19, .5, 0, 0], orange: [.80, .31, .06, .5, 0, 0],
  soil: [.21, .135, .085, .95, 0, 0], hedge: [.118, .176, .052, .85, 0, 0], leaf: [.165, .240, .066, .85, 0, 0], level: [.150, .222, .060, .7, 0, 0], water: [.07, .31, .37, .07, 0, 0], glass: [.30, .40, .42, .05, .2, 0],
  pvc: [.60, .61, .60, .5, 0, 0], rust: [.23, .09, .04, .85, .2, 0], canvas_red: [.68, .13, .10, .9, 0, 0], canvas_green: [.14, .42, .28, .9, 0, 0], canvas_cream: [.82, .74, .58, .9, 0, 0],
  court_red: [.62, .20, .11, .9, 0, 0], court_blue: [.10, .30, .55, .9, 0, 0], court_green: [.16, .40, .22, .9, 0, 0], sludge: [.07, .075, .045, .25, 0, 0],
  lamp: [1, .74, .42, .5, 0, 1], glow_warm: [1, .66, .30, .5, 0, .6], glow_cool: [.45, .75, 1, .5, 0, .6], glow_red: [1, .08, .05, .5, 0, 1], strip: [1, .82, .60, .5, 0, .45],
  tl_red: [1, .04, .02, .5, 0, 1], tl_green: [.05, 1, .30, .5, 0, 1],
  gloss: [.022, .024, .028, .32, .1, 0], carglass: [.055, .095, .13, .08, .45, 0], chrome: [.72, .73, .75, .18, .9, 0], alloy: [.50, .52, .55, .3, .55, 0], roofwhite: [.80, .80, .77, .5, 0, 0], bellows: [.04, .043, .05, .8, 0, 0],
  deck: [.52, .30, .13, .7, 0, 0], spiegel: [.60, .66, .70, .06, .9, 0], kepernyo: [.008, .010, .014, .16, .2, 0], cuprum: [.74, .36, .21, .28, .85, 0], graphite: [.055, .062, .072, .5, .1, 0],
};

export const srgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.replace('#', ''), 16);
  const f = (v: number) => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
  return [f(n >> 16 & 255), f(n >> 8 & 255), f(n & 255)];
};

interface Mat { layer: number; c: [number, number, number]; r: number; m: number; g: number; s: number; a: number }
const mats = new Map<string, Mat>();
/** 'brick_red', 'plaster#aabbcc' (tinted texture), 'steel' (flat) or '#aabbcc' (plain paint). */
export function mat(key: string): Mat {
  let v = mats.get(key);
  if (v) return v;
  const [name, tint] = (key === 'soil' ? 'gravel#5b4636' : key).split('#');   // earth: crumbs, not a smooth brown board
  if (name === 'cab') { const [b, t, k] = tint.split(',').map(Number); v = { layer: 90, c: [.045, .07, .085], r: (b / 2 + .5) / 255, m: (t / 2 + .5) / 255, g: (k + .5) / 255, s: 1, a: 255 }; } else if (FLAT[name]) {
    const f = FLAT[name];
    v = { layer: name === 'hedge' || name === 'leaf' ? 91 : 0, c: tint ? srgb(tint) : [f[0], f[1], f[2]], r: f[3], m: f[4], g: f[5], s: 1, a: name === 'paint' || name === 'dye' ? 0 : 255 };
  } else {
    const layer = name ? LAYERS.indexOf(name) : 0;
    if (layer < 0) throw new Error(`unknown material ${key}`);
    v = { layer, c: tint ? srgb(tint) : [1, 1, 1], r: name ? 1 : .55, m: METAL[name] ?? 0, g: 0, s: 1 / (TILE[name] ?? 1), a: 255 };
  }
  mats.set(key, v);
  return v;
}

export function rng(seed: number) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

export interface Packed { pos: Float32Array; nor: Int8Array; uv: Float32Array; col: Uint8Array; aM: Uint8Array; idx: Uint32Array }
/** A tree or bush; without `y` it stands on the ground. */
export interface Spot { x: number; z: number; y?: number; kind: number; s: number }
/** A model from the Blender kit standing in the world: three.js coordinates, turned about the vertical axis. `c` is the paint. */
export interface Prop { n: string; x: number; y: number; z: number; r: number; s: [number, number, number]; c: [number, number, number]; /** a name for what may be taken away: a parking space */ id?: string }
export interface Light { x: number; y: number; z: number; r: number }
type P3 = [number, number, number];

/** Sign painter; the renderer replaces it with one that draws into the shared sign atlas. */
export const signs = { slot: (_text: string, _bg: string, _fg: string): [number, number, number, number] => [0, 0, 1, 1] };

export class Geo {
  pos: number[] = []; nor: number[] = []; uvs: number[] = []; col: number[] = []; aM: number[] = []; idx: number[] = [];
  props: Prop[] = []; trees: Spot[] = []; lights: Light[] = []; smoke: P3[] = [];
  roofs: { x: number; y: number; w: number; d: number; z: number }[] = [];
  /** Footpaths laid straight on the plot: x0 y0 x1 y1, what they are made of, how high. */ paths: [number, number, number, number, string, number][] = [];
  /** Not inside a turned or shifted part. */ get level() { return this.st.length < 2; }
  r: () => number;
  private st: [number, number, number, number, number][] = [[0, 0, 0, 1, 0]];   // x y z cos sin
  constructor(seed = 1, public lod = 0) { this.r = rng(seed); }

  at(x: number, y: number, z: number, rot: number, fn: () => void) {
    const [px, py, pz, c, s] = this.st[this.st.length - 1], a = rot * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    this.st.push([px + x * c - y * s, py + x * s + y * c, pz + z, c * ca - s * sa, s * ca + c * sa]);
    fn();
    this.st.pop();
  }
  world(x: number, y: number, z: number): P3 {
    const [px, py, pz, c, s] = this.st[this.st.length - 1];
    return [px + x * c - y * s, py + x * s + y * c, pz + z];
  }

  /** Convex polygon, counter-clockwise seen from outside. */
  face(p: P3[], key: string, uv?: number[], layer?: number) {
    const [px, py, pz, c, s] = this.st[this.st.length - 1], n = p.length, m = mat(key), w: P3[] = [];
    for (const q of p) w.push([px + q[0] * c - q[1] * s, py + q[0] * s + q[1] * c, pz + q[2]]);
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < n; i++) {
      const a = w[i], b = w[(i + 1) % n];
      nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]);
    }
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;
    nx /= l; ny /= l; nz /= l;
    const base = this.pos.length / 3;
    let tx = 1, ty = 0, vx = 0, vy = 1, vz = 0;
    if (!uv && Math.abs(nz) < .98) {
      const h = Math.hypot(nx, ny);
      tx = -ny / h; ty = nx / h;
      vx = -nz * ty; vy = nz * tx; vz = nx * ty - ny * tx;          // n x t
    }
    const L = layer ?? m.layer;
    for (let i = 0; i < n; i++) {
      const q = w[i];
      this.pos.push(q[0], q[2], -q[1]);
      this.nor.push(nx * 127, nz * 127, -ny * 127, 0);
      if (uv) this.uvs.push(uv[i * 2], uv[i * 2 + 1]);
      else this.uvs.push((q[0] * tx + q[1] * ty) * m.s, (q[0] * vx + q[1] * vy + q[2] * vz) * m.s);
      this.col.push(m.c[0] * 255, m.c[1] * 255, m.c[2] * 255, m.a);
      this.aM.push(L, m.r * 255, m.m * 255, m.g * 255);
    }
    for (let i = 1; i < n - 1; i++) this.idx.push(base, base + i, base + i + 1);
  }

  quad(x0: number, x1: number, z0: number, z1: number, y: number, key: string) {
    if (x1 - x0 > 1e-3 && z1 - z0 > 1e-3) this.face([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], key);
  }
  flat(x0: number, y0: number, x1: number, y1: number, z: number, key: string) { this.face([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], key); }

  /** skip: any of b t f(-y) k(+y) l r */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, key: string, skip = 'b', top?: string) {
    if (!skip.includes('f')) this.face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], key);
    if (!skip.includes('k')) this.face([[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]], key);
    if (!skip.includes('l')) this.face([[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]], key);
    if (!skip.includes('r')) this.face([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], key);
    if (!skip.includes('t')) this.face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], top ?? key);
    if (!skip.includes('b')) this.face([[x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0]], key);
  }
  cbox(x: number, y: number, z: number, w: number, d: number, h: number, key: string, skip = 'b', top?: string) { this.box(x - w / 2, y - d / 2, z, x + w / 2, y + d / 2, z + h, key, skip, top); }

  prism(poly: [number, number][], z0: number, z1: number, key: string, top?: string | null) {
    poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]; this.face([[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]], key); });
    if (top !== null) this.face(poly.map(p => [p[0], p[1], z1]), top ?? key);
  }

  cyl(x: number, y: number, z0: number, z1: number, r0: number, key: string, r1 = r0, n = 14, cap: string | null = key) {
    if (this.lod) n = Math.max(6, n >> 1);
    const m = mat(key), base = this.pos.length / 3, sl = (r0 - r1) / Math.max(.001, z1 - z0), k = 1 / Math.hypot(1, sl), per = 2 * Math.PI * Math.max(r0, r1) * m.s;
    const [px, py, pz, c, s] = this.st[this.st.length - 1];
    for (let i = 0; i <= n; i++) {
      const a = 2 * Math.PI * i / n, ca = Math.cos(a), sa = Math.sin(a);
      for (const [r, z] of [[r0, z0], [r1, z1]]) {
        const lx = x + ca * r, ly = y + sa * r;
        this.pos.push(px + lx * c - ly * s, pz + z, -(py + lx * s + ly * c));
        this.nor.push((ca * c - sa * s) * k * 127, sl * k * 127, -(ca * s + sa * c) * k * 127, 0);
        this.uvs.push(per * i / n, (z - z0) * m.s);
        this.col.push(m.c[0] * 255, m.c[1] * 255, m.c[2] * 255, m.a);
        this.aM.push(m.layer, m.r * 255, m.m * 255, m.g * 255);
      }
      if (i < n) { const q = base + i * 2; this.idx.push(q, q + 2, q + 3, q, q + 3, q + 1); }
    }
    if (cap && r1 > .01) this.face(Array.from({ length: n }, (_, i) => [x + r1 * Math.cos(2 * Math.PI * i / n), y + r1 * Math.sin(2 * Math.PI * i / n), z1] as P3), cap);
  }

  /** A round skin through rows of points, each row a closed ring (first point = last), lit smoothly. `N` holds the normals; without them they follow from the neighbours. Rings run counter-clockwise seen from where the rows lead. */
  skin(P: P3[][], key: string, N?: P3[][]) {
    const [px, py, pz, c, s] = this.st[this.st.length - 1], m = mat(key), base = this.pos.length / 3, R = P.length, n = P[0].length, sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (a: P3) => Math.hypot(a[0], a[1], a[2]);
    let wide = 0; for (const q of P) { let l = 0; for (let i = 1; i < n; i++) l += len(sub(q[i], q[i - 1])); wide = Math.max(wide, l); }
    let v = 0; for (let j = 0; j < R; j++) { if (j) v += Math.max(len(sub(P[j][0], P[j - 1][0])), 1e-4);
      for (let i = 0; i < n; i++) { const q = P[j][i]; let k: P3; if (N) k = N[j][i]; else { const a = sub(P[j][i === n - 1 ? 1 : i + 1], P[j][i ? i - 1 : n - 2]), b = sub(P[Math.min(R - 1, j + 1)][i], P[Math.max(0, j - 1)][i]), x: P3 = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = len(x); k = l > 1e-7 ? [x[0] / l, x[1] / l, x[2] / l] : [0, 0, 1]; }
        this.pos.push(px + q[0] * c - q[1] * s, pz + q[2], -(py + q[0] * s + q[1] * c)); this.nor.push((k[0] * c - k[1] * s) * 127, k[2] * 127, -(k[0] * s + k[1] * c) * 127, 0); this.uvs.push(wide * i / (n - 1) * m.s, v * m.s); this.col.push(m.c[0] * 255, m.c[1] * 255, m.c[2] * 255, m.a); this.aM.push(m.layer, m.r * 255, m.m * 255, m.g * 255);
        if (i < n - 1 && j < R - 1) { const o = base + j * n + i; if (len(sub(P[j][i], P[j][i + 1])) > 1e-4) this.idx.push(o, o + 1, o + n + 1); if (len(sub(P[j + 1][i], P[j + 1][i + 1])) > 1e-4) this.idx.push(o, o + n + 1, o + n); } } }
  }

  tube(a: P3, b: P3, r: number, key: string, n = 6) {
    if (this.lod) n = 3;
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(d[0], d[1], d[2]);
    if (l < 1e-6) return;
    const u = d.map(v => v / l), h = Math.abs(u[2]) > .9 ? [1, 0, 0] : [0, 0, 1];
    let s = [u[1] * h[2] - u[2] * h[1], u[2] * h[0] - u[0] * h[2], u[0] * h[1] - u[1] * h[0]];
    const sl = Math.hypot(s[0], s[1], s[2]); s = s.map(v => v / sl);
    const t = [u[1] * s[2] - u[2] * s[1], u[2] * s[0] - u[0] * s[2], u[0] * s[1] - u[1] * s[0]], dir = (i: number): P3 => { const q = 2 * Math.PI * i / n, ca = Math.cos(q), sa = Math.sin(q); return [s[0] * ca + t[0] * sa, s[1] * ca + t[1] * sa, s[2] * ca + t[2] * sa]; };
    const ring = (o: P3, q: P3): P3 => [o[0] + q[0] * r, o[1] + q[1] * r, o[2] + q[2] * r];
    if (n === 4) { for (let i = 0; i < n; i++) this.face([ring(a, dir(i)), ring(a, dir(i + 1)), ring(b, dir(i + 1)), ring(b, dir(i))], key); return; }   // a square bar keeps its edges
    const N = Array.from({ length: n + 1 }, (_, i) => dir(i)); this.skin([N.map(q => ring(a, q)), N.map(q => ring(b, q))], key, [N, N]);
  }

  /** Smooth, except in glass, where every pane is flat. */
  sphere(x: number, y: number, z: number, r: number, key: string, sz = 1, half = false, n = 16) {
    if (this.lod) n = 8;
    const m = n >> 1, start = half ? m >> 1 : 0, at = (j: number, i: number): P3 => { const t = Math.PI * j / m - Math.PI / 2, p = 2 * Math.PI * i / n; return [Math.cos(t) * Math.cos(p), Math.cos(t) * Math.sin(p), Math.sin(t)]; }, out = (q: P3): P3 => [x + r * q[0], y + r * q[1], z + r * sz * q[2]];
    if (key.startsWith('glass')) { for (let j = start; j < m; j++) for (let i = 0; i < n; i++) { const [a, b, c, d] = [out(at(j, i)), out(at(j, i + 1)), out(at(j + 1, i + 1)), out(at(j + 1, i))]; this.face(j === m - 1 ? [a, b, d] : j === 0 ? [a, c, d] : [a, b, c, d], key); } return; }
    const J = Array.from({ length: m - start + 1 }, (_, j) => j + start), U = J.map(j => Array.from({ length: n + 1 }, (_, i) => at(j, i)));
    this.skin(U.map(q => q.map(out)), key, U.map(q => q.map(([a, b, c]) => { const l = Math.hypot(a, b, c / sz); return [a / l, b / l, c / sz / l] as P3; })));
  }

  /** Window glass with a random room from the interior atlas. */
  /** Glass with a room behind it (see `inside` in render/material). kind 2 is a shop window; bars: how many panes the frame makes across and up, where it is not modelled. */
  pane(x0: number, x1: number, z0: number, z1: number, y: number, office: boolean | 2 = false, tint = '#ffffff', bars: [number, number, boolean] = [0, 0, false]) {
    const q = this.r() * 16, c = q | 0, at = this.aM.length, u = (c & 3) / 8 + (office ? .5 : 0), v = (c >> 2) / 8, e = .003;
    this.face([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], tint, [u + e, v + .125 - e, u + .125 - e, v + .125 - e, u + .125 - e, v + e, u + e, v + e], office ? WIN_OFFICE : WIN_HOME);
    for (let i = at; i < this.aM.length; i += 4) { this.aM[i + 1] = (q * 257 % 1) * 255 | 0; this.aM[i + 2] = (q * 4099 % 1) * 255 | 0; this.aM[i + 3] = Math.min(7, bars[0]) + Math.min(7, bars[1]) * 8 + (bars[2] ? 64 : 0) + (office === 2 ? 128 : 0); }
  }

  /** Text board on a facade plane. */
  sign(text: string, x: number, y: number, z: number, h: number, bg = '#16181b', fg = '#ffd9a0', maxW = 12) {
    const w = Math.min(maxW, h * (1 + text.length * .62)), [u0, v0, u1, v1] = signs.slot(text, bg, fg);
    this.box(x - w / 2, y - .12, z, x + w / 2, y, z + h, bg, 'fk');
    this.face([[x - w / 2, y - .121, z], [x + w / 2, y - .121, z], [x + w / 2, y - .121, z + h], [x - w / 2, y - .121, z + h]], '#ffffff', [u0, v1, u1, v1, u1, v0, u0, v0], SIGN);
  }

  tree(x: number, y: number, kind = 0, s = 1) { const [a, b] = this.world(x, y, 0); this.trees.push({ x: a, z: -b, kind, s: s * (.85 + this.r() * .3) }); }
  light(x: number, y: number, z: number, r = 9) { const [a, b, c] = this.world(x, y, z); this.lights.push({ x: a, y: c, z: -b, r }); }
  puff(x: number, y: number, z: number) { const [a, b, c] = this.world(x, y, z); this.smoke.push([a, c, -b]); }

  /** Places a kit model; `s` scales it (authoring axes: width, depth, height). */
  prop(n: string, x: number, y: number, z = 0, rot = 0, s: number | [number, number, number] = 1, paint = '#ffffff') {
    const [a, b, c] = this.world(x, y, z), t = this.st[this.st.length - 1], k = typeof s === 'number' ? [s, s, s] : s; this.props.push({ n, x: a, y: c, z: -b, r: Math.atan2(t[4], t[3]) + rot * Math.PI / 180, s: [k[0], k[2], k[1]], c: srgb(paint) });
  }
  /** Turns the kit models into plain geometry, for previews. */
  bake(far = false): this { for (const p of this.props) stamp(this, p, far); this.props = []; return this; }

  finish(): Packed {
    return { pos: new Float32Array(this.pos), nor: new Int8Array(this.nor), uv: new Float32Array(this.uvs), col: new Uint8Array(this.col), aM: new Uint8Array(this.aM), idx: new Uint32Array(this.idx) };
  }
}
