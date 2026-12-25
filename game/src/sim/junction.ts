// Junctions: who may turn where from which lane, who goes first, what the lights show, and which ways across get into each other's path.
import { ROAD, type RoadType } from '../data/roads';
import { right, type Edge, type Net, type Node } from './net';

export type Rule = 'auto' | 'jobb' | 'fout' | 'stop' | 'lampa';
/** What the player has set for a junction; missing parts are worked out. */
export interface Control {
  rule?: Rule; /** Main road: ids of two or more arms. */ main?: number[]; /** Seconds of green for the main and the side direction. */ green?: [number, number]; /** Own phase for left turns. */ left?: boolean; /** Own phase in which only people cross. */ walk?: boolean;
  /** No left turns at all. */ noleft?: boolean; /** For an incoming road: the roads each lane leads to, lanes from left to right. */ lanes?: Record<number, number[][]>;
}
/** The same settings with other edge ids; arms that are gone drop out. */
export function remap(c: Control, f: (e: number) => number | undefined): Control {
  const L = (l: number[]) => l.map(f).filter((e): e is number => e !== undefined), o: Control = { ...c }; if (c.main) o.main = L(c.main); if (c.lanes) o.lanes = Object.fromEntries(Object.entries(c.lanes).flatMap(([e, l]) => { const k = f(+e); return k === undefined ? [] : [[k, l.map(L)]]; })); return o;
}
export type Kind = 'd' | 'b' | 't' | 'k' | 'c';   // car lane, bus lane, tram, railway, bicycle
export interface Arm {
  e: number; /** The edge starts here, so leaving the junction is driving forward. */ f: boolean; T: RoadType; cut: number; dx: number; dz: number; ang: number; rank: number; grp: 0 | 1;
  rail: boolean; ring: boolean; /** People may cross this arm in front of waiting vehicles. */ cross: boolean; /** Distance of the stop line and of the middle of the crossing from the mouth. */ hold: number; zc: number; stop: boolean;
}
export interface Conn { id: number; a: number; b: number; from: number; to: number; kind: Kind; turn: -1 | 0 | 1; hw: number; len: number; n: number; P: Float32Array; /** Speed in the bend. */ vm: number; hits: Map<number, Hit | null> }
/** Stretches of two ways across that are too close for two vehicles at once: [a0, a1] of the first, [b0, b1] of the second. */
export interface Hit { a0: number; a1: number; b0: number; b1: number }
interface Phase { g: number; m: 'all' | 'left' | 'main' | 'walk'; at: number; t: number }
export type Mode = 'nyilt' | 'jobb' | 'fout' | 'stop' | 'lampa' | 'kor';

export const AMBER = 2.5, CLEAR = 1.5, WALKS = 1.3;
/** Lane identity: an edge, a strip of its cross-section and the direction; bicycles in a shared lane ride on a track of their own at its edge. */
export const laneKey = (e: number, strip: number, f: boolean, sub = 0) => e * 256 + strip * 4 + (f ? 2 : 0) + sub;
export const isRing = (T: RoadType) => T.id.startsWith('kor_');
/** Strips of the given kinds in one direction, from left to right as the driver sees them. */
export function lanesOf(T: RoadType, f: boolean, kinds: string): number[] { const d = f ? 1 : -1, o: number[] = []; T.strips.forEach((s, i) => { if (kinds.includes(s.k) && (s.dir === d || s.dir === 0)) o.push(i); }); return f ? o : o.reverse(); }
export const STRIP: Record<Kind, string> = { d: 'd', b: 'b', t: 'rq', k: 'k', c: 'c' };
const HW: Record<Kind, number> = { d: 1.12, b: 1.6, t: 1.35, k: 1.7, c: .38 };
const wrap = (a: number) => { while (a <= -Math.PI) a += 2 * Math.PI; while (a > Math.PI) a -= 2 * Math.PI; return a; };

