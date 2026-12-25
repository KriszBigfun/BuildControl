// What the pointer does in the city. One tool is active at a time; the UI forwards pointer events to it.
import { DEF, type Def, type Mode, type Params, type Zone } from '../data/buildings';
import { ROAD, type RoadType } from '../data/roads';
import { MODES, ZONES } from '../data/rules';
import { fmt, PROBLEMS, type Bld } from '../sim/game';
import type { Brush } from '../sim/land';
import { isRing, type Mode as Mode0 } from '../sim/junction';
import type { Edge, Lay, Node } from '../sim/net';
import { CROSS, RING, type Cross, type Order, type RingSize, type Work } from '../sim/works';
import { TUNNEL } from '../sim/transit';
import { curve, lengths, sail } from '../sim/water';
import type { UI } from './ui';

/** A place under the pointer; `y` is set when it points at the deck of a bridge. */
export interface Pt { x: number; z: number; y?: number; mx: number; my: number }
export interface Tool {
  id: string; paint?: boolean; level?: number;
  move(p: Pt): void; down(p: Pt): void; drag?(p: Pt): void; up?(p: Pt): void; key?(k: string): boolean;
  /** Work that goes on while the button is held. */
  tick?(dt: number): void;
  /** Steps back once; false when there was nothing to step back from. */
  cancel(): boolean; close(): void;
}
type End = ReturnType<UI['g']['net']['snap']>;

