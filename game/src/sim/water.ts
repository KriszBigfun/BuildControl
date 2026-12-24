// Boat routes: the cheapest way over open water between two landings, kept away from the banks and smoothed into curves.
import { HALF, shore, type MapId } from './map';

const C = 16, OUT = 400, N = Math.ceil((HALF + OUT) * 2 / C), KEEP = 9;
type P2 = [number, number];
const grids = new Map<MapId, Float32Array>(), found = new Map<string, P2[] | null>();
const X = (i: number) => (i + .5) * C - HALF - OUT, I = (x: number) => Math.min(N - 1, Math.max(0, Math.floor((x + HALF + OUT) / C)));
/** Distance to the nearest bank for every cell; 0 where a boat cannot go. */
function grid(map: MapId): Float32Array { let g = grids.get(map); if (!g) { g = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const s = -shore(map, X(i), X(j)); g[j * N + i] = s > KEEP ? s : 0; } grids.set(map, g); } return g; }
/** The open cell closest to a landing stage. */
function dock(g: Float32Array, x: number, z: number): number { let best = -1, bd = 100; const r = 6, i0 = I(x), j0 = I(z); for (let j = Math.max(0, j0 - r); j <= Math.min(N - 1, j0 + r); j++) for (let i = Math.max(0, i0 - r); i <= Math.min(N - 1, i0 + r); i++) if (g[j * N + i]) { const d = Math.hypot(X(i) - x, X(j) - z); if (d < bd) { bd = d; best = j * N + i; } } return best; }

export function sail(map: MapId, ax: number, az: number, bx: number, bz: number): P2[] | null {
  if (ax > bx || (ax === bx && az > bz)) { const r = sail(map, bx, bz, ax, az); return r && [...r].reverse(); }   // both directions share one course
  const key = [map, ax | 0, az | 0, bx | 0, bz | 0].join(); if (found.has(key)) return found.get(key)!; const r = search(map, ax, az, bx, bz); if (found.size > 400) found.clear(); found.set(key, r); return r;
}
function search(map: MapId, ax: number, az: number, bx: number, bz: number): P2[] | null {
  const g = grid(map), s = dock(g, ax, az), t = dock(g, bx, bz); if (s < 0 || t < 0) return null;
  const d = new Float32Array(N * N).fill(Infinity), from = new Int32Array(N * N).fill(-1), done = new Uint8Array(N * N), heap: [number, number][] = [[0, s]], tx = t % N, tz = t / N | 0; d[s] = 0;
  const push = (q: [number, number]) => { let i = heap.push(q) - 1; while (i) { const p = i - 1 >> 1; if (heap[p][0] <= q[0]) break; heap[i] = heap[p]; i = p; } heap[i] = q; }, pop = () => { const top = heap[0], q = heap.pop()!; if (heap.length) { let i = 0; for (;;) { let k = i * 2 + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[k][0] >= q[0]) break; heap[i] = heap[k]; i = k; } heap[i] = q; } return top; };
  while (heap.length) {
    const [, u] = pop(); if (u === t) break; if (done[u]) continue; done[u] = 1; const ui = u % N, uj = u / N | 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const i = ui + a, j = uj + b; if ((!a && !b) || i < 0 || j < 0 || i >= N || j >= N) continue; const v = j * N + i; if (!g[v] || done[v]) continue; const c = d[u] + Math.hypot(a, b) * (1 + 1.6 * Math.max(0, 1 - g[v] / 42)); if (c < d[v]) { d[v] = c; from[v] = u; push([c + Math.hypot(i - tx, j - tz), v]); } }
  }
  if (d[t] === Infinity) return null; const cells: P2[] = []; for (let v = t; v >= 0; v = from[v]) cells.push([X(v % N), X(v / N | 0)]); cells.reverse();
  let P: P2[] = [[ax, az], ...cells.filter((_, i) => i % 4 === 2 && i < cells.length - 1), [bx, bz]]; for (let k = 0; k < 3; k++) P = round(P); return P;
}
/** One pass of corner cutting; the ends stay. */
const round = (P: P2[]): P2[] => P.length < 3 ? P : [P[0], ...P.slice(0, -1).flatMap((a, i): P2[] => { const b = P[i + 1], m = (t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; return i === 0 ? [m(.75)] : i === P.length - 2 ? [m(.25)] : [m(.25), m(.75)]; }), P[P.length - 1]];

/** A smooth curve through all the given points: one list of points per gap. */
export function curve(P: P2[], loop = false, step = 14): P2[][] {
  const n = P.length, at = (i: number): P2 => loop ? P[(i + n) % n] : i < 0 ? [2 * P[0][0] - P[1][0], 2 * P[0][1] - P[1][1]] : i >= n ? [2 * P[n - 1][0] - P[n - 2][0], 2 * P[n - 1][1] - P[n - 2][1]] : P[i], out: P2[][] = [];
  for (let k = 0; k < (loop ? n : n - 1); k++) {
    const [p0, p1, p2, p3] = [at(k - 1), at(k), at(k + 1), at(k + 2)], D = (a: P2, b: P2) => Math.max(1e-3, Math.sqrt(Math.hypot(a[0] - b[0], a[1] - b[1]))), d1 = D(p0, p1), d2 = D(p1, p2), d3 = D(p2, p3), m = Math.max(1, Math.ceil(d2 * d2 / step)), L: P2[] = [], q = (i: 0 | 1): [number, number, number, number] => { const b1 = (d1 * d1 * p2[i] - d2 * d2 * p0[i] + (2 * d1 * d1 + 3 * d1 * d2 + d2 * d2) * p1[i]) / (3 * d1 * (d1 + d2)), b2 = (d3 * d3 * p1[i] - d2 * d2 * p3[i] + (2 * d3 * d3 + 3 * d3 * d2 + d2 * d2) * p2[i]) / (3 * d3 * (d3 + d2)); return [p1[i], b1, b2, p2[i]]; }, x = q(0), z = q(1);
    for (let i = 0; i <= m; i++) { const t = i / m, u = 1 - t, B = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; L.push([x.reduce((s, v, j) => s + v * B[j], 0), z.reduce((s, v, j) => s + v * B[j], 0)]); } out.push(L);
  }
  return out;
}
/** Running length at every point of a line. */
export const lengths = (P: P2[]): number[] => { const o = [0]; for (let i = 1; i < P.length; i++) o.push(o[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return o; };
/** Position and direction at a distance along a line. */
export function along(P: P2[], cum: number[], d: number): { x: number; z: number; dx: number; dz: number } { let i = 1; while (i < P.length - 1 && cum[i] < d) i++; const a = P[i - 1], b = P[i], l = cum[i] - cum[i - 1] || 1, t = Math.min(1, Math.max(0, (d - cum[i - 1]) / l)); return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l }; }
