// The ground plan of a building: walls, rooms and paving on a half metre grid, its doors and garages, and how one walks from a door to the street.
import type { Prop, Packed } from '../geo/geo';
import { LAYERS } from '../geo/geo';
import { kitSize } from '../geo/kit';
import { construct, DEF, type Params } from '../data/buildings';
import type { Spot } from '../geo/geo';
import type { Game } from '../sim/game';

/** `in`: 0 open ground, 1 a wall or fence, 2 inside a house, 3 paving, 4 the edge of a raised floor. `y`: height of the roof, `f`: height of the floor. */
export interface Chart { w: number; h: number; y: Float32Array; in: Uint8Array; f: Float32Array; stuff?: Uint8Array }
export type P3 = [number, number, number];
/** A door seen from its own plot: where it is, which way it faces, and the way from behind it to the edge of the street. */
export interface Door { kind: 'leaf' | 'slide' | 'garage' | 'spot' | 'hely'; /** a parked car on the plot (hely): its model and paint, and how one walks to it from the first door */ car?: { m: string; c: [number, number, number]; i: number }; walk?: P3[]; x: number; y: number; z: number; dx: number; dz: number; w: number; /** indices of the furniture that moves */ parts: number[]; /** swings into the house */ in: boolean; way: P3[] }
/** The same door in the world. `s` and `side`: where its way meets the street. */
export interface Entry { id: string; b: number; n: number; kind: Door['kind']; x: number; y: number; z: number; dx: number; dz: number; w: number; in: boolean; way: P3[]; e: number; s: number; side: -1 | 1; open: number; car?: { m: string; c: [number, number, number]; i: number; id: string }; walk?: P3[] }