export class RoadTool implements Tool {
  id = 'ut'; level = 0; a: End | null = null; c: { x: number; z: number } | null = null; straight = false; private b: End | null = null; private from: Pt | null = null; private pull: { x: number; z: number } | null = null;
  constructor(private ui: UI, public type: RoadType, public mode: 'rajz' | 'ives' | 'racs' | 'atepit' | 'fordit' = 'rajz') {}
  private get net() { return this.ui.g.net; }
  private y() { return this.level < 0 ? -9 : this.level * 8; }
  /** The end of a road under the pointer. */
  private under(p: Pt) { return this.net.snap(p.x, p.z, this.y(), 11, this.level ? undefined : p.y); }
  /** Direction in which a new road leaves the start point. */
  private heading(): [number, number] | null {
    const a = this.a!; if (a.node !== undefined) { const n = this.net.nodes[a.node]; if (n && n.e.length === 1) { const [x, z] = this.net.out(this.net.edges[n.e[0]]!, n.id); return [-x, -z]; } if (n && n.e.length) return this.net.out(this.net.edges[n.e[0]]!, n.id); }
    if (a.edge !== undefined) { const w = this.net.at(this.net.edges[a.edge]!, a.s!); return [w.dx, w.dz]; } return null;
  }
  private target(p: Pt): End {
    const q = this.under(p); if (!this.a || q.node !== undefined || q.edge !== undefined || !this.ui.snapAngles || (this.mode === 'ives' && this.c)) return q;
    const [hx, hz] = this.heading() ?? [1, 0], dx = q.x - this.a.x, dz = q.z - this.a.z, base = Math.atan2(hz, hx), step = Math.PI / 12, an = base + Math.round((Math.atan2(dz, dx) - base) / step) * step, len = Math.max(8, Math.round(Math.hypot(dx, dz) / 8) * 8);
    return this.net.snap(this.a.x + Math.cos(an) * len, this.a.z + Math.sin(an) * len, this.y(), 6);
  }
  private plan(b: End) {
    const a = this.a!; let cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2; if (this.mode === 'ives' && this.c) { cx = this.c.x; cz = this.c.z; }
    if (this.mode === 'rajz' && this.pull) { cx += this.pull.x * 2; cz += this.pull.z * 2; } else if (this.mode === 'rajz' && !this.straight && a.node !== undefined && this.net.nodes[a.node]?.e.length === 1) {
      const [x, z] = this.heading()!, dx = b.x - a.x, dz = b.z - a.z, d = dx * x + dz * z, l = Math.hypot(dx, dz) || 1, t = d / l; if (t > .48 && t < .995) { const k = l * l / (2 * d); cx = a.x + x * k; cz = a.z + z * k; }   // carry on smoothly from the end of a street; sharper turns make a corner
    }
    return this.net.plan(a, b, cx, cz, this.type, this.ui.lay);
  }
  /** Lines of a street grid between two opposite corners. */
  private grid(b: { x: number; z: number }): [number, number, number, number][] {
    const a = this.a!, [ux, uz] = this.heading() ?? [1, 0], dx = b.x - a.x, dz = b.z - a.z, U = dx * ux + dz * uz, V = -dx * uz + dz * ux, nu = Math.max(1, Math.round(Math.abs(U) / 104)), nv = Math.max(1, Math.round(Math.abs(V) / 88)), P = (u: number, v: number): [number, number] => [a.x + ux * u - uz * v, a.z + uz * u + ux * v], L: [number, number, number, number][] = [];
    for (let j = 0; j <= nv; j++) L.push([...P(0, V * j / nv), ...P(U, V * j / nv)]); for (let i = 0; i <= nu; i++) L.push([...P(U * i / nu, 0), ...P(U * i / nu, V)]);
    return L.filter(l => { const m = this.net.pickEdge((l[0] + l[2]) / 2, (l[1] + l[3]) / 2, 0); if (!m || m.d > 3) return true; const w = this.net.at(m.e, m.s), n = Math.hypot(l[2] - l[0], l[3] - l[1]) || 1; return Math.abs((w.dx * (l[2] - l[0]) + w.dz * (l[3] - l[1])) / n) < .96; });   // an existing road already runs there
  }
  private edge(p: Pt): Edge | null { return this.net.pickEdge(p.x, p.z, 3)?.e ?? null; }
  move(p: Pt) {
    const { w, g } = this.ui;
    if (this.mode === 'atepit' || this.mode === 'fordit') { const e = this.edge(p); if (!e) { w.hideGhost(); this.ui.tip(this.mode === 'atepit' ? 'Kattints egy útra az átépítéshez' : 'Kattints egy útra a megfordításhoz'); return; } const cost = Math.max(0, this.type.cost - g.net.type(e).cost * .5) * e.len; w.ghostEdge(e.id, this.mode === 'atepit' ? this.type : null, !g.nodeExt(e)); this.ui.tip(this.mode === 'atepit' ? `${g.street(e.id)}: ${g.net.type(e).name} → ${this.type.name}, ${fmt(cost)}` : `${g.street(e.id)}: irány megfordítása`); return; }
    if (!this.a) { const s = this.under(p); w.hideGhost(); w.brush(s.x, s.z, Math.max(4, this.type.width / 2), '#4fa8e8', s.y + .4); this.ui.tip(s.node !== undefined ? 'Csatlakozás csomóponthoz' : s.edge !== undefined ? 'Csatlakozás az úthoz' : this.level < 0 ? 'Alagút kezdőpontja, 9 m mélyen' : this.level ? `Kezdőpont, ${this.y()} m magasan` : 'Kezdőpont'); return; }
    if (this.mode === 'racs') { const L = this.grid(p), len = L.reduce((s, l) => s + Math.hypot(l[2] - l[0], l[3] - l[1]), 0), cost = len * this.type.cost, ok = L.every(l => Math.hypot(l[2] - l[0], l[3] - l[1]) > 24) && g.can(cost); w.ghostLines(L, this.type.width, ok); this.ui.tip(`${L.length} utca, ${Math.round(len)} m, ${fmt(cost)}`, !ok); return; }
    if (this.b && this.from) { const dx = p.x - this.from.x, dz = p.z - this.from.z; this.pull = Math.hypot(p.mx - this.from.mx, p.my - this.from.my) > 9 ? { x: dx, z: dz } : null; }
    const b = this.b ?? this.target(p); if (this.mode === 'ives' && !this.c) { const q = this.net.plan(this.a, b, (this.a.x + b.x) / 2, (this.a.z + b.z) / 2, this.type, this.ui.lay); w.ghostRoad(q); this.ui.tip('Jelöld ki az ív irányát'); return; }
    if (!this.b && Math.hypot(b.x - this.a.x, b.z - this.a.z) < 14) { w.hideGhost(); this.ui.tip('Kattints oda, ahol az út véget érjen'); return; }
    const q = this.plan(b), poor = q.ok && !g.can(q.cost); w.ghostRoad(poor ? { ...q, ok: false } : q); const go = [...new Set(q.doomed)].length;
    this.ui.tip(q.ok ? poor ? `Nincs elég pénz: ${fmt(q.cost)}` : `${this.pull ? 'Ív: ' : ''}${Math.round(q.len)} m, ${fmt(q.cost)}${q.bridge > 5 ? `, ebből híd ${Math.round(q.bridge)} m` : ''}${q.tunnel > 5 ? `, alagút ${Math.round(q.tunnel)} m` : ''}${q.grade > .015 ? `, lejtése ${Math.round(q.grade * 100)}%` : ''}${go ? `, ${go} épület bontásával` : ''}` : q.why, !q.ok || poor);
  }
  /** Mouse pressed on the end point: dragging from here bends the road, letting go builds it. */
  hold(p: Pt) { if (this.mode === 'rajz' && this.a) { this.b = this.target(p); this.from = p; this.pull = null; } }
  down(p: Pt) {
    const { g } = this.ui;
    if (this.mode === 'atepit') { const e = this.edge(p); if (e) { const old = e.t, err = g.retype(e, this.type); if (err) this.ui.toast(err, 'baj'); else this.ui.pushUndo('átépítés', () => { const E = g.net.edges[e.id]; return !!E && !g.retype(E, ROAD[old]); }); } return; }
    if (this.mode === 'fordit') { const e = this.edge(p); if (e) { if (g.nodeExt(e)) this.ui.toast('Az országos hálózat nem alakítható át', 'baj'); else g.flip(e); } return; }
    if (!this.a) { this.a = this.under(p); this.ui.refreshTray(); return; }
    if (this.mode === 'racs') { this.buildGrid(p); return; }
    const b = this.b ?? this.target(p); if (this.mode === 'ives' && !this.c) { if (Math.hypot(b.x - this.a.x, b.z - this.a.z) > 6) this.c = { x: b.x, z: b.z }; return; }
    const q = this.plan(b); this.b = this.from = this.pull = null; if (!q.ok) { this.ui.toast(q.why, 'baj'); return; } if (!g.buildRoad(q)) { this.ui.toast(`Nincs elég pénz: ${fmt(q.cost)}`, 'baj'); return; }
    const made = g.made; this.ui.pushUndo('útépítés', () => g.unbuildRoad(made)); this.a = this.net.snap(b.x, b.z, 0, 11, b.y); this.c = null; this.move(p);
  }
  private buildGrid(p: Pt) {
    const { g } = this.ui, L = this.grid(p); if (L.some(l => Math.hypot(l[2] - l[0], l[3] - l[1]) < 24)) { this.ui.toast('Nagyobb területet jelölj ki', 'baj'); return; }
    let bad = 0, why = ''; const old = new Set([...g.net.all()].map(e => e.id)), made: { edges: number[]; cost: number }[] = []; for (const [x0, z0, x1, z1] of L) { const a = this.net.snap(x0, z0, 0), b = this.net.snap(x1, z1, 0), q = this.net.plan(a, b, (a.x + b.x) / 2, (a.z + b.z) / 2, this.type); if (q.ok && g.buildRoad(q)) made.push(g.made); else { bad++; why = q.why || 'Nincs elég pénz'; } }
    if (made.length) this.ui.pushUndo('utcarács', () => { const near = [...g.net.all()].filter(e => !old.has(e.id) && L.some(l => inside(e, l))); if (!near.length) return false; for (const e of near) g.net.removeEdge(e.id); g.refund(made.reduce((s, m) => s + m.cost, 0)); g.commit(); return true; });
    if (bad) this.ui.toast(`${bad} utca nem épült meg: ${why}`, 'baj'); this.a = null; this.ui.w.hideGhost();
  }
  key(k: string) { if (k === 'PageUp' || k === 'PageDown') { this.level = Math.min(2, Math.max(-1, this.level + (k === 'PageUp' ? 1 : -1))); this.ui.refreshTray(); this.ui.toast(this.level < 0 ? 'Alagút, 9 m mélyen' : this.level ? `Magasság: ${this.level * 8} m` : 'Földszint', 'info'); return true; } return false; }
  cancel() { this.b = this.from = this.pull = null; if (this.c) { this.c = null; return true; } if (this.a) { this.a = null; this.ui.w.hideGhost(); this.ui.refreshTray(); return true; } return false; }
  close() { this.ui.w.hideGhost(); }
}
/** Does an edge lie on one of the grid's lines? Pieces created by later crossings are found this way. */
const inside = (e: Edge, l: [number, number, number, number]) => { const dx = l[2] - l[0], dz = l[3] - l[1], n = Math.hypot(dx, dz), on = (x: number, z: number) => { const t = ((x - l[0]) * dx + (z - l[1]) * dz) / n, d = Math.abs((x - l[0]) * dz - (z - l[1]) * dx) / n; return d < 1.5 && t > -1.5 && t < n + 1.5; }; return on(e.px[0], e.pz[0]) && on(e.px[e.n], e.pz[e.n]) && on(e.cx, e.cz); };

