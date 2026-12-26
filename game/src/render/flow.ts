// Everything that drives: each vehicle holds the stretches of lane and of junction its body covers, and moves on only where nobody else is.
import type { Game, Trip } from '../sim/game';
import type { Look } from './looks';
import { curve, laneKey, lanesOf, mayTurn, onCurve, type Arm, type Conn, type Junction, type Kind } from '../sim/junction';
import { WATER_Y } from '../sim/map';
import { right, type Edge } from '../sim/net';
import type { Line } from '../sim/transit';
import { along } from '../sim/water';
import type { RoadType } from '../data/roads';
import { deep } from './metro';
import { People } from './people';
import { carOf, lorryOf, MODELS, type Model } from './vehicles';

export interface Lane { strip: number; sub: number; x: number; w: number; rank: number }
interface Curve { P: Float32Array; n: number; len: number }
/** A stretch of the way of one vehicle. A point of the vehicle at odometer reading q is at q - z along the track, which is in use from a to b. */
export interface Track {
  v: Veh; z: number; a: number; b: number; /** Once the rear has passed this, the track is free again. */ out: number; key: number; e: number; f: boolean; l?: Lane; k: number;
  c?: Curve; conn?: Conn; node: number; J?: Junction; seq: number; /** Listed among the vehicles of the lane. */ in: boolean; /** Stands across the lane here, whatever the odometer says. */ fix?: [number, number]; /** The way joins the lane only here. */ from?: number;
}
interface Plan { J: Junction; conn: Conn | null; l: Lane; a: number; b: number }
/** `zone` are points along the whole manoeuvre: people keep out of it while it lasts. */
export interface Bay { /** Kerbside space that has to be empty for driving out. */ next?: string; held?: string; kind: 'udvar' | 'hely'; c: Curve; u: number; u0: number; u1: number; X: number; Z: number; slot?: string; zone: [number, number][] }
const zone = (c: Curve, back: number, on: number): [number, number][] => { const o: [number, number][] = []; for (let s = -back; s <= c.len + on; s += .9) { const p = onCurve(c, s), d = s < 0 ? s : s > c.len ? s - c.len : 0; o.push([p[0] + p[3] * d, p[2] + p[4] * d]); } return o; };
export interface Veh {
  /** The rider of a bicycle and the turn of the pedals. */ look?: Look; ph?: number; gait?: { ph: number; amp: number; pose: number; take: number };  /** Why it waits at a junction. */ why?: 'lámpa' | 'stop' | 'tele' | 'más' | 'elsőbbség' | 'gyalogos'; id: number; m: Model; col: number; kind: string; path: [number, boolean][]; o: number; v: number; T: Track[]; G: Track[]; next?: Plan; goal: number; age: number; wait: number; hold: number; halt: boolean; full: boolean; lat: number; grow: number; dead?: boolean; out?: boolean; fade?: boolean;
  lc?: { x0: number; o0: number; o1: number }; bay?: Bay; /** Places on the pavement a long vehicle reaches while it turns, and until when people have to keep out of them. */ sweep?: { Z: [number, number][]; till: number }; pull?: 'ki' | 'be' | 'all'; since: number; calm: number; line?: number; leg: number; bus?: boolean; /** What it is waiting for: another vehicle, or 0 for people and rules. */ by: number; flip?: boolean; u: number; end: number;
  X: number; Y: number; Z: number; dx: number; dz: number; pitch: number;
}
type Pose = [number, number, number, number, number];

export class Flow {
  veh: Veh[] = []; people: People; now = 0; /** How cold (0..1) and how wet it is: people dress for it. */ cold = 0; wet = 0; hour = 12; lanes = new Map<number, Track[]>(); box = new Map<number, Track[]>(); yards: Veh[] = []; max = 420; g!: Game; private uid = 1; private seq = 1; private L = new Map<string, Lane[]>(); private sig = new Map<number, string>(); private taken = new Set<string>(); private block = new Map<number, number>(); private rnd: () => number;
  /** Counters for tests and tuning. */
  stats = { lost: 0, done: 0 };
  constructor(rnd: () => number = Math.random) { this.rnd = rnd; this.people = new People(this, rnd); }
  setGame(g: Game) { this.g = g; this.veh = []; this.lanes.clear(); this.box.clear(); this.taken.clear(); this.yards = []; this.people.clear(); this.sig.clear(); this.netChanged(); }

  rnd01() { return this.rnd(); }

  // ---- lanes --------------------------------------------------------------------
  /** Lanes a kind of vehicle may use on a road in one direction, from left to right. */
  lanesFor(kind: string, T: RoadType, f: boolean): Lane[] {
    const K = kind === 'teher' ? 'auto' : kind === 'troli' ? 'busz' : kind, id = `${T.id}|${f ? 1 : 0}|${K}`, got = this.L.get(id); if (got) return got; const d = f ? 1 : -1, mk = (i: number, sub = 0, x = T.strips[i].x): Lane => ({ strip: i, sub, x, w: T.strips[i].w, rank: 0 }); let o: Lane[];
    if (K === 'bringa') { const c = lanesOf(T, f, 'c').pop(), r = lanesOf(T, f, 'db').pop(), W = lanesOf(T, f, 'w'); o = c !== undefined ? [mk(c)] : r !== undefined && T.cat !== 'palya' ? [mk(r, 1, T.strips[r].x + d * (T.strips[r].w / 2 - .3))] : W.length ? [mk(W[0], 1, T.strips[W[0]].x + d * .5)] : []; }
    else o = lanesOf(T, f, K === 'busz' ? 'db' : K === 'villamos' ? 'rq' : K === 'vonat' ? 'k' : 'd').map(i => mk(i)); o.forEach((l, i) => { l.rank = i; }); this.L.set(id, o); return o;
  }
  private type(id: number) { return this.g.net.type(this.g.net.edges[id]!); }
  private kindOf(v: Veh, T: RoadType, l: Lane): Kind { const k = T.strips[l.strip].k; return v.kind === 'bringa' ? 'c' : k === 'b' ? 'b' : k === 'r' || k === 'q' ? 't' : k === 'k' ? 'k' : 'd'; }
  private ends(e: Edge, f: boolean): [number, number] { return f ? [e.cutA, e.len - e.cutB] : [e.cutB, e.len - e.cutA]; }
  private nodeAt(id: number, f: boolean) { const e = this.g.net.edges[id]!; return this.g.net.nodes[f ? e.b : e.a]!; }
  rear(t: Track) { return t.fix ? t.fix[0] : t.v.o - t.z - t.v.m.rear; }
  front(t: Track) { return t.fix ? t.fix[1] : t.v.o - t.z + t.v.m.front; }
  private put(t: Track) { const L = this.lanes.get(t.key); t.in = true; if (!L) { this.lanes.set(t.key, [t]); return; } const r = this.rear(t); let i = L.length; while (i > 0 && this.rear(L[i - 1]) < r) i--; L.splice(i, 0, t); }
  private drop(t: Track) { if (t.conn) { t.v.sweep = undefined; const B = this.box.get(t.node), i = B ? B.indexOf(t) : -1; if (i >= 0) B!.splice(i, 1); if (B && !B.length) this.box.delete(t.node); } else if (t.in) { const L = this.lanes.get(t.key), i = L ? L.indexOf(t) : -1; if (i >= 0) L!.splice(i, 1); if (L && !L.length) this.lanes.delete(t.key); t.in = false; } }
  /** Gives the space at the kerb back, and the one in front that was kept clear. */
  /** Gives the parking space back, once: by the second time somebody else may have it. */
  private unbay(v: Veh) { const b = v.bay; if (!b) return; if (b.slot) this.taken.delete(b.slot); if (b.held) this.taken.delete(b.held); b.slot = b.held = undefined; }
  private strip(v: Veh) { for (const t of v.T) this.drop(t); for (const t of v.G) this.drop(t); v.T = []; v.G = []; if (v.pull !== 'all') this.unbay(v); }
  private leader(t: Track): Track | null { const L = this.lanes.get(t.key); if (!L) return null; if (!t.in) return L[L.length - 1]; const i = L.indexOf(t); return i > 0 ? L[i - 1] : null; }
  /** Nobody in a lane between lo and hi, or about to get there. */
  private free(key: number, lo: number, hi: number, tau: number, me?: Veh): boolean { for (const w of this.lanes.get(key) ?? []) { if (w.v === me) continue; const F = this.front(w); if (this.rear(w) < hi && (F > lo || F + w.v.v * tau > lo)) return false; } return true; }
  private track(v: Veh, k: number, l: Lane, z: number): Track { const [id, f] = v.path[k], e = this.g.net.edges[id]!, [a, b] = this.ends(e, f); return { v, z, a, b, out: b, key: laneKey(id, l.strip, f, l.sub), e: id, f, l, k, node: -1, seq: 0, in: false }; }

