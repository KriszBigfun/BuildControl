// Public transport: stops, lines, their routes and a small round-based journey planner.
import type { Mode } from '../data/buildings';
import { MODES, VEHICLES, type Vehicle } from '../data/rules';
import type { Edge, Net } from './net';

export interface Stop { id: number; mode: Mode; e: number; s: number; x: number; z: number; name: string; b?: number; on: number; wait: number }
export interface Leg { path: [number, boolean][]; s0: number; s1: number; pts?: [number, number][]; len: number; time: number }
export interface Line { id: number; mode: Mode; name: string; color: string; stops: number[]; loop: boolean; n: number; veh: string; price: number; on: boolean; night: boolean; legs: Leg[]; ok: boolean; time: number; riders: number; load: number; income: number; seen: number }
const WALK = 1.25;

export class Transit {
  stops: (Stop | undefined)[] = []; lines: (Line | undefined)[] = [];
  private byMode: number[][] = []; near: Map<number, [number, number][]> = new Map();
  constructor(private net: Net) {}
  *allLines(): Generator<Line> { for (const l of this.lines) if (l) yield l; }
  *allStops(): Generator<Stop> { for (const s of this.stops) if (s) yield s; }
  vehicle(l: Line): Vehicle { return VEHICLES[l.mode].find(v => v.id === l.veh) ?? VEHICLES[l.mode][0]; }
  weight(mode: Mode) {
    const T = (e: Edge) => this.net.type(e);
    return (e: Edge, f: boolean): number => {
      const t = T(e), d = f ? 1 : -1;
      if (mode === 'busz' || mode === 'troli') { if (mode === 'troli' && !t.wires) return Infinity; if (!t.strips.some(s => (s.k === 'd' || s.k === 'b') && s.dir === d)) return Infinity; const lane = t.strips.some(s => s.k === 'b' && s.dir === d); return e.len / (t.speed / 3.6 * .72) * (lane ? 1 : 1 + e.cong * 2.2) + 4; }
      if (mode === 'villamos') return t.strips.some(s => (s.k === 'r' || s.k === 'q') && s.dir === d) ? e.len / (Math.min(50, t.speed) / 3.6 * .75) * (t.strips.some(s => s.k === 'q') ? 1 : 1 + e.cong) + 4 : Infinity;
      if (mode === 'vonat') return t.rail && t.strips.some(s => s.k === 'k' && (s.dir === d || !s.dir)) ? e.len / (t.speed / 3.6 * .6) + 2 : Infinity;
      return Infinity;
    };
  }
  /** Can a stop of this mode stand on this road? */
  fits(mode: Mode, e: Edge): boolean { const w = this.weight(mode); return Number.isFinite(w(e, true)) || Number.isFinite(w(e, false)); }

  addStop(mode: Mode, e: number, s: number, x: number, z: number, name: string, b?: number): Stop { const q: Stop = { id: this.stops.length, mode, e, s, x, z, name, b, on: 0, wait: 0 }; this.stops.push(q); this.near.clear(); return q; }
  removeStop(id: number) { this.stops[id] = undefined; for (const l of this.allLines()) if (l.stops.includes(id)) { l.stops = l.stops.filter(s => s !== id); if (l.stops.length < 2) this.lines[l.id] = undefined; else this.route(l); } this.near.clear(); }
  addLine(mode: Mode, stops: number[], name?: string, color?: string): Line {
    const id = this.lines.length, num = [...this.allLines()].filter(l => l.mode === mode).length + 1, pal = ['#1d4e89', '#c4252f', '#2f7a4d', '#e0a514', '#7a3fa0', '#d9662c', '#1797a6', '#8c5a2b', '#d1498b', '#4b5a66'];
    const l: Line = { id, mode, name: name ?? (mode === 'metro' ? `M${num}` : mode === 'hajo' ? `H${num}` : mode === 'vonat' ? `S${num}` : mode === 'felvono' ? `F${num}` : `${num + (mode === 'troli' ? 69 : mode === 'busz' ? 6 : 0)}`), color: color ?? (num === 1 ? MODES[mode].color : pal[(num + id) % pal.length]), stops, loop: false, n: Math.max(2, Math.min(6, stops.length)), veh: VEHICLES[mode][Math.min(1, VEHICLES[mode].length - 1)].id, price: MODES[mode].price, on: true, night: false, legs: [], ok: false, time: 0, riders: 0, load: 0, income: 0, seen: 0 };
    this.lines.push(l); this.route(l); return l;
  }
  seq(l: Line): number[] { return l.loop || l.stops.length < 3 ? l.stops : [...l.stops, ...l.stops.slice(1, -1).reverse()]; }
  route(l: Line) {
    const q = this.seq(l), v = this.vehicle(l); l.legs = []; l.ok = q.length > 1; l.time = 0;
    for (let i = 0; i < q.length; i++) {
      const a = this.stops[q[i]], b = this.stops[q[(i + 1) % q.length]]; if (!a || !b) { l.ok = false; return; }
      let leg: Leg | null;
      if (l.mode === 'metro' || l.mode === 'hajo' || l.mode === 'felvono') { const d = Math.hypot(b.x - a.x, b.z - a.z) * (l.mode === 'hajo' ? 1.1 : 1); leg = { path: [], s0: 0, s1: d, pts: [[a.x, a.z], [b.x, b.z]], len: d, time: d / v.speed + 25 }; }
      else leg = this.leg(a, b, l.mode);
      if (!leg) { l.ok = false; return; }
      l.legs.push(leg); l.time += leg.time;
    }
  }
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

