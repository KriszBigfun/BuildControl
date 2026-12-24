// Public transport: stops, lines, their routes and a small round-based journey planner.
import type { Mode } from '../data/buildings';
import { MODES, VEHICLES, type Vehicle } from '../data/rules';
import type { Edge, Net } from './net';
import { curve, lengths, sail } from './water';

export interface Stop { id: number; mode: Mode; e: number; s: number; x: number; z: number; name: string; b?: number; on: number; wait: number; ext?: boolean }   // ext: at the edge of the map, where lines leave for the region
export interface Leg { path: [number, boolean][]; s0: number; s1: number; pts?: [number, number][]; cum?: number[]; len: number; time: number }
export interface Line { id: number; mode: Mode; name: string; color: string; stops: number[]; loop: boolean; n: number; veh: string; price: number; on: boolean; night: boolean; legs: Leg[]; ok: boolean; time: number; riders: number; load: number; income: number; seen: number; bends?: Bend[] }
/** Points a tunnel passes through between two stations. */
export interface Bend { a: number; b: number; pts: [number, number][] }
/** What a seat is worth to a passenger: seconds of travel they would accept to save one forint. Tunnels cost this many millions a metre. */
export const PER_FT = .42, TUNNEL = .35, REGION = 900;
const WALK = 1.25;

export class Transit {
  stops: (Stop | undefined)[] = []; lines: (Line | undefined)[] = [];
  private byMode: number[][] = []; near: Map<number, [number, number][]> = new Map();
  /** City-wide conditions: free travel, a season ticket, and how much of each fleet has a depot (0..1). */
  free = false; pass = false; cover: Partial<Record<Mode, number>> = {};
  constructor(private net: Net) {}
  *allLines(): Generator<Line> { for (const l of this.lines) if (l) yield l; }
  *allStops(): Generator<Stop> { for (const s of this.stops) if (s) yield s; }
  vehicle(l: Line): Vehicle { return VEHICLES[l.mode].find(v => v.id === l.veh) ?? VEHICLES[l.mode][0]; }
  weight(mode: Mode) {
    const T = (e: Edge) => this.net.type(e);
    return (e: Edge, f: boolean): number => {
      const t = T(e), d = f ? 1 : -1;
      if (mode === 'busz' || mode === 'troli') { if (mode === 'troli' && !t.wires) return Infinity; if (!t.strips.some(s => (s.k === 'd' || s.k === 'b') && s.dir === d)) return Infinity; const lane = t.strips.some(s => s.k === 'b' && s.dir === d); return e.len * e.slow / (t.speed / 3.6 * .72) * (lane ? 1 : 1 + e.cong * 2.2) + 4; }
      if (mode === 'villamos') return t.strips.some(s => (s.k === 'r' || s.k === 'q') && s.dir === d) ? e.len * e.slow / (Math.min(50, t.speed) / 3.6 * .75) * (t.strips.some(s => s.k === 'q') ? 1 : 1 + e.cong) + 4 : Infinity;
      if (mode === 'vonat') return t.rail && t.strips.some(s => s.k === 'k' && (s.dir === d || !s.dir)) ? e.len * e.slow / (t.speed / 3.6 * .6) + 2 : Infinity;
      return Infinity;
    };
  }
  /** Can a stop of this mode stand on this road? */
  fits(mode: Mode, e: Edge): boolean { const w = this.weight(mode); return Number.isFinite(w(e, true)) || Number.isFinite(w(e, false)); }