  /** Lane to take on the k-th road of the way, so that the next turn is allowed from it. */
  private pick(v: Veh, k: number, turn = 0, rank = -1, of = 1): Lane | null {
    const N = this.g.net, L = this.lanesFor(v.kind, this.type(v.path[k][0]), v.path[k][1]); if (L.length < 2) return L[0] ?? null; let j = k; const P = v.path; while (j < P.length - 1 && this.nodeAt(...P[j]).smooth) j++;
    let ok = L; if (j < P.length - 1) { const J = N.junctions.get(this.nodeAt(...P[j]).id)!, a = J.arm(P[j][0]), b = J.arm(P[j + 1][0]), M = this.lanesFor(v.kind, this.type(P[j][0]), P[j][1]); ok = a === b ? [L[0]] : L.filter(l => M[l.rank] && J.allows(a, M[l.rank].strip, b)); if (!ok.length) ok = L; } else ok = [L[L.length - 1]];
    if (v.bus && k === P.length - 1) return L[L.length - 1]; const ideal = turn > 0 ? L.length - 1 : turn < 0 ? 0 : rank < 0 ? (v.id * .618 % 1) * (L.length - 1) : rank * (L.length - 1) / Math.max(1, of - 1), e = P[k][0], T = this.type(e); let best = ok[0], bs = 1e9;
    for (const l of ok) { const s = Math.abs(l.rank - ideal) + .22 * (this.lanes.get(laneKey(e, l.strip, P[k][1]))?.length ?? 0) - (v.bus && T.strips[l.strip].k === 'b' ? 3 : 0); if (s < bs) { bs = s; best = l; } } return best;
  }
  /** How the vehicle goes on after its last track. */
  private plan(v: Veh, t: Track): Plan | null {
    if (v.next) return v.next; const N = this.g.net, k = t.k + 1; if (!t.l || k >= v.path.length || !N.edges[v.path[k][0]]) return null; const n = this.nodeAt(t.e, t.f), J = N.junctions.get(n.id)!, a = J.arm(t.e), b = J.arm(v.path[k][0]); if (a < 0 || b < 0) return null; const T = this.type(t.e), T2 = this.type(v.path[k][0]);
    if (n.smooth) { const l = this.lanesFor(v.kind, T2, v.path[k][1])[t.l.rank]; return l ? v.next = { J, conn: null, l, a, b } : null; }
    const l = this.pick(v, k, J.turn(a, b), t.l.rank, this.lanesFor(v.kind, T, t.f).length); if (!l) return null; const kind = this.kindOf(v, T, t.l), kb = this.kindOf(v, T2, l); return v.next = { J, conn: J.conn(a, t.key, t.l.x, b, laneKey(v.path[k][0], l.strip, v.path[k][1], l.sub), l.x, v.m.len > 7 && kind !== 't' && kind !== 'k' ? 'b' : kind === 'b' ? kb : kind), l, a, b };
  }

  // ---- going into a junction ------------------------------------------------------
  /** How far the front may go on its way across while an earlier vehicle is still there. */
  private limit(t: Track, w: Track): number {
    const c = t.conn!, d = w.conn!, r = this.rear(w); if (c === d || (c.a === d.a && c.b === d.b && c.a !== c.b && (c.kind === 'c' || d.kind === 'c'))) return r - 1.2; const h = t.J!.hit(c, d); if (!h || r > h.b1) return 1e9; if (c.from === d.from && c.a !== c.b && d.a !== d.b) return Math.max(r - 1.2, h.a0); if (c.to === d.to) return Math.max(t.J!.merge(c, d, r), h.a0 - .3);
    return h.a0 - .3;
  }
  private last(L: Track[] | undefined): Track | null { if (L) for (const w of L) if (!w.fix && w.v.T[w.v.T.length - 1] === w) return w; return null; }
  /** Takes the next stretch if the rules and the others allow it. D is the distance left to the stop line. */
  private admit(v: Veh, t: Track, D: number): boolean {
    const p = this.plan(v, t); if (!p) { this.lose(v); return false; } const N = this.g.net, J = p.J, k = t.k + 1, [e2, f2] = v.path[k], E = N.edges[e2]!, nt = this.track(v, k, p.l, 0), train = v.kind === 'vonat', ahead = this.leader(t), m0 = v.m; v.full = false;
    if (ahead && (ahead.fix || ahead.v.T[ahead.v.T.length - 1] === ahead)) return false;
    if (m0.half > 1.1 && !t.l!.sub && t.l!.w < 3.5 && (this.lanes.get(t.key + 1) ?? []).some(w => !w.fix && w.v !== v && this.rear(w) > this.front(t) - 1 && w.v.T[w.v.T.length - 1] === w)) return false;
    if (train && !this.blockFree(v, e2)) { v.full = true; return false; }
    if (!p.conn) { nt.z = t.z + t.b - nt.a; v.T.push(nt); v.next = undefined; return true; }
    const c = p.conn, A = J.arms[p.a], B = J.arms[p.b], m = v.m, lamp = J.mode === 'lampa' && !train, stop = v.v * v.v / 5.6, spd = Math.max(v.v, 3) * .5 + 2.6;
    if (lamp) { const s = J.light(this.now, p.a, c.turn); if (s === 2 || (s === 1 && D > stop)) { v.why = 'lámpa'; return false; } } else if (A.stop && !v.halt && !train) { v.why = 'stop'; return false; }
    // room behind the others on the other side
    const LL = this.lanes.get(nt.key), w0 = LL?.[LL.length - 1], In = this.box.get(J.n.id) ?? [], cap = nt.b - nt.a - (J.n.id === (f2 ? E.b : E.a) ? 0 : 1); let pend = 0; for (const q of In) if (q.conn!.to === c.to && !q.v.T.some(u => u.key === nt.key && u.in)) pend += q.v.m.front + q.v.m.rear + 2;
    const room = (w0 ? this.rear(w0) - nt.a + (w0.v.v > 4 && !w0.fix ? w0.v.v : 0) : pend ? cap : 1e4) - pend, need = m.front + m.rear + 1 + (B.cross ? B.zc + 1.7 : .4); if ((A.ring && B.ring ? false : room < Math.min(need, cap - .5)) || (B.ring && !A.ring && this.crowded(e2))) { v.full = true; v.why = 'tele'; return false; }
    // a lorry that turns round sweeps over every lane of the road it goes back on, and its tail swings out to the right
    if (c.a === c.b && m.len > 5) { if (In.some(w => w.conn!.b === c.b) || J.arms[p.a].T.strips.some((q, s) => (q.x - t.l!.x) * (t.f ? 1 : -1) > .5 && (this.lanes.get(laneKey(t.e, s, t.f)) ?? []).some(w => !w.fix && w.v !== v && w.v.T[w.v.T.length - 1] === w && t.b - this.front(w) < 8.5))) { v.why = 'más'; return false; } for (let s = 0; s < J.arms[p.b].T.strips.length; s++) if (s !== p.l.strip && (this.lanes.get(laneKey(e2, s, f2)) ?? []).some(w => !w.fix && w.v !== v && this.rear(w) - nt.a < 3)) { v.why = 'más'; return false; } } else if (In.some(w => w.conn!.a === w.conn!.b && w.conn!.b === c.b && w.v.m.len > 5)) { v.why = 'más'; return false; }
    // those already crossing
    for (const w of In) { const d = w.conn!, h = J.hit(c, d); if (!h || (d.from === c.from && c.a !== c.b && d.a !== d.b) || d.to === c.to || (d.a === c.a && d.b === c.b && c.a !== c.b)) continue; const r = this.rear(w); if (r > h.b1) continue; if ((h.b1 - r) / Math.max(w.v.v, .4) > (D + A.hold + h.a0) / spd + .4) { v.why = 'más'; return false; } }
    // those who go first
    if (!train) for (const [, key] of J.ins) {
      if (key === t.key) continue; const w = this.last(this.lanes.get(key)); if (!w || w.v === v) continue; const q = this.plan(w.v, w); if (!q?.conn || q.J !== J || !J.yields(c, q.conn)) continue; const h = J.hit(c, q.conn); if (!h) continue; if (lamp && q.conn.kind !== 'k' && J.light(this.now, q.a, q.conn.turn)) continue;
      if (w.v.full && w.v.v < .6) continue; if (w.v.v < .6 && v.hold > 2.5 && (v.hold > w.v.hold + .5 || (v.hold > w.v.hold - .5 && v.id < w.v.id))) continue; if (J.arms[q.a].stop && !w.v.halt) continue;
      const far = w.b - this.front(w) + h.b0, tw = w.v.wait + far / Math.max(w.v.v, q.conn.kind === 'k' ? 8 : 3), tv = (D + A.hold + h.a1 + m.rear) / spd; if (tw < (tv + (q.conn.kind === 'k' ? 4 : 1)) * (q.conn.kind === 'k' ? 1 : 1 - Math.min(.85, v.hold / 45))) { v.why = 'elsőbbség'; v.by = w.v.id; return false; }
    }
    // people on foot
    v.why = 'gyalogos'; if (v.kind !== 'bringa' || D > -.4) { const body = (m.front + m.rear) / spd, arr = (D + A.hold) / spd + body, off = arr + c.len / spd; if (A.cross && this.people.near(this.zkey(t.e, t.f, 1), t.l!.x, m.half, arr + .6)) return false; if (B.cross && this.people.near(this.zkey(e2, f2, 0), p.l.x, m.half, off + .4)) return false; if (!lamp && !train && v.kind !== 'villamos' && v.hold < 9 && stop < D + .5 && ((A.cross && this.people.wants(this.zkey(t.e, t.f, 1))) || (B.cross && this.people.wants(this.zkey(e2, f2, 0))))) return false; }
    const over = this.over(c, J, m); if (over.length) { if (v.hold > 3 || !this.people.coming(over)) v.sweep = { Z: over, till: this.now + .5 }; if (this.people.coming(over) && v.hold < 45) return false; v.sweep = { Z: over, till: 1e9 }; }   // those who stand there may go on, nobody new steps in
    const ct: Track = { v, z: t.z + t.b, a: 0, b: c.len, out: c.len, key: -1, e: -1, f: true, k: t.k, c, conn: c, node: J.n.id, J, seq: this.seq++, in: true }; nt.z = ct.z + c.len - nt.a; v.T.push(ct, nt); if (In.length) In.push(ct); else this.box.set(J.n.id, [ct]); v.next = undefined; v.hold = 0; v.halt = false; v.why = undefined; return true;
  }
  private reach = new Map<string, [number, number][]>(); private bare = new WeakMap<Junction, [number, number, number][]>();
  /** Where the body of a long vehicle comes over the kerb on its way across a junction: the nose swings out, the middle cuts the corner. On the crossings of its own two roads the lane itself is looked after elsewhere, unless it turns back and sweeps right across. */
  private over(c: Conn, J: Junction, m: Model): [number, number][] {
    if (m.len < 7 || c.kind === 'k' || c.kind === 't' || J.arms.length < 2) return []; const id = `${c.id}|${m.id}`, got = this.reach.get(id); if (got) return got; let W = this.bare.get(J); if (!W) this.bare.set(J, W = this.people.kerbs(J));
    const at = (s: number) => { const p = onCurve(c, Math.min(c.len, Math.max(0, s))), o = s < 0 ? s : s > c.len ? s - c.len : 0; return [p[0] + p[3] * o, p[2] + p[4] * o]; }, on = new Set<[number, number, number]>(), G = m.gap.length ? m.gap : [0], Q = c.n * 6, P = c.P, own = (w: [number, number, number]) => c.a !== c.b && (w[2] === c.a ? Math.abs((w[0] - P[0]) * P[4] - (w[1] - P[2]) * P[3]) : w[2] === c.b ? Math.abs((w[0] - P[Q]) * P[Q + 4] - (w[1] - P[Q + 2]) * P[Q + 3]) : 9) < m.half + .6;
    for (let s = -m.front; s < c.len + m.rear; s += .5) G.forEach((g, i) => { const a = at(s - g + 3), b = at(s - g - 3), l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, dx = (a[0] - b[0]) / l, dz = (a[1] - b[1]) / l, X = (a[0] + b[0]) / 2, Z = (a[1] + b[1]) / 2, f = i ? 3.6 : m.front, r = i < G.length - 1 ? 3.6 : m.rear - g; for (const w of W) { if (own(w)) continue; const x = w[0] - X, z = w[1] - Z, u = x * dx + z * dz; if (u < f + .3 && u > -r - .3 && Math.abs(x * dz - z * dx) < m.half + .3) on.add(w); } });
    const Z = [...on].map(([x, z]): [number, number] => [x, z]); this.reach.set(id, Z); return Z;
  }
  /** Vehicles whose way leads over the pavement just now, with the places people keep out of, their half width, and whether they are still waiting for them to be free. */
  *wide(): Generator<[Veh, [number, number][], number, boolean]> { for (const v of this.yards) if (v.T.length && v.bay?.zone.length) yield [v, v.bay.zone, v.m.half, false]; for (const v of this.sweeps) yield [v, v.sweep!.Z, .1, v.sweep!.till < 1e8]; }
  private sweeps: Veh[] = [];
  /** A roundabout takes in only as many as can keep moving round. */
  private crowded(e: number): boolean { const r = this.g.net.ring(e); if (!r) return false; const T = this.type(e), L = this.lanesFor('auto', T, true), S = new Set<number>(); for (const id of r.edges) { for (const l of L) for (const t of this.lanes.get(laneKey(id, l.strip, true)) ?? []) S.add(t.v.id); for (const t of this.box.get(this.g.net.edges[id]!.a) ?? []) S.add(t.v.id); } return S.size >= Math.max(3, Math.floor(r.r * 2 * Math.PI / 11) * L.length); }
  /** Crossing at the beginning (0) or the end (1) of a road as it is driven along. */
  zkey(e: number, f: boolean, end: 0 | 1) { return e * 2 + (end === (f ? 1 : 0) ? 1 : 0); }
  private arm(e: number, f: boolean, end: 0 | 1): Arm | null { const E = this.g.net.edges[e]!, J = this.g.net.junctions.get(end === (f ? 1 : 0) ? E.b : E.a); if (!J || J.smooth) return null; return J.arms[J.arm(e)] ?? null; }