/** Ground that is no paving. */
const SOFT = new Set(['grass', 'crops', 'bark', 'sand'].map(n => LAYERS.indexOf(n)));
export function chartOf(P: Packed, lot: readonly [number, number] | readonly number[]): Chart {
  const w = lot[0] * 16 + 8, h = lot[1] * 16 + 8, R: Chart = { w, h, y: new Float32Array(w * h), in: new Uint8Array(w * h), f: new Float32Array(w * h) }, T = new Float32Array(w * h);
  for (let i = 0; i < P.idx.length; i += 3) { const [a, b, c] = [P.idx[i] * 3, P.idx[i + 1] * 3, P.idx[i + 2] * 3], q = P.pos, top = Math.max(q[a + 1], q[b + 1], q[c + 1]), up = P.nor[a / 3 * 4 + 1] > 100, slab = top < .4 && top > .004 && up && !SOFT.has(P.aM[a / 3 * 4]), step = up && top < 1.75 && top > .004, riser = top < 1.75 && top - Math.min(q[a + 1], q[b + 1], q[c + 1]) < .46; if (top < .45 && !slab && !step) continue; const n = Math.min(160, Math.ceil(Math.max(Math.hypot(q[b] - q[a], q[b + 1] - q[a + 1], q[b + 2] - q[a + 2]), Math.hypot(q[c] - q[a], q[c + 1] - q[a + 1], q[c + 2] - q[a + 2]), Math.hypot(q[c] - q[b], q[c + 1] - q[b + 1], q[c + 2] - q[b + 2])) / .45) + 1);
    for (let s = 0; s <= n; s++) for (let t = 0; t <= n - s; t++) { const u = s / n, k = t / n, o = 1 - u - k, X = Math.floor((q[a] * o + q[b] * u + q[c] * k) * 2 + w / 2), Z = Math.floor((q[a + 2] * o + q[b + 2] * u + q[c + 2] * k) * 2 + h / 2), y = q[a + 1] * o + q[b + 1] * u + q[c + 1] * k, m = Z * w + X; if (X < 0 || Z < 0 || X >= w || Z >= h) continue; if (step && y > R.f[m]) R.f[m] = y; if (slab) { if (!R.in[m]) R.in[m] = 3; continue; } if (y > 1.9 && y > R.y[m]) R.y[m] = y; if (y > .45 && y < 1.9 && !step && !riser && y > T[m]) T[m] = y; } }
  for (let m = 0; m < T.length; m++) if (T[m]) R.in[m] = T[m] > R.f[m] + .12 ? 1 : 4;
  const seen = new Uint8Array(w * h), Q: number[] = []; for (let i = 0; i < w; i++) Q.push(i, (h - 1) * w + i); for (let i = 0; i < h; i++) Q.push(i * w, i * w + w - 1); while (Q.length) { const m = Q.pop()!; if (seen[m] || R.in[m] === 1) continue; seen[m] = 1; const X = m % w; if (X) Q.push(m - 1); if (X < w - 1) Q.push(m + 1); if (m >= w) Q.push(m - w); if (m < w * (h - 1)) Q.push(m + w); } for (let m = 0; m < seen.length; m++) if (!seen[m] && R.in[m] !== 1) R.in[m] = 2;
  return R;
}
const FREE = new Set(['door', 'leaf', 'hall', 'gdoor', 'gleaf', 'garage', 'lantern', 'flowerbox', 'ac', 'satdish', 'pipe', 'gate', 'flowers']);
const CARS = /^(hatch|sedan|suv|city|kombi|mpv|coupe|pickup|oldie|van)$/;
/** Marks what stands about in the yard. */
function stuff(C: Chart, L: readonly Prop[], T: readonly { x: number; z: number }[]): Uint8Array {
  if (C.stuff) return C.stuff; const o = C.stuff = new Uint8Array(C.w * C.h), put = (x: number, z: number, hw: number, hl: number, r: number) => { const c = Math.cos(r), s = Math.sin(r); for (let a = -hw; ; a = Math.min(hw, a + .4)) { for (let b = -hl; ; b = Math.min(hl, b + .4)) { const X = Math.floor((x + a * c + b * s) * 2 + C.w / 2), Z = Math.floor((z - a * s + b * c) * 2 + C.h / 2); if (X >= 0 && Z >= 0 && X < C.w && Z < C.h) o[Z * C.w + X] = 1; if (b >= hl) break; } if (a >= hw) break; } };
  for (const p of L) { if (p.y > 1.4 || FREE.has(p.n)) continue; const car = /hatch|sedan|suv|city|kombi|mpv|coupe|pickup|oldie|van|truck|taxi|police|ambul|tractor|trailer/.test(p.n), z = Math.min(1.6, kitSize(p.n) * .3); if (car) put(p.x, p.z, .75, 2.1, p.r); else put(p.x, p.z, z * p.s[0], z * p.s[2], p.r); } for (const t of T) put(t.x, t.z, .1, .1, 0); return o;
}
/** The shortest way over open ground from a point to the street side of the plot, keeping off walls. */
function route(C: Chart, S: Uint8Array, x: number, z: number, to?: [number, number]): [number, number][] | null {
  const { w, h } = C, N = w * h, bad = (m: number) => C.in[m] === 1 || C.in[m] === 2 || S[m] === 1, D = new Float64Array(N).fill(1e9), from = new Int32Array(N).fill(-1), near = new Uint8Array(N), X0 = Math.floor(x * 2 + w / 2), Z0 = Math.floor(z * 2 + h / 2), row = h - 5, st = Z0 * w + X0; if (X0 < 1 || X0 >= w - 1 || Z0 < 1 || Z0 >= h - 1) return null;
  for (let m = w + 1; m < N - w - 1; m++) if (bad(m)) for (const d of [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1]) near[m + d] = 1; const Q: [number, number][] = [[0, st]]; D[st] = 0;
  const push = (d: number, m: number) => { let i = Q.length; Q.push([d, m]); while (i) { const p = (i - 1) >> 1; if (Q[p][0] <= d) break; Q[i] = Q[p]; i = p; } Q[i] = [d, m]; }, pop = () => { const o = Q[0], l = Q.pop()!; if (Q.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= Q.length) break; if (c + 1 < Q.length && Q[c + 1][0] < Q[c][0]) c++; if (Q[c][0] >= l[0]) break; Q[i] = Q[c]; i = c; } Q[i] = l; } return o; }; let end = -1;
  while (Q.length) { const [d, m] = pop(); if (d > D[m]) continue; const X = m % w, Z = (m / w) | 0; if (to ? Math.hypot((X + .5 - w / 2) / 2 - to[0], (Z + .5 - h / 2) / 2 - to[1]) < .55 : Z >= row) { end = m; break; } for (const [a, b, c] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]]) { const x1 = X + a, z1 = Z + b, q = z1 * w + x1; if (x1 < 1 || z1 < 1 || x1 >= w - 1 || z1 >= h - 1 || bad(q) || Math.abs(C.f[q] - C.f[m]) > .42 || (a && b && (bad(Z * w + x1) || bad(z1 * w + X)))) continue; const e = d + c * (near[q] ? 1.9 : 1) * (C.in[q] === 3 ? 1 : 1.25); if (e < D[q]) { D[q] = e; from[q] = m; push(e, q); } } }
  if (end < 0) return null; const M: number[] = []; for (let m = end; m >= 0; m = from[m]) M.push(m); M.reverse(); const P = M.map((m): [number, number] => [(m % w + .5 - w / 2) / 2, (((m / w) | 0) + .5 - h / 2) / 2]), clear = (a: [number, number], b: [number, number]) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .2); for (let i = 0; i <= n; i++) { const X = Math.floor((a[0] + (b[0] - a[0]) * i / n) * 2 + w / 2), Z = Math.floor((a[1] + (b[1] - a[1]) * i / n) * 2 + h / 2), m = Z * w + X; if (bad(m) || (near[m] && i > 1 && i < n - 1)) return false; } return true; }, o: [number, number][] = [P[0]]; let i = 0;
  while (i < P.length - 1) { let j = P.length - 1; while (j > i + 1 && !clear(P[i], P[j])) j--; o.push(P[j]); i = j; } return o;
}
/** Doors and garages of a building, each with its way to the street. */
export function doorsOf(C: Chart, L: readonly Prop[], T: readonly { x: number; z: number }[]): Door[] {
  const S = stuff(C, L, T), o: Door[] = [], fl = (x: number, z: number) => { const X = Math.floor(x * 2 + C.w / 2), Z = Math.floor(z * 2 + C.h / 2); return X < 0 || Z < 0 || X >= C.w || Z >= C.h ? 0 : C.f[Z * C.w + X]; }, flat = L.some(p => p.n === 'hall');
  L.forEach((p, i) => {
    const dx = Math.sin(p.r), dz = Math.cos(p.r), rx = Math.cos(p.r), rz = -Math.sin(p.r); let d: Door; if (p.y > 1.75) return;
    if (p.n === 'leaf') d = { kind: 'leaf', x: p.x + rx * .47, y: p.y, z: p.z + rz * .47, dx, dz, w: .94, parts: [i], in: !flat, way: [] }; else if (p.n === 'gdoor') { const G = L.map((q, k) => k).filter(k => L[k].n === 'gleaf' && Math.hypot(L[k].x - p.x, L[k].z - p.z) < .5); d = { kind: 'slide', x: p.x, y: p.y, z: p.z, dx, dz, w: 1.1, parts: G, in: false, way: [] }; } else if (p.n === 'garage' && p.y < .5) d = { kind: 'garage', x: p.x, y: 0, z: p.z, dx, dz, w: 2.6 * p.s[0], parts: [i], in: true, way: [] }; else return;
    if (d.kind === 'garage') { d.way = drive(C, S, d); if (d.way.length) o.push(d); return; } let R: [number, number][] | null = null; for (const k of [.8, 1.2, 1.7, 2.3]) if ((R = route(C, S, d.x + dx * k, d.z + dz * k))) break; if (!R) return; const y = d.y; d.way = [[d.x - dx * 1.45, y, d.z - dz * 1.45], [d.x, y, d.z], [d.x + dx * .55, Math.max(fl(d.x + dx * .55, d.z + dz * .55), y - .16), d.z + dz * .55], ...climb(R, fl)]; o.push(d);
  });
  o.sort((a, b) => (a.kind === 'garage' ? 1 : 0) - (b.kind === 'garage' ? 1 : 0) || len(a.way) - len(b.way)); const A = o[0]?.kind !== 'garage' ? o[0] : undefined;
  L.forEach((p, i) => { if (p.y > .5 || !CARS.test(p.n)) return; const dx = Math.sin(p.r), dz = Math.cos(p.r), d: Door = { kind: 'hely', x: p.x, y: p.y, z: p.z, dx, dz, w: 2, parts: [], in: false, way: [], car: { m: p.n, c: p.c, i } }; d.way = drive(C, S, d, 2.9); if (!d.way.length) return; if (A) for (const s of [1, -1]) { const t: [number, number] = [p.x + s * dz * 1.45, p.z - s * dx * 1.45], R = route(C, S, A.x + A.dx * 1.2, A.z + A.dz * 1.2, t); if (R) { const y = A.y; d.walk = [[A.x - A.dx * 1.45, y, A.z - A.dz * 1.45], [A.x, y, A.z], [A.x + A.dx * .55, Math.max(fl(A.x + A.dx * .55, A.z + A.dz * .55), y - .16), A.z + A.dz * .55], ...climb(R, fl), [p.x + s * dz * .75, .1, p.z - s * dx * .75]]; break; } } o.push(d); });
  return o;
}
/** The straight way of a car from a garage to the street, if nothing stands in it. */
function drive(C: Chart, S: Uint8Array, d: Door, z0 = .75): P3[] {
  if (d.dz < .97) return []; const z1 = (C.h - 4.5 - C.h / 2) / 2; for (let z = d.z + z0; z < z1; z += .4) for (let x = d.x - 1.05; x < d.x + 1.06; x += .35) { const m = Math.floor(z * 2 + C.h / 2) * C.w + Math.floor(x * 2 + C.w / 2); if (C.in[m] === 1 || C.in[m] === 2 || C.in[m] === 4 || S[m]) return []; } return [[d.x, .1, d.z], [d.x, .1, z1]];
}
/** Puts a way on the ground: a point every half metre, over steps in an even slope. */
const climb = (R: [number, number][], fl: (x: number, z: number) => number): P3[] => { const o: P3[] = []; R.forEach(([x, z], i) => { if (i) { const [a, b] = R[i - 1], n = Math.max(1, Math.round(Math.hypot(x - a, z - b) / .5)); for (let k = 1; k <= n; k++) { const X = a + (x - a) * k / n, Z = b + (z - b) * k / n; o.push([X, fl(X, Z), Z]); } } else o.push([x, fl(x, z), z]); }); return o.map((w, i): P3 => [w[0], (o[Math.max(0, i - 1)][1] + w[1] * 2 + o[Math.min(o.length - 1, i + 1)][1]) / 4, w[2]]); };
const len = (W: P3[]) => { let l = 0; for (let i = 1; i < W.length; i++) l += Math.hypot(W[i][0] - W[i - 1][0], W[i][2] - W[i - 1][2]); return l; };
/** For a place without a door: a spot one can walk to from the street, and the way there. */
export function spotIn(C: Chart, L: readonly Prop[], T: readonly { x: number; z: number }[], k: number): P3[] | null { const S = stuff(C, L, T); for (let i = 0; i < 9; i++) { const a = Math.abs(Math.sin(k * 12.9 + i * 78.2) * 4375.8) % 1, b = Math.abs(Math.sin(k * 3.7 + i * 41.3) * 9137.1) % 1, x = (a - .5) * (C.w / 2 - 6), z = C.h / 4 - 4 - b * Math.min(16, C.h / 2 - 8), m = Math.floor(z * 2 + C.h / 2) * C.w + Math.floor(x * 2 + C.w / 2); if (C.in[m] === 1 || C.in[m] === 2 || S[m]) continue; const R = route(C, S, x, z); if (R) return climb(R, (x, z) => C.f[Math.floor(z * 2 + C.h / 2) * C.w + Math.floor(x * 2 + C.w / 2)] ?? 0); } return null; }

