// Ready-made junctions: roundabouts in place of a crossing, and interchanges on a motorway. Everything is laid on a network that is handed in,
// so the same code draws the preview on a copy and builds the real thing.
import { ROAD, type RoadType } from '../data/roads';
import { isRing, Junction } from './junction';
import { inMap } from './map';
import type { Edge, Net, Node, Ring } from './net';

export interface Work { ok: boolean; why: string; cost: number; /** Houses that have to go. */ doomed: number[]; edges: number[]; lines: { pts: [number, number, number][]; w: number }[]; x: number; z: number; y: number; name: string }
export type RingSize = 'kicsi' | 'kozepes' | 'nagy';
export const RING: Record<RingSize, { name: string; r: number; t: string }> = { kicsi: { name: 'Kis körforgalom', r: 16, t: 'kor_1' }, kozepes: { name: 'Közepes körforgalom', r: 23, t: 'kor_2' }, nagy: { name: 'Nagy körforgalom', r: 34, t: 'kor_2' } };
export type Cross = 'rombusz' | 'korcsomopont' | 'trombita' | 'lohere';
export const CROSS: Record<Cross, { name: string; desc: string; reach: number; unlock: number }> = {
  rombusz: { name: 'Rombusz', desc: 'Felüljáró négy rámpával. A legolcsóbb, lámpával szabályozva.', reach: 140, unlock: 0 },
  korcsomopont: { name: 'Körforgalmú', desc: 'Körforgalom az autópálya fölött. Lámpa nélkül is folyamatos.', reach: 175, unlock: 500 },
  trombita: { name: 'Trombita', desc: 'Egy bekötőúthoz, amely az autópályánál véget ér.', reach: 220, unlock: 500 },
  lohere: { name: 'Lóhere', desc: 'Nyolc rámpa, sehol nem kell megállni. Sok helyet kér.', reach: 195, unlock: 1500 },
};
const UP = 7;   // height of a bridge over the motorway

class Site {
  why = ''; made: number[] = []; doomed = new Set<number>(); cost = 0;
  constructor(public net: Net) {}
  bad(w: string) { this.why ||= w; }
  lay(a: number, b: number, cx: number, cz: number, t: string): Edge { const e = this.net.addEdge(a, b, cx, cz, t); this.made.push(e.id); return e; }
  straight(a: number, b: number, t: string) { const p = this.net.nodes[a]!, q = this.net.nodes[b]!; return this.lay(a, b, (p.x + q.x) / 2, (p.z + q.z) / 2, t); }
  /** Room, slopes, houses and price of everything that was laid. */
  check(factor = 1) {
    const N = this.net, mine = new Set(this.made); for (const id of this.made) {
      const e = N.edges[id]; if (!e) continue; const T = N.type(e); let air = 0; if (Math.abs(e.py[0] - e.py[e.n]) / e.len > .085) this.bad('Itt túl nagy a szintkülönbség');
      for (let i = 0; i <= e.n; i++) {
        const x = e.px[i], z = e.pz[i]; if (!inMap(x, z, 6)) this.bad('A térkép határán kívül'); if (e.st[i] === 1) air++; if (e.st[i] === 2) this.bad('Itt a hegy útban van');
        for (const o of N.near(x, z, 30)) { if (mine.has(o.id) || o.a === e.a || o.a === e.b || o.b === e.a || o.b === e.b) continue; const q = N.nearest(o, x, z); if (q.d < (T.width + N.type(o).width) / 2 - .6 && Math.abs(N.at(o, q.s).y - e.py[i]) < 5) this.bad('Túl közel egy másik úthoz'); }
      }
      this.clear(N.under(e, T.width / 2 - .15)); this.cost += T.cost * (e.len + air / (e.n + 1) * e.len * 5) * factor;
    }
  }
  clear(L: [number, boolean][]) { for (const [id, fixed] of L) if (fixed) this.bad('Egy épület útban van'); else this.doomed.add(id); }
  done(name: string, p: { x: number; z: number; y: number }): Work {
    const N = this.net; N.trim(); return { ok: !this.why, why: this.why, cost: Math.round(this.cost * 10) / 10, doomed: [...this.doomed], edges: this.made, x: p.x, z: p.z, y: p.y, name, lines: this.made.map(i => N.edges[i]).filter((e): e is Edge => !!e).map(e => ({ w: N.type(e).width, pts: Array.from({ length: e.n + 1 }, (_, i): [number, number, number] => [e.px[i], e.py[i], e.pz[i]]) })) };
  }
}
const none = (why: string, x: number, z: number): Work => ({ ok: false, why, cost: 0, doomed: [], edges: [], lines: [], x, z, y: 0, name: '' });