  // ---- driving ----------------------------------------------------------------------
  private drive(v: Veh, dt: number) {
    v.age += dt; v.since += dt; if (v.wait > 0) { v.wait -= dt; v.v = 0; if (!v.out) return; } if (v.out) { if (v.wait <= 0) this.appear(v); return; } if (v.fade) { v.grow -= dt * 1.4; if (v.grow <= 0) { v.grow = 0; v.fade = false; this.strip(v); if (v.line !== undefined) v.out = true; else v.dead = true; } return; }
    if (v.pull === 'all') { if (v.wait <= 0) this.leave(v); return; } if (v.pull === 'ki' && !v.T.length) { v.grow = Math.min(1, v.grow + dt * 1.5); this.pullOut(v); return; } if (v.flip) { this.turnBack(v); return; }
    const m = v.m, P = v.path, rail = v.kind === 'vonat', tram = v.kind === 'villamos', bike = v.kind === 'bringa', dec = rail ? 1.3 : tram ? 2 : 2.8; let t = v.T[v.T.length - 1]; if (!t) { v.dead = true; return; } if (v.grow < 1) v.grow = Math.min(1, v.grow + dt * 1.5);
    // look ahead for the next stretch
    let swing = 1e9; for (let g = 0; g < 9 && t.l && t.k < P.length - 1 && v.pull !== 'be'; g++) { const n = this.nodeAt(t.e, t.f), A = n.smooth ? null : this.arm(t.e, t.f, 1), D = t.b - (A?.hold ?? 0) - this.front(t); if (D < 1.2 && v.v < .25) v.halt = true; if (D > v.v * v.v / (2 * dec) + (rail ? v.v * 6 + 30 : 4)) break; if (!this.admit(v, t, Math.max(0, D))) { if (v.dead || v.fade) return; if (v.v < .5) v.hold += dt; if (this.box.get(n.id)?.some(w => w.v !== v && w.conn!.a === w.conn!.b && w.v.m.len > 5 && w.v.T.some(q => q.e === t.e))) swing = Math.max(0, D - 7); break; } t = v.T[v.T.length - 1]; }
    const nice = .84 + (v.id % 9) * .025; const near = (d: number, id: number) => { if (d < gap) { gap = d; v.by = id; } }; let want = rail ? 24 : tram ? 13.5 : bike ? 4.6 : v.bus ? 14 : 40, gap = swing; const cap = (vm: number, d: number) => { want = Math.min(want, d > 0 ? Math.sqrt(vm * vm + 2 * dec * .8 * d) : vm); };
    for (let i = v.T.length - 1; i >= 0; i--) {
      const q = v.T[i], F = v.o + m.front - q.z; if (F >= q.b && i < v.T.length - 1) { if (q.conn && v.o - m.rear - q.z < q.b) cap(q.conn.vm, 0); else if (!q.conn) break; continue; } if (q.conn) { cap(q.conn.vm, -F); for (const w of this.box.get(q.node)!) if (w.seq < q.seq) near(this.limit(q, w) - F, w.v.id); continue; } if (!q.l) continue;
      const S = this.type(q.e), w = this.leader(q); cap(S.speed / 3.6 * nice, q.a - F); if (w) near(this.rear(w) - F - (bike ? .6 : 1.6), w.v.id); if (!bike && !q.l.sub && !rail) { const B = this.lanes.get(q.key + 1); if (B && (m.half > 1.1 && q.l.w < 3.5)) for (const b of B) { const r = this.rear(b); if (b.v !== v && r > F - 1) near(r - F - 1, b.v.id); } }
      if (q.l.sub) for (const b of this.lanes.get(q.key - 1) ?? []) { const r = this.rear(b); if (b.v !== v && b.v.m.half > 1.1 && q.l.w < 3.5 && r > F - 1) near(r - F - .8, b.v.id); }
      for (const s of [0, 1] as const) { if (!s && q.from !== undefined) continue; const A = this.arm(q.e, q.f, s); if (!A?.cross) continue; const y = (s ? q.b - A.zc : q.a + A.zc) - 1.7 - F; if (y > -.4 && y < v.v * v.v / (2 * dec) + 3 && this.people.near(this.zkey(q.e, q.f, s), q.l.x, m.half, Math.max(.9, .7 + (Math.sqrt(v.v * v.v + 4.4 * Math.max(.1, y + Math.min(m.len, 9) + 1.7)) - v.v) / 2.2))) near(Math.max(0, y), 0); }
    }
    for (const q of v.G) if (!q.fix) { const w = this.leader(q); if (w) near(this.rear(w) - (v.o + m.front - q.z) - 1.6, w.v.id); }
    if (t.l && v.pull !== 'be') {
      const F = this.front(t), r = v.o - t.z; if (t.k < P.length - 1) { const A = this.nodeAt(t.e, t.f).smooth ? null : this.arm(t.e, t.f, 1), D = t.b - (A?.hold ?? 0) - F; near(D > -.3 ? Math.max(0, D) : Math.max(0, t.b - .2 - F), 0); } else { const y = this.aim(v, t); if (v.dead) return; near(Math.max(0, y - r), 0); if (y - r < .4 && v.v < 1.6) { this.arrive(v, t); return; } }
      if (!v.lc && v.T.length === 1 && !v.pull && !rail && !tram && !bike) this.shift(v, t, gap);
    } else if (v.pull === 'be' && t.c) gap = Math.min(gap, t.b - (v.o - t.z) + .05);
    if (v.pull) { want = Math.min(want, 3.4); if (v.calm < 9 && this.people.ahead(v)) gap = 0; } want = Math.min(want, Math.sqrt(2 * dec * Math.max(0, gap))); const acc = rail ? .8 : tram ? 1.2 : bike ? 1.2 : v.bus || m.len > 7 ? 1.3 : 2.3;
    v.v += Math.max(-7.5 * dt, Math.min(acc * dt, want - v.v)); if (v.v < 0) v.v = 0; let ds = v.v * dt; if (ds > gap) { ds = Math.max(0, gap); v.v = Math.min(v.v, ds / Math.max(dt, .001)); } v.o += ds; v.calm = v.v < .2 ? v.calm + dt : 0; if (v.calm > 200 && v.line === undefined) { this.lose(v); return; }
    // room for a cyclist beside the car
    let lt = 0; if (t.l && !bike && !rail && !tram && m.half < 1.1) { const q = v.T.find(u => u.l && this.front(u) > u.a && this.rear(u) < u.b) ?? t, B = this.lanes.get(q.key + 1); if (B) { const F = this.front(q), R = this.rear(q); for (const b of B) if (this.rear(b) < F + 16 && this.front(b) > R - 1) lt = -.42; } } v.lat += Math.max(-dt * .7, Math.min(dt * .5, lt - v.lat));
    if (v.lc && v.o > v.lc.o1) { v.lc = undefined; for (const q of v.G) this.drop(q); v.G = []; }
    for (const q of v.T) { if (!q.in && this.front(q) > q.a) this.put(q); if (q.fix && q.l && v.pull === 'ki' && v.o - q.z >= q.fix[1] - m.front) { q.fix = undefined; } }
    while (v.T.length > 1 && v.o - m.rear - v.T[0].z > v.T[0].out) this.drop(v.T.shift()!); if (v.pull === 'ki' && v.T.length === 1) { v.pull = undefined; this.unbay(v); v.bay = undefined; for (const w of v.G) this.drop(w); v.G = []; this.yards = this.yards.filter(q => q !== v); }
    if (v.pull === 'be' && t.c && v.bay?.kind === 'udvar' && !v.fade && this.walled(v, onCurve(t.c, t.c.len))) v.fade = true; else if (v.pull === 'ki' && v.bay?.kind === 'udvar' && !v.fade && this.solid && (this.solid(v.X, v.Z) || 3) !== 3) v.fade = true;   // a house has just been put up where it stood
    if (v.pull === 'be' && t.c && v.o - t.z > t.b - .15) { this.parked(v); return; } this.pose(v);
  }
  private lose(v: Veh) { this.stats.lost++; if (v.line !== undefined) v.dead = true; else v.fade = true; }