/** Sets the rules of junctions, or builds roundabouts and motorway interchanges. */
export class JunctionTool implements Tool {
  id = 'csomo'; private last: { key: string; w: Work } | null = null;
  constructor(private ui: UI, public what: 'szabaly' | RingSize | Cross, public cross = 'negy') {}
  private order(p: Pt): Order | null {
    const N = this.ui.g.net; if (this.what in RING) { const q = N.snap(p.x, p.z, 0, 20), n = N.crossing(p.x, p.z); return { k: 'kor', x: n?.x ?? q.x, z: n?.z ?? q.z, size: this.what as RingSize }; }
    const m = N.pickEdge(p.x, p.z, 40); if (!m) return null; const a = N.at(m.e, Math.round(m.s / 8) * 8); return { k: 'csomo', x: a.x, z: a.z, kind: this.what as Cross, cross: this.cross, flip: m.side < 0 };
  }
  private plan(p: Pt): { o: Order; w: Work } | null { const o = this.order(p); if (!o) return null; const key = `${JSON.stringify(o)}|${this.ui.g.net.version}`; if (this.last?.key !== key) this.last = { key, w: this.ui.g.tryWork(o) }; return { o, w: this.last.w }; }
  move(p: Pt) {
    const { g, w } = this.ui; w.hideGhost();
    if (this.what === 'szabaly') { const n = g.net.crossing(p.x, p.z, p.y); if (!n) { this.ui.tip('Mutass egy kereszteződésre'); return; } w.brush(n.x, n.z, Math.max(8, ...n.e.map(i => { const e = g.net.edges[i]!; return (e.a === n.id ? e.cutA : e.cutB) + 1; })), '#f4b400', n.y + .5); this.ui.tip(`${junctionName(g, n)}: ${MODE[g.net.junctions.get(n.id)!.mode].toLowerCase()}`); return; }
    const q = this.plan(p); if (!q || !q.w.lines.length) { this.ui.tip(q?.w.why ?? 'Mutass egy autópályára', !!q); if (q) w.brush(p.x, p.z, 6, '#e5533c'); return; } const poor = q.w.ok && !g.can(q.w.cost), lock = this.what in CROSS && !g.open(CROSS[this.what as Cross].unlock); w.ghostWork(q.w.lines, q.w.ok && !poor && !lock); const n = q.w.doomed.length;
    this.ui.tip(lock ? `${CROSS[this.what as Cross].unlock} lakosnál nyílik meg` : !q.w.ok ? q.w.why : poor ? `Nincs elég pénz: ${fmt(q.w.cost)}` : `${q.w.name}, ${fmt(q.w.cost)}${n ? `, ${n} épület bontásával` : ''}${this.what === 'trombita' ? '. A bekötőút az egér oldalán lesz.' : ''}`, !q.w.ok || poor || lock);
  }
  down(p: Pt) {
    const { g } = this.ui; if (this.what === 'szabaly') { const n = g.net.crossing(p.x, p.z, p.y); if (n) this.ui.openJunction(n.id); else this.ui.toast('Kattints egy kereszteződésre', 'info'); return; }
    const q = this.plan(p); if (!q) return; if (this.what in CROSS && !g.open(CROSS[this.what as Cross].unlock)) { this.ui.toast(`${CROSS[this.what as Cross].unlock} lakosnál nyílik meg`, 'baj'); return; } const why = g.buildWork(q.o); if (why) { this.ui.toast(why, 'baj'); return; } const made = g.made; this.ui.pushUndo('útépítés', () => g.unbuildWork(made)); this.ui.toast(`${q.w.name} elkészült${this.what in CROSS ? '. Kösd be az utat a végénél.' : ''}`, 'jo'); this.last = null; this.move(p);
  }
  cancel() { return false; }
  close() { this.ui.w.hideGhost(); }
}
export const MODE: Record<Mode0, string> = { nyilt: 'Szabad áthaladás', jobb: 'Jobbkéz-szabály', fout: 'Elsőbbségadás', stop: 'Stoptábla', lampa: 'Jelzőlámpa', kor: 'Körforgalom' };
/** Names a junction by its streets. */
export const junctionName = (g: UI['g'], n: Node) => { const L = [...new Set(n.e.filter(i => !isRing(g.net.type(g.net.edges[i]!))).map(i => g.street(i)))]; return g.net.junctions.get(n.id)?.mode === 'kor' ? `${L[0] ?? 'Körforgalom'}, körforgalom` : L.length > 1 ? `${L[0]} és ${L[1]}` : `${L[0] ?? 'Út'}, kereszteződés`; };