/** Rounds the corners of a way and measures it: x, y, z, direction and distance for every point. */
export function smooth(W: P3[], r = .8): { P: Float32Array; n: number; len: number } {
  const Q = W.filter((w, i) => !i || Math.hypot(w[0] - W[i - 1][0], w[2] - W[i - 1][2]) > .06), o: P3[] = [Q[0]], mix = (a: P3, b: P3, t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], d = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[2] - b[2]);
  for (let i = 1; i < Q.length - 1; i++) { const a = Q[i - 1], b = Q[i], c = Q[i + 1]; if (((b[0] - a[0]) * (c[0] - b[0]) + (b[2] - a[2]) * (c[2] - b[2])) / (d(a, b) * d(b, c)) > .985) { o.push(b); continue; } const p = mix(b, a, Math.min(.5, r / d(a, b))), q = mix(b, c, Math.min(.5, r / d(b, c))); for (let k = 0; k <= 4; k++) { const t = k / 4; o.push(mix(mix(p, b, t), mix(b, q, t), t)); } } if (Q.length > 1) o.push(Q[Q.length - 1]); else o.push([Q[0][0] + .1, Q[0][1], Q[0][2]]);
  const L = o.filter((w, i) => !i || d(w, o[i - 1]) > .02), n = Math.max(1, L.length - 1), P = new Float32Array((n + 1) * 6); let len = 0; if (L.length < 2) L.push([L[0][0] + .1, L[0][1], L[0][2]]);
  L.forEach((w, i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(n, i + 1)], l = d(a, b) || 1; if (i) len += d(w, L[i - 1]); P.set([...w, (b[0] - a[0]) / l, (b[2] - a[2]) / l, len], i * 6); }); return { P, n, len };
}