  /** Moves over to a neighbouring lane: towards the next turn, or round a vehicle at a stop. */
  private shift(v: Veh, t: Track, gap: number) {
    const L = this.lanesFor(v.kind, this.type(t.e), t.f); if (L.length < 2 || v.since < 2) return; const F = this.front(t), left = t.b - 6 - F; if (F - v.m.front - v.m.rear < t.a + 1 || left < 9) return; const w = this.leader(t), want = this.pick(v, t.k, 0, t.l!.rank, L.length)!; let r = t.l!.rank;
    const good = (l: Lane) => { if (t.k >= v.path.length - 1) return l.rank === L.length - 1; const k = v.next; v.next = undefined; const j = this.pick(v, t.k, 0, l.rank, L.length); v.next = k; return j === l || this.fits(v, t.k, l); };
    if (!good(t.l!)) r += Math.sign(want.rank - r); else if (w && gap < 12 && (w.v.wait > 0 || (v.v > 3 && w.v.v < v.v * .4 && left > 60 && !w.v.full && w.v.T[w.v.T.length - 1] === w && w.b - this.front(w) > 45))) { const c = [r - 1, r + 1].filter(i => L[i] && good(L[i])); if (!c.length) return; r = c[0]; } else return;
    const l = L[r]; if (!l || l === t.l || Math.abs(l.strip - t.l!.strip) !== 1) return; const nt = this.track(v, t.k, l, t.z), R = this.rear(t); for (const q of this.lanes.get(nt.key) ?? []) { const a = this.rear(q), b = this.front(q); if (a < F + 5 + Math.max(0, v.v - q.v.v) * 2 && b > R - 4 - Math.max(0, q.v.v - v.v) * 3) { v.since = 1; return; } }
    v.T = [nt]; v.G.push(t); this.put(nt); v.next = undefined; v.lc = { x0: t.l!.x, o0: v.o, o1: v.o + Math.max(13, v.v * 2.2) }; v.since = 0;
  }
  private fits(v: Veh, k: number, l: Lane): boolean { const P = v.path; let j = k; while (j < P.length - 1 && this.nodeAt(...P[j]).smooth) j++; if (j >= P.length - 1) return true; const J = this.g.net.junctions.get(this.nodeAt(...P[j]).id)!, M = this.lanesFor(v.kind, this.type(P[j][0]), P[j][1]); return !!M[l.rank] && J.allows(J.arm(P[j][0]), M[l.rank].strip, J.arm(P[j + 1][0])); }