/** Turns the crossing or the piece of street near a point into a roundabout. */
export function roundabout(net: Net, x: number, z: number, size: RingSize): Work {
  const S = new Site(net), { r: R, t, name } = RING[size], T = ROAD[t]; let q = net.snap(x, z, 0, 20); if (q.node === undefined && q.edge === undefined) return none('Mutass egy kereszteződésre vagy egy útra', x, z);
  if (q.node !== undefined && net.nodes[q.node]!.e.some(i => isRing(net.type(net.edges[i]!)))) return none('Itt már körforgalom van', q.x, q.z); const c = q.node ?? net.split(q.edge!, q.s!), n = net.nodes[c]!; if (n.ext) return none('Az országos hálózat nem alakítható át', q.x, q.z);
  const cx = n.x, cz = n.z, cut: { id: number; s: number; an: number; hw: number }[] = [];
  for (const id of n.e) {
    const e = net.edges[id]!, E = net.type(e), f = e.a === c, d = (s: number) => { const p = net.at(e, f ? s : e.len - s); return Math.hypot(p.x - cx, p.z - cz); }; if (E.rail) S.bad('Vasúti átjáróból nem lehet körforgalom'); if (E.cat === 'palya') S.bad('Autópályára csomópont való, nem körforgalom'); if (E.tram) S.bad('Villamospálya nem fér a körforgalomba'); if (isRing(E)) S.bad('Itt már körforgalom van');
    let s = R - 1; while (s < e.len && d(s) < R) s += .5; if (s > e.len - 14) { S.bad('Túl közel van a következő kereszteződés'); continue; } const at = f ? s : e.len - s, p = net.at(e, at); if (net.tunnel(e, at) || net.tunnel(e, f ? 1 : e.len - 1)) S.bad('Alagútban nem építhető'); cut.push({ id, s: at, an: Math.atan2(p.z - cz, p.x - cx), hw: E.width / 2 });
  }
  cut.sort((a, b) => b.an - a.an); const turn = (a: number, b: number) => { let v = a - b; while (v <= .001) v += Math.PI * 2; return v; }, need = (h: number) => h + (h > 4 ? 3.2 : 1.6) + 1;
  cut.forEach((a, i) => { const b = cut[(i + 1) % cut.length]; if (cut.length > 1 && turn(a.an, b.an) * R < need(a.hw) + need(b.hw)) S.bad(size === 'nagy' ? 'Az utak túl kis szögben futnak össze' : 'Ide nagyobb körforgalom kell'); });
  if (S.why) return { ...S.done(name, n), ok: false };
  const y0 = n.y, on: { id: number; an: number }[] = []; for (const a of cut) { const e = net.edges[a.id]!, f = e.a === c, m = net.split(a.id, a.s), [, , e1, e2] = net.moved[net.moved.length - 1]; net.removeEdge(f ? e1 : e2); on.push({ id: m, an: a.an }); }
  if (on.some(o => Math.abs(net.nodes[o.id]!.y - y0) > 1.6)) S.bad('Ehhez túl lejtős a kereszteződés');
  const loop: { id: number; an: number }[] = []; on.forEach((a, i) => { loop.push(a); const b = on[(i + 1) % on.length], w = on.length > 1 ? turn(a.an, b.an) : Math.PI * 2, k = Math.ceil(w / 1.75), ya = net.nodes[a.id]!.y, yb = net.nodes[b.id]!.y; for (let j = 1; j < k; j++) { const an = a.an - w * j / k; loop.push({ id: net.addNode(cx + Math.cos(an) * R, cz + Math.sin(an) * R, ya + (yb - ya) * j / k), an }); } });
  loop.forEach((a, i) => { const b = loop[(i + 1) % loop.length], w = turn(a.an, b.an), m = a.an - w / 2, k = R / Math.cos(w / 2); S.lay(a.id, b.id, cx + Math.cos(m) * k, cz + Math.sin(m) * k, t); });
  const r0 = R - T.width / 2; for (let i = -r0; i <= r0; i += 2) for (let j = -r0; j <= r0; j += 2) if (i * i + j * j < r0 * r0) { const id = net.houseAt(cx + i, cz + j); if (id) S.clear([[id, net.onBlocked?.(id)?.fixed ?? false]]); if (net.land.wet(cx + i, cz + j) && y0 < 1) S.bad('Vízre nem építhető körforgalom'); }
  for (const e of net.near(cx, cz, R + 20)) if (!S.made.includes(e.id) && !on.some(o => o.id === e.a || o.id === e.b)) { const p = net.nearest(e, cx, cz); if (p.d < R + T.width / 2 + net.type(e).width / 2 + 1 && Math.abs(net.at(e, p.s).y - y0) < 5) S.bad('Túl közel egy másik úthoz'); }
  S.check(1.5); S.cost += R * R * .002; return S.done(name, { x: cx, z: cz, y: y0 });
}
/** Takes a roundabout away and joins its roads in the middle again. Returns the new roads. */
export function unring(net: Net, r: Ring): number[] {
  const arms: { id: number; t: string; into: boolean }[] = []; for (const id of r.edges) { const n = net.nodes[net.edges[id]!.a]!; for (const i of n.e) { const e = net.edges[i]!; if (!r.edges.includes(i)) arms.push({ id: n.id, t: e.t, into: e.b === n.id }); } } const c = arms.length ? net.addNode(r.x, r.z, r.y) : -1, S = new Site(net);
  for (const a of arms) if (a.into) S.straight(a.id, c, a.t); else S.straight(c, a.id, a.t); for (const id of r.edges) net.removeEdge(id); return S.made;
}