/** Class of a road for the question of who has priority. */
const cls = (T: RoadType) => T.id === 'lehajto' ? 1.5 : T.cat === 'palya' ? 5 : T.cat === 'fout' || T.cat === 'kotott' ? 4 : T.cat === 'gyujto' ? 3 : T.cat === 'gyalogos' ? 0 : T.surface === 'fold' || T.surface === 'murva' ? 1 : 2;
/** Do lights stand here without anyone having asked for them? */
export function autoLit(net: Net, n: Node): boolean {
  if (n.e.length < 3 || n.ext) return false; let lanes = 0, big = 0; for (const id of n.e) { const t = net.type(net.edges[id]!); if (t.cat === 'palya' || t.rail || isRing(t)) return false; lanes += t.fwd + t.back; if (t.cat === 'fout' || t.cat === 'kotott' || t.cat === 'gyujto') big++; } return big >= 2 && lanes >= 8;
}
export const lit = (net: Net, n: Node): boolean => n.e.length > 2 && !n.ext && (n.ctl?.rule === 'lampa' || ((n.ctl?.rule ?? 'auto') === 'auto' && autoLit(net, n)));

export class Junction {
  arms: Arm[]; mode: Mode; smooth: boolean; phases: Phase[] = []; cycle = 1; rail: boolean; private conns = new Map<string, Conn>(); private rules: (number[][] | undefined)[] = []; ctl: Control;
  /** Tells the lanes that lead in, for whoever has to give way: [arm, lane key]. */
  ins: [number, number][] = [];
  constructor(private net: Net, public n: Node) {
    const c = this.ctl = n.ctl ?? {}; this.smooth = n.smooth;
    this.arms = n.e.map((id): Arm => { const e = net.edges[id]!, T = net.type(e), f = e.a === n.id, [dx, dz] = net.out(e, n.id), cross = n.e.length > 2 && !T.rail && !isRing(T) && T.cat !== 'palya', long = e.len - e.cutA - e.cutB > 13; return { e: id, f, T, cut: f ? e.cutA : e.cutB, dx, dz, ang: Math.atan2(dz, dx), rank: 1, grp: 0, rail: T.rail, ring: isRing(T), cross, zc: long ? 1.95 : 1, hold: !cross ? .6 : long ? 4.9 : 2.6, stop: false }; }).sort((p, q) => p.ang - q.ang);
    const A = this.arms, road = A.filter(a => !a.rail); this.rail = A.some(a => a.rail) && road.length > 0; const rule = c.rule ?? 'auto', top = Math.max(...road.map(a => cls(a.T)), 0), tops = road.filter(a => cls(a.T) === top), low = tops.length > 1 && tops.length < road.length, main = (c.main ?? []).filter(e => A.some(a => a.e === e));
    this.mode = road.length < 3 ? 'nyilt' : lit(net, n) ? 'lampa' : rule === 'auto' && A.some(a => a.ring) ? 'kor' : rule === 'fout' || rule === 'stop' ? rule : rule === 'auto' && low ? 'fout' : 'jobb';
    if (this.mode === 'kor') for (const a of road) a.rank = a.ring ? 2 : 0; else if (this.mode === 'fout' || this.mode === 'stop') { const M = main.length > 1 ? main : low ? tops.map(a => a.e) : []; if (M.length) for (const a of road) { a.rank = M.includes(a.e) ? 2 : 0; a.stop = this.mode === 'stop' && !a.rank; } else if (this.mode === 'stop') for (const a of road) a.stop = true; else this.mode = 'jobb'; }
    if (this.mode === 'lampa') this.plan(road, main);
    A.forEach((a, i) => { a.T.strips.forEach((s, k) => { if (!'dbrqkc'.includes(s.k)) return; for (const f of [true, false]) if ((s.dir === 0 || s.dir === (f ? 1 : -1)) && f !== a.f) this.ins.push([i, laneKey(a.e, k, f)]); }); const r = lanesOf(a.T, !a.f, 'db').pop() ?? (a.T.strips.some(s => s.k === 'w') ? a.T.strips.findIndex(s => s.k === 'w') : undefined); if (r !== undefined) this.ins.push([i, laneKey(a.e, r, !a.f, 1)]); });
  }
  // ---- lights -------------------------------------------------------------------
  private plan(road: Arm[], main: number[]) {
    const c = this.ctl; let ax = road[0], ay = road[1], best = -2; for (const p of road) for (const q of road) if (p !== q) { const o = -(p.dx * q.dx + p.dz * q.dz) + (cls(p.T) + cls(q.T)) * .12 + (main.includes(p.e) && main.includes(q.e) ? 5 : 0); if (o > best) { best = o; ax = p; ay = q; } }
    for (const a of road) a.grp = a === ax || a === ay || Math.abs(a.dx * ax.dx + a.dz * ax.dz) > .8 ? 0 : 1; if (!road.some(a => a.grp)) { const w = road.reduce((p, q) => cls(q.T) < cls(p.T) ? q : p); w.grp = 1; }
    const wide = (g: number) => Math.max(0, ...road.filter(a => a.grp === g && a.cross).map(a => a.T.road[1] - a.T.road[0])), auto = (g: number) => Math.min(24, Math.max(10, Math.round(wide(1 - g) / WALKS - 1))); let at = 0;
    const add = (g: number, m: Phase['m'], t: number) => { this.phases.push({ g, m, at, t }); at += t + (m === 'walk' ? 0 : AMBER) + CLEAR; }, turns = (g: number) => road.some(a => a.grp === g && road.some(b => b !== a && this.turn(this.arms.indexOf(a), this.arms.indexOf(b)) < 0));
    for (const g of [0, 1]) { if (c.left && turns(g)) { add(g, 'left', 6); add(g, 'main', c.green?.[g] ?? auto(g)); } else add(g, 'all', c.green?.[g] ?? auto(g)); } if (c.walk) add(-1, 'walk', Math.round(Math.max(wide(0), wide(1)) / WALKS + 5)); this.cycle = at;
  }
  private when(t: number) { return (t + this.n.id * 7.3) % this.cycle; }
  /** 0 green, 1 amber, 2 red. */
  light(t: number, arm: number, turn: number): 0 | 1 | 2 {
    const a = this.arms[arm], q = this.when(t); for (const p of this.phases) if (p.g === a.grp && (p.m === 'all' || (p.m === 'left') === (turn < 0))) { const d = q - p.at; if (d >= 0 && d < p.t) return 0; if (d >= p.t && d < p.t + AMBER) return 1; } return 2;
  }
  /** Seconds for which people may still cross an arm; 0 when they must wait. */
  walk(t: number, arm: number): number {
    const a = this.arms[arm], q = this.when(t), P = this.phases, own = P.find(p => p.m === 'walk'); if (own) { const d = q - own.at; return d >= 0 && d < own.t ? own.t - d : 0; }
    const n = P.findIndex((p, i) => q >= p.at && q < (P[i + 1]?.at ?? this.cycle)); if (P[n].g === a.grp) return 0; for (let k = 1; k <= P.length; k++) { const p = P[(n + k) % P.length]; if (p.g === a.grp) return (p.at - q + this.cycle) % this.cycle; } return 0;
  }
  // ---- turns ----------------------------------------------------------------------
  /** Angle between driving in on one arm and out on another: negative to the left, positive to the right. */
  bend(a: number, b: number): number { return wrap(this.arms[b].ang - this.arms[a].ang + Math.PI); }
  turn(a: number, b: number): -1 | 0 | 1 { if (a === b) return -1; const t = this.bend(a, b); return Math.abs(t) < .62 ? 0 : t < 0 ? -1 : 1; }
  arm(e: number) { return this.arms.findIndex(a => a.e === e); }
  /** Arms a car coming in on `a` could leave by if there were no signs, from left to right. */
  exits(a: number): number[] { return this.arms.map((_, i) => i).filter(i => i !== a && lanesOf(this.arms[i].T, this.arms[i].f, 'd').length > 0).sort((p, q) => this.bend(a, p) - this.bend(a, q)); }
  /** For each car lane coming in on `a`, from left to right: edges it leads to. */
  lanes(a: number): number[][] {
    const got = this.rules[a]; if (got) return got; const A = this.arms[a], n = lanesOf(A.T, !A.f, 'd').length, set = this.ctl.lanes?.[A.e], X = this.exits(a).filter(b => !(this.ctl.noleft && this.turn(a, b) < 0)), id = (L: number[]) => L.map(b => this.arms[b].e); let out: number[][];
    if (set && set.length === n) out = set.map(l => l.filter(e => this.arms.some(q => q.e === e))); else {
      const L = X.filter(b => this.turn(a, b) < 0), S = X.filter(b => !this.turn(a, b)), R = X.filter(b => this.turn(a, b) > 0); if (S.length > 1) { const m = S.reduce((p, q) => Math.abs(this.bend(a, q)) < Math.abs(this.bend(a, p)) ? q : p), k = S.indexOf(m); L.push(...S.splice(0, k)); R.unshift(...S.splice(1)); }
      out = Array.from({ length: n }, (_, i) => { if (n === 1) return id(X); if (!S.length) return !L.length || !R.length ? id(X) : i < n / 2 - .5 ? id(L) : i > n / 2 - .5 ? id(R) : id(X); if (!i) return id(n > 2 && L.length ? L : [...L, ...S]); return i === n - 1 ? id([...S, ...R]) : id(S); });
    }
    return this.rules[a] = out;
  }
  /** May a vehicle on strip `s` of arm `a` leave by arm `b`? */
  allows(a: number, s: number, b: number): boolean { const A = this.arms[a], k = A.T.strips[s].k; if (k === 'd') { const i = lanesOf(A.T, !A.f, 'd').indexOf(s); return !!this.lanes(a)[i]?.includes(this.arms[b].e); } return k !== 'b' || this.turn(a, b) >= 0; }
  // ---- ways across -------------------------------------------------------------------
  private mouth(a: Arm, x: number): [number, number, number, number, number] { const e = this.net.edges[a.e]!, p = this.net.at(e, a.f ? e.cutA : e.len - e.cutB), [rx, rz] = right(p.dx, p.dz), k = a.f ? 1 : -1; return [p.x + rx * x, p.y, p.z + rz * x, p.dx * k, p.dz * k]; }
  /** The way from one lane to another; x0 and x1 are their offsets from the road axes. */
  /** How far a vehicle turning back may swing out before it reaches the ones waiting across. */
  private room(a: number): number { const A = this.arms[a], own = (q: Arm) => { const e = this.net.edges[q.e]!; return q.f ? e.cutA : e.cutB; }; let r = 99; for (const B of this.arms) if (B !== A && A.dx * B.dx + A.dz * B.dz < -.6) r = Math.min(r, own(A) + own(B)); return r; }
  conn(a: number, from: number, x0: number, b: number, to: number, x1: number, kind: Kind): Conn {
    const key = `${from}>${to}${kind}`, got = this.conns.get(key); if (got) return got; const p = this.mouth(this.arms[a], x0), q = this.mouth(this.arms[b], x1), d = Math.hypot(q[0] - p[0], q[2] - p[2]), c = curve(p[0], p[1], p[2], -p[3], -p[4], q[0], q[1], q[2], q[3], q[4], d < .3 ? 1 : Math.max(a === b ? 14 : 4, Math.ceil(d / 1.1)), a === b ? Math.min(Math.max(1.2, (this.n.e.length > 1 ? 9 : 4) / d), Math.max(kind === 'c' ? .5 : .67, (this.room(a) - HW[kind] - .3) / .75 / d)) : kind === 't' || kind === 'k' ? .45 : .39), bend = a === b ? 3 : Math.abs(this.bend(a, b));
    const w: Conn = { id: ++serial, a, b, from, to, kind, turn: this.turn(a, b), hw: HW[kind] + (bend < .3 || kind === 'c' ? 0 : a === b ? kind === 'b' ? 1.1 : .55 : kind === 'b' ? .6 : .12), ...c, vm: bend < .15 ? 60 : Math.max(kind === 't' ? 4 : 3.4, Math.sqrt((kind === 'k' ? 1.1 : 2.1) * c.len / bend)), hits: new Map() }; this.conns.set(key, w); return w;
  }
  private merges = new Map<string, Float32Array>();
  /** Where two ways across get closer than two vehicles can be. */
  hit(p: Conn, q: Conn): Hit | null {
    if (p === q) return { a0: 0, a1: p.len, b0: 0, b1: p.len }; const got = p.hits.get(q.id); if (got !== undefined) return got; const lim = (p.a === q.a && p.b === q.b && p.a !== p.b && (p.kind === 'c') !== (q.kind === 'c') && p.kind !== 'b' && q.kind !== 'b' ? 1.02 : p.hw + q.hw + .42) ** 2, A = p.P, B = q.P; let a0 = 1e9, a1 = -1, b0 = 1e9, b1 = -1;
    for (let i = 0; i <= p.n; i++) for (let j = 0; j <= q.n; j++) { const dx = A[i * 6] - B[j * 6], dz = A[i * 6 + 2] - B[j * 6 + 2]; if (dx * dx + dz * dz > lim) continue; const s = A[i * 6 + 5], t = B[j * 6 + 5]; if (s < a0) a0 = s; if (s > a1) a1 = s; if (t < b0) b0 = t; if (t > b1) b1 = t; }
    const r = a1 < 0 ? null : { a0: a0 - .6, a1: a1 + 1, b0: b0 - .6, b1: b1 + 1 }; p.hits.set(q.id, r); q.hits.set(p.id, r && { a0: r.b0, a1: r.b1, b0: r.a0, b1: r.a1 }); return r;
  }
  /** Two ways into the same lane: how far the front may go on `p` while the tail of the one ahead on `q` is still `r` from its start. They may touch long before they are one. */
  merge(p: Conn, q: Conn, r: number): number {
    const key = `${p.id}<${q.id}`; let L = this.merges.get(key);
    if (!L) { L = new Float32Array(q.n + 1); const lim = (p.hw + q.hw + .42) ** 2, A = p.P, B = q.P; let m = 1e9; for (let j = q.n; j >= 0; j--) { for (let i = 0; i <= p.n && A[i * 6 + 5] < m; i++) if ((A[i * 6] - B[j * 6]) ** 2 + (A[i * 6 + 2] - B[j * 6 + 2]) ** 2 <= lim) { m = A[i * 6 + 5]; break; } L[j] = m; } this.merges.set(key, L); }
    let j = 0; while (j < q.n && q.P[(j + 1) * 6 + 5] <= r) j++; return Math.min(p.len - (q.len - r) - 1.4, r >= q.len ? 1e9 : L[j] - .3);
  }
  /** Has the driver on `p` to give way to the one on `q`? Both are still outside the junction. */
  yields(p: Conn, q: Conn): boolean {
    const A = this.arms[p.a], B = this.arms[q.a]; if (p.kind === 'k') return false; if (q.kind === 'k') return true;
    if (p.a === q.a) return p.turn > 0 && q.kind === 'c' && p.kind !== 'c' && q.turn <= 0;
    if (this.mode !== 'lampa') { if (A.rank !== B.rank) return A.rank < B.rank; if (p.kind !== q.kind && (p.kind === 't' || q.kind === 't')) return q.kind === 't'; }
    const facing = -(A.dx * B.dx + A.dz * B.dz) > .7; if (facing || this.mode === 'lampa') return p.turn < 0 && q.turn >= 0;
    return -(B.dx * -A.dz + B.dz * A.dx) > .3;   // the other comes from the right
  }
  /** Seconds lost here on average when coming in on an edge; routes and the traffic model use it. */
  delay(e: number): number {
    const a = this.arms[this.arm(e)]; if (!a || this.smooth || this.mode === 'nyilt') return 2; if (this.mode === 'lampa') { const g = this.phases.filter(p => p.g === a.grp).reduce((s, p) => s + p.t, 0); return 1 + .5 * (this.cycle - g) ** 2 / this.cycle; }
    return this.mode === 'kor' ? a.ring ? 1 : 4 : a.stop ? 7 : a.rank === 2 ? 2 : a.rank ? 4.5 : 5.5;
  }
  /** Share of an even split of green time that an arm gets: 1 is the usual, 2 would be green all the time. */
  share(e: number): number { if (this.mode !== 'lampa') return 1; const a = this.arms[this.arm(e)], g = this.phases.filter(p => p.g === a?.grp).reduce((s, p) => s + p.t, 0), all = this.phases.reduce((s, p) => s + p.t, 0); return all ? Math.min(1.6, Math.max(.5, 2 * g / all)) : 1; }
}
let serial = 0;
/** Smooth curve between two poses, sampled as x, y, z, heading x, heading z, distance. */
export function curve(x0: number, y0: number, z0: number, hx: number, hz: number, x1: number, y1: number, z1: number, gx: number, gz: number, n: number, k = .39): { P: Float32Array; n: number; len: number } {
  const d = Math.hypot(x1 - x0, z1 - z0) * k, ax = x0 + hx * d, az = z0 + hz * d, bx = x1 - gx * d, bz = z1 - gz * d, P = new Float32Array((n + 1) * 6); let L = 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t, x = u * u * u * x0 + 3 * u * u * t * ax + 3 * u * t * t * bx + t * t * t * x1, z = u * u * u * z0 + 3 * u * u * t * az + 3 * u * t * t * bz + t * t * t * z1; let vx = u * u * (ax - x0) + 2 * u * t * (bx - ax) + t * t * (x1 - bx), vz = u * u * (az - z0) + 2 * u * t * (bz - az) + t * t * (z1 - bz), l = Math.hypot(vx, vz); if (l < 1e-5) { vx = hx; vz = hz; l = 1; }
    if (i) L += Math.hypot(x - P[i * 6 - 6], z - P[i * 6 - 4]); P.set([x, y0 + (y1 - y0) * t, z, vx / l, vz / l, L], i * 6);
  }
  return { P, n, len: L };
}
/** Point of a sampled curve at a distance from its start. */
export function onCurve(c: { P: Float32Array; n: number }, s: number): [number, number, number, number, number] { const P = c.P; let i = 0; while (i < c.n - 1 && P[(i + 1) * 6 + 5] < s) i++; const a = i * 6, b = a + 6, d = P[b + 5] - P[a + 5], t = d > 1e-6 ? Math.min(1, Math.max(0, (s - P[a + 5]) / d)) : 0, l = (k: number) => P[a + k] + (P[b + k] - P[a + k]) * t, x = l(3), z = l(4), h = Math.hypot(x, z) || 1; return [l(0), l(1), l(2), x / h, z / h]; }

/** All junctions of a network, built when first asked for. */
export class Junctions {
  private J = new Map<number, Junction>(); private v = -1;
  constructor(private net: Net) {}
  get(id: number): Junction | null { if (this.v !== this.net.version) { this.J.clear(); this.v = this.net.version; } let j = this.J.get(id); if (!j) { const n = this.net.nodes[id]; if (!n) return null; this.J.set(id, j = new Junction(this.net, n)); } return j; }
}
/** May cars turn from one edge into another at a node? */
export function mayTurn(net: Net, n: Node, from: number, to: number): boolean { const c = n.ctl; if (!c || (!c.lanes && !c.noleft)) return true; const j = net.junctions.get(n.id)!, a = j.arm(from), b = j.arm(to); if (a < 0 || b < 0 || a === b) return a !== b; const A = j.arms[a]; if (A.rail || !lanesOf(A.T, !A.f, 'd').length) return true; return j.lanes(a).some(l => l.includes(to)); }
export type { Edge };
export { ROAD };
