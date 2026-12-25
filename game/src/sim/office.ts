// A mayor who is not the player: goes on building the town by itself, one small job at a time, so that the streets fill up while you watch.
// What is still to be done is kept in game.extra.office and saved with the city.
import { DEF, type Zone } from '../data/buildings';
import { Mayor } from './demo';
import type { Game } from './game';

type Job = { k: 'road'; a: [number, number, number, number, string] } | { k: 'zone'; a: [number, number, number, Zone, boolean] } | { k: 'put'; id: string; x: number; z: number; r: number; q: number; t: number; /** proposed by a councillor */ by?: string } | { k: 'bus' };
export interface State { ox: number; oz: number; ring: number; was: number; ind: number; jobs: Job[]; /** Hour of the last look round and of the last new quarter. */ last: number; grown: number; /** Until when it is no use looking for a place again. */ no: Record<string, number>; gem: number; bus: number; waste: number; /** On this day the state took its share of a rich town's savings. */ day?: number }
/** What a town is proud of, in the order in which it can afford it. */
const GEMS = ['sportpalya', 'piac', 'konyvtar', 'templom', 'uszoda', 'szakkepzo', 'emlekmu', 'botanikus', 'varoshaza', 'muzeum', 'buszgarazs', 'temeto', 'kilato', 'birosag', 'oriaskerek', 'allatkert', 'opera', 'stadion', 'klinika'];
const WASTE = ['díszburkolat a városháza elé', 'szökőkút, amely zenél', 'új szolgálati autók', 'márványlépcső a tanácsterembe', 'arculatváltás és új városi címer', 'tűzijáték hétköznap este'];
/** Hours between two looks round, and between two new quarters. */
export const LOOK = 3, QUARTER = 66;

