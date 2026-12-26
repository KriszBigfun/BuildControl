// City simulation. It runs in steps, 30 to the game hour (20 in the campaign); running costs and income are per hour. No rendering or DOM code in here.
import { DEF, DEFS, MODS, params, type Def, type Good, type Mode, type Params, type Svc, type Zone } from '../data/buildings';
import { addCustomRoad, ROAD, ROADS, SURFACES, type RoadType, type Surface } from '../data/roads';
import { GOODS, LOANS, MILESTONES, MODES, POLICIES, POLICY, STYLES, SVCS, SVC_IDS, VEHICLES, ZONES, ZONE_IDS, type Fx } from '../data/rules';
import { rng } from '../geo/geo';
import { dial, fromDays, MORNING, PACE } from './clock';
import { type Brush, type Pad, type Rect } from './land';
import { dip, HALF, inMap, shore, SIZE, type MapId } from './map';
import { isRing, remap, type Control } from './junction';
import { build, unring, type Order, type Work } from './works';
import { Net, ras, right, STEEP, type Col, type Edge, type Plan } from './net';
import { Folk, packFolk, type State as FolkState } from './folk';
import { Transit, TUNNEL, type Line, type Stop } from './transit';

export const GRID = 96, CELL = SIZE / GRID, ZN = SIZE / 4;
export type TaxKey = 'R' | 'C' | 'I' | 'O' | 'A';
export type BudKey = 'oktatas' | 'egeszseg' | 'biztonsag' | 'kozmu' | 'kozlek' | 'park' | 'igazgatas' | 'utak';
export type Problem = 'aram' | 'viz' | 'szennyviz' | 'szemet' | 'ut' | 'munkas' | 'vevo' | 'aru' | 'tuz' | 'elhagyott' | 'bunozes' | 'szennyezes' | 'zaj' | 'beteg';
export const PROBLEMS: Record<Problem, string> = { aram: 'Nincs elég áram', viz: 'Nincs elég víz', szennyviz: 'Nincs csatorna-kapacitás', szemet: 'Nem viszik el a szemetet', ut: 'Nincs útkapcsolat', munkas: 'Munkaerőhiány', vevo: 'Kevés a vevő', aru: 'Alapanyaghiány', tuz: 'Lángokban áll', elhagyott: 'Elhagyatott', bunozes: 'Magas a bűnözés', szennyezes: 'Szennyezett környék', zaj: 'Túl hangos', beteg: 'Beteg lakók' };
export interface Bld {
  id: number; def: string; x: number; y: number; z: number; rot: number; e: number; s: number; look: number; custom: Partial<Params>; level: number; own: boolean; name?: string;
  pop: number; work: number; edu: number; hap: number; xp: number; age: number; built: number; eff: number; prob: Problem[]; fire: number; bad: number; dead: boolean; off?: boolean; lock?: boolean; cust: number; cov: number[]; load: number; cells: number[];
}
export interface District { id: number; name: string; color: string; style: string; policies: string[] }
export interface Loan { id: number; left: number; pay: number }
export interface Msg { day: number; /** Clock when it was sent. */ at?: number; kind: 'info' | 'jo' | 'baj' | 'hir' | 'polgar'; text: string; who?: string; x?: number; z?: number }
export interface Trip { mode: 'auto' | 'teher' | 'gyalog' | 'bringa'; path: [number, boolean][]; s0: number; s1: number; /** the buildings it leads from and to */ a?: number; b?: number }
export type Event = { t: 'bld+' | 'bld-' | 'bld~'; id: number } | { t: 'net'; edges: number[]; nodes: number[] } | { t: 'zone' } | { t: 'msg'; m: Msg } | { t: 'hour' } | { t: 'day' } | { t: 'mile'; i: number } | { t: 'line' } | { t: 'boom'; x: number; z: number } | { t: 'fire'; id: number };
export interface Ledger { in: Record<string, number>; out: Record<string, number> }
export interface Hist { pop: number; money: number; net: number; hap: number; jobs: number; unemp: number; traffic: number; pol: number; riders: number; edu: number; tour: number; land: number; crime: number }

const NAMES = ['Kiss Ádám', 'Nagy Eszter', 'Tóth Bence', 'Szabó Lilla', 'Varga Máté', 'Horváth Réka', 'Molnár Zsófi', 'Balogh Dani', 'Papp Júlia', 'Lakatos Imre', 'Farkas Hanna', 'Juhász Ottó', 'Mészáros Kata', 'Simon Gábor', 'Fekete Dóra', 'Rácz Tibi', 'Szűcs Emma', 'Oláh Marci', 'Bodnár Vera', 'Halmos Peti'];
const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v;
/** Price of moving a cubic metre of earth, million forints. */
export const EARTH = .0018;
export const fmt = (m: number): string => { const a = Math.abs(m); return (a >= 10000 ? `${(m / 1000).toLocaleString('hu-HU', { maximumFractionDigits: 1 })} Mrd` : `${m.toLocaleString('hu-HU', { maximumFractionDigits: a < 10 ? 1 : 0 })} M`) + ' Ft'; };
const g2 = (x: number, z: number) => clamp(Math.floor((z + HALF) / CELL), 0, GRID - 1) * GRID + clamp(Math.floor((x + HALF) / CELL), 0, GRID - 1);

/** Curated colour schemes, so that grown houses vary without needing endless distinct models. */
export function look(def: Def, style: string, k: number): Partial<Params> {
  const s = STYLES.find(q => q.id === style); if (!s || !s.walls.length) {
    if (!k || !def.zone) return {};
    const b = def.base.wall ?? 'plaster', set = b.startsWith('brick') ? ['brick_red', 'brick_dark', 'brick_yellow', 'brick_white'] : b.startsWith('plaster') ? ['plaster#e9d5ae', 'plaster#d9b9a0', 'plaster#c3d0c8', 'plaster#f0ebe0', 'plaster#b9c7d2', 'plaster#e3c06f', 'plaster#d8a48c', 'plaster#a9b89b'] : [b];
    const r = def.base.roof, roofs = r?.startsWith('tile') ? ['tile_red', 'tile_brown', 'tile_light'] : r ? [r] : [];
    return { wall: set[k % set.length], ...(roofs.length ? { roof: roofs[k > 5 ? (k + 2) % roofs.length : k % roofs.length] } : {}), ...(k > 5 && !'IA'.includes(def.zone) ? { frame: k === 6 ? 'frame_green' : 'frame_brown', ...(def.base.accent?.startsWith('frame') ? { accent: k === 6 ? 'red' : 'blue' } : {}) } : {}) };
  }
  if (!def.zone || 'IA'.includes(def.zone)) return {};
  const o: Partial<Params> = { wall: s.walls[k % s.walls.length], trim: s.trims[k % s.trims.length], frame: s.frames[k % s.frames.length] };
  if (def.base.roof && !['gravel', 'solar', 'glass'].includes(def.base.roof)) o.roof = s.roofs[k % s.roofs.length];
  return o;
}

export class Game {
  net: Net; tr: Transit; rand: () => number; ev: Event[] = []; trips: Trip[] = [];
  city = 'Újrév'; /** Steps so far. */ day = 0; /** Hours since the first midnight. */ clock = MORNING; /** Steps in an hour. */ pace = PACE; money = 3000; free = false; best = 0; mile = 0; over = false;
  blds: (Bld | undefined)[] = [undefined];
  tax: Record<TaxKey, number> = { R: 9, C: 9, I: 9, O: 9, A: 6 };
  bud: Record<BudKey, number> = { oktatas: 100, egeszseg: 100, biztonsag: 100, kozmu: 100, kozlek: 100, park: 100, igazgatas: 100, utak: 100 };
  loans: Loan[] = []; policies: string[] = []; districts: District[] = []; dist = new Uint8Array(GRID * GRID);
  zone = new Uint8Array(ZN * ZN);
  soil = new Float32Array(GRID * GRID); noise = new Float32Array(GRID * GRID); beauty = new Float32Array(GRID * GRID); land = new Float32Array(GRID * GRID).fill(20); crime = new Float32Array(GRID * GRID); dens = new Float32Array(GRID * GRID);
  cov = SVC_IDS.map(() => new Float32Array(0)); util = { power: [0, 0], water: [0, 0], sewage: [0, 0], garbage: [0, 0] } as Record<'power' | 'water' | 'sewage' | 'garbage', [number, number]>;
  pop = 0; jobs = 0; workers = 0; unemp = 0; hap = 60; edu = .6; tourists = 0; commute = 12; age = [.18, .13, .52, .17]; trash = 0;
  dem: Record<Zone, number> = { RL: .8, RM: .4, RH: 0, CL: .2, CH: 0, O: 0, I: .5, A: .3 };
  stock: Record<Good, number>; market: Record<Good, number>; flow: Record<Good, { made: number; used: number; net: number }>;
  share = { auto: 1, tomeg: 0, gyalog: 0, bringa: 0 }; riders = 0; hist: Hist[] = []; led: Ledger = { in: {}, out: {} }; last: Ledger = { in: {}, out: {} }; msgs: Msg[] = [];
  mood = 1; boom = 0; epidemic = 0; region = 0; onDay?: () => void; private seen: Record<string, number> = {};
  private comp: Int32Array = new Int32Array(0); private sup = new Map<number, { p: number; w: number; s: number }>(); private vac: Record<Zone, Col[]> = {} as never; private fill = [1, 1, 1]; private dirty = true; private pick = { home: [] as [Bld, number][], job: [] as [Bld, number][], shop: [] as [Bld, number][], school: [] as [Bld, number][], fun: [] as [Bld, number][] };
  fxG: Partial<Record<Fx, number>> = {}; gift: Record<string, number> = {};   // gift: buildings the story lets the player place for free