export interface Place { key: string; def: string; look: Partial<Params>; seed: number; x: number; y: number; z: number; rot: number }
export interface Layout { chart: Chart; props: readonly Prop[]; trees: readonly Spot[]; doors?: Door[] }
/** The doors of the town. `at` tells where a finished building stands, `plan` what it looks like from above. */
export class Doors {
  private L = new Map<number, { key: string; e: number; L: Entry[] }>(); /** new ground plans that may still be drawn in this frame */ fuel = 1;
  constructor(private g: () => Game, private at: (id: number) => Place | null, private plan: (p: Place) => Layout) {}
  clear() { this.L.clear(); }
  forget(id: number) { this.L.delete(id); }
  /** Doors and garages of a building, nearest way first; null while its plan has not been drawn. */
  of(id: number, now = true): Entry[] | null {
    const v = this.at(id), b = this.g().blds[id]; if (!v || !b) return []; const k = `${v.key}|${v.x}|${v.z}|${v.y}`, had = this.L.get(id); if (had && had.key === k && had.e === b.e) return had.L;
    const P = this.plan(v); if (!P.doors) { if (!now && this.fuel <= 0) return null; this.fuel--; P.doors = doorsOf(P.chart, P.props, P.trees); }
    const L = P.doors.map((d, n) => this.stand(id, v, d, n)).filter((d): d is Entry => !!d); this.L.set(id, { key: k, e: b.e, L }); return L;
  }
  /** A place on an open plot, and the way to it. */
  spot(id: number, k: number): Entry | null { const v = this.at(id); if (!v) return null; const P = this.plan(v), way = spotIn(P.chart, P.props, P.trees, k); return way && this.stand(id, v, { kind: 'spot', x: way[0][0], y: way[0][1], z: way[0][2], dx: 0, dz: 1, w: 0, parts: [], in: false, way }, 90 + k); }
  private stand(id: number, v: Place, d: Door, n: number): Entry | null {
    const N = this.g().net, b = this.g().blds[id]!, c = Math.cos(v.rot), s = Math.sin(v.rot), e = N.edges[b.e]; if (!e) return null; const X = (x: number, z: number) => v.x + x * c + z * s, Z = (x: number, z: number) => v.z - x * s + z * c, way = d.way.map(([x, y, z]): P3 => [X(x, z), v.y + y, Z(x, z)]), q = way[way.length - 1] ?? [X(d.x, d.z), 0, Z(d.x, d.z)], m = N.nearest(e, q[0], q[2]);
    return { id: `${id}/${n}`, b: id, n, kind: d.kind, x: X(d.x, d.z), y: v.y + d.y, z: Z(d.x, d.z), dx: d.dx * c + d.dz * s, dz: d.dz * c - d.dx * s, w: d.w, in: d.in, way, car: d.car && { ...d.car, id: `b${id}:${d.car.i}` }, walk: d.walk?.map(([x, y, z]): P3 => [X(x, z), v.y + y, Z(x, z)]), e: b.e, s: m.s, side: m.side, open: 0 };
  }
}
/** The doors of a town that nobody looks at. */
export function blind(g: Game): Doors { const M = new Map<string, Layout>(); return new Doors(() => g, id => { const b = g.blds[id]; if (!b || b.built < 1 || b.dead) return null; const look = g.looks(b), seed = 1 + (b.look || b.id) % 4; return { key: `${b.def}|${JSON.stringify(look)}|${seed}`, def: b.def, look, seed, x: b.x, y: b.y, z: b.z, rot: b.rot }; }, p => { let l = M.get(p.key); if (!l) { const G = construct(DEF[p.def], p.look, p.seed, 1); M.set(p.key, l = { chart: chartOf(G.finish(), DEF[p.def].lot), props: G.props, trees: G.trees }); } return l; }); }