export class ZoneTool implements Tool {
  id = 'ovezet'; paint = true; private snap: Uint8Array | null = null; private n = 0;
  constructor(private ui: UI, public zone: Zone | null, public mode: 'ecset' | 'utca' = 'ecset', public r = 24) { ui.w.terrain.showCells(ui.g, true); }
  move(p: Pt) { const col = this.zone ? ZONES[this.zone].color : '#e5533c'; if (this.mode === 'ecset') { this.ui.w.ribbonOff(); this.ui.w.brush(p.x, p.z, this.r, col); this.ui.tip(''); } else { const e = this.ui.g.net.pickEdge(p.x, p.z, 26); this.ui.w.hideGhost(); if (e) this.ui.w.ghostEdge(e.e.id, null); this.ui.tip(e ? `${this.zone ? ZONES[this.zone].short : 'Törlés'}: ${this.ui.g.street(e.e.id)} ezen az oldalon` : 'Mutass egy út mellé'); } }
  down(p: Pt) { this.snap = this.ui.g.zone.slice(); this.n = 0; this.drag(p); }
  drag(p: Pt) { const g = this.ui.g; if (this.mode === 'ecset') this.n += g.paint(p.x, p.z, this.r, this.zone); else { const e = g.net.pickEdge(p.x, p.z, 26); if (e) this.n += g.paintRoad(e.e, e.side, this.zone); } this.move(p); }
  up() { const s = this.snap, g = this.ui.g; if (s && this.n) this.ui.pushUndo('övezet', () => { g.zone.set(s); g.emit({ t: 'zone' }); g.commit(); return true; }); this.snap = null; }
  cancel() { return false; }
  close() { this.ui.w.hideGhost(); this.ui.w.terrain.showCells(this.ui.g, false); }
}