  // ---- arriving and setting off --------------------------------------------------------
  /** Where on its last road a vehicle is heading. */
  private aim(v: Veh, t: Track): number {
    if (v.pull === 'ki') return 1e9;
    const e = this.g.net.edges[t.e]!, n = this.nodeAt(t.e, t.f); if (v.line !== undefined) return Math.min(t.b - .4 - (n.ext ? 0 : v.m.front), Math.max(t.a + 1, t.f ? v.goal : e.len - v.goal)); if (v.bay) return v.bay.u; if (n.ext) return t.b - .1;
    const u = t.f ? v.goal : e.len - v.goal; if (!v.bus && this.bays(e)) { const b = this.bay(v, t.e, t.f, t.l!, Math.max(u, v.o - t.z + v.v * v.v / 4 + 3), false); if (b) { v.bay = b; if (b.slot) this.taken.add(b.slot); return b.u; } }
    if (v.path.length < 60) { const k = v.path.length; this.wander(v.path, this.bays(e) ? 1 : 3); if (v.path.length > k) { v.next = undefined; return 1e9; } } return Math.max(v.o - t.z, Math.min(t.b - v.m.front - 6, Math.max(u, t.a + v.m.rear + 4)));
  }
  private bays(e: Edge): boolean { const T = this.g.net.type(e), L = this.g.net.land; if (T.cat === 'palya' || T.cat === 'gyalogos' || T.rail || T.walls || T.speed > 75 || T.id.startsWith('kor_') || e.len - e.cutA - e.cutB < 34) return false; for (const s of [.3, .5, .7]) { const p = this.g.net.at(e, e.len * s); if (Math.abs(p.y - L.y(p.x, p.z)) > 1.2) return false; } return true; }
  /** A free kerbside space or a gateway near u; its curve leads from the lane or, for setting off, into it. */
  private bay(v: Veh, id: number, f: boolean, l: Lane, u: number, off: boolean): Bay | null {
    const N = this.g.net, e = N.edges[id]!, T = N.type(e), [a, b] = this.ends(e, f), lo = a + 8 + v.m.rear, hi = b - 9 - v.m.front, d = f ? 1 : -1, side = T.strips.map((s, i) => ({ s, i })).filter(q => (q.s.x - l.x) * d > 0), ps = side.find(q => q.s.k === 'p'), P = (q: number, x: number) => { const p = N.at(e, f ? q : e.len - q), [rx, rz] = right(p.dx, p.dz); return [p.x + rx * x, p.y, p.z + rz * x, p.dx * d, p.dz * d] as Pose; }; if (hi - lo < 12 || v.m.len > 10) return null;
    if (ps && v.m.len < 5.5) { const A = parking(e, ps.i), open = (i: number) => !A[i] || (!A[i].car && !this.taken.has(`${id}/${ps.i}/${i}`)), S = A.filter(q => open(q.i) && open(q.i + (off === f ? 1 : -1))).map(q => ({ i: q.i, u: f ? q.s : e.len - q.s })).filter(q => off ? q.u > a + 5 && q.u + 9 < hi : q.u - 9 > lo && q.u < b - 7 && q.u - 9 >= u - 4).sort((p, q) => Math.abs(p.u - u) - Math.abs(q.u - u)); const s = S[0]; if (s) { const p = P(s.u, ps.s.x), w = P(off ? s.u + 9 : s.u - 9, l.x), c = off ? curve(...p, ...w, 9, .5) : curve(...w, ...p, 9, .5); return { kind: 'hely', c, u: s.u - 9, u0: s.u - 1, u1: s.u + 9, zone: [], X: p[0], Z: p[2], slot: `${id}/${ps.i}/${s.i}`, next: `${id}/${ps.i}/${s.i + (off === f ? 1 : -1)}` }; } if (!off) return null; }
    if (ps) return null; const R = v.m.len > 7 ? 11 : 7, gate = (q: number) => `${id}/${f ? 'j' : 'b'}/${Math.round((off ? q - R : q + R) / 8)}`, open = (q: number) => q >= lo && q <= hi - 9 && ![-1, 0, 1].some(i => this.taken.has(gate(q + i * 8))), spots = [...new Set([0, 4, -4, 8, -8, 12, -12, 16, -16, 20, -20, 26, -26, 32, -32, 40, -40, 50, -50].map(o => Math.min(hi - 9, Math.max(lo, u + o))))].filter(q => (off || q >= u - .1) && open(q)), edge = (q: number) => P(off ? q - R : q + R, (T.width / 2 + .4) * d), q = spots.find(q => this.paved(edge(q)) && this.yard(edge(q), v)) ?? spots.slice(0, 6).find(q => this.yard(edge(q), v)); if (q === undefined) return null; const x = (T.width / 2 + 1 + v.m.rear) * d, m = P(off ? q - R : q + R, x), w = P(q, l.x), g = right(m[3], m[4]), c = off ? curve(m[0], m[1], m[2], -g[0], -g[1], ...w, 12, .5) : curve(...w, m[0], m[1], m[2], g[0], g[1], 12, .5); if (this.g.net.land.wet(m[0], m[2])) return null; return { kind: 'udvar', c, u: q, u0: q - R - 1, u1: q, zone: off ? zone(c, v.m.rear, 0) : zone(c, 0, v.m.front), X: m[0], Z: m[2], slot: gate(q) };
  }
  /** What stands at a point: a wall, a fence or a house. The view of the city knows. */
  solid: ((x: number, z: number) => number) | null = null;
  /** Whether a vehicle fits behind the pavement, seen from the edge of the road at w. */
  private yard(w: Pose, v: Veh): boolean { if (!this.solid) return true; const [rx, rz] = right(w[3], w[4]), l = v.m.rear + v.m.front + 1; for (const s of [-1, 0, 1]) for (let k = 0; k <= l; k += .45) if ((this.solid(w[0] + rx * k + w[3] * s * (v.m.half + .15), w[2] + rz * k + w[4] * s * (v.m.half + .15)) || 3) !== 3) return false; return true; }
  /** Whether a gateway is paved: cars look out of place on a lawn. */
  private paved(w: Pose): boolean { if (!this.solid) return true; const [rx, rz] = right(w[3], w[4]); let n = 0; for (const k of [1.6, 3, 4.4]) if (this.solid(w[0] + rx * k, w[2] + rz * k) === 3) n++; return n > 1; }
  /** Whether something has been built where the vehicle stands or is about to stand. */
  private walled(v: Veh, [x, , z, dx, dz]: Pose): boolean { if (!this.solid) return false; for (const s of [-1, 0, 1]) for (const k of [-v.m.rear, 0, v.m.front]) if ((this.solid(x + dx * k - dz * s * v.m.half, z + dz * k + dx * s * v.m.half) || 3) !== 3) return true; return false; }
  /** Lanes between this one and the kerb. */
  private crossed(id: number, f: boolean, l: Lane): [number, boolean][] { const T = this.type(id), d = f ? 1 : -1, o: [number, boolean][] = []; T.strips.forEach((s, i) => { if ((s.x - l.x) * d > .1 && 'dbcrq'.includes(s.k)) for (const g of [true, false]) if (s.dir === (g ? 1 : -1)) { o.push([laneKey(id, i, g), g === f]); if (s.k === 'd' || s.k === 'b') o.push([laneKey(id, i, g, 1), g === f]); } }); o.push([laneKey(id, l.strip, f, 1), true]); return o; }
  private guard(v: Veh, id: number, f: boolean, l: Lane, lo: number, hi: number) { const len = this.g.net.edges[id]!.len; for (const [key, same] of this.crossed(id, f, l)) { const g: Track = { v, z: 0, a: 0, b: len, out: len, key, e: id, f, k: 0, node: -1, seq: 0, in: false, fix: same ? [lo, hi] : [len - hi, len - lo] }; this.put(g); v.G.push(g); } }
  private clearOf(v: Veh, id: number, f: boolean, l: Lane, lo: number, hi: number): boolean { const len = this.g.net.edges[id]!.len; for (const [key, same] of this.crossed(id, f, l)) if (!this.free(key, same ? lo : len - hi, same ? hi : len - lo, 3.5, v)) return false; return true; }
  private arrive(v: Veh, t: Track) {
    if (v.line !== undefined) { this.nextLeg(v, t); return; } const B = v.bay; if (!B) { const n = this.nodeAt(t.e, t.f); this.stats.done++; if (n.ext) { this.strip(v); v.dead = true; } else v.fade = true; return; }
    const u = v.o - t.z, lo = u - 1, hi = u + 13; v.v = 0; if (B.kind === 'udvar' && this.walled(v, onCurve(B.c, B.c.len))) { if (B.slot) this.taken.delete(B.slot); v.bay = undefined; v.goal = t.f ? t.b : this.g.net.edges[t.e]!.len - t.b; return; } if (v.T.length > 1 || v.lc || !this.clearOf(v, t.e, t.f, t.l!, lo, hi) || this.people.inside(B.zone, v.m.half)) { v.hold += .07; if (v.hold > 25) { if (B.slot) this.taken.delete(B.slot); v.bay = undefined; v.hold = 0; v.goal = t.f ? t.b : this.g.net.edges[t.e]!.len - t.b; } return; }
    this.guard(v, t.e, t.f, t.l!, lo, hi); t.out = u + 5; v.pull = 'be'; this.yards.push(v); v.T.push({ v, z: v.o, a: 0, b: B.c.len, out: 1e9, key: -1, e: t.e, f: t.f, k: t.k, c: B.c, node: -1, seq: 0, in: true });
  }
  private parked(v: Veh) { this.stats.done++; this.yards = this.yards.filter(q => q !== v); for (const q of [...v.T, ...v.G]) this.drop(q); v.G = []; this.pose(v); v.v = 0; if (v.bay!.kind === 'udvar') { v.pull = undefined; v.fade = true; } else { v.pull = 'all'; v.wait = 25 + this.rnd() * 60; } }
  /** A parked car sets off again or goes for good. While the space ahead of it is taken it stays where it is. */
  private leave(v: Veh) { const t = v.T[v.T.length - 1]; if (this.rnd() < .5 || !this.g.net.edges[t.e] || this.veh.length > this.max) { v.pull = undefined; this.unbay(v); v.fade = true; return; } const e = this.g.net.edges[t.e]!, p: [number, boolean][] = [[t.e, t.f]]; this.wander(p, 8); const slot = v.bay?.slot, was = v.path, n = this.g.net.nearest(e, v.X, v.Z).s; if (slot) this.taken.delete(slot); v.path = p; if (!this.setOff(v, t.f ? n : e.len - n, slot)) { if (slot) this.taken.add(slot); v.path = was; v.wait = 4 + this.rnd() * 5; return; } v.T = []; v.o = 0; v.goal = this.g.net.edges[p[p.length - 1][0]]!.len / 2; }
  /** Puts a vehicle into a parking space or gateway, ready to pull out. */
  private kerb(v: Veh): Lane | undefined { const [id, f] = v.path[0], L = this.lanesFor(v.kind, this.type(id), f); return L[L.length - 1]; }
  private setOff(v: Veh, u: number, slot?: string): boolean { const [id, f] = v.path[0], l = this.kerb(v); if (!l || !this.bays(this.g.net.edges[id]!)) return false; const b = this.bay(v, id, f, l, u, true); if (!b || (slot && b.slot !== slot) || this.people.inside(b.zone, v.m.half) || this.people.bound(b.zone, v.m.half)) return false; v.bay = b; if (b.slot) this.taken.add(b.slot); v.pull = 'ki'; v.age = 0; const p = onCurve(b.c, 0); [v.X, v.Y, v.Z, v.dx, v.dz] = p; this.yards.push(v); return true; }
  private pullOut(v: Veh) {
    const b = v.bay!, [id, f] = v.path[0], l = this.g.net.edges[id] && this.kerb(v); if (!l || v.age > 70 || (b.kind === 'udvar' && this.walled(v, onCurve(b.c, 0)))) { v.fade = true; return; } const lo = b.u0, hi = b.u1 + v.m.front + 1; if (v.age < 1 || (b.next && this.taken.has(b.next)) || !this.free(laneKey(id, l.strip, f), lo - v.m.rear, hi + 2, 3.2, v) || !this.clearOf(v, id, f, l, lo - v.m.rear, hi) || (lo - v.m.rear < this.ends(this.g.net.edges[id]!, f)[0] + 22 && (this.box.get(this.nodeAt(id, !f).id) ?? []).some(q => q.v.T.some(t => t.e === id && !t.in))) || this.people.inside(b.zone, v.m.half)) return;
    const w = onCurve(b.c, b.c.len), e = this.g.net.edges[id]!, s = this.g.net.nearest(e, w[0], w[2]).s, u = f ? s : e.len - s, nt = this.track(v, 0, l, b.c.len - u); v.o = 0; nt.from = u; nt.fix = [lo - v.m.rear, u + v.m.front]; this.put(nt); this.guard(v, id, f, l, lo - v.m.rear, hi); if (b.next) this.taken.add(b.held = b.next); v.T = [{ v, z: 0, a: 0, b: b.c.len, out: b.c.len, key: -1, e: id, f, k: 0, c: b.c, node: -1, seq: 0, in: true }, nt]; v.since = 0;
  }
  /** Goes on along random roads, keeping to the signs. */
  wander(path: [number, boolean][], n: number, kind = 'auto') { const N = this.g.net; for (let k = 0; k < n; k++) { const [id, f] = path[path.length - 1], node = this.nodeAt(id, f); if (node.ext) return; const X = node.e.filter(i => i !== id && N.edges[i] && !N.type(N.edges[i]!).rail).map((i): [number, boolean] => [i, N.edges[i]!.a === node.id]).filter(([i, g]) => this.lanesFor(kind, this.type(i), g).length && mayTurn(N, node, id, i)), Y = X.filter(([i]) => !path.some(o => o[0] === i)), Z = Y.length ? Y : X; if (!Z.length) { if (node.e.length === 1 && this.lanesFor(kind, this.type(id), !f).length) path.push([id, !f]); else return; } else path.push(Z[Math.floor(this.rnd() * Z.length)]); } }

