// People on foot: they keep to the pavement and to the right, step aside for each other, and cross where and when they may.
import type { RoadType } from '../data/roads';
import { curve, onCurve, type Junction } from '../sim/junction';
import { right, type Edge } from '../sim/net';
import type { Flow, Veh } from './flow';
import type { Act, Trip } from '../sim/folk';
import { anyone, look, type Look, type Who } from './looks';
import { MODELS, type Model } from './vehicles';

type Pose = [number, number, number, number, number];
/** A piece of the way: a pavement, a corner, a crossing or the path to a door. `lim` is how far one may stray from its middle. */
interface Seg { /** leads to a door or away from it */ door?: boolean; len: number; lim: number; lift: number; /** the junction it leads across or round */ n?: number; e?: number; f?: boolean; u?: number; x?: number; c?: { P: Float32Array; n: number; len: number }; z?: { key: number; node: number; arm: number; atB: boolean; zc: number; x0: number; x1: number; rail: boolean } }
/** Where a dog walks beside its owner. */
export const DOG = { ahead: .45, left: .46 };
export interface Ped { id: number; m: Model; look: Look; who: Who; /** named resident, what they are up to and where they are going */ c?: number; act?: Act; to?: number; dog?: number; /** how far the dog is in its step, 0..1 */ trot?: number; /** a fixed draw for habits */ way: number; ph: number; amp: number; pose: number; take: number; path: [number, boolean][]; k: number; side: -1 | 1; S: Seg[]; s: number; lat: number; q: number; pace: number; v: number; goal: number; age: number; wait: number; calm: number; grow: number; dead?: boolean; /** the player's character: stays where the way ends */ hero?: boolean; /** stands still */ halt?: boolean; /** talking to this one: face each other */ mate?: { X: number; Z: number }; /** what the body does while standing */ say?: number; X: number; Y: number; Z: number; dx: number; dz: number; px: number; on?: number; /** left over from the last turn: how far beside the way they still are */ ox?: number; oz?: number }
interface Zeb { on: Ped[]; want: number; last: number }
/** Middle and half width of the part of a road for people on one side; x is measured from the road axis to the right. */
export function pavement(T: RoadType, sd: -1 | 1): [number, number] { const W = T.strips.filter(s => s.k === 's' || s.k === 'w'), s = sd > 0 ? W[W.length - 1] : W[0]; if (!s) return [sd * (T.width / 2 - .3), .12]; if (W.length === 1 && s.w >= 6) return [s.x + sd * (s.w / 4 + .4), s.w / 4 - .7]; return [s.x, Math.max(.15, s.w / 2 - .32)]; }

export class People {
  L: Ped[] = []; zeb = new Map<number, Zeb>(); max = 260; private uid = 1; private head = new Int32Array(2048); private link = new Int32Array(64);
  constructor(private F: Flow, private rnd: () => number) {}
  /** The player's character while out in the street. */
  hero: Ped | null = null;
  clear() { this.hero = null; this.L = []; this.zeb.clear(); this.gone.clear(); }
  private get net() { return this.F.g.net; }
  // ---- what drivers want to know -----------------------------------------------------
  /** Somebody on the crossing is in front of a lane, or will be within t seconds. */
  near(key: number, x: number, half: number, t: number): boolean { const z = this.zeb.get(key); if (!z) return false; for (const p of z.on) { const d = (x - p.px) * Math.sign(p.S[0]?.z ? p.S[0].z.x1 - p.S[0].z.x0 : 1), r = half + .75; if (d > -r && d - r < p.pace * t) return true; } return false; }
  /** Somebody is waiting at the kerb and it is the drivers' turn to stop. */
  wants(key: number): boolean { const z = this.zeb.get(key); return !!z && this.F.now - z.want < .4 && this.F.now - z.last > 7; }
  /** Somebody is where a vehicle wants to cross the pavement. */
  inside(Z: [number, number][], half: number): boolean { if (!Z.length) return false; const m = Z[Z.length >> 1], r = (half + .85) ** 2; for (const p of this.L) if (Math.abs(p.X - m[0]) < 24 && Math.abs(p.Z - m[1]) < 24) for (const [x, z] of Z) if ((p.X - x) ** 2 + (p.Z - z) ** 2 < r) return true; return false; }