/** An interchange where a motorway passes near a point. `flip` turns it round, which matters for a road that comes from one side only. */
export function interchange(net: Net, x: number, z: number, kind: Cross, cross: RoadType, flip = false): Work {
  const S = new Site(net), { reach, name } = CROSS[kind], m = net.pickEdge(x, z, 30); if (!m || net.type(m.e).cat !== 'palya' || !net.type(m.e).fwd || !net.type(m.e).back) return none('Mutass egy autópályára', x, z);
  // way along the motorway, on through plain joints
  const walk = (u: number): { x: number; z: number; y: number; dx: number; dz: number } | null => { let e = m.e, s = m.s, d = (u >= 0) !== flip ? 1 : -1, left = Math.abs(u); for (let g = 0; g < 60; g++) { const room = d > 0 ? e.len - s : s; if (left <= room) { const p = net.at(e, s + d * left), k = (u >= 0 ? d : -d); return { ...p, dx: p.dx * k, dz: p.dz * k }; } left -= room; const n: Node = net.nodes[d > 0 ? e.b : e.a]!; if (n.ext || n.e.length !== 2) return null; const w = net.edges[n.e.find(i => i !== e.id)!]!; if (net.type(w).cat !== 'palya' || !net.type(w).back) return null; d = w.a === n.id ? 1 : -1; s = d > 0 ? 0 : w.len; e = w; } return null; };
  const O = walk(0)!, F: NonNullable<ReturnType<typeof walk>>[] = [], end = reach + 12; for (let u = -end; u <= end; u += 4) { const p = walk(u); if (!p) return none(`Ehhez ${Math.round(end / 5) * 10} m szabad autópálya kell`, x, z); F.push(p); }
  for (const p of F) if (p.dx * O.dx + p.dz * O.dz < .94 || Math.abs(-(p.x - O.x) * O.dz + (p.z - O.z) * O.dx) > 34) return none('Itt túl kanyargós az autópálya', x, z);
  /** Frame of the motorway u metres from the middle, as it was before anything was built. */
  const fr = (u: number) => { const f = Math.max(0, Math.min(F.length - 1.001, (u + end) / 4)), i = Math.floor(f), t = f - i, p = F[i], q = F[i + 1], l = (k: 'x' | 'y' | 'z' | 'dx' | 'dz') => p[k] + (q[k] - p[k]) * t; return { x: l('x'), y: l('y'), z: l('z'), dx: l('dx'), dz: l('dz') }; };
  const y0 = O.y, W = (u: number, v: number): [number, number] => { const p = fr(u); return [p.x - p.dz * v, p.z + p.dx * v]; };
  const joints: number[] = [], joint = (u: number): number => { const p = fr(u), q = net.snap(p.x, p.z, 0, 7, p.y), id = q.node ?? (q.edge !== undefined ? net.split(q.edge, q.s!) : -1); if (id < 0) { S.bad('Itt nem fér el'); return net.addNode(p.x, p.z, p.y); } joints.push(id); return id; };
  const node = (u: number, v: number, y: number) => { const [X, Z] = W(u, v); return net.addNode(X, Z, y); }, ground = (u: number, v: number): number => { const [X, Z] = W(u, v), q = net.snap(X, Z, 0, 14); return q.node !== undefined && !net.nodes[q.node]!.ext ? q.node : q.edge !== undefined && net.type(net.edges[q.edge]!).cat !== 'palya' ? net.split(q.edge, q.s!) : net.addNode(X, Z, net.land.deck(X, Z)); };
  /** Chain of curves: node, control point, point with its height, control point, … node. */
  const ramp = (a: number, P: [number, number, number?][], b: number) => { let from = a; for (let i = 0; i < P.length; i += 2) { const to = i + 1 < P.length ? node(P[i + 1][0], P[i + 1][1], P[i + 1][2]!) : b, [X, Z] = W(P[i][0], P[i][1]); S.lay(from, to, X, Z, 'lehajto'); from = to; } };
  const main: number[] = [], road = (...L: number[]) => { for (let i = 1; i < L.length; i++) S.straight(L[i - 1], L[i], cross.id); }, h = (k: number) => y0 + UP * k;
  if (kind === 'rombusz') {
    const J = [joint(-135), joint(135)], A = node(0, 48, h(1)), B = node(0, -48, h(1)); road(ground(0, 152), A, B, ground(0, -152)); main.push(A, B);
    ramp(J[0], [[-54, 48]], A); ramp(A, [[54, 48]], J[1]); ramp(J[1], [[54, -48]], B); ramp(B, [[-54, -48]], J[0]);
  } else if (kind === 'korcsomopont') {
    const J = [joint(-reach), joint(reach)], R = 46, P = [90, 30, -30, -90, -150, -210].map(a => node(Math.cos(a * Math.PI / 180) * R, Math.sin(a * Math.PI / 180) * R, h(1))); P.forEach((a, i) => { const k = R / Math.cos(Math.PI / 6), an = (60 - 60 * i) * Math.PI / 180, [X, Z] = W(Math.cos(an) * k, Math.sin(an) * k); S.lay(a, P[(i + 1) % 6], X, Z, 'kor_ap'); });
    road(ground(0, 152), P[0]); road(P[3], ground(0, -152)); ramp(J[0], [[-133, 23], [-98, 23.5, h(.42)], [-70, 24]], P[5]); ramp(P[1], [[70, 24], [98, 23.5, h(.42)], [133, 23]], J[1]); ramp(J[1], [[133, -23], [98, -23.5, h(.42)], [70, -24]], P[2]); ramp(P[4], [[-70, -24], [-98, -23.5, h(.42)], [-133, -23]], J[0]);
  } else {
    const c = 54, r = 32, far = c + r, loop = (a: number, b: number, su: number, sv: number, out: boolean) => { const P: [number, number, number?][] = [[su * far, sv * 25.5], [su * far, sv * c, h(.36)], [su * far, sv * far], [su * c, sv * far, h(.68)], [su * 25, sv * far]]; if (out) ramp(b, [...P].reverse(), a); else ramp(a, P, b); };
    if (kind === 'trombita') {
      const J = [joint(-reach), joint(-160), joint(-40), joint(160)], A = node(0, 60, h(1)), B = node(0, -60, h(1)); road(ground(0, 165), A, B); main.push(A);
      ramp(J[1], [[-62, 60]], A); ramp(A, [[62, 60]], J[3]); loop(J[2], B, -1, -1, false); ramp(B, [[0, -122], [-58, -122, h(.8)], [-112, -122], [-136, -78, h(.45)], [-154, -36]], J[0]);
    } else {
      const J = [joint(-190), joint(-40), joint(40), joint(190)], G = [ground(0, 190), ground(0, -190)], A = node(0, 60, h(1)), B = node(0, -60, h(1)); road(G[0], A, B, G[1]); const k = 75;
      loop(J[2], A, 1, 1, false); loop(J[1], A, -1, 1, true); loop(J[1], B, -1, -1, false); loop(J[2], B, 1, -1, true);
      ramp(J[0], [[-k, k]], G[0]); ramp(G[0], [[k, k]], J[3]); ramp(J[3], [[k, -k]], G[1]); ramp(G[1], [[-k, -k]], J[0]); joints.push(A, B, ...G);
    }
  }
  S.check(1.1); net.trim();
  // signs: no way across the oncoming lanes, and from a ramp only on along the road it joins
  for (const id of joints) { const n = net.nodes[id]!, J = new Junction(net, n), lanes: Record<number, number[][]> = {}; J.arms.forEach((a, i) => { if (a.T.id !== 'lehajto' || a.f) return; const X = J.exits(i).filter(b => J.arms[b].T.id !== 'lehajto').sort((p, q) => Math.abs(J.bend(i, p)) - Math.abs(J.bend(i, q))); if (X.length) lanes[a.e] = [[J.arms[X[0]].e]]; }); net.control(id, { ...n.ctl, noleft: true, ...(Object.keys(lanes).length ? { lanes } : {}) }); }
  for (const id of main) net.control(id, kind === 'trombita' ? { rule: 'fout', main: net.nodes[id]!.e.filter(i => net.edges[i]!.t === cross.id), noleft: true } : { rule: cross.fwd + cross.back > 2 ? 'lampa' : 'fout', main: net.nodes[id]!.e.filter(i => net.edges[i]!.t === cross.id) });
  return S.done(`${name} csomópont`, O);
}

/** What to build where. */
export type Order = { k: 'kor'; x: number; z: number; size: RingSize } | { k: 'csomo'; x: number; z: number; kind: Cross; cross: string; flip: boolean };
export const build = (net: Net, o: Order): Work => o.k === 'kor' ? roundabout(net, o.x, o.z, o.size) : interchange(net, o.x, o.z, o.kind, ROAD[o.cross] ?? ROAD.negy, o.flip);