  private fresh(kind: string, m: Model, col: number, path: [number, boolean][], goal: number): Veh { return { id: this.uid++, m, col, kind, path, o: 0, v: 0, T: [], G: [], goal, age: 0, wait: 0, hold: 0, halt: false, full: false, by: 0, lat: 0, grow: 1, since: 0, calm: 0, leg: 0, u: 0, end: 0, X: 0, Y: 0, Z: 0, dx: 0, dz: 1, pitch: 0 }; }
  private valid(path: [number, boolean][], kind: string): boolean { return path.length > 0 && path.every(([id, f]) => this.g.net.edges[id] && this.lanesFor(kind, this.type(id), f).length > 0); }
  private fromOutside([id, f]: [number, boolean], s: number) { const e = this.g.net.edges[id]!; return !!this.g.net.nodes[f ? e.a : e.b]!.ext && (f ? s : e.len - s) < 2; }
  spawn(t: Trip) {
    if (t.mode === 'gyalog') { this.people.add(t.path, t.s0, t.s1, true); return; } if (this.veh.length > this.max || !this.valid(t.path, t.mode)) return; const r = this.rnd(), id = t.mode === 'bringa' ? 'bike' : t.mode === 'teher' ? r < .45 ? 'van' : r < .8 || !this.fromOutside(t.path[0], t.s0) ? 'truck' : lorryOf((r - .8) * 5) : r < .97 ? carOf(r / .97) : 'van';
    const v = this.fresh(t.mode, MODELS[id], Math.floor(this.rnd() * 1000), [...t.path], t.s1), [e0, f0] = t.path[0], e = this.g.net.edges[e0]!, u = f0 ? t.s0 : e.len - t.s0, n0 = this.g.net.nodes[f0 ? e.a : e.b]!; v.grow = 0;
    if (t.mode !== 'bringa' && !(n0.ext && u < 2) && this.setOff(v, u)) { this.veh.push(v); return; } if (this.enter(v, 0, u)) this.veh.push(v);
  }
  /** Puts a vehicle straight into a lane if there is space. */
  private enter(v: Veh, k: number, u: number, l = this.pick(v, k)): boolean { const [id, f] = v.path[k], e = this.g.net.edges[id]; if (!e || !l) return false; const t = this.track(v, k, l, 0), ext = this.g.net.nodes[f ? e.a : e.b]!.ext, q = Math.min(t.b - v.m.front - 5.5, Math.max(u, t.a + (ext ? 0 : v.m.rear + 4))); if (q < t.a + (ext ? 0 : v.m.rear) || q < 0 || !this.free(t.key, q - v.m.rear - 3, q + v.m.front + 3, 1.5, v) || (l.sub && !this.free(t.key - 1, q - 4, q + 4, 1.5, v)) || (!l.sub && !this.free(t.key + 1, q - v.m.rear - 1, q + v.m.front + 1, .5, v))) return false; t.z = v.o - q; v.T = [t]; this.put(t); this.pose(v); return true; }

  // ---- pose -------------------------------------------------------------------------
  /** Point of the way at a distance behind the reference point. */
  at(v: Veh, d: number): Pose {
    if (!v.T.length) return [v.X - v.dx * d, v.Y, v.Z - v.dz * d, v.dx, v.dz]; const q = v.o - d; let t = v.T[0]; for (let i = v.T.length - 1; i > 0; i--) if (q - v.T[i].z >= (v.T[i].from ?? v.T[i].a)) { t = v.T[i]; break; } const s = q - t.z; let p: Pose;
    if (t.c) { p = onCurve(t.c, s); if (s < 0) { p[0] += p[3] * s; p[2] += p[4] * s; } else if (s > t.b) { p[0] += p[3] * (s - t.b); p[2] += p[4] * (s - t.b); } } else { const e = this.g.net.edges[t.e]!, w = this.g.net.at(e, t.f ? s : e.len - s), [rx, rz] = right(w.dx, w.dz), g = t.f ? 1 : -1; let x = t.l!.x; if (v.lc) { const h = Math.min(1, Math.max(0, (q - v.lc.o0) / (v.lc.o1 - v.lc.o0))); x = v.lc.x0 + (x - v.lc.x0) * h * h * (3 - 2 * h); } const over = s < 0 ? s : s > e.len ? s - e.len : 0; p = [w.x + rx * x + w.dx * g * over, w.y, w.z + rz * x + w.dz * g * over, w.dx * g, w.dz * g]; }
    if (v.lat) { p[0] -= p[4] * v.lat; p[2] += p[3] * v.lat; } return p;
  }
  pose(v: Veh) { if (!v.T.length) return; const h = v.m.len > 7 ? 3 : v.lc || v.m.len > 3 ? 1.3 : .3, a = this.at(v, -h), b = this.at(v, h), x = a[0] - b[0], z = a[2] - b[2], l = Math.hypot(x, z); v.X = (a[0] + b[0]) / 2; v.Y = (a[1] + b[1]) / 2; v.Z = (a[2] + b[2]) / 2; if (l > .1) { v.dx = x / l; v.dz = z / l; v.pitch = (a[1] - b[1]) / l; } }