  /** Points all over the pavements (-1) and the crossings (number of the arm) next to a junction. */
  kerbs(J: Junction): [number, number, number][] { const o: [number, number, number][] = [], n = J.arms.length, put = (p: Pose, m = -1) => { for (const l of [-.6, 0, .6]) o.push([p[0] - p[4] * l, p[2] + p[3] * l, m]); }; for (let i = 0; i < n; i++) { if (J.arms[i].rail) continue; for (const so of [1, -1] as const) for (let d = .4; d < 16; d += .5) put(this.spot(J, i, so, d)); if (J.arms[i].cross) { const c = this.cross(J, i, this.spot(J, i, -1, J.arms[i].zc), this.spot(J, i, 1, J.arms[i].zc), true).c!; for (let s = 0; s <= c.P[c.n * 6 + 5]; s += .5) put(onCurve(c, s), i); } const j = (i + 1) % n; if (J.arms[j].rail) continue; const c = this.corner(this.spot(J, i, 1, 0), this.spot(J, j, -1, 0)); for (let s = 0; s <= c.len; s += .5) put(onCurve(c.c!, s)); } return o; }
  /** Somebody is where the body of a long vehicle will pass, or on a crossing and about to get there. */
  coming(Z: [number, number][]): boolean { const m = Z[Z.length >> 1]; return !!m && this.L.some(p => Math.abs(p.X - m[0]) < 24 && Math.abs(p.Z - m[1]) < 24 && (p.S[0]?.z ? [0, .8, 1.6, 2.4, 3.2] : [0]).some(o => { const x = p.X + p.dx * o, z = p.Z + p.dz * o; return Z.some(q => (q[0] - x) ** 2 + (q[1] - z) ** 2 < .25); })); }
  /** Somebody is on the way to a door, or away from one, that leads through a place. */
  bound(Z: [number, number][], half: number): boolean { const m = Z[Z.length >> 1], r = (half + .6) ** 2; return !!m && this.L.some(p => Math.abs(p.X - m[0]) < 90 && Math.abs(p.Z - m[1]) < 90 && p.S.some((S, i) => S.door && S.c && [0, .25, .5, .75, 1].some(k => { const s = S.len * k; if (!i && s < p.s) return false; const w = onCurve(S.c!, s); return Z.some(([x, z]) => (w[0] - x) ** 2 + (w[2] - z) ** 2 < r); }))); }
  /** Somebody is on the next stretch of the way of a vehicle that is pulling in or out. */
  ahead(v: Veh): boolean { const f = v.m.front, Z = (v.bay?.zone ?? []).filter(([x, z]) => { const a = (x - v.X) * v.dx + (z - v.Z) * v.dz; return a > f - .8 && a < f + 2.2 && Math.hypot(x - v.X, z - v.Z) < f + 2.6; }); return this.inside(Z, v.m.half - .5); }