export class BuildTool implements Tool {
  id = 'epulet'; private last: Pt | null = null;
  constructor(private ui: UI, public def: Def, public custom: Partial<Params> = {}) {}
  move(p: Pt) {
    this.last = p; const { g, w } = this.ui, a = g.aim(this.def, p.x, p.z), gift = (g.gift[this.def.id] ?? 0) > 0, cost = gift ? 0 : g.price(this.def, this.custom), ok = a.ok && (gift || (g.can(cost) && g.open(this.def.unlock)));
    w.ghostBuilding(this.def, this.custom, a.x, a.z, a.rot, ok, a.y); this.ui.tip(!a.ok ? a.why : !gift && !g.open(this.def.unlock) ? `${this.def.unlock} lakosnál nyílik meg` : ok ? `${this.def.name}, ${gift ? 'ajándék' : fmt(cost)}${a.doomed.length ? `, ${a.doomed.length} ház bontásával` : ''}` : `Nincs elég pénz: ${fmt(cost)}`, !ok);
  }
  /** Redraws the preview after its look was changed. */
  redraw() { if (this.last) this.move(this.last); }
  down(p: Pt) {
    const g = this.ui.g, before = g.money, b = g.place(this.def, p.x, p.z, structuredClone(this.custom)); if (typeof b === 'string') { this.ui.toast(b, 'baj'); return; }
    const cost = before - g.money; this.ui.pushUndo(this.def.name, () => { if (!g.blds[b.id]) return false; g.remove(b.id); g.refund(cost); return true; }); this.move(p);
    if (this.def.stats.station) this.ui.toast(`${this.def.name} kész. A Járatok menüben kösd be egy vonalba.`, 'info');
  }
  cancel() { return false; }
  close() { this.ui.w.hideGhost(); }
}