  // ---- public transport -----------------------------------------------------------------
  asleep = false;
  /** Vehicles a line has out at this time of day. */
  fleet(l: Line) { return this.asleep ? l.night ? Math.ceil(l.n / 3) : 0 : Math.min(l.n, l.mode === 'felvono' ? 40 : 14); }
  /** Lines changed: puts their vehicles out anew. */
  transit() { for (const v of this.veh) if (v.line !== undefined) { this.strip(v); v.dead = true; } this.veh = this.veh.filter(v => !v.dead); for (const l of this.g.tr.allLines()) if (l.ok && l.on) { const n = this.fleet(l); for (let i = 0; i < n; i++) this.addLine(l, i / n); } }
  private model(l: Line) { return MODELS[l.veh] ?? MODELS.szolo; }
  private addLine(l: Line, phase: number): boolean {
    const total = l.legs.reduce((s, q) => s + q.len, 0); let d = phase * total, i = 0; while (i < l.legs.length - 1 && d > l.legs[i].len) d -= l.legs[i++].len; const leg = l.legs[i], v = this.fresh(l.mode, this.model(l), 0, [], leg.s1); v.line = l.id; v.leg = i; v.bus = true;
    if (leg.pts) { v.u = d; v.end = leg.len; [v.X, v.Z] = leg.pts[0]; this.veh.push(v); return true; } if (!this.valid(leg.path, l.mode)) return false; const N = this.g.net; let k = 0, u = leg.path[0][1] ? leg.s0 : N.edges[leg.path[0][0]]!.len - leg.s0; for (; k < leg.path.length - 1; k++) { const rem = N.edges[leg.path[k][0]]!.len - u; if (d < rem) break; d -= rem; u = 0; }
    v.path = leg.path; if (l.mode === 'vonat' && !this.blockFree(v, leg.path[k][0])) return false; const end = k === leg.path.length - 1 ? (leg.path[k][1] ? leg.s1 : N.edges[leg.path[k][0]]!.len - leg.s1) : 1e9; for (const o of [0, 25, -25, 60]) { const q = Math.min(end, u + d + o); if (this.enter(v, k, q)) { this.veh.push(v); return true; } } return false;
  }
  private fillT = 0;
  /** Vehicles that found no room earlier join later. */
  private fill() { if (this.now < this.fillT) return; this.fillT = this.now + 4; for (const l of this.g.tr.allLines()) if (l.ok && l.on) { const n = this.veh.filter(v => v.line === l.id && !v.dead).length, w = this.fleet(l); if (n < w) this.addLine(l, this.rnd()); } }
  private nextLeg(v: Veh, t?: Track) {
    const l = this.g.tr.lines[v.line!]; if (!l || !l.ok) { this.strip(v); v.dead = true; return; } v.leg = (v.leg + 1) % l.legs.length; const leg = l.legs[v.leg], ext = this.g.tr.stops[this.g.tr.seq(l)[v.leg]]?.ext; v.wait = l.mode === 'felvono' ? .5 : l.mode === 'vonat' ? 6 : 4; v.v = 0; v.goal = leg.s1; v.next = undefined;
    if (leg.pts) { if (ext) { v.wait = 14; v.out = true; } v.u = 0; v.end = leg.len; return; } if (!t || !this.valid(leg.path, l.mode)) { this.strip(v); v.dead = true; return; }
    if (ext) { v.path = leg.path; this.strip(v); v.wait = 14; v.out = true; return; } const [e, f] = leg.path[0]; if (e === t.e && f === t.f) { v.path = leg.path; t.k = 0; return; }
    if (l.mode === 'busz' || l.mode === 'troli') { const p: [number, boolean][] = [[t.e, t.f]]; let q: [number, boolean] = p[0], ok = e === t.e; for (let g = 0; ok && g < 30; g++) { const n = this.nodeAt(...q); if (n.ext) { ok = false; break; } if (!n.smooth) break; const o = n.e.find(i => i !== q[0])!; q = [o, this.g.net.edges[o]!.a === n.id]; p.push(q); } const back = [...p].reverse().map(([i, g]): [number, boolean] => [i, !g]); if (ok && this.valid(back, l.mode)) { v.path = [...p, ...back, ...leg.path.slice(1)]; t.k = 0; return; } }
    v.path = leg.path; if (e === t.e) { v.flip = true; v.age = 0; } else { v.fade = true; v.wait = 0; }
  }
  /** Trams and trains drive on from their other end, changing tracks where there are two. */
  private turnBack(v: Veh) {
    const t = v.T[v.T.length - 1], e = this.g.net.edges[t.e]!, F = this.front(t), R = this.rear(t), l = this.pick(v, 0), m = v.m, len = m.front + m.rear; if (!l || v.age > 45 || v.T.length > 1 || R < t.a + 28) { if (!l || v.age > 45 || R < t.a + 28) { v.flip = false; v.fade = true; } return; } const one = l.strip === t.l!.strip, g = t.f ? 1 : -1, end = R - (one ? 2 : 26); if (!this.free(t.key, end - 1, R - .1, 3, v) || (!one && !this.free(laneKey(t.e, l.strip, !t.f), e.len - F - 2, e.len - end + m.front + 2, 3, v))) return;
    const pts: number[] = [], n = Math.ceil((F - end) / 2), x0 = t.l!.x, pt = (u: number, x: number): Pose => { const p = this.g.net.at(e, t.f ? u : e.len - u), [rx, rz] = right(p.dx, p.dz); return [p.x + rx * x, p.y, p.z + rz * x, -p.dx * g, -p.dz * g]; }; let L = 0; for (let i = 0; i <= n; i++) { const u = F - (F - end) * i / n, h = one ? 0 : Math.min(1, Math.max(0, (R - 1 - u) / 25)), p = pt(u, x0 + (l.x - x0) * h * h * (3 - 2 * h)); if (i) { const k = (i - 1) * 6, dx = p[0] - pts[k], dz = p[2] - pts[k + 2], d = Math.hypot(dx, dz) || 1; L += d; p[3] = dx / d; p[4] = dz / d; } pts.push(...p, L); }
    v.flip = false; const c = { P: Float32Array.from(pts), n, len: L }, ct: Track = { v, z: v.o - (len - m.front), a: 0, b: L, out: L, key: -1, e: t.e, f: !t.f, k: 0, c, node: -1, seq: 0, in: true }, nt = this.track(v, 0, l, 0), ue = e.len - end; nt.z = ct.z + L - ue; nt.from = ue; nt.fix = [e.len - F, ue + m.front]; this.drop(t); this.put(nt); const gt: Track = { ...t, fix: [end, F], in: false }; this.put(gt); v.G.push(gt); v.T = [ct, nt]; v.pull = 'ki'; v.bay = undefined; v.lat = 0; this.pose(v);
  }
  private appear(v: Veh) { const l = this.g.tr.lines[v.line!]; if (!l) { v.dead = true; return; } if (!v.path.length) { v.out = false; return; } const leg = l.legs[v.leg], [id, f] = leg.path[0], e = this.g.net.edges[id]; if (!e) { v.dead = true; return; } if (v.kind === 'vonat' && !this.blockFree(v, id)) { v.wait = 1; return; } v.path = leg.path; if (this.enter(v, 0, f ? leg.s0 : e.len - leg.s0)) { v.out = false; v.grow = 0; v.wait = 2; } else v.wait = 1; }
  /** Boats, cabins and metro trains on their own ways. */
  private glide(v: Veh, dt: number) {
    if (v.wait > 0) { v.wait -= dt; v.v = 0; if (v.wait > 0) return; v.out = false; } const l = this.g.tr.lines[v.line!], leg = l?.legs[v.leg]; if (!leg?.pts) { v.dead = true; return; } const sp = this.g.tr.vehicle(l!).speed, n = l!.legs.length; let gap = 1e9, room = v.m.len + (l!.mode === 'felvono' ? 2 : 6); for (const w of this.veh) if (w !== v && w.line === v.line && !w.out) { if (w.leg === v.leg && w.u > v.u) gap = Math.min(gap, w.u - v.u - room); else if (w.leg === (v.leg + 1) % n) gap = Math.min(gap, v.end - v.u + w.u - room); }
    if (l!.mode === 'hajo') for (const w of this.veh) if (w !== v && w.kind === 'hajo' && w.line !== v.line && !w.out) { const x = w.X - v.X, z = w.Z - v.Z, a = x * v.dx + z * v.dz, b = Math.abs(x * v.dz - z * v.dx); if (a > 0 && a < 45 && b < 7 && !(w.dx * v.dx + w.dz * v.dz < -.3 && w.id > v.id)) gap = Math.min(gap, a - 24); }
    v.v = Math.min(sp, v.v + dt * 1.2, .6 + Math.sqrt(Math.max(0, v.end - v.u)) * 1.1, Math.sqrt(2 * Math.max(0, gap))); v.u += Math.min(v.v * dt, Math.max(0, gap)); if (v.u >= v.end - .5) { this.nextLeg(v); if (v.dead) return; }
    const L2 = this.g.tr.lines[v.line!]!.legs[v.leg], t = Math.min(1, v.u / Math.max(1, v.end)), q = along(L2.pts!, L2.cum!, v.u), o = v.kind === 'felvono' ? 3 : v.kind === 'metro' ? 2.5 : 9 * Math.min(1, Math.min(v.u, v.end - v.u) / 60), s = Math.min(1, dt * 1.6), k = Math.max(1, Math.round(v.end / 110)); v.X = q.x - q.dz * o; v.Z = q.z + q.dx * o; v.Y = v.kind === 'felvono' ? this.sag(t, k) + this.lift(L2.pts!, t, k) : v.kind === 'metro' ? deep(this.g, L2.pts!, t) : WATER_Y - .1; v.dx += (q.dx - v.dx) * s; v.dz += (q.dz - v.dz) * s;
  }
  /** Ground height carried from pylon to pylon under a cable car. */
  lift(P: [number, number][], t: number, n: number): number { const L = this.g.net.land; if (!L.on) return 0; const [a, b] = [P[0], P[P.length - 1]], i = Math.min(n - 1, Math.floor(t * n)), f = t * n - i, y = (q: number) => Math.max(-6, L.y(a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q)); return y(i / n) * (1 - f) + y((i + 1) / n) * f; }
  sag(t: number, n: number) { const f = t * n % 1, up = Math.min(1, Math.min(t, 1 - t) * 8); return 7 + 17 * up - Math.sin(f * Math.PI) * 1.6; }
  /** On single track only one train may be under way. */
  private blockFree(v: Veh, e: number): boolean { const b = this.block.get(e); if (b === undefined) return true; for (const w of this.veh) if (w !== v && w.kind === 'vonat' && !w.dead && w.T.some(t => this.block.get(t.e) === b)) return false; return true; }