  private around(x: number, z: number, r: number): [number, number][] { const o: [number, number][] = []; for (const s of this.allStops()) { const d = Math.hypot(s.x - x, s.z - z); if (d < r) o.push([s.id, d * 1.25 / WALK]); } return o; }
  /** Cheapest travel time from a point to every stop using at most `rounds` vehicles. */
  reach(x: number, z: number, rounds = 3): { t: Float64Array; parent: Int32Array; via: Int32Array } {
    const N = this.stops.length, t = new Float64Array(N).fill(Infinity), parent = new Int32Array(N).fill(-1), via = new Int32Array(N).fill(-1);   // via: line id, -2 walking
    for (const [s, w] of this.around(x, z, 650)) t[s] = w;
    for (let r = 0; r < rounds; r++) {
      const p = t.slice(); let any = false;
      for (const l of this.allLines()) {
        if (!l.ok || !l.on || !l.n) continue;
        const q = this.seq(l), wait = Math.min(1500, this.headway(l) / 2) * (1 + Math.max(0, l.load - .8) * 2) + 20; let cur = Infinity, from = -1;
        for (let k = 0; k < q.length * 2; k++) { const i = k % q.length, s = q[i]; if (p[s] + wait < cur) { cur = p[s] + wait; from = s; } if (cur < t[s] - 1 && from !== s) { t[s] = cur; parent[s] = from; via[s] = l.id; any = true; } cur += l.legs[i].time; }
      }
      for (const s of this.allStops()) if (t[s.id] < Infinity && via[s.id] >= 0) { let nb = this.near.get(s.id); if (!nb) this.near.set(s.id, nb = this.around(s.x, s.z, 160).filter(([q]) => q !== s.id)); for (const [q, w] of nb) if (t[s.id] + w < t[q] - 1) { t[q] = t[s.id] + w; parent[q] = s.id; via[q] = -2; any = true; } }
      if (!any) break;
    }
    return { t, parent, via };
  }
  /** Best arrival at a destination and the stop it uses. */
  arrive(r: { t: Float64Array }, x: number, z: number): { time: number; stop: number } { let time = Infinity, stop = -1; for (const s of this.allStops()) if (r.t[s.id] < time) { const d = Math.hypot(s.x - x, s.z - z); if (d < 650 && r.t[s.id] + d * 1.25 / WALK < time) { time = r.t[s.id] + d * 1.25 / WALK; stop = s.id; } } return { time, stop }; }
  /** Lines used on the way to a stop, with their boarding stops. */
  chain(r: { parent: Int32Array; via: Int32Array }, stop: number): [number, number][] { const o: [number, number][] = []; let s = stop, g = 0; while (s >= 0 && r.via[s] !== -1 && g++ < 12) { if (r.via[s] >= 0) o.push([r.via[s], r.parent[s]]); s = r.parent[s]; } return o; }
}