export class RazeTool implements Tool {
  id = 'bontas';
  constructor(private ui: UI) {}
  private hit(p: Pt): { b?: Bld; e?: Edge; stop?: number } { const { g, w } = this.ui, id = w.city.pick(w.ray(p.mx, p.my)), e = g.net.pickEdge(p.x, p.z, 1) ?? (id ? null : g.net.pickEdge(p.x, p.z, 1, undefined, true)); for (const s of g.tr.allStops()) if (s.b === undefined && Math.hypot(s.x - p.x, s.z - p.z) < 6) return { stop: s.id }; if (id && !(e && e.d < g.net.type(e.e).width / 2)) return { b: g.blds[id] }; return e ? { e: e.e } : {}; }
  move(p: Pt) {
    const { g, w } = this.ui, h = this.hit(p); w.hideGhost(); if (h.stop !== undefined) { const s = g.tr.stops[h.stop]!; w.brush(s.x, s.z, 5, '#e5533c'); this.ui.tip(`Megálló bontása: ${s.name}`, true); }
    else if (h.b) { w.ghostLot(h.b, false); this.ui.tip(`Bontás: ${h.b.name ?? DEF[h.b.def].name}${h.b.own ? `, visszajár ${fmt(DEF[h.b.def].cost * .3)}` : h.b.pop > 1 ? `, ${Math.round(h.b.pop)} lakó költözik el` : ''}`, true); }
    else if (h.e) { w.ghostEdge(h.e.id, null, false); const r = g.net.ring(h.e.id); if (r) w.ghostWork(r.edges.map(i => g.net.edges[i]!).map(e => ({ w: g.net.type(e).width, pts: Array.from({ length: e.n + 1 }, (_, i): [number, number, number] => [e.px[i], e.py[i], e.pz[i]]) })), false); this.ui.tip(g.nodeExt(h.e) ? 'Az országos hálózat nem bontható' : r ? 'Az egész körforgalom bontása' : `Út bontása: ${g.street(h.e.id)}`, true); } else this.ui.tip('Kattints arra, amit el akarsz bontani');
  }
  down(p: Pt) {
    const g = this.ui.g, h = this.hit(p); if (h.stop !== undefined) { g.tr.removeStop(h.stop); g.emit({ t: 'line' }); }
    else if (h.b) { const b = h.b, zoned = !b.own; g.raze(b.id); if (!zoned) this.ui.toast(`Elbontva: ${b.name ?? DEF[b.def].name}`, 'info'); } else if (h.e && !g.razeRoad(h.e.id)) this.ui.toast('Az országos hálózat nem bontható', 'baj'); this.move(p);
  }
  cancel() { return false; }
  close() { this.ui.w.hideGhost(); }
}