  // ---- the network changed ------------------------------------------------------------------
  netChanged() {
    const N = this.g.net, sig = new Map<number, string>(); this.L.clear(); for (const e of N.all()) sig.set(e.id, `${e.t}|${e.len.toFixed(1)}|${e.cutA.toFixed(1)}|${e.cutB.toFixed(1)}|${N.type(e).spec}|${e.a}`); const bad = (id: number) => id >= 0 && this.sig.get(id) !== sig.get(id);
    for (const v of this.veh) { v.next = undefined; if (v.T.some(t => bad(t.e) || (t.conn && !N.nodes[t.node])) || (v.pull && v.path[0] && bad(v.path[0][0]))) { this.strip(v); v.dead = true; continue; } if (v.path.some(([id]) => !N.edges[id])) { if (v.line !== undefined || !v.T.length) { this.strip(v); v.dead = true; continue; } const t = [...v.T].reverse().find(q => q.l); if (!t) { this.strip(v); v.dead = true; continue; } v.path = [[t.e, t.f]]; t.k = 0; this.wander(v.path, 6, v.kind); const [e, f] = v.path[v.path.length - 1]; v.goal = N.edges[e]!.len * (f ? .7 : .3); } }
    this.veh = this.veh.filter(v => !v.dead); this.yards = this.yards.filter(v => !v.dead); this.people.netChanged(bad); this.reach.clear(); this.sig = sig; this.block.clear(); const seen = new Set<number>(); let b = 0; const one = (e: Edge) => N.type(e).strips.some(s => s.k === 'k' && !s.dir); for (const e of N.all()) if (one(e) && !seen.has(e.id)) { const Q = [e]; seen.add(e.id); b++; while (Q.length) { const q = Q.pop()!; this.block.set(q.id, b); for (const n of [q.a, q.b]) for (const i of N.nodes[n]!.e) { const w = N.edges[i]!; if (!seen.has(i) && one(w)) { seen.add(i); Q.push(w); } } } }
  }
  /** Is the crossing at the end of a road clear, and will it stay so for someone starting now? */
  mayCross(id: number, atB: boolean, zc: number): boolean {
    const e = this.g.net.edges[id]!, T = this.g.net.type(e), n = atB ? e.b : e.a; for (const q of this.box.get(n) ?? []) { const w = q.v.T.find(t => t.l && t.seq === 0 && t.z > q.z); if (w && w.e === id && !w.in && q.v.v > .3) return false; }
    for (const [i, s] of T.strips.entries()) if ('dbrqcw'.includes(s.k)) for (const f of [true, false]) for (const sub of [0, 1]) for (const t of this.lanes.get(laneKey(id, i, f, sub)) ?? []) { const F = this.front(t), R = this.rear(t), [a, b] = this.ends(e, f), to = f === atB, m = to ? b - zc : a + zc; if (F > m - 1.7 && R < m + 1.7) return false; if (!to || F > m) continue; const d = m - 1.7 - F, w = t.v; if (w.T[w.T.length - 1] !== t || w.v * w.v / 5 > d - .5 || (w.kind === 'villamos' && d < w.v * 5)) { if (d < Math.max(8, w.v * 5)) return false; } } return true;
  }
  /** A vehicle that stands or crawls is right in front of somebody on foot who is on the road. */
  wall(id: number, x: number, z: number, dx: number, dz: number): boolean {
    for (const [i, s] of this.type(id).strips.entries()) if ('dbrqcw'.includes(s.k)) for (const f of [true, false]) for (const sub of [0, 1]) for (const { v, fix } of this.lanes.get(laneKey(id, i, f, sub)) ?? []) { if (fix || v.v > 1.6 || Math.abs(v.X - x) + Math.abs(v.Z - z) > 22) continue; const on = (o: number) => { const a = x + dx * o - v.X, b = z + dz * o - v.Z, u = a * v.dx + b * v.dz; return u < v.m.front + .3 && u > -v.m.rear - .3 && Math.abs(a * v.dz - b * v.dx) < v.m.half + .3; }; if (!on(0) && (on(.35) || on(.7))) return true; } return false;
  }
  /** A train is on or near a level crossing. */
  trainAt(node: number): boolean { return (this.box.get(node) ?? []).some(q => q.conn!.kind === 'k'); }

  // ---- filling the streets ---------------------------------------------------------------------
  /** Share of the usual traffic on the streets at this hour. */
  rush() { const h = this.hour, b = (c: number, w: number) => Math.exp(-(((h - c) / w) ** 2)); return Math.min(1.25, .16 + .62 * b(13, 5.2) + .6 * b(7.7, 1.3) + .6 * b(16.8, 1.6)); }
  private round: Edge[] = []; private cruiseT = 0;
  /** Through traffic in the part of town in view, so that streets are not empty right after loading. */
  cruise(fx: number, fz: number, cam: number) {
    if (cam > 900) return; const N = this.g.net; if (this.now > this.cruiseT) { this.cruiseT = this.now + 2.5; this.round = [...N.all()].filter(e => !N.type(e).rail && e.len > 30 && Math.hypot(e.cx - fx, e.cz - fz) < 420 && (N.type(e).fwd || N.type(e).back)); }
    if (!this.round.length) return; const len = this.round.reduce((s, e) => s + e.len, 0), want = Math.min(this.max * .45, len / 62 * Math.min(1, this.g.pop / 1500) * this.rush()); let n = 0; for (const v of this.veh) if (v.line === undefined && v.pull !== 'all') n++; if (n >= want) return;
    for (let q = 0; q < 3; q++) { const e = this.round[Math.floor(this.rnd() * this.round.length)]; if (!N.edges[e.id] || (this.now > 9 && Math.hypot(e.cx - fx, e.cz - fz) < 170)) continue; const T = N.type(e), f = T.fwd && T.back ? this.rnd() < .5 : !!T.fwd, path: [number, boolean][] = [[e.id, f]]; this.wander(path, 9); const [i, g] = path[path.length - 1], E = N.edges[i]!, r = this.rnd(), id = r < .06 ? 'van' : r < .09 ? 'truck' : carOf((r - .09) / .91), v = this.fresh(r < .09 ? 'teher' : 'auto', MODELS[id], Math.floor(this.rnd() * 1000), path, E.len * (g ? .7 : .3)); if (this.enter(v, 0, e.len * (.2 + this.rnd() * .5))) { v.v = Math.min(8, T.speed / 5); v.grow = this.now < 9 ? 1 : 0; this.veh.push(v); } }
  }

  /** The clock runs faster than the cars: what the rush hour left behind goes home when the streets should be calm, those stuck longest first. */
  private thinT = 0;
  private thin() {
    if (this.now < this.thinT) return; this.thinT = this.now + 1.5; const L = this.veh.filter(v => v.line === undefined && !v.pull && !v.fade && !v.dead && !v.out), most = this.max * Math.min(1, .16 + .8 * this.rush()); let n = Math.min(6, L.length - most); if (n <= 0) return;
    for (const v of L.sort((a, b) => b.calm - a.calm)) { if (n-- <= 0) break; v.fade = true; }
  }

  step(dt: number) {
    this.now += dt; this.thin(); this.fill(); this.sweeps = this.veh.filter(v => v.sweep && !v.dead && !v.out && (v.sweep.till > this.now || (v.sweep = undefined))); this.people.step(dt); for (const v of this.veh) if (v.line !== undefined && !v.path.length) this.glide(v, dt); else this.drive(v, dt); if (this.veh.some(v => v.dead)) { for (const v of this.veh) if (v.dead) { this.strip(v); this.unbay(v); } this.veh = this.veh.filter(v => !v.dead); this.yards = this.yards.filter(v => !v.dead); }
  }
}
const hash = (n: number) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
/** Share of the kerbside spaces taken by cars that never move. */
export const PARKED = .6;
/** Kerbside parking spaces of a road and which of them have a car standing in them for good. */
export function parking(e: Pick<Edge, 'id' | 'len' | 'cutA' | 'cutB'>, k: number): { i: number; s: number; car: boolean }[] { const o: { i: number; s: number; car: boolean }[] = [], a = e.cutA + 9, b = e.len - e.cutB - 9; for (let i = 0, s = a; s < b; s += 5.6, i++) o.push({ i, s: Math.min(e.len - e.cutB, s + 2.8), car: hash(i * 5.3 + e.id * 1.9 + k) < PARKED }); return o; }