export class Office extends Mayor {
  constructor(g: Game) { const s = g.extra.office as State | undefined, p = s ? { x: s.ox, z: s.oz } : middle(g); super(g, p.x, p.z); if (!s) g.extra.office = { ox: p.x, oz: p.z, ring: 0, was: 0, ind: 0, jobs: [], last: -99, grown: g.clock, no: {}, gem: 0, bus: 0, waste: g.clock } satisfies State; const q = this.s; this.ring = q.ring; this.was = q.was; this.ind = q.ind; }
  get s(): State { return this.g.extra.office as State; }
  /** Takes over what a scripted mayor has done so far. */
  static after(g: Game, y: Mayor, bus = false): Office { g.extra.office = { ox: y.ox, oz: y.oz, ring: y.ring, was: y.was, ind: y.ind, jobs: [], last: g.clock, grown: g.clock, no: {}, gem: 0, bus: bus ? 1 : 0, waste: g.clock } satisfies State; return new Office(g); }
  // the scripted mayor's orders become jobs
  road(x0: number, z0: number, x1: number, z1: number, t: string): boolean { this.s.jobs.push({ k: 'road', a: [x0, z0, x1, z1, t] }); return true; }
  zone(x: number, z: number, r: number, k: Zone, empty = true) { if (k === 'RM' && r > 200) { this.zone(x, z, r, 'RL', empty); r = 150; empty = false; } if (k === 'RH') { this.zone(x, z, r, 'RL', empty); this.zone(x, z, 130, 'RM', false); if (this.g.pop < 5000) return; k = 'RH'; r = 42; empty = false; } this.s.jobs.push({ k: 'zone', a: [x, z, r, k, empty] }); }
  put(id: string, x: number, z: number, r = 260, by?: string): boolean { const s = this.s; if ((s.no[id] ?? 0) > this.g.clock || s.jobs.some(j => j.k === 'put' && j.id === id)) return false; s.jobs.push({ k: 'put', id, x, z, r, q: 0, t: 0, by }); return true; }
  /** A new quarter at most once a day or so. */
  grow() { const s = this.s; if (this.g.clock - s.grown < QUARTER || this.ring > 10) return; s.grown = this.g.clock; super.grow(); }
  /** Called after every step of the simulation. */
  step() {
    const g = this.g, s = this.s; if (g.money < 60 && !g.free) g.inc('allam', 240); const day = Math.floor(g.clock / 24); if (s.day !== day) { s.day = day; if (g.money > 4000) g.exp('egyeb', (g.money - 4000) * .5); }
    if (s.jobs.length) { this.work(s.jobs[0]); return; }
    if (g.clock - s.last < LOOK) return; s.last = g.clock; this.tick();
    if (!s.jobs.length) this.extras(); s.ring = this.ring; s.was = this.was; s.ind = this.ind;
  }
  /** One piece of work: a road, a painted quarter or a few dozen looks for a building site. */
  private work(j: Job) {
    const g = this.g, s = this.s; if (j.k !== 'put') { s.jobs.shift(); if (j.k === 'road') super.road(...j.a); else if (j.k === 'zone') super.zone(...j.a); else this.buses(); this.log.length = Math.min(this.log.length, 20); return; }
    const d = DEF[j.id]; for (let i = 0; i < 7; i++) { if (j.q > j.r) { s.jobs.shift(); s.no[j.id] = g.clock + 40; return; } const a = j.t * (j.q ? Math.max(.25, 14 / j.q) : 9), X = j.x + Math.cos(a) * j.q, Z = j.z + Math.sin(a) * j.q; if (a >= 6.28) { j.q += 14; j.t = 0; continue; } j.t++; const m = g.aim(d, X, Z); if (!m.ok || m.doomed.length || this.blocks(j.id, m)) continue; s.jobs.shift(); const b = g.place(d, X, Z); if (typeof b === 'string') s.no[j.id] = g.clock + 6; else if (j.by) g.say('jo', `Megkezdődött az építkezés: ${d.name}. ${j.by} javasolta.`, { x: b.x, z: b.z, who: 'Révi Hírlap' }); return; }
  }
  /** Once the basics are there: buses, more work, sights, and now and then something nobody asked for. */
  private extras() {
    const g = this.g, s = this.s, bal = g.balance(g.hist.length ? g.last : g.led), c = [this.ox + 320, this.oz + 88 + Math.min(5, this.ring) * 40] as const, day = 24;
    if (!s.bus && g.pop > 1100 && g.money > 260) { s.bus = 1; s.jobs.push({ k: 'bus' }); return; }
    if (g.unemp > .12 && g.money > 500 && g.clock - s.grown > QUARTER / 2) { s.grown = g.clock; const n = this.ring; this.zone(c[0], c[1], 230, n % 2 ? 'O' : 'I', true); if (this.ind < 8) this.works(); return; }
    if (g.money > 900 && g.hap > 40) { const L = GEMS.filter(id => g.open(DEF[id].unlock) && ![...g.all()].some(b => b.def === id) && (s.no[id] ?? 0) <= g.clock && DEF[id].cost * 1.8 < g.money); if (L.length) { this.put(L[0], c[0], c[1], 460); return; } }
    if (bal > 60 && g.money > 3000) { const T = g.tax; if (T.R > 7 && s.gem % 3 === 0) { s.gem++; T.R--; g.say('hir', `A polgármester lakossági adót csökkentett: ${T.R}%`, { who: 'Révi Hírlap' }); return; } }
    if (g.money > 2200 && g.clock - s.waste > 3 * day) { s.waste = g.clock; const v = Math.round(g.money * .34); s.gem++; g.exp('egyeb', v); g.say('hir', `Drága ötlet a városházán: ${WASTE[s.gem % WASTE.length]}. Az ára ${Math.round(v)} M Ft.`, { who: 'Révi Hírlap' }); }
  }
  private works() { const { ox: x, oz: z } = this, a = z - 330 - this.ind++ * 100; this.road(x + 80, a, x + 80, a - 100, 'ipari'); this.road(x + 320, a, x + 320, a - 100, 'ipari'); this.road(x + 80, a - 100, x + 320, a - 100, 'ipari'); this.zone(x + 200, a - 60, 125, 'I'); }
  /** Something the council voted for: goes where it is missed the most. */
  order(id: string, by: string) { const g = this.g, k = DEF[id].stats.svc?.[0], i = k ? ['tuz', 'rend', 'egeszseg', 'alap', 'kozep', 'felso', 'park', 'temeto', 'szemet', 'net'].indexOf(k) : -1; let x = 0, z = 0, n = 0; for (const b of g.all()) if (b.pop) { const w = b.pop * (i < 0 ? 1 : Math.max(0, 1 - (b.cov[i] ?? 0)) ** 2); x += b.x * w; z += b.z * w; n += w; } delete this.s.no[id]; this.s.jobs = this.s.jobs.filter(j => j.k !== 'put' || j.id !== id); const [X, Z] = n > .5 ? [x / n, z / n] : [this.ox + 320, this.oz]; this.s.jobs.unshift({ k: 'put', id, x: X, z: Z, r: 520, q: 0, t: 0, by }); }
}
/** Where to go on when somebody else has built the town so far. */
const middle = (g: Game) => ({ x: g.map === 'delta' ? -1010 : -760, z: 40 });