export class LineTool implements Tool {
  id = 'jarat'; stops: number[] = []; private fresh = new Set<number>();
  /** Bends of a metro tunnel after each stop; the last list still waits for its station. */
  private via: [number, number][][] = [];
  constructor(private ui: UI, public mode: Mode) { const had = new Set([...ui.g.tr.allStops()].map(s => s.id)), q = ui.g.gate(mode); if (q && !had.has(q.id)) this.fresh.add(q.id); ui.w.metro.show(mode === 'metro'); this.draw(); }
  private near(p: Pt): number { let best = -1, br = 1; for (const s of this.ui.g.tr.allStops()) if (s.mode === this.mode) { const r = Math.hypot(s.x - p.x, s.z - p.z) / (s.ext ? 60 : s.b !== undefined ? 40 : 12); if (r < br) { br = r; best = s.id; } } return best; }
  private at(i: number): [number, number] { const s = this.ui.g.tr.stops[i]!; return [s.x, s.z]; }
  /** The course so far, with the pointer as its end when given. */
  private trace(end?: [number, number]): [number, number][][] {
    const S = this.stops.filter(i => this.ui.g.tr.stops[i]); if (this.mode === 'metro') { const P = S.flatMap((s, i) => [this.at(s), ...(this.via[i] ?? [])]); if (end) P.push(end); return P.length > 1 ? curve(P) : []; }
    if (this.mode === 'hajo') return S.slice(1).map((s, i) => sail(this.ui.g.map, ...this.at(S[i]), ...this.at(s)) ?? [this.at(S[i]), this.at(s)]); return [];
  }
  private draw(end?: [number, number]) { const T = this.ui.g.tr; this.ui.w.showRoutes(true, -2, this.stops.map(i => T.stops[i]).filter(s => !!s), this.trace(end), this.via.flat()); }
  move(p: Pt) {
    const { g, w } = this.ui, M = MODES[this.mode], s = this.near(p); w.hideGhost();
    if (s >= 0) { const q = g.tr.stops[s]!; w.brush(q.x, q.z, 7, M.color, 1); const i = this.stops.indexOf(s); this.ui.tip(i === 0 && this.stops.length > 2 ? 'Körjárat bezárása' : i === this.stops.length - 1 && i > 0 ? 'Járat befejezése' : q.name); return; }
    if (this.mode === 'metro' && this.stops.length) { const L = this.trace([p.x, p.z]), m = L.reduce((s, q) => s + lengths(q)[q.length - 1], 0); this.draw([p.x, p.z]); this.ui.tip(`Alagút: ${Math.round(m)} m, ${fmt(m * TUNNEL)}. Kattints ide egy kanyarhoz, vagy a következő állomásra.`); return; }
    if (M.station) { this.ui.tip(`Kattints egy ${M.stop === 'állomás' ? 'állomásra' : M.stop === 'kikötő' ? 'hajóállomásra' : 'pályaudvarra'}`, true); return; }
    const e = g.net.pickEdge(p.x, p.z, 6); if (!e) { this.ui.tip('Megállót út mellé tehetsz', true); return; } const ok = g.tr.fits(this.mode, e.e), at = g.net.at(e.e, e.s); w.brush(at.x, at.z, 6, ok ? M.color : '#e5533c', at.y + .5); this.ui.tip(ok ? `Új megálló: ${g.street(e.e.id)}` : this.mode === 'villamos' ? 'Ezen az úton nincs villamospálya' : this.mode === 'troli' ? 'Ezen az úton nincs felsővezeték' : 'Itt nem jár busz', !ok);
  }
  down(p: Pt) {
    const { g } = this.ui, s = this.near(p); if (s >= 0) { const i = this.stops.indexOf(s); if (i === 0 && this.stops.length > 2) { this.finish(true); return; } if (i >= 0 && i === this.stops.length - 1 && i > 0) { this.finish(); return; } if (i < 0) this.stops.push(s); }
    else if (this.mode === 'metro' && this.stops.length) (this.via[this.stops.length - 1] ??= []).push([p.x, p.z]);
    else { if (MODES[this.mode].station) { this.ui.toast(`Előbb építs ${this.mode === 'metro' ? 'metróállomásokat' : this.mode === 'vonat' ? 'vasútállomásokat a sínek mellé' : this.mode === 'hajo' ? 'hajóállomásokat a vízpartra' : 'felvonóállomásokat'} az Épületek menüből.`, 'baj'); return; } const e = g.net.pickEdge(p.x, p.z, 6); if (!e || !g.tr.fits(this.mode, e.e)) { this.ui.toast('Ide nem kerülhet megálló', 'baj'); return; } const at = g.net.at(e.e, e.s), q = g.tr.addStop(this.mode, e.e.id, e.s, at.x, at.z, g.street(e.e.id)); this.fresh.add(q.id); this.stops.push(q.id); g.emit({ t: 'line' }); }
    this.draw(); this.ui.refreshTray();
  }
  finish(loop = false) {
    const g = this.ui.g; if (this.stops.length < 2) { this.ui.toast('Legalább két megálló kell', 'baj'); return; }
    const S = this.stops, bends = this.via.flatMap((pts, i) => pts?.length && (S[i + 1] !== undefined || loop) ? [{ a: S[i], b: S[i + 1] ?? S[0], pts }] : []), l = g.newLine(this.mode, [...S], loop, bends); if (typeof l === 'string') { this.ui.toast(l, 'baj'); return; }
    for (const id of l.stops) this.fresh.delete(id); this.stops = []; this.via = []; this.ui.toast(`Elindult a ${l.name} ${MODES[this.mode].line}`, 'jo'); this.ui.setTool(null); this.ui.lineId = l.id; this.ui.openPanel('jaratok');
  }
  key(k: string) { if (k === 'Enter') { this.finish(); return true; } return false; }
  cancel() { const bend = this.via[this.stops.length - 1]; if (bend?.length) { bend.pop(); this.draw(); return true; } const id = this.stops.pop(); if (id === undefined) return false; if (this.fresh.delete(id)) this.ui.g.dropStop(id); this.draw(); this.ui.refreshTray(); return true; }
  close() { for (const id of this.fresh) this.ui.g.dropStop(id); this.ui.w.hideGhost(); this.ui.w.showRoutes(false); this.ui.w.metro.show(false); }
}