  // ---- ways ---------------------------------------------------------------------------
  private at(S: Seg, s: number): Pose { if (S.c) return onCurve(S.c, s); const e = this.net.edges[S.e!]!, p = this.net.at(e, S.f ? S.u! + s : e.len - S.u! - s), [rx, rz] = right(p.dx, p.dz), d = S.f ? 1 : -1; return [p.x + rx * S.x!, p.y, p.z + rz * S.x!, p.dx * d, p.dz * d]; }
  /** Point beside an arm of a junction, d metres out from its mouth; side +1 is the right-hand one looking out. */
  private spot(J: Junction, m: number, so: -1 | 1, d: number): Pose { const a = J.arms[m], e = this.net.edges[a.e]!, p = this.net.at(e, a.f ? e.cutA + d : e.len - e.cutB - d), sd = (a.f ? so : -so) as -1 | 1, [x] = a.rail ? [sd * (a.T.width / 2 + .8)] : pavement(a.T, sd), [rx, rz] = right(p.dx, p.dz), g = a.f ? 1 : -1; return [p.x + rx * x, p.y, p.z + rz * x, p.dx * g, p.dz * g]; }
  /** Round a corner beside the kerb, which is drawn the same way (nodeMesh): an arc where the roads meet at a sharp angle, straight across where they open out. zp and zq: how far from the mouth both ends are. */
  private corner(p: Pose, q: Pose, zp = 0, zq = 0): Seg {
    const ax = p[0] - p[3] * zp, az = p[2] - p[4] * zp, bx = q[0] - q[3] * zq, bz = q[2] - q[4] * zq, D = p[3] * q[4] - p[4] * q[3], t = ((bx - ax) * q[4] - (bz - az) * q[3]) / (Math.abs(D) < .12 ? 1e-9 : D), L: [number, number][] = zp ? [[p[0], p[2]]] : [];
    if (Math.abs(D) < .12 || t > .5) L.push([ax, az], [bx, bz]); else { const X = ax + p[3] * t, Z = az + p[4] * t, n = Math.max(4, Math.ceil(Math.hypot(bx - ax, bz - az))); for (let i = 0; i <= n; i++) { const s = i / n, u = 1 - s; L.push([u * u * ax + 2 * u * s * X + s * s * bx, u * u * az + 2 * u * s * Z + s * s * bz]); } }
    if (zq) L.push([q[0], q[2]]); const W = L.filter((w, i) => !i || Math.hypot(w[0] - L[i - 1][0], w[1] - L[i - 1][1]) > .02), n = W.length - 1; if (n < 1) { const c = curve(p[0], p[1], p[2], -p[3], -p[4], q[0], q[1], q[2], q[3], q[4], 2); return { len: c.len, lim: .7, lift: .14, c }; }
    const P = new Float32Array((n + 1) * 6); let len = 0; W.forEach(([x, z], i) => { const a = W[Math.max(0, i - 1)], b = W[Math.min(n, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; if (i) len += Math.hypot(x - W[i - 1][0], z - W[i - 1][1]); P.set([x, 0, z, (b[0] - a[0]) / l, (b[1] - a[1]) / l, len], i * 6); }); for (let i = 0; i <= n; i++) P[i * 6 + 1] = p[1] + (q[1] - p[1]) * P[i * 6 + 5] / len; return { len, lim: .7, lift: .14, c: { P, n, len } };
  }
  private cross(J: Junction, m: number, p: Pose, q: Pose, up: boolean): Seg { const a = J.arms[m], d = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1, hx = (q[0] - p[0]) / d, hz = (q[2] - p[2]) / d, c = curve(p[0], p[1], p[2], hx, hz, q[0], q[1], q[2], hx, hz, 2), w = a.T.width / 2, s = (up ? 1 : -1) * (a.f ? 1 : -1); return { len: c.len, lim: a.rail ? .7 : 1.15, lift: a.T.cat === 'gyalogos' ? .05 : .02, c, z: { key: a.e * 2 + (a.f ? 0 : 1), node: J.n.id, arm: m, atB: !a.f, zc: a.zc, x0: -s * w, x1: s * w, rail: a.rail } }; }
  /** From one arm to another round the corners: where to leave the first pavement, the pieces between, and where the next one starts. */
  private links(J: Junction, i: number, so: -1 | 1, j: number): { end: number; S: Seg[]; side: -1 | 1; start: number } | null {
    const A = J.arms, n = A.length, p = so > 0 ? i : (i - 1 + n) % n, can = (m: number) => A[m].cross || A[m].rail; let best = 1e9, M: number[] = [], up = true, so2: -1 | 1 = 1;
    for (const s of [1, -1] as const) { const q = s > 0 ? j : (j - 1 + n) % n; for (const u of [true, false]) { const c = u ? (q - p + n) % n : (p - q + n) % n, L = Array.from({ length: c }, (_, k) => u ? (p + 1 + k) % n : (p - k + n) % n), w = c + this.rnd() * .3; if (w < best && L.every(can)) { best = w; M = L; up = u; so2 = s; } } }
    if (best > 1e8) return null; let end = 0, cur: Pose = this.spot(J, i, so, 0), out = 0; const S: Seg[] = []; let at = i;
    M.forEach((m, k) => { const a = A[m], sIn: -1 | 1 = up ? -1 : 1, sOut: -1 | 1 = up ? 1 : -1; if (a.rail) { const nx = M[k + 1] ?? j, q = nx === j ? this.spot(J, j, so2, 0) : this.spot(J, nx, sIn, A[nx].rail ? 0 : A[nx].zc); S.push(this.cross(J, m, cur, q, up)); cur = q; at = nx; out = nx === j || A[nx].rail ? 0 : A[nx].zc; return; }
      const q = this.spot(J, m, sIn, a.zc); if (m === i && !k) end = a.zc; else if (at !== m) S.push(this.corner(cur, q, out, a.zc)); const r = this.spot(J, m, sOut, a.zc); S.push(this.cross(J, m, q, r, up)); cur = r; at = m; out = a.zc; });
    const lastM = M[M.length - 1]; if (lastM === j) return { end, S, side: so2, start: A[j].zc }; if (!(lastM !== undefined && A[lastM].rail)) S.push(this.corner(cur, this.spot(J, j, so2, 0), out)); return { end, S, side: so2, start: 0 };
  }
  /** Lays out the k-th road of the way from distance u on and the junction after it. */
  private lay(p: Ped, u: number) {
    const N = this.net, [id, f] = p.path[p.k], e = N.edges[id]; if (!e) { p.dead = true; return; } const T = N.type(e), [x, lim] = pavement(T, p.side), walk = (a: number, b: number): Seg => ({ len: Math.max(.05, b - a), lim, lift: T.strips.some(s => s.k === 's') ? .14 : .05, e: id, f, u: a, x });
    const b = e.len - (f ? e.cutB : e.cutA); let L: ReturnType<People['links']> = null; const nx = p.path[p.k + 1], n = N.nodes[f ? e.b : e.a]!;
    if (nx && N.edges[nx[0]]) { if (n.smooth) { const g = N.edges[nx[0]]!.a === n.id; L = { end: 0, S: [], side: (f === g || nx[0] === id ? p.side : -p.side) as -1 | 1, start: 0 }; } else { const J = N.junctions.get(n.id)!, i = J.arm(id), j = J.arm(nx[0]); if (i >= 0 && j >= 0 && i !== j) L = this.links(J, i, (f ? -p.side : p.side) as -1 | 1, j); } }
    if (!L || p.k >= p.path.length - 1) { const g = f ? p.goal : e.len - p.goal, q = Math.max(u + .5, this.calmSpot(e, f, x, nx ? u + (b - u) * .8 : Math.min(b - 1, Math.max(u + 2, g)), u + 1, b - 1)); p.path.length = p.k + 1; p.S.push(walk(u, q)); const w = this.at(p.S[p.S.length - 1], q - u); if (T.cat !== 'gyalogos') p.S.push(this.door(w, e, x, p.side, false)); return; }
    for (const q of L.S) q.n = n.id; p.S.push(walk(u, b - L.end), ...L.S); const g = N.edges[nx[0]]!.a === n.id; p.k++; p.side = n.smooth ? L.side : (g ? L.side : -L.side) as -1 | 1; (p as Ped & { from: number }).from = (g ? N.edges[nx[0]]!.cutA : N.edges[nx[0]]!.cutB) + L.start; this.more.add(p);
  }
  private more = new Set<Ped>();
  /** A place for a door with no car standing in front of it. */
  private calmSpot(e: Edge, f: boolean, x: number, u: number, a: number, b: number): number { for (const o of [0, 6, -6, 12, -12, 20]) { const q = Math.min(b, Math.max(a, u + o)), w = this.at({ len: 1, lim: 0, lift: 0, e: e.id, f, u: q, x }, 0); if (!this.F.yards.some(v => Math.hypot(v.X - w[0], v.Z - w[2]) < 6)) return q; } return u; }
  /** From the pavement to a door or back. */
  private door(w: Pose, e: Edge, x: number, side: -1 | 1, out: boolean): Seg { const T = this.net.type(e), far = Math.max(1.2, T.width / 2 - Math.abs(x) + 2.2), p = this.net.at(e, this.net.nearest(e, w[0], w[2]).s), [rx, rz] = right(p.dx, p.dz), ox = rx * side, oz = rz * side; let d = far; const wall = this.F.solid; if (wall) for (let k = .3; k <= far; k += .25) if ((wall(w[0] + ox * k, w[2] + oz * k) || 3) !== 3) { d = Math.max(.35, k - .3); break; } const a: Pose = [w[0] + ox * d, w[1], w[2] + oz * d, ox, oz], c = out ? curve(a[0], a[1], a[2], -ox, -oz, w[0], w[1], w[2], w[3], w[4], 5) : curve(w[0], w[1], w[2], w[3], w[4], a[0], a[1], a[2], ox, oz, 5); return { len: c.len, lim: .3, lift: .14, c, door: true }; }

  add(path: [number, boolean][], s0: number, s1: number, inside: boolean, who?: Who, trip?: Trip): boolean {
    const N = this.net; if (this.L.length >= this.max + (trip ? 40 : 0) || !path.length || path.some(([id]) => !N.edges[id] || !N.type(N.edges[id]!).walk)) return false; const [id, f] = path[0], e = N.edges[id]!, side = this.rnd() < .5 ? 1 : -1 as -1 | 1, [a, b] = f ? [e.cutA, e.len - e.cutB] : [e.cutB, e.len - e.cutA], u0 = Math.min(b - 6, Math.max(a + 5, f ? s0 : e.len - s0)); if (b - a < 12) return false; who ??= { ...anyone(Math.floor(this.rnd() * 2 ** 31), this.F.hour, Math.floor(this.F.g.clock / 24) % 7 > 4), day: Math.floor(this.F.g.clock / 24) };
    const p: Ped = { id: this.uid++, m: MODELS.person, look: look(who, this.F.cold), who, c: trip?.c.id, act: trip?.act, to: trip?.to, way: this.rnd(), ph: 0, amp: 0, pose: 0, take: 0, path: path.map(q => [...q] as [number, boolean]), k: 0, side, S: [], s: 0, lat: 0, q: .2 + this.rnd() * .75, pace: (1.12 + this.rnd() * .45) * (who.age > 70 ? .74 : who.age > 62 ? .88 : 1), v: 0, goal: s1, age: 0, wait: 0, calm: 0, grow: inside ? 0 : 1, X: 0, Y: 0, Z: 0, dx: 0, dz: 1, px: 0 };
    const [x, lim] = pavement(N.type(e), side), u = this.calmSpot(e, f, x, u0, a + 5, b - 6); if (inside && N.type(e).cat !== 'gyalogos') { const w = this.at({ len: 1, lim, lift: 0, e: id, f, u, x }, 0); p.S.push(this.door(w, e, x, side, true)); } this.lay(p, u); if (trip ? trip.act === 'kutya' : p.way > .965 && who.age > 13 && this.F.wet < .3) p.dog = 1 + Math.floor(p.way * 9973) % 7; if (p.dead || !p.S.length) return false; const w = this.at(p.S[0], 0); [p.X, p.Y, p.Z, p.dx, p.dz] = w; if (this.L.some(q => (q.X - p.X) ** 2 + (q.Z - p.Z) ** 2 < 1.4)) { this.more.delete(p); return false; } this.L.push(p); return true;
  }
  private corners = new Map<number, string>();
  /** Whoever is on a way that is no longer there leaves: also at a junction where only another street has joined, for that one now lies across their corner. */
  netChanged(bad: (e: number) => boolean) {
    const now = new Map<number, string>(), old = this.corners; for (const n of this.net.allNodes()) if (!n.smooth) now.set(n.id, n.e.join()); this.corners = now;
    const H = this.hero; this.L = this.L.filter(p => !p.path.some(([id]) => bad(id)) && !p.S.some(s => s.z && bad(s.z.key >> 1) || s.n !== undefined && old.get(s.n) !== now.get(s.n))); if (H && !this.L.includes(H)) this.hero = null; this.zeb.clear(); this.more.clear(); for (const p of this.L) if (p.S[0]?.z) this.zone(p.S[0].z.key).on.push(p); for (const p of this.L) if (p.on !== undefined) p.on = p.S[0]?.z?.key; }
  private zone(key: number) { let z = this.zeb.get(key); if (!z) this.zeb.set(key, z = { on: [], want: -9, last: -99 }); return z; }
  /** May a person start across? */
  private go(S: Seg, pace: number): boolean {
    const z = S.z!, J = this.net.junctions.get(z.node); if (!J || !J.arms[z.arm]) return true; if (z.rail) return !this.F.trainAt(z.node); const w = this.zone(z.key); w.want = this.F.now;
    if (J.mode === 'lampa') return J.walk(this.F.now, z.arm) > S.len / Math.min(1.12, pace) + .3 && this.F.mayCross(z.key >> 1, z.atB, z.zc); return this.F.mayCross(z.key >> 1, z.atB, z.zc);
  }

  step(dt: number) {
    const wide = [...this.F.wide()], N = this.net, all = this.L, H = this.head, cell = (x: number, z: number) => (Math.imul(x, 73856093) ^ Math.imul(z, 19349663)) & 2047; if (this.link.length < all.length) this.link = new Int32Array(all.length * 2); const K = this.link; H.fill(-1); for (let i = 0; i < all.length; i++) { const c = cell(Math.floor(all[i].X / 1.8), Math.floor(all[i].Z / 1.8)); K[i] = H[c]; H[c] = i; }
    for (const p of all) {
      p.age += dt; const S = p.S[0]; if (!S || (S.e !== undefined && !N.edges[S.e])) { p.dead = true; continue; } const end = p.S.length === 1, stay = !!p.hero && end && S.e !== undefined && !this.more.has(p); p.grow = end && !stay && !this.more.has(p) ? Math.min(1, Math.max(0, (S.len - p.s) / .7)) : Math.min(1, p.grow + dt * 1.6);
      let want = p.pace, ds = 0, dl = 0; const rx = -p.dz, rz = p.dx, nz = p.S[1]?.z, hold = !!nz && !this.open(p, S, nz);
      if (hold) want = Math.min(want, Math.max(0, (S.len - .25 - p.s) * 1.5)); if (stay) want = Math.min(want, Math.max(0, (S.len - .3 - p.s) * 2)); if (p.hero && p.mate) want = Math.min(want, Math.max(0, (Math.hypot(p.mate.X - p.X, p.mate.Z - p.Z) - 1.02) * 1.8)); if (p.halt) want = 0;
      // others: slow down behind, step aside, never overlap
      const gx = Math.floor(p.X / 1.8), gz = Math.floor(p.Z / 1.8); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = H[cell(gx + i, gz + j)]; k >= 0; k = K[k]) { const q = all[k]; if (q === p || q === p.mate) continue; let x = q.X - p.X, z = q.Z - p.Z, d2 = x * x + z * z; if (q.dog) { const u = x + q.dx * DOG.ahead + q.dz * DOG.left, w = z + q.dz * DOG.ahead - q.dx * DOG.left, e = u * u + w * w; if (e < d2) { x = u; z = w; d2 = e; } } if (d2 > 3.2) continue; const a = x * p.dx + z * p.dz, b = x * rx + z * rz, d = Math.sqrt(d2), same = q.dx * p.dx + q.dz * p.dz; if (a > 0 && a < 1.5 && Math.abs(b) < .55) { if (same > .3 && !q.halt && !(q.hero && q.v < .1)) want = Math.min(want, Math.max(q.v * .95, (a - .6) * 1.6)); else { dl += dt * (b > .08 ? -.7 : .7) * (b > .08 && b < .55 ? .6 : 1); if (a < .75) want = Math.min(want, .25 + Math.max(0, Math.abs(b) - .2)); } } if (d < .56) { const o = (.56 - d) * .5, u = p.id < q.id ? 1 : -1, nx = d > .01 ? -x / d : rx * u, n2 = d > .01 ? -z / d : rz * u; ds += (nx * p.dx + n2 * p.dz) * o; dl += (nx * rx + n2 * rz) * o + o * .25; } }
      for (const [v, Z, h, asks] of wide) { if (asks && S.z) continue; const m = Z[Z.length >> 1]; if (Math.abs(p.X - m[0]) > 24 || Math.abs(p.Z - m[1]) > 24) continue; const far = (o: number) => { let m = 1e9; for (const [x, z] of Z) m = Math.min(m, (p.X + p.dx * o - x) ** 2 + (p.Z + p.dz * o - z) ** 2); return Math.sqrt(m); }, d0 = far(0), d1 = far(.35);
        // the vehicle itself is a wall; its way ahead is kept clear by all who are not on it already
        const body = (o: number) => { const x = p.X + p.dx * o - v.X, z = p.Z + p.dz * o - v.Z, a = x * v.dx + z * v.dz; return a < v.m.front + .4 && a > -(v.m.gap.length > 1 ? 4 : v.m.rear) - .4 && Math.abs(x * v.dz - z * v.dx) < v.m.half + .4; };
        if ((d0 > h + .36 && ((d1 < d0 && d1 < h + .55) || (d0 > h + .55 && far(.7) < h + .55))) || (!body(0) && (body(.35) || body(.7)))) { want = 0; ds = Math.min(0, ds); } }
      if (S.z && !S.z.rail && this.F.wall(S.z.key >> 1, p.X, p.Z, p.dx, p.dz)) { want = 0; ds = Math.min(0, ds); }
      p.v += Math.max(-4 * dt, Math.min(2.5 * dt, want - p.v)); if (p.v < 0) p.v = 0; p.calm = p.v < .1 ? p.calm + dt : 0; if (p.calm > 90 && !p.hero && !p.halt) { p.grow -= dt * 2; if (p.grow <= 0) p.dead = true; } p.s = Math.max(0, p.s + p.v * dt + Math.max(-.08, Math.min(.08, ds))); this.step1(p, dt); if (hold || stay) p.s = Math.min(p.s, S.len - .2);
      const lim = S.lim; let goal = Math.min(lim, p.q * Math.min(lim, 1.4)); if (p.hero && p.mate) { const x = p.mate.X - p.X, z = p.mate.Z - p.Z; goal = Math.max(-lim, Math.min(lim, p.lat + x * rx + z * rz)); } else if (p.halt) goal = p.lat; else if (p.dog) goal = Math.max(goal, Math.min(lim, DOG.left + .1 - lim)); const most = Math.max(lim, Math.abs(p.lat) - dt * 1.1); p.lat = Math.max(-most, Math.min(most, p.lat + (goal - p.lat) * Math.min(1, dt * .8) + Math.max(-.1, Math.min(.1, dl))));
      let swap = false; if (p.s >= S.len) { swap = true; if (S.z) { const z = this.zone(S.z.key), i = z.on.indexOf(p); if (i >= 0) z.on.splice(i, 1); if (!z.on.length) z.last = this.F.now; p.on = undefined; } p.s -= S.len; p.S.shift(); if (p.S.length < 2 && this.more.has(p)) { this.more.delete(p); this.lay(p, (p as Ped & { from: number }).from); } if (!p.S.length) { p.dead = true; continue; } const Q = p.S[0]; if (Q.z) { this.zone(Q.z.key).on.push(p); p.on = Q.z.key; } }
      const Q = p.S[0], w = this.at(Q, p.s), h = Math.min(1, dt * 6), X = w[0] - w[4] * p.lat, Z = w[2] + w[3] * p.lat; if (swap) { p.ox = p.X - X; p.oz = p.Z - Z; } if (p.ox || p.oz) { const l = Math.hypot(p.ox!, p.oz!), f = Math.max(0, 1 - dt * (.25 + p.v * .75) / l); p.ox! *= f; p.oz! *= f; } p.X = X + (p.ox ?? 0); p.Z = Z + (p.oz ?? 0); const y = w[1] + Q.lift; p.Y = p.age < .3 ? y : p.Y + (y - p.Y) * Math.min(1, dt * 9); let tx = w[3], tz = w[4]; if (p.mate && p.v < .15) { const x = p.mate.X - p.X, z = p.mate.Z - p.Z, l = Math.hypot(x, z) || 1; tx = x / l; tz = z / l; if (p.dx * tx + p.dz * tz < -.9) { tx += -p.dz * .8; tz += p.dx * .8; } } p.dx += (tx - p.dx) * h; p.dz += (tz - p.dz) * h; const l = Math.hypot(p.dx, p.dz) || 1; p.dx /= l; p.dz /= l; if (Q.z) p.px = Q.z.x0 + (Q.z.x1 - Q.z.x0) * Math.min(1, p.s / Q.len);
    }
    if (this.hero?.dead) this.hero = null; if (this.L.some(p => p.dead)) { for (const p of this.L) if (p.dead && p.on !== undefined) { const z = this.zeb.get(p.on), i = z ? z.on.indexOf(p) : -1; if (i >= 0) z!.on.splice(i, 1); } this.L = this.L.filter(p => !p.dead); }
  }
  /** Feet keep pace with the ground; those who wait may look at their phone, and umbrellas open in the rain. */
  private step1(p: Ped, dt: number) {
    const a = p.v < .08 ? 0 : Math.min(1.08, .42 + p.v * .42), pose = p.say !== undefined && p.v < .2 ? p.say : this.F.wet > .35 && p.way < .8 ? 4 : p.hero ? 0 : p.calm > 1.6 && p.way < .4 ? 1 : p.way > .94 ? 1 : 0; if (a) p.ph = (p.ph + p.v * dt * 6.2832 / (3.72 * Math.sin(.46 * a) * p.look.k)) % 62.832; p.amp += (a - p.amp) * Math.min(1, dt * 6);
    if (p.pose === pose) p.take = Math.min(1, p.take + dt * 2.5); else { p.take -= dt * 3; if (p.take <= 0 || !p.pose) { p.take = 0; p.pose = pose; } }
  }
  /** Whether somebody close to a kerb may walk straight on. Once let go they are not called back. */
  private open(p: Ped, S: Seg, z: NonNullable<Seg['z']>): boolean { if (S.len - p.s > 1.4) return true; void z; if (S.len - p.s > .35 && p.v > .3) return this.go(p.S[1], p.pace); return this.go(p.S[1], p.pace); }

  // ---- the player's character ----------------------------------------------------------------
  /** Puts the character on the pavement: on the way from one place to another, of which only the last `show` metres are walked. `stay` ends it on the pavement, otherwise at the door. */
  send(id: number, look: Look, who: Who, a: { e: number; s: number }, b: { e: number; s: number }, show = 1e9, stay = false): Ped | null {
    const w = this.F.g.footway(a, b, 1e5); if (!w || !w.path.length) return null; let { path, s0 } = w, l = w.len, own = path[0][1] ? this.net.edges[path[0][0]]!.len - s0 : s0; while (path.length > 1 && l - own > show) { l -= own; path = path.slice(1); own = this.net.edges[path[0][0]]!.len; s0 = -1; }
    const [i, f] = path[0], e = this.net.edges[i]!, last = path.length === 1; if (s0 < 0) s0 = f ? 0 : e.len; if (l > show || last) { const far = last ? Math.abs(w.s1 - s0) : 0; if (last && far > show) s0 = w.s1 + (f ? -show : show); else if (!last && l > show) s0 = f ? Math.min(e.len, s0 + l - show) : Math.max(0, s0 - (l - show)); }
    this.drop(); const m = this.max; this.max = 1e4; let ok = false; for (const o of [0, 2, -2, 4, -4, 7, -7]) if ((ok = this.add(path, s0 + o, w.s1, !stay || s0 === w.s0, who))) break; this.max = m; if (!ok) return null; const p = this.L[this.L.length - 1]; Object.assign(p, { c: id, look, hero: true, dog: undefined, pace: 1.7, q: .5 }); return this.hero = p;
  }
  /** The character steps up to somebody who has stopped on a pavement; false while they are not on a good spot for it. */
  meet(id: number, look: Look, who: Who, q: Ped, far = 8): Ped | null {
    const S = q.S[0]; if (!S || S.e === undefined || S.u === undefined || q.grow < 1) return null; const back = q.s > far + .5, room = S.len - q.s; if (!back && room < 4) return null; const e = this.net.edges[S.e]!, d = back ? far : Math.min(far, room - .4), T: Seg = back ? { ...S } : { ...S, f: !S.f, u: e.len - S.u - S.len }, s = back ? q.s - d : S.len - q.s - d;
    this.drop(); const p: Ped = { id: this.uid++, m: MODELS.person, look, who, c: id, way: .5, ph: 0, amp: 0, pose: 0, take: 1, path: [[S.e, T.f!]], k: 0, side: q.side, S: [T], s, lat: back ? q.lat : -q.lat, q: Math.min(1, Math.max(0, Math.abs(q.lat) / Math.max(.1, Math.min(S.lim, 1.4)))), pace: 1.7, v: 0, goal: 0, age: 0, wait: 0, calm: 0, grow: .1, hero: true, mate: q, X: 0, Y: 0, Z: 0, dx: 0, dz: 1, px: 0 };
    const w = this.at(T, s); p.X = w[0] - w[4] * p.lat; p.Y = w[1] + T.lift; p.Z = w[2] + w[3] * p.lat; p.dx = w[3]; p.dz = w[4]; this.L.push(p); q.halt = true; q.mate = p; return this.hero = p;
  }
  /** Where somebody is along the road they walk on. */
  where(p: Ped): { e: number; s: number } { const [i] = p.path[Math.min(p.k, p.path.length - 1)], e = this.net.edges[i]; return { e: i, s: e ? this.net.nearest(e, p.X, p.Z).s : 0 }; }
  /** The character runs a few streets. */
  jog(id: number, look: Look, who: Who, b: { e: number; s: number }): Ped | null { this.drop(); const path = this.wander(b.e, this.rnd() < .5, 6), l = this.net.edges[path[path.length - 1]?.[0]]; if (!l) return null; const m = this.max; this.max = 1e4; const ok = this.add(path, b.s, l.len / 2, false, who); this.max = m; if (!ok) return null; const p = this.L[this.L.length - 1]; Object.assign(p, { c: id, look, hero: true, dog: undefined, pace: 2.9, q: .5 }); return this.hero = p; }
  /** Takes the character off the street. */
  drop() { const p = this.hero; if (!p) return; this.hero = null; const i = this.L.indexOf(p); if (i >= 0) this.L.splice(i, 1); this.more.delete(p); if (p.on !== undefined) { const z = this.zeb.get(p.on), j = z ? z.on.indexOf(p) : -1; if (j >= 0) z!.on.splice(j, 1); } }

  /** Named residents near the camera who are due to be out of doors. Each errand is walked once; of a long way only the end is seen. */
  private gone = new Map<number, number>(); private tc = -9;
  residents(fx: number, fz: number, cam: number) {
    const g = this.F.g, now = this.F.now; if (cam > 320 || (now > this.tc && now - this.tc < 1.3)) return; this.tc = now; const day = Math.floor(g.clock / 24); let n = 0;
    for (const t of g.folk.out(fx, fz, 260)) { const key = day * 100 + t.t; if (this.gone.get(t.c.id) === key || this.L.some(p => p.c === t.c.id)) continue; const A = g.blds[t.from]!, B = g.blds[t.to]!; let path: [number, boolean][], s0 = A.s, s1 = B.s; if (t.from === t.to) { path = this.wander(A.e, (t.c.id + day) % 2 === 0, 5); s1 = this.net.edges[path[path.length - 1]?.[0]]?.len ?? 0; s1 *= .5; } else { const w = g.footway(A, B); if (!w) { this.gone.set(t.c.id, key); continue; } path = w.path; s0 = w.s0; s1 = w.s1; let l = w.len; while (path.length > 2 && l > 190) { const e = this.net.edges[path[1][0]]!; l -= e.len; path = path.slice(1); s0 = e.len / 2; } } this.gone.set(t.c.id, key); if (path.length) this.add(path, s0, s1, now > 9, g.folk.who(t.c, t.act), t); if (++n > 5) break; }
  }
  /** A walk of a few streets, turning anywhere. */
  private wander(id: number, f: boolean, n: number): [number, boolean][] { const N = this.net, path: [number, boolean][] = [[id, f]]; if (!N.edges[id]) return []; for (let k = 1; k < n; k++) { const [id, f] = path[path.length - 1], c = N.edges[id]!, node = N.nodes[f ? c.b : c.a], next = node?.e.filter(i => i !== id && N.edges[i] && N.type(N.edges[i]!).walk) ?? []; if (!next.length) break; const i = next[Math.floor(this.rnd() * next.length)]; path.push([i, N.edges[i]!.a === node!.id]); } return path; }

  /** People out for a walk near the camera, besides those with an errand. */
  private round: Edge[] = []; private t = 0;
  stroll(fx: number, fz: number, cam: number) {
    if (cam > 260) return; const N = this.net, now = this.F.now; if (now > this.t) { this.t = now + 2; this.round = [...N.all()].filter(e => { const T = N.type(e); return T.walk && T.speed <= 60 && !T.rail && e.len - e.cutA - e.cutB > 14 && Math.hypot(e.cx - fx, e.cz - fz) < 190; }); }
    if (!this.round.length) return; const len = this.round.reduce((s, e) => s + e.len, 0), want = Math.min(this.max * .75, len / 15 * Math.min(1, this.F.g.pop / 500) * Math.min(1, .12 + this.F.rush())); if (this.L.length >= want) return;
    for (let q = 0; q < 3; q++) { const e = this.round[Math.floor(this.rnd() * this.round.length)]; if (!N.edges[e.id]) continue; const path = this.wander(e.id, this.rnd() < .5, 5), l = N.edges[path[path.length - 1][0]]!; this.add(path, e.len * (.1 + this.rnd() * .8), l.len * (path[path.length - 1][1] ? .8 : .2), now > 9); }
  }
}