  constructor(public map: MapId = 'folyo', public seed = 7) {
    this.net = new Net(map); this.tr = new Transit(this.net); this.rand = rng(seed); const N = this.net; N.land.works = R => this.pads(R);
    this.net.onBlocked = id => {
      const b = this.blds[id]; if (!b) return null; const l = DEF[b.def].lot, W = l[0] * 4 - .3, D = l[1] * 4 - .3, c = Math.cos(b.rot), s = Math.sin(b.rot), nu = Math.ceil(W * 2 / 1.2), nv = Math.ceil(D * 2 / 1.2), pts: [number, number][] = [];
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = -W + 2 * W * i / nu, v = -D + 2 * D * j / nv; pts.push([b.x + u * c + v * s, b.z - u * s + v * c]); } return { fixed: b.own, pts };
    };
    const z = <T>(f: (k: Good) => T) => Object.fromEntries((Object.keys(GOODS) as Good[]).map(k => [k, f(k)])) as Record<Good, T>;
    this.stock = z(() => 20); this.market = z(() => 1); this.flow = z(() => ({ made: 0, used: 0, net: 0 }));
    for (const k of ZONE_IDS) this.vac[k] = [];
  }
  /** The motorway and railway stubs every map starts with. */
  start() {
    const x = this.map === 'delta' ? -1010 : -760, seg = (x0: number, z0: number, x1: number, z1: number, t: string, cx: number, cz: number) => { const p = this.net.plan(this.net.snap(x0, z0, 0), this.net.snap(x1, z1, 0), cx, cz, ROAD[t]); if (p.ok) this.net.build(p); return p.ok; };
    seg(-HALF + 2, 160, -1230, 100, 'ap2', -1380, 160); seg(-1230, 100, x - 90, 40, 'ap2', -1080, 40); seg(x - 90, 40, x, 40, 'negy', x - 45, 40);
    seg(-HALF + 2, -560, -1080, -560, 'vasut2', -1300, -560);
    for (const n of this.net.allNodes()) if (n.x < -HALF + 10) n.ext = true;
    this.commit(); this.ev.length = 0; return { x, z: 40 };
  }
  emit(e: Event) { if (this.ev.length < 4000) this.ev.push(e); }
  say(kind: Msg['kind'], text: string, o: { x?: number; z?: number; who?: string; key?: string; /** Hours before the same news may come again. */ gap?: number } = {}) {
    if (o.key) { if (this.fresh(o.key, o.gap ?? 24)) return; this.seen[o.key] = this.clock; }
    const m: Msg = { day: this.day, at: this.clock, kind, text, who: o.who ?? (kind === 'polgar' ? NAMES[this.rand() * NAMES.length | 0] : undefined), x: o.x, z: o.z }; this.msgs.unshift(m); this.msgs.length = Math.min(60, this.msgs.length); this.emit({ t: 'msg', m });
  }
  private fresh(key: string, gap: number) { return this.clock - (this.seen[key] ?? -999) < gap; }
  *all(): Generator<Bld> { for (const b of this.blds) if (b) yield b; }
  open(unlock: number) { return this.free || this.best >= unlock; }

  // ---- money ------------------------------------------------------------------
  inc(k: string, v: number) { this.money += v; this.led.in[k] = (this.led.in[k] ?? 0) + v; }
  exp(k: string, v: number) { this.money -= v; this.led.out[k] = (this.led.out[k] ?? 0) + v; }
  can(v: number) { return this.money >= v || this.free; }
  pay(k: string, v: number): boolean { if (!this.can(v)) return false; if (!this.free) this.exp(k, v); return true; }
  borrow(id: number): boolean { const L = LOANS[id]; if (!L || this.loans.some(l => l.id === id) || !this.open(L.unlock)) return false; const total = L.sum * (1 + L.rate * L.hours / 24); this.loans.push({ id, left: total, pay: total / L.hours }); this.inc('hitel', L.sum); return true; }
  repay(id: number): boolean { const l = this.loans.find(q => q.id === id); if (!l || this.money < l.left) return false; this.exp('hitel', l.left); this.loans = this.loans.filter(q => q !== l); return true; }

  // ---- roads ------------------------------------------------------------------
  /** Re-attach everything to the changed network and tell the renderer. */
  commit() {
    const mv = this.net.moved.slice(), fix = (o: { e: number; s: number }) => { for (const [old, at, a, b] of mv) if (o.e === old) { if (o.s <= at) o.e = a; else { o.e = b; o.s -= at; } } };
    for (const b of this.all()) { fix(b); if (!this.net.edges[b.e]) this.attach(b); }
    for (const s of [...this.tr.allStops()]) { fix(s); const e = this.net.edges[s.e]; if (s.b !== undefined) { const b = this.blds[s.b]; if (b) { s.e = b.e; s.s = b.s; if (s.mode === 'vonat') this.railStop(s); } } else if (!e || !this.tr.fits(s.mode, e)) this.tr.removeStop(s.id); else s.s = Math.min(s.s, e.len); }
    const t = this.net.settle(); this.net.land.settle(); for (const l of this.tr.allLines()) this.tr.route(l);
    this.dirty = true; this.emit({ t: 'net', ...t }); this.emit({ t: 'line' }); this.vacancies();
  }
  private railStop(s: Stop) { let best = 50; for (const e of this.net.near(s.x, s.z, 100)) if (this.net.type(e).rail) { const q = this.net.nearest(e, s.x, s.z); if (q.d < best) { best = q.d; s.e = e.id; s.s = q.s; } } }
  buildRoad(p: Plan): boolean { if (!p.ok || !this.pay('epitkezes', p.cost)) return false; for (const i of p.doomed) this.remove(i); this.made = { edges: this.net.build(p), cost: this.free ? 0 : p.cost }; this.commit(); return true; }
  /** Tries a roundabout or an interchange on a copy of the network. */
  tryWork(o: Order): Work { return build(this.net.copy(), o); }
  /** Builds it. Returns the reason when it cannot. */
  buildWork(o: Order): string | null { const t = this.tryWork(o); if (!t.ok) return t.why; if (!this.pay('epitkezes', t.cost)) return `Nincs elég pénz: ${fmt(t.cost)}`; for (const i of t.doomed) this.remove(i); this.made = { edges: build(this.net, o).edges, cost: this.free ? 0 : t.cost }; this.commit(); return null; }
  /** Takes back the last work of this kind, while all of it still stands. */
  unbuildWork(m: { edges: number[]; cost: number }): boolean { const E = m.edges.filter(id => this.net.edges[id]); if (E.length !== m.edges.length) return false; const r = this.net.rings.find(q => q.edges.every(i => m.edges.includes(i))); if (r && E.length === r.edges.length) unring(this.net, r); else for (const id of E) this.net.removeEdge(id); for (const n of this.net.allNodes()) if (n.ctl && n.e.length < 3) this.net.control(n.id, null); this.refund(m.cost); this.commit(); return true; }
  /** Sets the rules of a junction; null gives them back to the city engineers. */
  setControl(n: number, c: Control | null) { this.net.control(n, c); this.commit(); }
  /** Turns a roundabout back into a plain crossing. */
  dropRing(id: number): boolean { const r = this.net.ring(id); if (!r) return false; unring(this.net, r); this.commit(); return true; }
  /** What the last buildRoad created, so that the player can take it back. */
  made: { edges: number[]; cost: number } = { edges: [], cost: 0 };
  unbuildRoad(m: { edges: number[]; cost: number }): boolean { const E = m.edges.filter(id => this.net.edges[id]); if (E.length !== m.edges.length) return false; for (const id of E) this.net.removeEdge(id); this.refund(m.cost); this.commit(); return true; }
  refund(v: number) { this.money += v; this.led.out.epitkezes = Math.max(0, (this.led.out.epitkezes ?? 0) - v); }

  // ---- terrain ----------------------------------------------------------------------
  /** Everything that levels the ground in an area: roads and building plots. */
  private *pads(R: Rect): Generator<Pad> { yield* this.net.pads(R); for (const b of this.all()) { const l = DEF[b.def].lot, w = l[0] * 4, d = l[1] * 4, m = w + d; if (b.x + m < R[0] || b.x - m > R[2] || b.z + m < R[1] || b.z - m > R[3]) continue; yield { x: b.x, z: b.z, y: b.y, w, d, c: Math.cos(b.rot), s: Math.sin(b.rot) }; } }
  private plot(b: Bld) { const l = DEF[b.def].lot, m = Math.hypot(l[0], l[1]) * 4; this.net.land.touch([b.x - m, b.z - m, b.x + m, b.z + m]); }
  /** Heights of the natural ground under a plot against its own level: the largest gap, and how much the road falls along its front. */
  private lie(d: Def, x: number, z: number, y: number, rot: number, e: Edge, s: number): { gap: number; fall: number } {
    const L = this.net.land, W = d.lot[0] * 4, D = d.lot[1] * 4, c = Math.cos(rot), n = Math.sin(rot), nu = Math.max(1, Math.ceil(W / 6)), nv = Math.max(1, Math.ceil(D / 6)); let gap = 0; for (let i = -nu; i <= nu; i++) for (let j = -nv; j <= nv; j++) { const u = W * i / nu, v = D * j / nv; gap = Math.max(gap, Math.abs(L.nat(x + u * c + v * n, z - u * n + v * c) - y)); }
    return { gap, fall: Math.abs(this.net.at(e, s - W).y - this.net.at(e, s + W).y) };
  }
  /** How far earth may be moved at a place: not at all beside roads and houses, freely 14 m away. */
  private loose = (x: number, z: number): number => {
    let f = 1; for (const e of this.net.near(x, z, 64)) { const d = this.net.nearest(e, x, z).d - this.net.type(e).width / 2; if (d < 18) f = Math.min(f, clamp((d - 7) / 11)); if (!f) return 0; }
    for (let a = 0; a < 8; a++) for (const r of [6, 13]) { const k = ras(x + Math.cos(a * .785) * r, z + Math.sin(a * .785) * r); if (k >= 0 && this.net.bld[k]) return r < 7 ? 0 : Math.min(f, .3); } const k = ras(x, z); return k >= 0 && this.net.bld[k] ? 0 : f;
  };
  /** Moves earth under a brush and pays for it. False when the money has run out. */
  terraform(x: number, z: number, r: number, mode: Brush, power: number, level = 0): boolean {
    if (!this.can(1)) return false; const v = this.net.land.dig(x, z, r, mode, power, level, this.loose), cost = v * EARTH; if (cost && !this.free) this.exp('epitkezes', cost); this.net.land.settle(); return true;
  }
  /** After a stroke of the digger: plots beside the roads around are measured again. */
  regrade(x0: number, z0: number, x1: number, z1: number) { for (const e of this.net.all()) if (e.box[0] < x1 + 60 && e.box[2] > x0 - 60 && e.box[1] < z1 + 60 && e.box[3] > z0 - 60) this.net.dirtyE.add(e.id); this.commit(); }

  // ---- running public transport ---------------------------------------------------
  /** Opens a line with two vehicles. Returns the reason when it cannot. */
  newLine(mode: Mode, stops: number[], loop = false, bends?: Line['bends']): Line | string {
    if (!this.open(MODES[mode].unlock)) return `${MODES[mode].unlock} lakosnál nyílik meg`; if (new Set(stops).size < 2) return 'Legalább két megálló kell';
    const l = this.tr.addLine(mode, stops); l.loop = loop; l.n = 2; this.tr.route(l); if (bends?.length) { l.bends = bends; this.tr.route(l); } const cost = this.vehCost(l) * 2, dig = this.tr.digging(l) * TUNNEL;
    if (!l.ok) { this.tr.lines[l.id] = undefined; return mode === 'vonat' ? 'Az állomásokat nem köti össze sín. A vágány legyen legfeljebb 50 méterre az állomástól.' : mode === 'hajo' ? 'A két hajóállomást nem köti össze víz' : 'A megállók között nincs járható útvonal'; } if (!this.pay('epitkezes', cost + dig)) { this.tr.lines[l.id] = undefined; return dig ? `Nincs elég pénz: az alagút ${fmt(dig)}, a járművek ${fmt(cost)}` : 'Nincs elég pénz a járművekre'; }
    this.emit({ t: 'line' }); return l;
  }
  /** Price of one more vehicle; a depot of their own makes them cheaper. */
  vehCost(l: Line, id = l.veh) { const v = VEHICLES[l.mode].find(q => q.id === id) ?? this.tr.vehicle(l); return v.cost * (1 - .15 * (this.tr.cover[l.mode] ?? 0)); }
  /** Running cost of a line per hour. */
  lineCost(l: Line) { return l.on ? l.n * this.tr.vehicle(l).upkeep * 2.6 * this.bud.kozlek / 100 * (1 - .2 * (this.tr.cover[l.mode] ?? 0)) * (l.night ? 1.25 : 1) : 0; }
  /** The stop at the edge of the map where a mode leaves for the region; made on demand. */
  gate(mode: Mode): Stop | null {
    if (mode !== 'busz' && mode !== 'vonat') return null; for (const s of this.tr.allStops()) if (s.ext && s.mode === mode) return s;
    for (const n of this.net.allNodes()) if (n.ext) for (const id of n.e) { const e = this.net.edges[id]!; if (!this.tr.fits(mode, e)) continue; const at = e.a === n.id ? Math.min(8, e.len / 2) : Math.max(e.len - 8, e.len / 2), p = this.net.at(e, at), s = this.tr.addStop(mode, id, at, p.x, p.z, 'Vidék'); s.ext = true; return s; } return null;
  }
  /** Stations a regional line can start from. */
  terminals(mode: Mode): Stop[] { const id = mode === 'vonat' ? 'vasutallomas' : 'buszpalyaudvar'; return [...this.tr.allStops()].filter(s => s.mode === mode && s.b !== undefined && this.blds[s.b]?.def === id); }
  /** Starts a bus or train service between a station and the neighbouring towns. */
  newRegional(mode: 'busz' | 'vonat'): Line | string {
    const L = this.terminals(mode); if (!L.length) return mode === 'vonat' ? 'Előbb építs vasútállomást' : 'Előbb építs buszpályaudvart'; const used = new Set([...this.tr.allLines()].filter(l => this.tr.regional(l)).flatMap(l => l.stops)), G = this.gate(mode); if (!G) return 'Nincs országos kapcsolat';
    let why = ''; for (const s of [...L].sort((a, b) => Number(used.has(a.id)) - Number(used.has(b.id)))) { const l = this.newLine(mode, [G.id, s.id]); if (typeof l === 'string') { why ||= l; continue; } l.name = `${mode === 'vonat' ? 'IC' : 'V'}${[...this.tr.allLines()].filter(q => q.mode === mode && this.tr.regional(q)).length}`; l.color = mode === 'vonat' ? '#2b5fa8' : '#d9862c'; l.price = mode === 'vonat' ? 1000 : 800; return l; }
    this.dropStop(G.id); return why.startsWith('Nincs elég') || why.includes('lakosnál') ? why : mode === 'vonat' ? 'Az állomást nem köti össze sín a térkép szélén érkező vasúttal' : 'A pályaudvarról nem jut ki busz az autópályára';
  }
  setFleet(l: Line, n: number): string | null { n = clamp(Math.round(n), 1, 30); const c = this.vehCost(l), d = n - l.n; if (d > 0 && !this.pay('epitkezes', c * d)) return 'Nincs elég pénz'; if (d < 0 && !this.free) this.money += -d * c * .4; l.n = n; this.emit({ t: 'line' }); return null; }
  setVehicle(l: Line, id: string): string | null { const v = VEHICLES[l.mode].find(q => q.id === id), o = this.tr.vehicle(l); if (!v || v === o) return null; if (!this.pay('epitkezes', Math.max(0, this.vehCost(l, id) - o.cost * .4) * l.n)) return 'Nincs elég pénz'; l.veh = id; this.tr.route(l); this.emit({ t: 'line' }); return null; }
  dropLine(l: Line) { if (!this.free) this.money += l.n * this.tr.vehicle(l).cost * .4; this.tr.lines[l.id] = undefined; for (const id of l.stops) this.dropStop(id); this.emit({ t: 'line' }); }
  /** Removes a street-side stop that no line uses any more. */
  dropStop(id: number) { const s = this.tr.stops[id]; if (s && s.b === undefined && ![...this.tr.allLines()].some(l => l.stops.includes(id))) { this.tr.removeStop(id); this.emit({ t: 'line' }); } }
  retype(e: Edge, t: RoadType): string | null {
    if (e.t === t.id) return 'Ez már ilyen típusú'; if (isRing(this.net.type(e))) return 'A körforgalom a csomópont paneljén alakítható át'; if (this.nodeExt(e)) return 'Az országos hálózat nem alakítható át';
    const old = this.net.type(e), cost = Math.max(0, t.cost - old.cost * .5) * e.len, hit = t.width > old.width ? this.net.widen(e, t) : [];
    if (hit.some(i => this.blds[i]?.own)) return 'Egy épület útban van a szélesebb útnak'; if (!this.pay('epitkezes', cost)) return 'Nincs elég pénz';
    for (const i of hit) this.remove(i); this.net.retype(e.id, t.id); this.commit(); return null;
  }
  nodeExt(e: Edge) { return !!(this.net.nodes[e.a]?.ext || this.net.nodes[e.b]?.ext); }
  flip(e: Edge) { if (isRing(this.net.type(e))) return; this.net.retype(e.id, e.t, true); for (const b of this.all()) if (b.e === e.id) b.s = e.len - b.s; for (const s of this.tr.allStops()) if (s.e === e.id) s.s = e.len - s.s; this.commit(); }
  razeRoad(id: number): boolean { const e = this.net.edges[id]; if (!e || this.nodeExt(e)) return false; const r = this.net.ring(id); if (r) { for (const i of r.edges) { if (!this.free) this.money += this.net.type(this.net.edges[i]!).cost * this.net.edges[i]!.len * .25; this.net.removeEdge(i); } this.commit(); return true; } if (!this.free) this.money += this.net.type(e).cost * e.len * .25; this.net.removeEdge(id); this.commit(); return true; }

  // ---- buildings ---------------------------------------------------------------
  private attach(b: Bld) { const D = DEF[b.def].lot[1] * 4, fx = b.x + Math.sin(b.rot) * D, fz = b.z + Math.cos(b.rot) * D, p = this.net.pickEdge(fx, fz, 16); b.e = p ? p.e.id : -1; b.s = p ? p.s : 0; }
  private foot(d: Def, x: number, z: number, rot: number, inset = .8): number[] | null {
    const W = d.lot[0] * 4 - inset, D = d.lot[1] * 4 - inset, c = Math.cos(rot), s = Math.sin(rot), out = new Set<number>();
    for (let i = -W; i <= W + .01; i += W / Math.ceil(W / .75)) for (let j = -D; j <= D + .01; j += D / Math.ceil(D / .75)) { const k = ras(x + i * c + j * s, z - i * s + j * c); if (k < 0) return null; out.add(k); }
    return [...out];
  }
  /** The place of a building at one side of a road, set back far enough that a bend does not cut into its front. */
  private stand(d: Def, e: Edge, s: number, side: 1 | -1): { x: number; y: number; z: number; rot: number } {
    const p = this.net.at(e, s), [rx, rz] = right(p.dx, p.dz), nx = rx * side, nz = rz * side, half = this.net.type(e).width / 2 + .2, W = d.lot[0] * 4 - .3; let back = 0;
    for (let i = -4; i <= 4; i++) { const u = W * i / 4; back = Math.max(back, half - this.net.nearest(e, p.x + nx * half + p.dx * u, p.z + nz * half + p.dz * u).d); }
    const off = half + (back > .05 ? Math.min(7, back * 1.15) : 0) + d.lot[1] * 4; return { x: p.x + nx * off, y: p.y, z: p.z + nz * off, rot: Math.atan2(-nx, -nz) };
  }
  /** Exact overlap of a footprint with roads and other buildings; null outside the map. */
  private clash(d: Def, x: number, z: number, rot: number): { road: boolean; ids: number[] } | null {
    const c = Math.cos(rot), s = Math.sin(rot), W = d.lot[0] * 4 - .3, D = d.lot[1] * 4 - .3, near = this.foot(d, x, z, rot, -2.2); if (!near) return null; const ids = new Set<number>();
    for (const k of near) { const id = this.net.bld[k]; if (!id || ids.has(id)) continue; const b = this.blds[id]; if (!b) continue; const l = DEF[b.def].lot, w2 = l[0] * 4 - .3, d2 = l[1] * 4 - .3, c2 = Math.cos(b.rot), s2 = Math.sin(b.rot), dx = b.x - x, dz = b.z - z;
      let apart = false; for (const [ax, az] of [[c, -s], [s, c], [c2, -s2], [s2, c2]]) { const r = W * Math.abs(ax * c - az * s) + D * Math.abs(ax * s + az * c) + w2 * Math.abs(ax * c2 - az * s2) + d2 * Math.abs(ax * s2 + az * c2); if (Math.abs(dx * ax + dz * az) >= r) { apart = true; break; } } if (!apart) ids.add(id); }
    const nu = Math.ceil(W / .75), nv = Math.ceil(D / .75); for (let i = -nu; i <= nu; i++) for (let j = -nv; j <= nv; j++) { const u = W * i / nu, v = D * j / nv; if (this.net.onRoad(x + u * c + v * s, z - u * s + v * c)) return { road: true, ids: [...ids] }; }
    return { road: false, ids: [...ids] };
  }
  /** Where a building would stand for a cursor position, snapped to the nearest road. */
  aim(d: Def, x: number, z: number): { ok: boolean; why: string; x: number; y: number; z: number; rot: number; e: number; s: number; doomed: number[] } {
    const L = this.net.land, no = (why: string, o = {}) => ({ ok: false, why, x, y: L.deck(x, z), z, rot: 0, e: -1, s: 0, doomed: [], ...o }), D = d.lot[1] * 8;
    let best: { e: Edge; s: number; d: number; side: 1 | -1 } | null = null;
    for (const e of this.net.near(x, z, D + 40)) { const t = this.net.type(e); if (t.cat === 'palya' || t.rail || (!L.on && (e.py[0] > .5 || e.py[e.n] > .5))) continue; const q = this.net.nearest(e, x, z); if (L.on) { const p = this.net.at(e, q.s); if (!L.beside(p.x, p.z, p.y)) continue; } const dd = Math.abs(q.d - t.width / 2 - D / 2); if (q.d < D + t.width / 2 + 24 && (!best || dd < best.d)) best = { e, s: q.s, d: dd, side: q.side }; }
    if (!best) return no('Út mellé kell építeni');
    const e = best.e, W = d.lot[0] * 4, s = e.len > 2 * W ? clamp(best.s, W + Math.max(1, e.cutA * .6), e.len - W - Math.max(1, e.cutB * .6)) : e.len / 2, { x: X, y: Y, z: Z, rot } = this.stand(d, e, s, best.side), at = { x: X, y: Y, z: Z, rot, e: e.id, s };
    const hit = this.clash(d, X, Z, rot); if (!hit || !inMap(X, Z, 12)) return no('A térkép szélén kívül', at);
    if (hit.road) return no('Út van a helyén', at); if (hit.ids.some(id => this.blds[id]?.own)) return no('Foglalt terület', at);
    let wet = 1e9; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = X + (i * Math.cos(rot) * W + j * Math.sin(rot) * D / 2), b = Z + (-i * Math.sin(rot) * W + j * Math.cos(rot) * D / 2); if (dip(this.map, a, b) < -.3) return no('Vízben nem lehet építeni', at); wet = Math.min(wet, shore(this.map, X - Math.sin(rot) * D / 2, Z - Math.cos(rot) * D / 2)); }
    if (d.stats.needsWater && wet > 34) return no('Vízpartra kell építeni, a víz felé háttal', at);
    if (L.on) { const q = this.lie(d, X, Z, Y, rot, e, s); if (q.fall > 4.2) return no('Túl lejtős itt az utca ehhez az épülethez', at); if (q.gap > 7.5) return no('Túl meredek a telek. Egyengesd el a Terep eszközzel', at); }
    return { ok: true, why: '', ...at, doomed: hit.ids };
  }
  price(d: Def, custom: Partial<Params> = {}): number { const p = params(d, custom); return Math.round(d.cost * (.4 + .6 * p.floors / d.floors[0]) * p.sx * (1 + p.mods.reduce((s, m) => s + (MODS[m]?.cost ?? 0), 0))); }
  place(d: Def, x: number, z: number, custom: Partial<Params> = {}): Bld | string {
    const a = this.aim(d, x, z); if (!a.ok) return a.why; const free = (this.gift[d.id] ?? 0) > 0; if (!free && !this.open(d.unlock)) return `${d.unlock} lakosnál nyílik meg`;
    if (free) this.gift[d.id]--; else if (!this.pay('epitkezes', this.price(d, custom))) return 'Nincs elég pénz';
    for (const i of a.doomed) this.remove(i);
    const b = this.spawn(d, a.x, a.y, a.z, a.rot, a.e, a.s, true, custom); this.net.land.settle(); this.dirty = true; this.station(b); return b;
  }
  private station(b: Bld) { const m = DEF[b.def].stats.station; if (m && (MODES[m].station || b.def === 'buszpalyaudvar')) { const s = this.tr.addStop(m, b.e, b.s, b.x, b.z, b.name ?? this.stopName(b.e), b.id); if (m === 'vonat') this.railStop(s); if (m === 'hajo') { s.x -= Math.sin(b.rot) * 32; s.z -= Math.cos(b.rot) * 32; } this.emit({ t: 'line' }); } }
  private streets = ['Fő', 'Kossuth', 'Petőfi', 'Duna', 'Vasút', 'Liget', 'Malom', 'Rózsa', 'Akácfa', 'Széchenyi', 'Híd', 'Templom', 'Kertész', 'Bajcsy', 'Jókai', 'Ady', 'Bartók', 'Ibolya', 'Szőlő', 'Kikötő', 'Révész', 'Gát', 'Mikszáth', 'Arany János', 'Gyár', 'Harang', 'Napsugár', 'Cseresznye', 'Kálvin', 'Tisza', 'Bem', 'Dózsa', 'Radnóti', 'Hajnal', 'Platán'];
  /** Streets keep one name through junctions, for as long as they run on more or less straight. */
  private named = { v: -1, of: new Map<number, string>() };
  street(e: number): string {
    const N = this.net, E = N.edges[e]; if (!E) return 'Névtelen'; const t = N.type(E); if (this.named.v !== N.version) {
      const up = new Map<number, number>(), root = (i: number): number => { while (up.has(i)) i = up.get(i)!; return i; }, of = new Map<number, string>(), votes = new Map<number, Map<string, number>>();
      for (const n of N.allNodes()) { const L = n.e.map(i => ({ i, d: N.out(N.edges[i]!, n.id), t: N.type(N.edges[i]!) })), P = L.flatMap((p, k) => L.slice(k + 1).map(q => ({ a: p.i, b: q.i, s: -(p.d[0] * q.d[0] + p.d[1] * q.d[1]) - (p.t.cat === q.t.cat ? 0 : .3) }))).filter(p => p.s > .8 || (L.length === 2 && p.s > .2)).sort((p, q) => q.s - p.s), used = new Set<number>(); for (const p of P) { if (used.has(p.a) || used.has(p.b)) continue; used.add(p.a); used.add(p.b); const a = root(p.a), b = root(p.b); if (a !== b) up.set(a, b); } }
      for (const q of N.all()) { const r = root(q.id), h = Math.abs(Math.round(q.cx / 90) * 31 + Math.round(q.cz / 90) * 17), w = this.streets[h % this.streets.length], V = votes.get(r) ?? new Map<string, number>(); V.set(w, (V.get(w) ?? 0) + q.len); votes.set(r, V); } for (const q of N.all()) of.set(q.id, [...votes.get(root(q.id))!].reduce((p, v) => v[1] > p[1] ? v : p)[0]); this.named = { v: N.version, of }; }
    return `${this.named.of.get(e) ?? this.streets[0]} ${t.cat === 'fout' ? 'út' : t.cat === 'gyalogos' ? 'sétány' : t.cat === 'palya' ? 'pálya' : 'utca'}`;
  }
  private stopName(e: number) { return this.street(e).replace(/ (út|utca|sétány|pálya)$/, (_m, k) => k === 'utca' ? ' utca' : k === 'út' ? ' út' : ''); }
  private spawn(d: Def, x: number, y: number, z: number, rot: number, e: number, s: number, own: boolean, custom: Partial<Params> = {}, lk = 0): Bld {
    const b: Bld = { id: this.blds.length, def: d.id, x, y, z, rot, e, s, look: lk, custom, level: 1, own, pop: 0, work: 0, edu: this.edu, hap: 60, xp: 0, age: 0, built: 0, eff: 1, prob: [], fire: 0, bad: 0, dead: false, cust: 0, cov: SVC_IDS.map(() => 0), load: 0, cells: this.foot(d, x, z, rot) ?? [] };
    this.blds.push(b); for (const k of b.cells) if (!this.net.bld[k]) this.net.bld[k] = b.id; this.plot(b); this.emit({ t: 'bld+', id: b.id }); return b;
  }
  remove(id: number) {
    const b = this.blds[id]; if (!b) return; for (const k of b.cells) if (this.net.bld[k] === id) this.net.bld[k] = 0;
    for (const s of [...this.tr.allStops()]) if (s.b === id) { this.tr.removeStop(s.id); this.emit({ t: 'line' }); }
    this.blds[id] = undefined; this.plot(b); this.dirty = true; this.emit({ t: 'bld-', id });
  }
  raze(id: number) { const b = this.blds[id]; if (!b) return; if (b.own && !this.free) this.money += DEF[b.def].cost * .3; this.remove(id); this.net.land.settle(); this.vacancies(); }
  looks(b: Bld): Partial<Params> { const d = this.dist[g2(b.x, b.z)], st = d ? this.districts.find(q => q.id === d)?.style ?? 'vegyes' : 'vegyes'; return { ...look(DEF[b.def], st, b.look), ...b.custom, level: b.level }; }
  setCustom(b: Bld, c: Partial<Params>): string | null {
    const d = DEF[b.def], old = this.price(d, { ...this.looks(b), ...b.custom }), now = this.price(d, { ...this.looks(b), ...b.custom, ...c }), cost = Math.max(0, now - old); if (cost && !this.pay('epitkezes', cost)) return 'Nincs elég pénz';
    b.custom = { ...b.custom, ...c }; if (cost > d.cost * .2) b.built = Math.min(b.built, .5); this.dirty = true; this.emit({ t: 'bld~', id: b.id }); return null;
  }
  addMod(b: Bld, m: string): string | null { const has = b.custom.mods ?? []; return this.setCustom(b, { mods: has.includes(m) ? has.filter(q => q !== m) : [...has, m] }); }
  upCost(b: Bld) { return Math.round(DEF[b.def].cost * (b.own ? .4 : .3) * b.level + 10); }
  upgrade(b: Bld): string | null { if (b.level >= 5) return 'Elérte a legmagasabb szintet'; if (!this.pay('epitkezes', this.upCost(b))) return 'Nincs elég pénz'; this.levelUp(b); return null; }
  private levelUp(b: Bld) { const d = DEF[b.def]; b.level++; b.xp = 0; if (!b.own && b.custom.floors === undefined && d.floors[2] > d.floors[0] && b.level > 1) b.custom = { ...b.custom, floors: Math.min(d.floors[2], d.floors[0] + Math.round((d.floors[2] - d.floors[0]) * (b.level - 1) / 5)) }; this.dirty = true; this.emit({ t: 'bld~', id: b.id }); }
  /** Capacity multiplier from floors, width, modules and level. */
  mul(b: Bld): number { const d = DEF[b.def], p = params(d, b.custom); return p.floors / d.floors[0] * p.sx * (1 + p.mods.reduce((s, m) => s + (MODS[m]?.cap ?? 0), 0)) * (1 + .22 * (b.level - 1)); }
  mod(b: Bld, k: 'power' | 'beauty' | 'tourism' | 'soil'): number { return (b.custom.mods ?? []).reduce((s, m) => s + (MODS[m]?.[k] ?? 0), 0); }
  capHome(b: Bld) { return b.dead ? 0 : Math.round((DEF[b.def].stats.homes ?? 0) * 2.5 * this.mul(b)); }
  capJob(b: Bld) { return b.dead ? 0 : Math.round((DEF[b.def].stats.jobs ?? 0) * this.mul(b)); }
  budOf(b: Bld): number { const c = DEF[b.def].cat; return c === 'lako' || c === 'keresk' || c === 'iroda' || c === 'ipar' ? 1 : (this.bud[c as BudKey] ?? 100) / 100; }
  upkeep(b: Bld): number { if (!b.own || b.off) return b.own ? DEF[b.def].upkeep * .15 : 0; return DEF[b.def].upkeep * this.budOf(b) * (.3 + .7 * clamp(b.load)) * (1 + .15 * (b.level - 1)) * (.6 + .4 * this.mul(b) / (1 + .22 * (b.level - 1))); }

  // ---- zoning, districts --------------------------------------------------------
  zoneOf(x: number, z: number): number { const i = Math.floor((x + HALF) / 4), j = Math.floor((z + HALF) / 4); return i < 0 || j < 0 || i >= ZN || j >= ZN ? 0 : this.zone[j * ZN + i]; }
  private stamp(x: number, z: number, v: number) { const i = Math.floor((x + HALF) / 4), j = Math.floor((z + HALF) / 4); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const p = i + a, q = j + b; if (p >= 0 && q >= 0 && p < ZN && q < ZN && Math.hypot((p + .5) * 4 - HALF - x, (q + .5) * 4 - HALF - z) < 3.7) this.zone[q * ZN + p] = v; } }
  paint(x: number, z: number, r: number, zone: Zone | null, empty = false): number { const v = zone ? ZONE_IDS.indexOf(zone) + 1 : 0; let n = 0; for (const e of this.net.near(x, z, r + 70)) for (const c of e.cols) for (let j = 0; j < c.n; j++) { const [a, b] = this.net.cell(c, j); if (Math.hypot(a - x, b - z) <= r && (empty ? !this.zoneOf(a, b) : this.zoneOf(a, b) !== v)) { this.stamp(a, b, v); n++; } } if (n) { this.emit({ t: 'zone' }); this.vacancies(); } return n; }
  /** Zone both sides (or one side) of a road, to the given depth. */
  paintRoad(e: Edge, side: 0 | 1 | -1, zone: Zone | null, depth = 6): number { const v = zone ? ZONE_IDS.indexOf(zone) + 1 : 0; let n = 0; for (const c of e.cols) if (!side || c.side === side) for (let j = 0; j < Math.min(depth, c.n); j++) { const [a, b] = this.net.cell(c, j); if (this.zoneOf(a, b) !== v) { this.stamp(a, b, v); n++; } } if (n) { this.emit({ t: 'zone' }); this.vacancies(); } return n; }
  district(x: number, z: number): District | undefined { const d = this.dist[g2(x, z)]; return d ? this.districts.find(q => q.id === d) : undefined; }
  addDistrict(): District { const id = Math.max(0, ...this.districts.map(d => d.id)) + 1, pal = ['#e07a5f', '#3d85c6', '#81b29a', '#f2cc8f', '#9b72cf', '#d1498b', '#5aa9a3', '#c9a227'], nm = ['Belváros', 'Újtelep', 'Vízivár', 'Kertváros', 'Gyárnegyed', 'Tabán', 'Ligetváros', 'Óhegy', 'Révfalu', 'Zugló']; const d = { id, name: nm[(id - 1) % nm.length], color: pal[(id - 1) % pal.length], style: 'vegyes', policies: [] }; this.districts.push(d); return d; }
  paintDistrict(x: number, z: number, r: number, id: number) { const t = new Set<number>(); for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) if (Math.hypot((i + .5) * CELL - HALF - x, (j + .5) * CELL - HALF - z) <= r && this.dist[j * GRID + i] !== id) { this.dist[j * GRID + i] = id; t.add(j * GRID + i); } if (t.size) for (const b of this.all()) if (!b.own && t.has(g2(b.x, b.z))) this.emit({ t: 'bld~', id: b.id }); }
  setStyle(d: District, style: string) { d.style = style; for (const b of this.all()) if (!b.own && this.dist[g2(b.x, b.z)] === d.id) this.emit({ t: 'bld~', id: b.id }); }
  toggle(id: string, d?: District): string | null { const p = POLICY[id]; if (!this.open(p.unlock)) return `${p.unlock} lakosnál nyílik meg`; const L = d ? d.policies : this.policies, i = L.indexOf(id); if (i >= 0) L.splice(i, 1); else L.push(id); this.sumFx(); return null; }
  private sumFx() { const o: Partial<Record<Fx, number>> = {}; for (const id of this.policies) for (const [k, v] of Object.entries(POLICY[id]?.fx ?? {})) o[k as Fx] = (o[k as Fx] ?? 0) + v; this.fxG = o; }
  /** Combined policy effect at a place (city-wide plus district). */
  fx(k: Fx, x?: number, z?: number): number { let v = this.fxG[k] ?? 0; if (x !== undefined && this.districts.length) { const d = this.district(x, z!); if (d) for (const id of d.policies) if (!this.policies.includes(id)) v += POLICY[id]?.fx[k] ?? 0; } return v; }

  private vacancies() {
    for (const k of ZONE_IDS) this.vac[k] = [];
    for (const e of this.net.all()) for (const c of e.cols) { const [x, z] = this.net.cell(c, 0), v = this.zoneOf(x, z); if (v && !this.net.bld[ras(x, z)]) this.vac[ZONE_IDS[v - 1]].push(c); }
  }
  private grow(zone: Zone): boolean {
    const V = this.vac[zone]; if (!V.length) return false;
    const c0 = V[this.rand() * V.length | 0], e = this.net.edges[c0.e]; if (!e || !e.cols.includes(c0)) return false;
    const zi = ZONE_IDS.indexOf(zone) + 1, depth = (c: Col) => { let n = 0; for (; n < c.n; n++) { const [x, z] = this.net.cell(c, n); if (this.zoneOf(x, z) !== zi || this.net.bld[ras(x, z)]) break; } return n; };
    const side = e.cols.filter(c => c.side === c0.side), run = [c0]; let D = depth(c0); if (!D) return false; const ds = [D];
    for (const dir of [1, -1]) for (let i = c0.i + dir; run.length < 8; i += dir) { const c = side.find(q => q.i === i), n = c ? depth(c) : 0; if (!c || !n) break; if (dir > 0) { run.push(c); ds.push(n); } else { run.unshift(c); ds.unshift(n); } }
    const opts: [Def, number][] = []; for (const d of DEFS) if (d.zone === zone && this.open(d.unlock) && d.lot[0] <= run.length) for (let i = 0; i + d.lot[0] <= run.length; i++) if (Math.min(...ds.slice(i, i + d.lot[0])) >= d.lot[1]) { opts.push([d, i]); break; }
    if (!opts.length) return false;
    const wgt = opts.map(([d]) => (1 + d.lot[0] * d.lot[1] * .12) * (d.unlock ? 1 + Math.min(1, this.best / (d.unlock * 6)) : .9)), tot = wgt.reduce((a, b) => a + b, 0); let r = this.rand() * tot, k = 0; while (k < wgt.length - 1 && (r -= wgt[k]) > 0) k++;
    const [d, at] = opts[k], cs = run.slice(at, at + d.lot[0]), s = (cs[0].s + cs[cs.length - 1].s) / 2, { x, y, z, rot } = this.stand(d, e, s, c0.side), hit = this.clash(d, x, z, rot);
    if (!hit || hit.road || hit.ids.length) return false; if (this.net.land.on) { const q = this.lie(d, x, z, y, rot, e, s); if (q.gap > STEEP + .6 || q.fall > 3.4) return false; }
    this.spawn(d, x, y, z, rot, e.id, s, false, {}, this.rand() * 8 | 0); this.vac[zone] = V.filter(c => !cs.includes(c)); return true;
  }

  // ---- networks and services ------------------------------------------------------
  private compOf(b: Bld): number { const e = this.net.edges[b.e]; return e ? this.comp[e.a] : -1; }
  private utilities() {
    this.comp = this.net.components(); const S = new Map<number, { ps: number; pd: number; ws: number; wd: number; ss: number; sd: number; own: Bld[] }>(), get = (c: number) => { let q = S.get(c); if (!q) S.set(c, q = { ps: 0, pd: 0, ws: 0, wd: 0, ss: 0, sd: 0, own: [] }); return q; };
    let gs = 0, gd = 0; const wind = .75 + .25 * Math.sin(this.clock * .7) * Math.sin(this.clock * .23 + 1), sun = .72 + .28 * Math.sin(dial(this.clock) / 360 * 6.28 - 1.5);
    for (const b of this.all()) {
      if (b.built < 1) continue; const d = DEF[b.def], c = this.compOf(b); if (c < 0) continue; const q = get(c), st = d.stats, m = this.mul(b) * this.budOf(b) ** .7 * (b.off ? 0 : 1), use = (st.use ?? 1);
      if (st.power) { q.ps += st.power * m * (d.id === 'szelturbina' ? wind : d.id === 'naperomu' ? sun : 1); q.own.push(b); } if (st.water) { q.ws += st.water * m; q.own.push(b); } if (st.sewage) { q.ss += st.sewage * m; q.own.push(b); } if (st.garbage) gs += st.garbage * m;
      const act = b.pop + b.work * .8 + (d.stats.jobs ?? 0) * .1; q.pd += act * .0085 * use * (1 + this.fx('power', b.x, b.z) + this.mod(b, 'power')); q.wd += act * .032 * use * (1 + this.fx('water', b.x, b.z)); q.sd += act * .032 * use; gd += act * .028 * (1 + this.fx('garbage', b.x, b.z));
    }
    this.sup.clear(); const u = this.util = { power: [0, 0], water: [0, 0], sewage: [0, 0], garbage: [gs, gd] };
    for (const [c, q] of S) { this.sup.set(c, { p: q.pd ? clamp(q.ps / q.pd) : 1, w: q.wd ? clamp(q.ws / q.wd) : 1, s: q.sd ? clamp(q.ss / q.sd) : 1 }); u.power[0] += q.ps; u.power[1] += q.pd; u.water[0] += q.ws; u.water[1] += q.wd; u.sewage[0] += q.ss; u.sewage[1] += q.sd; for (const b of q.own) { const st = DEF[b.def].stats; b.load = st.power ? q.pd / (q.ps || 1) : st.water ? q.wd / (q.ws || 1) : q.sd / (q.ss || 1); } }
    this.trash = clamp(this.trash + (gd - gs) * .02 / Math.max(20, gd), 0, 1);
  }
  private services() {
    const N = this.net.edges.length, popE = new Float32Array(N); for (const b of this.all()) if (b.e >= 0) popE[b.e] += b.pop + b.work * .25;
    this.cov = SVC_IDS.map(() => new Float32Array(N)); const w = (e: Edge) => e.len;
    for (const b of this.all()) for (const sv of [DEF[b.def].stats.svc, DEF[b.def].stats.svc2]) {
      if (!sv || b.built < 1 || b.off || b.dead) continue; const [k, cap, reach] = sv, e = this.net.edges[b.e], si = SVC_IDS.indexOf(k); if (!e || !cap) continue;
      const lvl = 1 + .06 * (b.level - 1), R = reach * lvl, r = this.net.search([[e.a, b.s], [e.b, e.len - b.s]], w, R), C = this.cov[si], sup = this.sup.get(this.compOf(b)), eff = this.budOf(b) ** .7 * (sup ? .3 + .7 * Math.min(sup.p, sup.w) : .3) * (b.own ? .4 + .6 * clamp(b.work / Math.max(1, this.capJob(b))) : 1);
      const hit: [number, number][] = []; let load = 0;
      for (const n of this.net.allNodes()) if (r.d[n.id] < R) for (const id of n.e) { const E = this.net.edges[id]!; if (n.id === (r.d[E.a] <= r.d[E.b] ? E.a : E.b)) { const f = clamp(1.25 * (1 - ((r.d[n.id] + E.len / 2) / R) ** 2)); if (f > 0) { hit.push([id, f]); load += popE[id] * f * SVCS[k].need; } } }
      if (!hit.some(h => h[0] === e.id)) { hit.push([e.id, 1]); load += popE[e.id] * SVCS[k].need; }
      b.load = load / Math.max(1, cap * this.mul(b)); const f = eff * Math.min(1, cap * this.mul(b) / Math.max(1, load)); for (const [id, q] of hit) C[id] = Math.min(1, C[id] + q * f);
    }
  }
  private fields() {
    const so = new Float32Array(GRID * GRID), no = new Float32Array(GRID * GRID), be = new Float32Array(GRID * GRID), de = new Float32Array(GRID * GRID), cv = new Float32Array(GRID * GRID), cn = new Float32Array(GRID * GRID), ce = new Float32Array(GRID * GRID);
    const spread = (F: Float32Array, x: number, z: number, v: number, R: number) => { const i0 = (x + HALF) / CELL - .5, j0 = (z + HALF) / CELL - .5, r = Math.ceil(R / CELL); for (let j = Math.max(0, Math.round(j0) - r); j <= Math.min(GRID - 1, Math.round(j0) + r); j++) for (let i = Math.max(0, Math.round(i0) - r); i <= Math.min(GRID - 1, Math.round(i0) + r); i++) { const d = Math.hypot(i - i0, j - j0) * CELL; if (d < R) F[j * GRID + i] += v * (1 - d / R); } };
    for (const b of this.all()) { const s = DEF[b.def].stats, on = b.off || b.dead ? .1 : .35 + .65 * clamp(b.eff); if (s.soil) spread(so, b.x, b.z, s.soil * 2.6 * on * (1 + this.fx('soil', b.x, b.z)) * (1 + this.mod(b, 'soil')), 190 + s.soil * 5); if (s.noise) spread(no, b.x, b.z, s.noise * 3 * on * (1 + this.fx('noise', b.x, b.z)), 120 + s.noise * 5); const bt = (s.beauty ?? 0) + this.mod(b, 'beauty') - (b.dead ? 8 : 0); if (bt) spread(be, b.x, b.z, bt * 1.6, 150 + Math.abs(bt) * 4); de[g2(b.x, b.z)] += b.pop + b.work * .7; }
    for (const e of this.net.all()) { const t = this.net.type(e), r = Math.max(...e.vol) / t.cap / Math.max(1, t.fwd), n = Math.max(1, Math.round(e.len / 48)), sv = SVC_IDS.reduce((s, _k, i) => s + (this.cov[i][e.id] ?? 0), 0) / SVC_IDS.length, cr = this.cov[1][e.id] ?? 0; for (let i = 0; i < n; i++) { const p = this.net.at(e, e.len * (i + .5) / n); if (t.noise) spread(no, p.x, p.z, t.noise * (.8 + 5 * Math.min(1.4, r)) * (1 + this.fx('noise', p.x, p.z)), 90); if (r > .3) spread(so, p.x, p.z, t.noise * r * .7, 80); if (t.trees || t.cat === 'gyalogos') spread(be, p.x, p.z, 1.6, 70); const k = g2(p.x, p.z); cv[k] += sv; ce[k] += cr; cn[k]++; } }
    const tr = new Float32Array(GRID * GRID); for (const l of this.tr.allLines()) if (l.ok && l.on) for (const s of l.stops) { const q = this.tr.stops[s]; if (q) spread(tr, q.x, q.z, l.mode === 'busz' ? 5 : 9, 380); }
    const blur = (F: Float32Array) => { const o = new Float32Array(F.length); for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) { let s = 0, n = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const p = i + a, q = j + b; if (p >= 0 && q >= 0 && p < GRID && q < GRID) { const w = a || b ? 1 : 2; s += F[q * GRID + p] * w; n += w; } } o[j * GRID + i] = s / n; } return o; };
    const D = blur(de);
    for (let k = 0; k < GRID * GRID; k++) {
      const x = (k % GRID + .5) * CELL - HALF, z = ((k / GRID | 0) + .5) * CELL - HALF, sh = shore(this.map, x, z), f = .35, m = (F: Float32Array, v: number) => { F[k] += (v - F[k]) * f; };
      m(this.soil, Math.min(100, so[k])); m(this.noise, Math.min(100, no[k])); m(this.beauty, clamp(be[k] + (sh > 0 && sh < 90 ? 8 : 0), -40, 60)); this.dens[k] = D[k];
      const pol = cn[k] ? ce[k] / cn[k] : .1; m(this.crime, clamp(D[k] * .34 * (.5 + 3.5 * Math.max(0, this.unemp - .04)) * (1 - .88 * pol) * (1 + this.fx('crime', x, z)) + (D[k] > 4 ? 6 * (1 - pol) : 0), 0, 100));
      m(this.land, clamp(16 + (cn[k] ? cv[k] / cn[k] : 0) * 52 + this.beauty[k] * .75 + Math.min(16, D[k] * .22) + Math.min(14, tr[k]) - this.soil[k] * .55 - this.noise[k] * .22 - this.crime[k] * .3 + this.net.land.panorama(x, z) * 18 + this.fx('land', x, z), 0, 100));
    }
  }
  at(F: Float32Array, x: number, z: number) { return F[g2(x, z)]; }

  // ---- people and businesses --------------------------------------------------------
  private taxis: Bld[] = []; private calm = new Set<number>();
  /** What depots, taxi ranks and car parks do for the city. */
  private depots() {
    let bus = 0, tram = 0; const n: Partial<Record<Mode, number>> = {}, P: Bld[] = []; this.taxis = [];
    for (const b of this.all()) { if (b.built < 1 || b.off || b.dead) continue; const m = this.mul(b) * this.budOf(b); if (b.def === 'buszgarazs') bus += 30 * m; else if (b.def === 'remiz') tram += 16 * m; else if (b.def === 'taxi') this.taxis.push(b); else if (b.def === 'parkolohaz') P.push(b); }
    for (const l of this.tr.allLines()) n[l.mode] = (n[l.mode] ?? 0) + l.n; const road = (n.busz ?? 0) + (n.troli ?? 0), c = Math.min(1, bus / Math.max(1, road)); this.tr.cover = { busz: c, troli: c, villamos: Math.min(1, tram / Math.max(1, n.villamos ?? 0)) }; this.tr.free = this.policies.includes('ingyenbkv'); this.tr.pass = this.policies.includes('berlet');
    this.calm.clear(); for (const b of P) for (const e of this.net.near(b.x, b.z, 280)) if (this.net.nearest(e, b.x, b.z).d < 280) this.calm.add(e.id);
  }
  /** Vehicles with a place in a depot: how many there are and how many would fit. */
  depotOf(mode: Mode): { fit: number; n: number } | null { if (mode !== 'busz' && mode !== 'troli' && mode !== 'villamos') return null; let fit = 0, n = 0; for (const b of this.all()) if (b.built >= 1 && !b.off && b.def === (mode === 'villamos' ? 'remiz' : 'buszgarazs')) fit += (mode === 'villamos' ? 16 : 30) * this.mul(b) * this.budOf(b); for (const l of this.tr.allLines()) if (mode === 'villamos' ? l.mode === mode : l.mode === 'busz' || l.mode === 'troli') n += l.n; return { fit: Math.round(fit), n }; }

  private labour() {
    let pop = 0, jobs = 0, e = 0, h = 0; const J = [0, 0, 0], W = [0, 0, 0];
    const P = this.pick = { home: [], job: [], shop: [], school: [], fun: [] };
    for (const b of this.all()) {
      const st = DEF[b.def].stats; if (b.pop) { pop += b.pop; e += b.edu * b.pop; h += b.hap * b.pop; const w = b.pop * .52, hi = clamp((b.edu - 1) / 2.2), lo = clamp((1.5 - b.edu) / 1.5); W[2] += w * hi; W[0] += w * lo; W[1] += w * (1 - hi - lo * (1 - 0)) * 1; (P.home as [Bld, number][]).push([b, b.pop]); }
      if (b.built < 1 || b.dead || b.off) continue; const j = this.capJob(b); if (j) { jobs += j; J[(st.edu ?? .5) < .8 ? 0 : (st.edu ?? 0) < 1.8 ? 1 : 2] += j; if (b.e >= 0) (P.job as [Bld, number][]).push([b, j]); }
      if (b.e >= 0) { if (st.shop) (P.shop as [Bld, number][]).push([b, st.shop]); const k = st.svc?.[0]; if (k === 'alap' || k === 'kozep' || k === 'felso') (P.school as [Bld, number][]).push([b, st.svc![1]]); else if (k === 'park' || (st.tourism ?? 0) > 20) (P.fun as [Bld, number][]).push([b, (st.svc?.[1] ?? 100) + (st.tourism ?? 0) * 5]); }
    }
    W[1] = Math.max(0, pop * .52 - W[0] - W[2]); const inb = Math.min(this.region * .35, Math.max(0, jobs - pop * .52)); W[1] += inb; const f = [1, 1, 1], u2 = Math.min(W[2], J[2]); f[2] = J[2] ? u2 / J[2] : 1; let spare = W[2] - u2; const g2s = Math.max(0, J[2] - u2) * .5, a1 = W[1] + spare, u1 = Math.min(a1, J[1] + g2s); f[1] = J[1] ? Math.min(1, u1 / J[1]) : 1; if (J[2] && u1 > J[1]) f[2] = Math.min(1, f[2] + (u1 - J[1]) / J[2]); spare = a1 - u1; const a0 = W[0] + spare, u0 = Math.min(a0, J[0] + Math.max(0, J[1] - u1) * .7); f[0] = J[0] ? Math.min(1, u0 / J[0]) : 1; if (J[1] && u0 > J[0]) f[1] = Math.min(1, f[1] + (u0 - J[0]) / J[1]);
    this.fill = f; let used = u2 + u1 + u0 - inb; if (!inb) used += Math.min(this.region * .35, Math.max(0, pop * .52 - used));   // commuters in, or residents working in the next town
    this.pop = pop; this.jobs = jobs; this.workers = pop * .52; this.unemp = this.workers > 5 ? clamp(1 - used / this.workers) : 0; if (pop) { this.edu = e / pop; this.hap += (h / pop - this.hap) * .5; } this.best = Math.max(this.best, pop);
  }
  private demand() {
    let homes = 0, shop = 0, vacH = 0; const cap: Record<string, number> = {}; for (const b of this.all()) { const d = DEF[b.def]; const h = this.capHome(b); homes += h; vacH += Math.max(0, h - b.pop); shop += (d.stats.shop ?? 0) * (b.dead ? 0 : this.mul(b)); if (d.zone) cap[d.zone] = (cap[d.zone] ?? 0) + this.capJob(b); }
    const spend = this.pop * .62 * (1 + this.fx('shop')) * this.mood + this.tourists * .5, tax = (k: TaxKey, base = 9) => (base - this.tax[k]) * .055, sat = (v: number) => clamp(v, -1, 1);
    const jobNeed = (this.jobs - this.workers * .97) / Math.max(40, this.workers), r = sat(.42 + jobNeed * 1.7 + tax('R') + (this.hap - 55) / 60 + this.fx('growth') * .4 - vacH / Math.max(60, homes) * 2.6 + (this.pop < 300 ? .35 : 0) + this.boom * .15);
    const c = sat((spend - shop) / Math.max(90, shop) * 1.1 + tax('C') + this.boom * .1), free = this.unemp - .035, need = this.fill;
    const good = (gs: Good[]) => gs.reduce((s, k) => s + clamp((this.flow[k].used - this.flow[k].made) / Math.max(4, this.flow[k].made), -.6, 1), 0) / gs.length;
    const i = sat(.12 + free * 5 + good(['etel', 'butor', 'acel', 'elektronika', 'gep']) * .3 + tax('I') - (1 - need[0]) * 1.4 + this.boom * .15), o = sat(-.1 + (this.edu - 1.0) * .75 + free * 3 + tax('O') - (1 - need[2]) * 1.6 + (this.cov[9].length ? .1 : 0) + this.boom * .1), a = sat(.05 + good(['gabona', 'fa']) * .5 + free * 2 + tax('A', 6) - (cap.A ?? 0) / Math.max(60, this.workers) * .8);
    this.dem = { RL: r, RM: this.open(80) ? sat(r + .05) : 0, RH: this.open(800) ? sat(r - .1 + Math.min(.3, this.best / 30000)) : 0, CL: c, CH: this.open(500) ? sat(c - .08) : 0, O: this.open(400) ? o : 0, I: i, A: a };
  }
  private people(b: Bld, dt: number) {
    const d = DEF[b.def], st = d.stats, sup = this.sup.get(this.compOf(b)), e = this.net.edges[b.e], g = g2(b.x, b.z), prob: Problem[] = [];
    for (let i = 0; i < SVC_IDS.length; i++) b.cov[i] = e ? this.cov[i][e.id] ?? 0 : 0;
    const p = sup?.p ?? 0, w = sup?.w ?? 0, s = sup?.s ?? 0; if (!e) prob.push('ut'); else { if (p < .92) prob.push('aram'); if (w < .92) prob.push('viz'); if (s < .8) prob.push('szennyviz'); }
    const trash = this.trash * (1 - .6 * (b.cov[8] ?? 0)); if (trash > .45) prob.push('szemet'); if (b.fire) prob.push('tuz'); if (this.soil[g] > 34 && b.pop) prob.push('szennyezes'); if (this.crime[g] > 38) prob.push('bunozes'); if (this.noise[g] > 48 && b.pop) prob.push('zaj');
    const capH = this.capHome(b), capJ = this.capJob(b);
    if (capH) {
      const c = b.cov, sick = (1 - c[2]) * .5 + this.soil[g] / 120 + this.epidemic * (1 - c[2] * .7) - this.fx('health'); if (sick > .85) prob.push('beteg');
      let h = 50 + 7 * c[2] + 6 * c[3] + 3 * c[4] + 3 * c[5] + 7 * c[6] + 3 * c[0] + 3 * c[1] + 3 * c[9] - this.soil[g] * .4 - this.noise[g] * .14 - this.crime[g] * .24 + clamp(this.beauty[g] * .25, -8, 10) - (this.tax.R - 9) * 2.1 - Math.max(0, this.tax.R - 13) * 2.4 - Math.max(0, this.unemp - .06) * 70 - Math.max(0, this.commute - 24) * .55 - trash * 18 - this.epidemic * 14 * (1 - c[2]) - (b.level - 1) * 2.2 + this.fx('hap', b.x, b.z) + (b.id * 7919 % 9 - 4) + 6 * (this.mood - 1) * 5 + (this.pop < 600 ? 8 : 0);
      h -= (1 - p) * 34 + (1 - w) * 34 + (1 - s) * 16 + (e ? 0 : 40); b.hap += (clamp(h, 0, 100) - b.hap) * .28;
      const tgt = capH * clamp((b.hap - 14) / 30) * (this.dem.RL < -.6 ? .93 : 1); b.pop = b.built < 1 ? 0 : Math.max(0, Math.min(capH, b.pop + (tgt - b.pop) * (tgt > b.pop ? .2 : .1) * dt / 5)); if (b.pop < .5 && tgt > 1) b.pop = Math.min(2, capH);
      const te = clamp(c[3] * 1.05, 0, 1) + clamp(c[4]) * .95 + clamp(c[5]) * 1.05; b.edu += (Math.max(.25, te) - b.edu) * .012 * dt / 5 * (1 + this.fx('edu')) * (te > b.edu ? 1 : .5);
    }
    if (capJ) {
      const q = st.edu ?? .5, f = this.fill[q < .8 ? 0 : q < 1.8 ? 1 : 2]; b.work = b.built < 1 || b.off ? 0 : capJ * f; if (f < .55) prob.push('munkas');
      let eff = f * Math.min(1, .25 + .75 * Math.min(p, w)); if (st.in) { const av = Math.min(...st.in.map(([k]) => this.stock[k] > 0 ? 1 : .55)); if (av < 1) prob.push('aru'); eff *= av; }
      if (st.shop) { b.cust = Math.min(1, this.shopFill); if (b.cust < .3 && this.pop > 100) prob.push('vevo'); eff *= .3 + .7 * b.cust; } b.eff += (eff - b.eff) * .4;
      if (!capH) { const k: TaxKey = d.zone?.startsWith('C') ? 'C' : d.zone === 'O' ? 'O' : d.zone === 'A' ? 'A' : 'I'; const h = 30 + 48 * eff - (this.tax[k] - 9) * 2.3 - this.crime[g] * .2 + b.cov[0] * 5 + b.cov[1] * 5 + b.cov[9] * 6 - trash * 12 + (e ? 0 : -40) + this.boom * 5; b.hap += (clamp(h, 0, 100) - b.hap) * .28; }
    } else if (!capH) b.eff = b.off ? 0 : Math.min(1, .3 + .7 * Math.min(p, w));
    b.prob = prob;
    if (b.own || b.built < 1) return;
    // decline and growth
    const crit = !e || p < .5 || w < .5 || b.hap < 24; b.bad = Math.max(0, b.bad + (crit ? dt : -dt * 2));
    if (!b.dead && b.bad > 75) { b.dead = true; b.pop = 0; b.work = 0; b.prob = ['elhagyott']; this.emit({ t: 'bld~', id: b.id }); this.say('baj', `Elhagyták: ${d.name}, ${this.street(b.e)}`, { x: b.x, z: b.z, key: 'dead', gap: 6 }); }
    if (b.dead) { b.prob = ['elhagyott']; if (b.bad > 160 || b.bad < 1) { this.remove(b.id); this.vacancies(); } return; }
    if (!b.lock && b.level < 5 && b.age > 50) {
      const sv = (b.cov[0] + b.cov[1] + b.cov[2] + b.cov[3] + b.cov[6] + b.cov[8] + b.cov[9]) / 7, t = d.zone === 'I' || d.zone === 'A' ? 1 + b.eff * 1.3 + (b.cov[0] + b.cov[1]) * .6 + this.edu * .7 : d.zone === 'O' ? .6 + this.land[g] / 24 + this.edu * .8 : .7 + this.land[g] / 26 + sv * 1.3 + (b.hap - 55) / 45;
      if (t >= b.level + 1) b.xp += dt * (1 + (t - b.level - 1)); else b.xp = Math.max(0, b.xp - dt * .5);
      if (b.xp > 90 + 70 * b.level) this.levelUp(b);
    }
  }
  shopFill = 1;

  // ---- traffic ----------------------------------------------------------------------
  private carW = (e: Edge, f: boolean): number => { const t = this.net.type(e), n = f ? t.fwd : t.back; if (!n) return Infinity; const J = this.net.junctions.get(f ? e.b : e.a), r = e.vol[f ? 0 : 1] / (t.cap * n * (J?.share(e.id) ?? 1)); return e.len * e.slow / (t.speed / 3.6 * (t.speed <= 50 ? 1 + this.fxSpeed : 1)) * (1 + .75 * Math.min(6, r * r * r)) + (J?.delay(e.id) ?? 4.5); };
  private walkW = (e: Edge): number => { const t = this.net.type(e); return t.walk ? e.len * e.slow / 1.3 : Infinity; };
  private fxSpeed = 0;
  /** The way on foot from one building to another. */
  footway(a: { e: number; s: number }, b: { e: number; s: number }, max = 1100): { path: [number, boolean][]; s0: number; s1: number; len: number } | null {
    const E = this.net.edges[a.e], F = this.net.edges[b.e]; if (!E || !F || !this.net.type(E).walk || !this.net.type(F).walk) return null; if (E === F) return { path: [[E.id, b.s >= a.s]], s0: a.s, s1: b.s, len: Math.abs(a.s - b.s) };
    const c = (e: Edge, m: number) => m * e.slow / 1.3, S = this.net.search([[E.a, c(E, a.s)], [E.b, c(E, E.len - a.s)]], this.walkW, max / 1.3), to = S.d[F.a] + c(F, b.s) < S.d[F.b] + c(F, F.len - b.s) ? F.a : F.b; if (!Number.isFinite(S.d[to])) return null;
    const p = this.net.path(S, to), st = p.length ? (p[0][1] ? this.net.edges[p[0][0]]!.a : this.net.edges[p[0][0]]!.b) : to; return { path: [[E.id, st === E.b], ...p, [F.id, to === F.a]], s0: a.s, s1: b.s, len: (st === E.b ? E.len - a.s : a.s) + p.reduce((l, [i]) => l + this.net.edges[i]!.len, 0) + (to === F.a ? b.s : F.len - b.s) };
  }
  /** The end from which a car reaches a building; one-way streets leave no choice. */
  private near(R: { d: Float64Array }, b: Bld, e: Edge): number { const t = this.net.type(e); if (!t.back && t.fwd) return e.a; if (!t.fwd && t.back) return e.b; return R.d[e.a] + b.s / 12 <= R.d[e.b] + (e.len - b.s) / 12 ? e.a : e.b; }
  /** May one cycle along here in this direction? */
  private rides(id: number, f: boolean): boolean { const T = this.net.type(this.net.edges[id]!), d = f ? 1 : -1; return T.cat !== 'palya' && T.strips.some(s => s.k === 'w' || ('dbc'.includes(s.k) && s.dir === d)); }
  private choose(L: [Bld, number][], from: Bld, d: Float64Array, tau: number): { b: Bld; t: number } | null {
    if (!L.length) return null; let best: { b: Bld; t: number } | null = null, bs = 0;
    for (let i = 0; i < 9; i++) { const [b, w] = L[this.rand() * L.length | 0], e = this.net.edges[b.e]; if (!e || b === from) continue; const t = Math.min(d[e.a] + b.s / 12, d[e.b] + (e.len - b.s) / 12); if (!Number.isFinite(t)) continue; const s = w * Math.exp(-t / tau) * (.3 + this.rand()); if (s > bs) { bs = s; best = { b, t }; } }
    return best;
  }
  private traffic() {
    const keep = .955, H = this.pick.home, n = Math.min(7, 2 + Math.ceil(this.pop / 900)); this.fxSpeed = this.fx('speed');
    for (const e of this.net.all()) { e.vol[0] *= keep; e.vol[1] *= keep; const t = this.net.type(e), r = Math.max(t.fwd ? e.vol[0] / (t.cap * t.fwd) : 0, t.back ? e.vol[1] / (t.cap * t.back) : 0); e.cong = clamp((r - .55) / .75); }
    for (const l of this.tr.allLines()) { l.riders *= .9; l.income *= .9; }
    const T0 = this.tr, late = [...T0.allLines()].some(l => l.night && l.on), sh = { auto: 0, tomeg: 0, gyalog: 0, bringa: 0 }; let tot = 0, ct = 0;
    const tw = H.reduce((s, q) => s + q[1], 0), run = (from: Bld, pop: number, purposes: [[Bld, number][], number, boolean?][]) => {
      const E = this.net.edges[from.e]; if (!E) return; const t = this.net.type(E), src: [number, number, number][] = []; if (t.fwd || !t.back) src.push([E.b, (E.len - from.s) / 9, E.id]); if (t.back || !t.fwd) src.push([E.a, from.s / 9, E.id]);
      const R = this.net.search(src, this.carW, Infinity, undefined, true), Ts = [T0.lines.length ? T0.reach(from.x, from.z) : null, late ? T0.reach(from.x, from.z, 3, true) : null], cab = this.taxis.some(q => Math.hypot(q.x - from.x, q.z - from.z) < 900) ? 90 : 0, carBias = 1 + this.fx('car', from.x, from.z);
      for (const [L, share, night] of purposes) {
        const T = Ts[night ? 1 : 0];
        const q = this.choose(L, from, R.d, 420); if (!q) continue; const W = pop * share, b = q.b, d = Math.hypot(b.x - from.x, b.z - from.z), A = T ? this.tr.arrive(T, b.x, b.z) : null;
        const u = { auto: (q.t + 150) / Math.max(.5, carBias), gyalog: d * 1.3 / 1.3, bringa: d * 1.25 / 4 + 160 + (this.net.type(E).bike ? 0 : 180), tomeg: A && A.stop >= 0 && Number.isFinite(A.time) ? Math.max(60, A.time + 40 - cab) / (1 + this.fx('transit')) : 1e9 }, C = A && A.stop >= 0 ? T0.chain(T!, A.stop) : [], paid = C.reduce((a, [li]) => a + (T0.lines[li] ? T0.fare(T0.lines[li]!) : 0), 0);
        const k = Object.keys(u) as (keyof typeof u)[], ex = k.map(m => Math.exp(-u[m] / 210) * (m === 'auto' ? .9 : m === 'bringa' ? .35 : m === 'tomeg' ? 1.1 : 1) + 1e-12), sum = ex.reduce((a, c) => a + c, 0); k.forEach((m, i) => { sh[m] += W * ex[i] / sum; }); tot += W; ct += W * k.reduce((a, m, i) => a + (u[m] < 1e8 ? (u[m] - (m === 'tomeg' ? paid : 0)) * ex[i] / sum : 0), 0);
        const pc = ex[0] / sum, e2 = this.net.edges[b.e]!, to = this.near(R, b, e2), path = this.net.path(R, to, e2.id);
        if (pc > .02 || pop) { const flow = W * pc * .034 / 1.25 * (1 - keep); let first = true; const add = (id: number, f: boolean, v: number) => { const x = this.net.edges[id]; if (x) { if (this.calm.has(id)) v *= .78; x.vol[f ? 0 : 1] += v; const tt = this.net.type(x); if (f ? tt.back : tt.fwd) x.vol[f ? 1 : 0] += v * .8; } }; for (const [id, f] of path) { add(id, f, flow); first = false; } if (first) add(E.id, true, flow); add(e2.id, to === e2.a, flow);
          if (this.trips.length < 60 && this.rand() < .25 + pc * .75) { const start = path.length ? (path[0][1] ? this.net.edges[path[0][0]]!.a : this.net.edges[path[0][0]]!.b) : to; const on = b.s > from.s, T = this.net.type(E), near = E === e2 && (on ? T.fwd : T.back) > 0; if (!near || Math.abs(b.s - from.s) > 25) this.trips.push({ mode: 'auto', path: near ? [[E.id, on]] : [[E.id, start === E.b], ...path, [e2.id, to === e2.a]], s0: from.s, s1: b.s, a: from.id, b: b.id }); } }
        if (d < 900 && this.trips.length < 60 && this.rand() < .7) { const w = this.footway(from, b, 1430); if (w) this.trips.push({ mode: this.rand() < .25 && w.path.every(([id, f]) => this.rides(id, f)) ? 'bringa' : 'gyalog', path: w.path, s0: w.s0, s1: w.s1, a: from.id, b: b.id }); }
        const pt = ex[k.indexOf('tomeg')] / sum; if (A && A.stop >= 0 && pt > .005) for (const [li, bs] of C) { const l = this.tr.lines[li]; if (l) { const r = W * pt * 2; l.riders += r * .1; l.income += r * .1 * this.ticket(l); const S = this.tr.stops[bs]; if (S) S.on = S.on * .9 + r * .1; } }
      }
    };
    if (tw > 5) for (let i = 0; i < n; i++) { let r = this.rand() * tw, k = 0; while (k < H.length - 1 && (r -= H[k][1]) > 0) k++; run(H[k][0], tw / n * 2.3, [[this.pick.job, .40], [this.pick.shop, .24], [this.pick.school, .12], [this.pick.fun, .06], [H, .08], [this.pick.job, .05, true], [this.pick.fun, .05, true]]); }
    if (tot) { const f = .12; for (const m of Object.keys(sh) as (keyof typeof sh)[]) this.share[m] += (sh[m] / tot - this.share[m]) * f; this.commute += (ct / tot / 60 - this.commute) * f; }
    // freight and visitors from outside
    const ext = [...this.net.allNodes()].filter(q => q.ext && q.e.some(id => this.net.type(this.net.edges[id]!).fwd)), J = this.pick.job; if (ext.length && J.length) {
      const o = ext[this.rand() * ext.length | 0], R = this.net.search([[o.id, 0]], this.carW, Infinity, undefined, true), W = this.tourists * .5 + this.jobs * .22; for (let i = 0; i < 2; i++) { const q = this.choose(i && this.pick.shop.length ? this.pick.shop : J, J[0][0], R.d, 1500); if (!q) continue; const e = this.net.edges[q.b.e]!, to = this.near(R, q.b, e), path = this.net.path(R, to, e.id), v = W / 2 * .034 * (1 - keep); for (const [id, f] of path) { const x = this.net.edges[id]!; x.vol[f ? 0 : 1] += v; x.vol[f ? 1 : 0] += v; } if (path.length && this.trips.length < 60) this.trips.push({ mode: i ? 'auto' : 'teher', path: [...path, [e.id, to === e.a]], s0: 0, s1: q.b.s, b: q.b.id }); } }
    // visitors and commuters on the regional services
    const seats = (l: Line) => l.ok && l.on ? l.n * this.tr.vehicle(l).cap * 58000 / Math.max(60, l.time) * .5 : 1; let reg = 0; const RL = [...T0.allLines()].filter(l => l.ok && l.on && T0.regional(l));
    const want = this.pop * .035 + this.tourists * .6 + Math.max(0, this.jobs - this.workers) * .7 + this.workers * this.unemp * .7, pull = RL.map(l => Math.exp(-(T0.headway(l) / 2 * (1 - .3 * (T0.cover[l.mode] ?? 0)) + T0.fare(l) * .6) / 1500) * (l.night ? 1.12 : 1) * (l.mode === 'vonat' ? 1.5 : 1)), all = pull.reduce((a, b) => a + b, 0);
    RL.forEach((l, i) => { const r = Math.min(seats(l) * 1.1, want * pull[i] / Math.max(1, all)); reg += r; l.riders += r * .1; l.income += r * .1 * this.ticket(l); for (const id of l.stops) { const s = T0.stops[id]; if (s) s.on = s.on * .9 + r * .1 / 2; } }); this.region += (reg - this.region) * .1;
    for (const l of this.tr.allLines()) l.load = l.riders / seats(l);
    this.riders = [...this.tr.allLines()].reduce((s, l) => s + l.riders, 0);
  }

  /** What one passenger pays, in millions. */
  private ticket(l: Line) { return this.tr.free ? 0 : l.price / 1e6 * (this.tr.pass ? .8 : 1); }

  // ---- economy ------------------------------------------------------------------------
  private economy() {
    const D = 1 / this.pace, t = this.tax, ext = [...this.net.allNodes()].some(n => n.ext && this.pop > 0), F = this.flow; let shop = 0; for (const k of Object.keys(F) as Good[]) { F[k].made *= .97; F[k].used *= .97; }
    let R = 0, C = 0, I = 0, O = 0, A = 0, tour = 0, own = 0; const spend = this.pop * .62 * this.mood * (1 + this.fx('shop')) + this.tourists * .5, up: Record<string, number> = {};
    for (const b of this.all()) {
      const d = DEF[b.def], st = d.stats; if (b.own) { const k = ({ lako: 'szocialis', keresk: 'varosi', iroda: 'varosi', ipar: 'varosi' } as Record<string, string>)[d.cat] ?? d.cat; up[k] = (up[k] ?? 0) + this.upkeep(b); }
      if (b.built < 1 || b.dead || b.off) continue;
      if (b.pop) R += b.pop * .52 * (1 - this.unemp) * (.40 + .2 * b.edu) * (.9 + .1 * b.level);
      if (st.shop) { shop += st.shop * this.mul(b); const v = st.shop * this.mul(b) * b.cust * .075; C += v; if (b.own) own += v * .25; }
      if (d.cat === 'iroda') { const v = b.work * .5; O += v; if (b.own) own += v * .2; }
      if (st.tourism) tour += (st.tourism + this.mod(b, 'tourism')) * (.5 + .5 * b.eff) * this.mul(b) ** .5; else tour += this.mod(b, 'tourism') * .4;
      if (st.out || st.in) {
        const k = this.mul(b) * b.eff * (1 + this.fx('indust', b.x, b.z)) * D; let v = 0;
        for (const [q, a] of st.in ?? []) { const u = a * k; this.stock[q] -= u; F[q].used += u; v -= u * GOODS[q].price * this.market[q]; }
        if (st.out) { const [q, a] = st.out; this.stock[q] += a * k; F[q].made += a * k; v += a * k * GOODS[q].price * this.market[q]; }
        v = Math.max(0, v) * this.pace; if (d.zone === 'A') A += v * 1.6; else I += v * 1.5; if (b.own) own += v * .4;
      }
    }
    this.shopFill = shop ? clamp(spend / shop) : 1;
    let exp = 0, imp = 0; for (const k of Object.keys(GOODS) as Good[]) {
      const u = this.pop * GOODS[k].perCapita * D * this.shopFillFood(k); this.stock[k] -= u; F[k].used += u; const G = GOODS[k].price * this.market[k], cap = 30 + 6 * F[k].made;
      if (this.stock[k] > cap && ext) { const x = (this.stock[k] - cap) * .3; this.stock[k] -= x; F[k].net += x; exp += x * G * .9; } else if (this.stock[k] < 8 && ext) { const x = 8 - this.stock[k]; this.stock[k] += x; F[k].net -= x; imp += x * G * 1.15; } this.stock[k] = Math.max(0, this.stock[k]); F[k].net *= .97;
      this.market[k] = clamp(this.market[k] + (this.rand() - .5) * .02 + (1 - this.market[k]) * .01, .6, 1.6);
    }
    this.trade = [this.trade[0] * .97 + exp, this.trade[1] * .97 + imp];
    const stn = [...this.all()].some(b => b.def === 'vasutallomas' && b.built >= 1 && this.tr.lines.length >= 0), air = [...this.all()].some(b => b.def === 'repuloter' && b.built >= 1), acc = .45 + (stn ? .25 : 0) + (air ? .5 : 0) + .3 * (1 - Math.exp(-this.region / 250)) + Math.min(.12, .04 * this.taxis.length); this.tourists += (tour * 1.7 * acc * (1 + this.fx('tourism')) * (this.epidemic ? .5 : 1) - this.tourists) * .04;
    const hall = [...this.all()].some(b => b.def === 'varoshaza' && b.built >= 1) ? 1.05 : 1, m = this.mood * hall;
    this.inc('lakossagi', R * t.R / 100 * m * D * 1.3); this.inc('kereskedelmi', C * t.C / 100 * m * D * 2.2); this.inc('ipari', I * t.I / 100 * m * D * 1.7); this.inc('irodai', O * t.O / 100 * m * D * 1.7); this.inc('mezo', A * t.A / 100 * D * 1.5); this.inc('turizmus', this.tourists * .022 * D); this.inc('export', exp * .06); if (own) this.inc('varosi', own * D);
    this.inc('tamogatas', (Math.max(0, 34 - this.pop * .012) + this.pop * .011) * D);
    let tk = 0, tc = 0; for (const l of this.tr.allLines()) { tk += l.income; tc += this.lineCost(l); } if (tk) this.inc('jegyek', tk * PACE * D); if (tc) this.exp('jaratok', tc * D);
    const sp = this.util.power[0] - this.util.power[1]; if (sp > 5 && ext) this.inc('aramexport', Math.min(sp, 200) * .06 * D);
    for (const [k, v] of Object.entries(up)) if (v) this.exp(k, v * D);
    let rd = 0; for (const e of this.net.all()) if (!this.nodeExt(e)) rd += this.net.type(e).upkeep * e.len; this.exp('utak', rd * this.bud.utak / 100 * D);
    let pol = 0; const pc = (id: string, share: number) => { const p = POLICY[id]; pol += p.perCap ? p.cost * this.pop / 1000 * share : p.cost; }; for (const id of this.policies) pc(id, 1); for (const d of this.districts) for (const id of d.policies) if (!this.policies.includes(id)) pc(id, .15); if (pol) this.exp('rendeletek', pol * D);
    for (const l of this.loans) { const p = Math.min(l.left, l.pay * D); l.left -= p; this.exp('hitel', p); } this.loans = this.loans.filter(l => l.left > .01);
  }
  trade: [number, number] = [0, 0];
  private shopFillFood(k: Good) { return k === 'etel' ? 1 : .4 + .6 * this.shopFill; }
  sum(o: Record<string, number>, skip: string[] = []) { return Object.entries(o).reduce((s, [k, v]) => skip.includes(k) ? s : s + v, 0); }
  /** Balance of an hour without one-off construction and loans received. */
  balance(l = this.last) { return this.sum(l.in, ['hitel', 'jutalom']) - this.sum(l.out, ['epitkezes']); }

  // ---- events -----------------------------------------------------------------------------
  private happenings() {
    const L = this.blds; for (let i = 0; i < 1 + L.length / 220; i++) { const b = L[this.rand() * L.length | 0]; if (b && b.built >= 1 && !b.fire && !b.dead && DEF[b.def].cat !== 'park' && this.pop > 150 && this.rand() < .0016 * (1 - .75 * (b.cov[0] ?? 0)) * (1 + this.fx('fire', b.x, b.z)) * (DEF[b.def].cat === 'ipar' ? 2 : 1)) { b.fire = 1; this.emit({ t: 'fire', id: b.id }); this.say('baj', `Tűz ütött ki: ${b.name ?? DEF[b.def].name}, ${this.street(b.e)}`, { x: b.x, z: b.z }); } }
    for (const b of this.all()) if (b.fire) { const c = b.cov[0] ?? 0; if (this.rand() < .025 + c * .16) { b.fire = 0; if (c > .3) this.say('jo', `A tűzoltók megfékezték a tüzet: ${DEF[b.def].name}`, { x: b.x, z: b.z, key: 'fireok', gap: 8 }); } else if ((b.fire += .045) > 2.4) { this.emit({ t: 'boom', x: b.x, z: b.z }); this.say('baj', `Porig égett: ${b.name ?? DEF[b.def].name}`, { x: b.x, z: b.z }); this.remove(b.id); this.vacancies(); } }
    if (this.epidemic) { this.epidemic *= .99; if (this.epidemic < .05) { this.epidemic = 0; this.say('jo', 'Vége a járványnak, a kórházak fellélegezhetnek.'); } }
    this.boom *= .9967; this.mood += (1 - this.mood) * .0085;
    if (this.day % (this.pace * 24) === this.pace * 5 && this.pop > 800) { const r = this.rand(); if (r < .16) { this.epidemic = .5; this.say('baj', 'Influenzajárvány terjed. A jó egészségügyi ellátás most sokat ér.'); } else if (r < .34) { this.boom = 1; this.mood = 1.08; this.say('jo', 'Fellendülés: nő a kereslet és a fogyasztás.'); } else if (r < .5) { this.boom = -1; this.mood = .93; this.say('baj', 'Visszaesés: óvatosabban költenek az emberek.'); } else if (r < .68) { this.mood = 1.06; this.tourists *= 1.4; this.say('jo', 'Városi fesztivál! Megteltek az utcák és a szállások.'); } }
    const h = this.clock % 24; if (this.day % (this.pace * 3) === 3 && this.pop > 60 && h > 6.5 && h < 22) this.gossip();
  }
  private gossip() {
    const c: [boolean, string, string][] = [
      [this.util.power[1] > this.util.power[0], 'aram', 'Megint elment az áram. Gyertyafénynél romantikus, de a hűtőm kiolvadt.'], [this.util.water[1] > this.util.water[0], 'viz', 'Csöpög a csap. Szó szerint csak csöpög.'], [this.trash > .4, 'szemet', 'A kukák tele, a macskák boldogok, én kevésbé.'],
      [this.unemp > .12, 'munka', 'Három hónapja keresek munkát. Nyílik itt valaha új cég?'], [this.unemp < .02 && this.pop > 300, 'sok', 'Két állásajánlatom is van. Ennyi munkahely, de ki fog itt dolgozni?'], [this.commute > 28, 'dugo', `Ma ${Math.round(this.commute)} percet utaztam. Hangoskönyvben már a harmadik kötetnél tartok.`],
      [this.tax.R > 12, 'ado', 'Ekkora adó mellett már a macskám is számlát kér.'], [this.tax.R < 7, 'ado2', 'Alacsony az adó. Gyanús. De nem panaszkodom.'], [this.share.tomeg > .2, 'bkv', 'Eladtam az autót, a járat pontosabb, mint a sógorom.'], [this.hap > 72, 'jo', 'Reggel a parkban ittam a kávémat. Jó itt élni.'],
      [this.edu < .7 && this.pop > 400, 'isk', 'Jó lenne egy közeli iskola, a gyerek már a kutyát tanítja számolni.'], [this.tourists > 200, 'tur', 'Turisták kérdezték, merre van a főtér. Büszkén mutattam.'], [this.crime.some(v => v > 45), 'bun', 'Elvitték a biciklimet. Harmadszor. Ugyanazt.'], [this.epidemic > .2, 'jarv', 'Az egész lépcsőház köhög. Rendelő kellene a közelbe.'],
      [this.hap > 66, 'jo2', 'Átköszöntek a szomszédok egy tál süteménnyel. Mi a receptet kértük el.'], [this.hap > 66, 'jo3', 'Ma mindenki előre köszönt a boltban. Még az eladó is.'], [this.hap < 48, 'rossz', 'Gondolkodunk, hogy elköltözzünk. Csak nem tudjuk, hová.'], [this.pop > 1500, 'uj', 'Megint új lakók jöttek az utcánkba. Lassan névtábla kell a köszönéshez.'], [this.pop > 4000, 'nagy', 'Emlékszem, amikor itt még mindenki ismert mindenkit.'],
      [this.commute > 0 && this.commute < 16, 'kozel', 'Tíz perc alatt beérek a munkába. A kávém is meleg marad.'], [this.unemp < .02 && this.pop > 800, 'sok2', 'A főnököm megint megkérdezte, nincs-e egy ismerősöm, aki ráér.'], [this.edu > 1.1, 'isk2', 'A lányom ma elmagyarázta nekem a törteket. Nem értettem, de büszke vagyok.'], [this.riders > 300, 'bkv2', 'A buszon ma átadták a helyet. Nem is vagyok olyan idős.'],
    ];
    const q = c.filter(x => x[0] && !this.fresh('g' + x[1], 120)); if (q.length) { const [, k, t] = q[this.rand() * q.length | 0]; this.say('polgar', t, { key: 'g' + k, gap: 120 }); }
  }

  step() {
    if (this.over) return; this.day++; this.clock += 1 / this.pace; const d = this.day;
    for (const b of this.all()) { b.age++; if (b.built < 1) { b.built = Math.min(1, b.built + (b.own ? .25 : .09)); if (b.built >= 1) { this.dirty = true; this.emit({ t: 'bld~', id: b.id }); } } }
    if (d % 3 === 1 || this.dirty) this.utilities(); if (this.dirty || d % 10 === 0) { this.services(); this.dirty = false; } if (d % 4 === 2) this.fields();
    for (let i = 1 + d % 5; i < this.blds.length; i += 5) { const b = this.blds[i]; if (b) this.people(b, 5); }
    if (d % 2 === 0 || d < 10) { this.depots(); this.labour(); } if (d % 5 === 0) this.demand(); if (d % 9 === 0) this.vacancies();
    const tries = 1 + Math.min(14, this.pop / 420); for (const z of ZONE_IDS) { const q = this.dem[z]; if (q > .04) for (let i = 0; i < tries; i++) if (this.rand() < .16 + q * .75) this.grow(z); }
    this.net.land.settle(); this.traffic(); this.economy(); this.happenings(); this.folk.tick();
    const M = MILESTONES[this.mile + 1]; if (M && this.pop >= M.pop) { this.mile++; if (!this.free) this.inc('jutalom', M.bonus); this.say('jo', `Új rang: ${M.name}! Jutalom: ${fmt(M.bonus)}`); this.emit({ t: 'mile', i: this.mile }); }
    if (d % this.pace === 0) this.hourly();
    this.onDay?.(); this.emit({ t: 'day' });
  }
  private hourly() {
    let cr = 0, po = 0, la = 0, n = 0; for (const b of this.all()) { const g = g2(b.x, b.z); cr += this.crime[g]; po += this.soil[g]; la += this.land[g]; n++; } let tv = 0, tl = 0; for (const e of this.net.all()) { tv += e.cong * e.len; tl += e.len; }
    this.last = this.led; this.led = { in: {}, out: {} }; this.hist.push({ pop: this.pop, money: this.money, net: this.balance(), hap: this.hap, jobs: this.jobs, unemp: this.unemp, traffic: 1 - tv / Math.max(1, tl), pol: po / Math.max(1, n), riders: this.riders, edu: this.edu, tour: this.tourists, land: la / Math.max(1, n), crime: cr / Math.max(1, n) }); if (this.hist.length > 240) this.hist.shift();
    if (this.money < 0 && !this.free) this.say('baj', this.money < -3000 ? 'Csőd fenyeget: kölcsön, adóemelés vagy takarékoskodás kell.' : 'Üres a városi kassza. Nézd át a költségvetést.', { key: this.money < -3000 ? 'csod2' : 'csod', gap: 24 });
    if (this.money < -6000 && !this.free) { this.over = true; this.say('baj', 'A kormánybiztos átvette a várost: csődbe ment.'); }
    this.emit({ t: 'hour' });
  }

  // ---- saving --------------------------------------------------------------------------------
  save(): string {
    const rle = (a: Uint8Array) => { const o: number[] = []; for (let i = 0; i < a.length;) { let j = i; while (j < a.length && a[j] === a[i]) j++; o.push(a[i], j - i); i = j; } return o; }, r2 = (v: number) => Math.round(v * 100) / 100;
    const nid = new Map<number, number>(), eid = new Map<number, number>(), bid = new Map<number, number>(), sid = new Map<number, number>();
    const nodes = [...this.net.allNodes()].map((n, i) => { nid.set(n.id, i); return [r2(n.x), r2(n.z), n.y, n.ext ? 1 : 0]; }) as unknown[][], edges = [...this.net.all()].map((e, i) => { eid.set(e.id, i); return [nid.get(e.a), nid.get(e.b), r2(e.cx), r2(e.cz), e.t, r2(e.vol[0]), r2(e.vol[1]), ...(e.h ? [e.h.map(r2)] : [])]; });
    { let i = 0; for (const n of this.net.allNodes()) { if (n.ctl) nodes[i].push(remap(n.ctl, e => eid.get(e))); i++; } }
    const blds = [...this.all()].map((b, i) => { bid.set(b.id, i + 1); return { ...b, e: eid.get(b.e) ?? -1, x: r2(b.x), y: r2(b.y), z: r2(b.z), rot: Math.round(b.rot * 1e4) / 1e4, s: r2(b.s), pop: r2(b.pop), work: r2(b.work), edu: r2(b.edu), hap: r2(b.hap), eff: r2(b.eff), cust: r2(b.cust), load: r2(b.load), cov: b.cov.map(r2), cells: undefined, id: undefined }; });
    const stops = [...this.tr.allStops()].map((s, i) => { sid.set(s.id, i); return { ...s, e: eid.get(s.e) ?? -1, b: s.b === undefined ? undefined : bid.get(s.b) }; }), lines = [...this.tr.allLines()].map(l => ({ ...l, stops: l.stops.map(s => sid.get(s)), bends: l.bends?.filter(q => sid.has(q.a) && sid.has(q.b)).map(q => ({ ...q, a: sid.get(q.a), b: sid.get(q.b) })), legs: undefined }));
    const keep = ['city', 'day', 'clock', 'pace', 'money', 'free', 'best', 'mile', 'over', 'tax', 'bud', 'loans', 'policies', 'districts', 'pop', 'jobs', 'unemp', 'hap', 'edu', 'tourists', 'commute', 'trash', 'dem', 'stock', 'market', 'flow', 'share', 'hist', 'led', 'last', 'msgs', 'mood', 'boom', 'epidemic', 'trade', 'extra', 'gift', 'region'] as const;
    return JSON.stringify({ v: 1, map: this.map, seed: this.seed, terep: this.net.land.pack(), nodes, edges, blds, stops, lines, zone: rle(this.zone), dist: rle(this.dist), roads: ROADS.filter(q => q.custom).map(q => [q.id, q.name, q.spec, q.speed / SURFACES[q.surface].speed, q.surface, q.wires]), F: [this.soil, this.noise, this.beauty, this.land, this.crime].map(f => Array.from(f, v => Math.round(v))), ...Object.fromEntries(keep.map(k => [k, (this as unknown as Record<string, unknown>)[k]])), extra: { ...this.extra, ...(this.extra.folk ? { folk: packFolk(this.extra.folk as FolkState, bid) } : {}) } });
  }
  extra: Record<string, unknown> = {}; folk = new Folk(this);
  static load(json: string): Game {
    const o = JSON.parse(json); if (o.v !== 1) throw new Error('Ismeretlen mentésverzió'); const g = new Game(o.map, o.seed), un = (a: number[], t: Uint8Array) => { let k = 0; for (let i = 0; i < a.length; i += 2) { t.fill(a[i], k, k + a[i + 1]); k += a[i + 1]; } };
    for (const [id, name, spec, sp, su, wi] of o.roads as [string, string, string, number, Surface, boolean][]) addCustomRoad(id, name, spec, { speed: sp, surface: su, wires: wi });
    if (o.terep) g.net.land.unpack(o.terep);
    for (const [x, z, y, ext, ctl] of o.nodes) { const id = g.net.addNode(x, z, y, !!ext); if (ctl) g.net.nodes[id]!.ctl = ctl; } for (const [a, b, cx, cz, t, v0, v1, h] of o.edges) g.net.addEdge(a, b, cx, cz, ROAD[t] ? t : 'lakoutca', h).vol = [v0, v1];
    un(o.zone, g.zone); un(o.dist, g.dist); const nofl = ['v', 'map', 'seed', 'nodes', 'edges', 'blds', 'stops', 'lines', 'zone', 'dist', 'roads', 'F', 'terep']; for (const k of Object.keys(o)) if (!nofl.includes(k)) (g as unknown as Record<string, unknown>)[k] = o[k];
    if (o.clock === undefined) g.clock = fromDays(g.day); for (const m of g.msgs) m.at ??= g.clock - (g.day - m.day) / PACE;
    [g.soil, g.noise, g.beauty, g.land, g.crime].forEach((f, i) => f.set(o.F[i]));
    for (const b of o.blds as Bld[]) { if (!DEF[b.def]) { g.blds.push(undefined); continue; } const q = { ...b, y: b.y ?? 0, id: g.blds.length, cells: g.foot(DEF[b.def], b.x, b.z, b.rot) ?? [] }; g.blds.push(q); for (const k of q.cells) if (!g.net.bld[k]) g.net.bld[k] = q.id; g.plot(q); }
    g.tr.stops = o.stops; g.tr.stops.forEach((s, i) => { if (s) s.id = i; }); g.tr.lines = (o.lines as Line[]).map((l, i) => ({ ...l, id: i, legs: [] }));
    for (const b of g.all()) if (b.def === 'buszpalyaudvar' && !g.tr.stops.some(s => s?.b === b.id)) g.station(b);
    g.sumFx(); g.commit(); g.utilities(); g.services(); g.depots(); g.labour(); g.ev.length = 0; g.rand = rng(g.seed + g.day); return g;
  }
}
export { POLICIES, VEHICLES };
export type { Mode, Svc };