  addStop(mode: Mode, e: number, s: number, x: number, z: number, name: string, b?: number): Stop { const q: Stop = { id: this.stops.length, mode, e, s, x, z, name, b, on: 0, wait: 0 }; this.stops.push(q); this.near.clear(); return q; }
  removeStop(id: number) { this.stops[id] = undefined; for (const l of this.allLines()) if (l.stops.includes(id)) { l.stops = l.stops.filter(s => s !== id); if (l.stops.length < 2 || l.stops.every(q => this.stops[q]?.ext)) this.lines[l.id] = undefined; else this.route(l); } this.near.clear(); }
  addLine(mode: Mode, stops: number[], name?: string, color?: string): Line {
    const id = this.lines.length, num = [...this.allLines()].filter(l => l.mode === mode).length + 1, pal = ['#1d4e89', '#c4252f', '#2f7a4d', '#e0a514', '#7a3fa0', '#d9662c', '#1797a6', '#8c5a2b', '#d1498b', '#4b5a66'];
    const l: Line = { id, mode, name: name ?? (mode === 'metro' ? `M${num}` : mode === 'hajo' ? `H${num}` : mode === 'vonat' ? `S${num}` : mode === 'felvono' ? `F${num}` : `${num + (mode === 'troli' ? 69 : mode === 'busz' ? 6 : 0)}`), color: color ?? (num === 1 ? MODES[mode].color : pal[(num + id) % pal.length]), stops, loop: false, n: Math.max(2, Math.min(6, stops.length)), veh: VEHICLES[mode][Math.min(1, VEHICLES[mode].length - 1)].id, price: MODES[mode].price, on: true, night: false, legs: [], ok: false, time: 0, riders: 0, load: 0, income: 0, seen: 0 };
    this.lines.push(l); this.route(l); return l;
  }
  seq(l: Line): number[] { return l.loop || l.stops.length < 3 ? l.stops : [...l.stops, ...l.stops.slice(1, -1).reverse()]; }
  /** Does the line leave the city? */
  regional(l: Line): boolean { return l.stops.some(s => this.stops[s]?.ext); }
  route(l: Line) {
    const q = this.seq(l), v = this.vehicle(l); l.legs = []; l.ok = q.length > 1; l.time = 0; if (q.some(s => !this.stops[s])) { l.ok = false; return; }
    const tubes = l.mode === 'metro' ? this.tunnels(l) : null;
    for (let i = 0; i < q.length; i++) {
      const a = this.stops[q[i]]!, b = this.stops[q[(i + 1) % q.length]]!; let leg: Leg | null;
      if (l.mode === 'metro' || l.mode === 'hajo' || l.mode === 'felvono') { const pts = tubes ? tubes[i] : l.mode === 'hajo' ? sail(this.net.map, a.x, a.z, b.x, b.z) : [[a.x, a.z], [b.x, b.z]] as [number, number][]; if (!pts) { l.ok = false; l.legs = []; return; } const cum = lengths(pts), d = cum[cum.length - 1]; leg = { path: [], s0: 0, s1: d, pts, cum, len: d, time: d / v.speed + 25 }; }
      else leg = this.leg(a, b, l.mode);
      if (!leg) { l.ok = false; return; }
      if (a.ext) leg.time += REGION;   // to the next town and back
      l.legs.push(leg); l.time += leg.time;
    }
  }
  /** Tunnel alignment of a metro line: one curve through all stations and bends, cut up into legs. */
  private tunnels(l: Line): [number, number][][] {
    const S = l.stops, n = S.length, loop = l.loop && n > 2, P: [number, number][] = [], cut: number[] = [], pos = (i: number): [number, number] => [this.stops[S[i]]!.x, this.stops[S[i]]!.z];
    for (let i = 0; i < (loop ? n : n - 1); i++) { cut.push(P.length); P.push(pos(i)); const b = S[(i + 1) % n], q = l.bends?.find(o => (o.a === S[i] && o.b === b) || (o.a === b && o.b === S[i])); if (q) P.push(...(q.a === S[i] ? q.pts : [...q.pts].reverse())); } if (!loop) { cut.push(P.length); P.push(pos(n - 1)); }
    const C = curve(P, loop), seg = cut.slice(0, loop ? n : n - 1).map((c, i) => C.slice(c, cut[i + 1] ?? P.length).reduce<[number, number][]>((o, w) => [...o, ...(o.length ? w.slice(1) : w)], [])); return loop ? seg : [...seg, ...[...seg].reverse().map(w => [...w].reverse())];
  }
  /** Metres of new tunnel a line needs; tunnels between the same stations are shared. */
  digging(l: Line): number { if (l.mode !== 'metro') return 0; let m = 0; const half = l.loop && l.stops.length > 2 ? l.stops.length : l.stops.length - 1; for (let i = 0; i < half; i++) { const a = l.stops[i], b = l.stops[(i + 1) % l.stops.length], has = [...this.allLines()].some(o => o !== l && o.mode === 'metro' && o.stops.some((s, k) => { const t = o.stops[k + 1] ?? (o.loop ? o.stops[0] : -1); return (s === a && t === b) || (s === b && t === a); })); if (!has) m += l.legs[i]?.len ?? 0; } return m; }
  private leg(a: Stop, b: Stop, mode: Mode): Leg | null {
    const A = this.net.edges[a.e], B = this.net.edges[b.e], w = this.weight(mode); if (!A || !B) return null;
    const wf = w(A, true), wb = w(A, false), inF = w(B, true), inB = w(B, false);
    if (A === B) { const f = b.s > a.s; if (Number.isFinite(f ? wf : wb)) { const L = Math.abs(b.s - a.s); return { path: [[A.id, f]], s0: a.s, s1: b.s, len: L, time: L / 8 + 18 }; } }
    const src: [number, number][] = []; if (Number.isFinite(wf)) src.push([A.b, wf * (1 - a.s / A.len)]); if (Number.isFinite(wb)) src.push([A.a, wb * a.s / A.len]);
    if (!src.length) return null;
    const r = this.net.search(src, w), da = r.d[B.a] + inF * b.s / B.len, db = r.d[B.b] + inB * (1 - b.s / B.len);
    const best = Math.min(Number.isFinite(da) ? da : Infinity, Number.isFinite(db) ? db : Infinity); if (!Number.isFinite(best)) return null;
    const fwd = da <= db, mid = this.net.path(r.via, fwd ? B.a : B.b), start = mid.length ? (mid[0][1] ? this.net.edges[mid[0][0]]!.a : this.net.edges[mid[0][0]]!.b) : fwd ? B.a : B.b, outF = start === A.b && Number.isFinite(wf) && !(start === A.a && wb < wf);
    const path: [number, boolean][] = [[A.id, outF], ...mid, [B.id, fwd]], len = path.reduce((s, [id]) => s + this.net.edges[id]!.len, 0) - (outF ? a.s : A.len - a.s) - (fwd ? B.len - b.s : b.s);
    return { path, s0: a.s, s1: b.s, len, time: best + 18 };
  }
  headway(l: Line) { return l.n ? l.time / l.n : 1e9; }
  /** How the ticket price feels in seconds, against the usual price. */
  fare(l: Line): number { return ((this.free ? 0 : l.price) - MODES[l.mode].price) * PER_FT * (this.pass ? .5 : 1); }