export class DistrictTool implements Tool {
  id = 'kerulet'; paint = true;
  constructor(private ui: UI, public district: number, public r = 60) { ui.showDistricts(); }
  move(p: Pt) { const d = this.ui.g.districts.find(q => q.id === this.district); this.ui.w.brush(p.x, p.z, this.r, d?.color ?? '#e5533c'); this.ui.tip(d ? d.name : 'Kerület törlése'); }
  down(p: Pt) { this.drag(p); }
  drag(p: Pt) { this.ui.g.paintDistrict(p.x, p.z, this.r, this.district); this.ui.showDistricts(); this.move(p); }
  cancel() { return false; }
  close() { this.ui.w.hideGhost(); this.ui.setOverlay(null); }
}

/** The digger: raises, lowers, smooths or levels the ground while the button is held. */
export class TerrainTool implements Tool {
  id = 'terep'; paint = true; private at: Pt | null = null; private keep: Float32Array | null = null; private money = 0; private flat = 0; private box = [0, 0, 0, 0]; private t = 0;
  constructor(private ui: UI, public mode: Brush = 'emel', public r = 45) {}
  move(p: Pt) { const L = this.ui.g.net.land; this.ui.w.brush(p.x, p.z, this.r, this.mode === 'suly' ? '#e0a03c' : '#6fd08a'); this.ui.tip(`${L.y(p.x, p.z).toLocaleString('hu-HU', { maximumFractionDigits: 1 })} m magas, lejtése ${Math.round(L.slope(p.x, p.z) * 100)}%${this.keep && !this.ui.g.free ? `, eddig ${fmt(this.money - this.ui.g.money)}` : ''}`); }
  down(p: Pt) { const g = this.ui.g, L = g.net.land; L.wake(); this.keep = L.edit.slice(); this.money = g.money; this.flat = L.y(p.x, p.z); this.box = [p.x, p.z, p.x, p.z]; this.at = p; this.t = 0; }
  drag(p: Pt) { this.at = p; this.move(p); }
  tick(dt: number) {
    const p = this.at; if (!p || !this.keep) return; this.t += dt; if (this.t < .07) return; const pow = Math.min(.2, this.t) * (this.mode === 'emel' || this.mode === 'suly' ? 6 : 5); this.t = 0;
    if (!this.ui.g.terraform(p.x, p.z, this.r, this.mode, pow, this.flat)) { this.ui.toast('Nincs elég pénz a földmunkára', 'baj'); this.up(); return; } const B = this.box, r = this.r + 8; this.box = [Math.min(B[0], p.x - r), Math.min(B[1], p.z - r), Math.max(B[2], p.x + r), Math.max(B[3], p.z + r)]; this.move(p);
  }
  up() {
    const e = this.keep, g = this.ui.g, B = this.box; this.at = this.keep = null; if (!e || B[0] === B[2]) return; const cost = Math.max(0, this.money - g.money); g.regrade(B[0], B[1], B[2], B[3]);
    this.ui.pushUndo('földmunka', () => { g.net.land.restore(e); g.refund(cost); g.regrade(B[0], B[1], B[2], B[3]); return true; });
  }
  cancel() { return false; }
  close() { this.up(); this.ui.w.hideGhost(); }
}

export const problemsOf = (b: Bld) => b.prob.map(p => PROBLEMS[p]);