  private around(x: number, z: number, r: number): [number, number][] { const o: [number, number][] = []; for (const s of this.allStops()) { const d = Math.hypot(s.x - x, s.z - z); if (d < r) o.push([s.id, d * 1.25 / WALK]); } return o; }
  /** Cheapest travel time from a point to every stop using at most `rounds` vehicles. */
  reach(x: number, z: number, rounds = 3, night = false): { t: Float64Array; parent: Int32Array; via: Int32Array } {
    const N = this.stops.length, t = new Float64Array(N).fill(Infinity), parent = new Int32Array(N).fill(-1), via = new Int32Array(N).fill(-1);   // via: line id, -2 walking
    for (const [s, w] of this.around(x, z, 650)) t[s] = w;
    for (let r = 0; r < rounds; r++) {
      const p = t.slice(); let any = false;
      for (const l of this.allLines()) {
        if (!l.ok || !l.on || !l.n || (night && !l.night)) continue;
        const q = this.seq(l), wait = Math.max(10, Math.min(1500, this.headway(l) / 2 * (night ? 1.5 : 1)) * (1 - .3 * (this.cover[l.mode] ?? 0)) * (1 + Math.max(0, l.load - .8) * 2) + 20 + this.fare(l) - (this.pass && r ? 60 : 0)); let cur = Infinity, from = -1;
        for (let k = 0; k < q.length * 2; k++) { const i = k % q.length, s = q[i]; if (p[s] + wait < cur) { cur = p[s] + wait; from = s; } if (cur < t[s] - 1 && from !== s) { t[s] = cur; parent[s] = from; via[s] = l.id; any = true; } cur += l.legs[i].time; }
      }
      for (const s of this.allStops()) if (t[s.id] < Infinity && via[s.id] >= 0) { let nb = this.near.get(s.id); if (!nb) this.near.set(s.id, nb = this.around(s.x, s.z, 160).filter(([q]) => q !== s.id)); for (const [q, w] of nb) if (t[s.id] + w < t[q] - 1) { t[q] = t[s.id] + w; parent[q] = s.id; via[q] = -2; any = true; } }
      if (!any) break;
    }
    return { t, parent, via };
  }
  /** Best arrival at a destination and the stop it uses. */
  arrive(r: { t: Float64Array; via: Int32Array }, x: number, z: number): { time: number; stop: number } { let time = Infinity, stop = -1; for (const s of this.allStops()) if (r.t[s.id] < time && r.via[s.id] !== -1) { const d = Math.hypot(s.x - x, s.z - z); if (d < 650 && r.t[s.id] + d * 1.25 / WALK < time) { time = r.t[s.id] + d * 1.25 / WALK; stop = s.id; } } return { time, stop }; }
  /** Lines used on the way to a stop, with their boarding stops. */
  chain(r: { parent: Int32Array; via: Int32Array }, stop: number): [number, number][] { const o: [number, number][] = []; let s = stop, g = 0; while (s >= 0 && r.via[s] !== -1 && g++ < 12) { if (r.via[s] >= 0) o.push([r.via[s], r.parent[s]]); s = r.parent[s]; } return o; }
}
