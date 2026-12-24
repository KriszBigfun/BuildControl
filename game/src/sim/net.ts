// Road network: nodes joined by quadratic-curve edges, crossings, junction setbacks, lots along the kerb, routing.
import { ROAD, type RoadType } from '../data/roads';
import { HALF, height, inMap, type MapId } from './map';

export interface Node { id: number; x: number; z: number; y: number; e: number[]; ext?: boolean; smooth: boolean; bx: number; bz: number }
export interface Edge {
  id: number; a: number; b: number; cx: number; cz: number; t: string; len: number; n: number;
  px: Float32Array; pz: Float32Array; py: Float32Array; tx: Float32Array; tz: Float32Array;   // n+1 samples, evenly spaced
  cutA: number; cutB: number; cells: Int32Array; cols: Col[]; vol: [number, number]; cong: number; dist?: number;
}
/** 8 m wide column of building cells beside a road. */
export interface Col { e: number; side: -1 | 1; i: number; s: number; x: number; z: number; nx: number; nz: number; n: number }
export interface Pt { x: number; z: number; y: number }
export interface Plan { ok: boolean; why: string; cost: number; len: number; type: RoadType; a: End; b: End; cx: number; cz: number; hits: Hit[]; bridge: number; pts: [number, number, number][]; doomed: number[] }
interface End extends Pt { node?: number; edge?: number; s?: number }
interface Hit { t: number; edge?: number; s?: number; node?: number; x: number; z: number }

export const RES = 2, RN = SIZE_N(), DEPTH = 6;
function SIZE_N() { return HALF * 2 / RES; }
export const ras = (x: number, z: number) => { const i = Math.floor((x + HALF) / RES), j = Math.floor((z + HALF) / RES); return i < 0 || j < 0 || i >= RN || j >= RN ? -1 : j * RN + i; };
export const right = (dx: number, dz: number): [number, number] => [-dz, dx];

export class Net {
  nodes: (Node | undefined)[] = []; edges: (Edge | undefined)[] = [];
  road = new Uint8Array(RN * RN);            // number of roads over each 2 m square
  bld = new Int32Array(RN * RN);             // building id over each square
  private hash = new Map<number, number[]>(); private claims = new Map<number, Col[]>();
  version = 0; dirtyE = new Set<number>(); dirtyN = new Set<number>();
  /** Whether a building may be cleared for a road, and points covering its footprint. */
  onBlocked?: (building: number) => { fixed: boolean; pts: [number, number][] } | null;
  constructor(public map: MapId) {}

  *all(): Generator<Edge> { for (const e of this.edges) if (e) yield e; }
  *allNodes(): Generator<Node> { for (const n of this.nodes) if (n) yield n; }
  type(e: Edge) { return ROAD[e.t] ?? ROAD.lakoutca; }

  // ---- geometry -------------------------------------------------------------
  private curve(a: Pt, b: Pt, cx: number, cz: number) {
    const M = 48, xs = [a.x], zs = [a.z], L = [0];
    for (let i = 1; i <= M; i++) { const t = i / M, u = 1 - t; xs.push(u * u * a.x + 2 * u * t * cx + t * t * b.x); zs.push(u * u * a.z + 2 * u * t * cz + t * t * b.z); L.push(L[i - 1] + Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1])); }
    const len = L[M], straight = Math.hypot(cx - (a.x + b.x) / 2, cz - (a.z + b.z) / 2) < .5, n = Math.max(1, Math.ceil(len / (straight && Math.abs(a.y - b.y) < .1 ? 12 : 4)));
    const px = new Float32Array(n + 1), pz = new Float32Array(n + 1), py = new Float32Array(n + 1), tx = new Float32Array(n + 1), tz = new Float32Array(n + 1);
    for (let i = 0, k = 0; i <= n; i++) {
      const s = len * i / n; while (k < M - 1 && L[k + 1] < s) k++;
      const f = L[k + 1] > L[k] ? (s - L[k]) / (L[k + 1] - L[k]) : 0, t = (k + f) / M, u = 1 - t;
      px[i] = u * u * a.x + 2 * u * t * cx + t * t * b.x; pz[i] = u * u * a.z + 2 * u * t * cz + t * t * b.z;
      let dx = u * (cx - a.x) + t * (b.x - cx), dz = u * (cz - a.z) + t * (b.z - cz), d = Math.hypot(dx, dz);
      if (d < 1e-4) { dx = b.x - a.x; dz = b.z - a.z; d = Math.hypot(dx, dz) || 1; }
      tx[i] = dx / d; tz[i] = dz / d; const q = i / n; py[i] = a.y + (b.y - a.y) * q * q * (3 - 2 * q);
    }
    return { len, n, px, pz, py, tx, tz };
  }
  /** Position, height and unit tangent at arc length s. */
  at(e: Edge, s: number): { x: number; z: number; y: number; dx: number; dz: number } {
    const f = Math.min(e.n, Math.max(0, s / e.len * e.n)), i = Math.min(e.n - 1, f | 0), t = f - i, l = (q: Float32Array) => q[i] + (q[i + 1] - q[i]) * t;
    const dx = l(e.tx), dz = l(e.tz), d = Math.hypot(dx, dz) || 1;
    return { x: l(e.px), z: l(e.pz), y: l(e.py), dx: dx / d, dz: dz / d };
  }
  nearest(e: Edge, x: number, z: number): { s: number; d: number; side: -1 | 1 } {
    let bd = 1e9, bs = 0, sd: -1 | 1 = 1;
    for (let i = 0; i < e.n; i++) {
      const ax = e.px[i], az = e.pz[i], vx = e.px[i + 1] - ax, vz = e.pz[i + 1] - az, t = Math.min(1, Math.max(0, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz || 1))), qx = ax + vx * t - x, qz = az + vz * t - z, d = qx * qx + qz * qz;
      if (d < bd) { bd = d; bs = (i + t) / e.n * e.len; sd = (vx * -qz - vz * -qx) > 0 ? 1 : -1; }
    }
    return { s: bs, d: Math.sqrt(bd), side: sd };
  }
  private key(x: number, z: number) { return Math.floor((x + 4096) / 64) * 256 + Math.floor((z + 4096) / 64); }
  near(x: number, z: number, r: number): Edge[] {
    const out = new Set<number>();
    for (let i = -Math.ceil(r / 64); i <= Math.ceil(r / 64); i++) for (let j = -Math.ceil(r / 64); j <= Math.ceil(r / 64); j++) for (const id of this.hash.get(this.key(x + i * 64, z + j * 64)) ?? []) out.add(id);
    return [...out].map(i => this.edges[i]!).filter(Boolean);
  }
  pickEdge(x: number, z: number, r: number, y?: number): { e: Edge; s: number; d: number; side: -1 | 1 } | null {
    let best: { e: Edge; s: number; d: number; side: -1 | 1 } | null = null;
    for (const e of this.near(x, z, r + 20)) { const q = this.nearest(e, x, z); if (q.d - this.type(e).width / 2 < r && (!best || q.d < best.d) && (y === undefined || Math.abs(this.at(e, q.s).y - y) < 5)) best = { e, ...q }; }
    return best;
  }

  // ---- planning a new road ----------------------------------------------------
  snap(x: number, z: number, y: number, r = 11): End {
    let best: End | null = null, bd = r;
    for (const e of this.near(x, z, r + 64)) for (const id of [e.a, e.b]) { const n = this.nodes[id]!, d = Math.hypot(n.x - x, n.z - z); if (d < bd && Math.abs(n.y - y) < 5) { bd = d; best = { x: n.x, z: n.z, y: n.y, node: id }; } }
    if (best) return best;
    const p = this.pickEdge(x, z, 2, y);
    if (p) { const w = this.at(p.e, p.s); if (p.s > 9 && p.e.len - p.s > 9) return { x: w.x, z: w.z, y: w.y, edge: p.e.id, s: p.s }; const n = this.nodes[p.s <= 9 ? p.e.a : p.e.b]!; return { x: n.x, z: n.z, y: n.y, node: n.id }; }
    return { x, z, y };
  }
  plan(a: End, b: End, cx: number, cz: number, type: RoadType): Plan {
    const c = this.curve(a, b, cx, cz), hits: Hit[] = [], P: Plan = { ok: false, why: '', cost: 0, len: c.len, type, a, b, cx, cz, hits, bridge: 0, pts: [], doomed: [] }, bad = (why: string) => { if (!P.why) P.why = why; };
    for (let i = 0; i <= c.n; i++) P.pts.push([c.px[i], c.py[i], c.pz[i]]);
    if (c.len < 12) bad('Túl rövid');
    if (Math.abs(a.y - b.y) / c.len > .13) bad('Túl meredek, kezdd távolabbról');
    if (a.node !== undefined && a.node === b.node) bad('Ugyanaz a csomópont');
    let bridge = 0; const doomed = new Set<number>(),  ends = [a, b], ds = c.len / c.n;
    for (let i = 0; i <= c.n; i++) {
      if (!inMap(c.px[i], c.pz[i], -1)) bad('A térkép határán kívül');
      if (height(this.map, c.px[i], c.pz[i]) < -.6 || c.py[i] > 2) bridge += ds;
      if (i && i < c.n) { const k = Math.abs(Math.atan2(c.tx[i] * c.tz[i - 1] - c.tz[i] * c.tx[i - 1], c.tx[i] * c.tx[i - 1] + c.tz[i] * c.tz[i - 1])); if (k > ds / Math.max(9, type.width * .7)) bad('Túl éles kanyar'); }
    }
    // crossings with other roads at about the same height
    const cand = new Set<Edge>(); for (let i = 0; i <= c.n; i++) for (const e of this.near(c.px[i], c.pz[i], 32)) cand.add(e);
    for (const e of cand) for (let i = 0; i < c.n; i++) for (let j = 0; j < e.n; j++) {
      const x1 = c.px[i], z1 = c.pz[i], ux = c.px[i + 1] - x1, uz = c.pz[i + 1] - z1, x3 = e.px[j], z3 = e.pz[j], vx = e.px[j + 1] - x3, vz = e.pz[j + 1] - z3, D = ux * vz - uz * vx;
      if (Math.abs(D) < 1e-6) continue;
      const t = ((x3 - x1) * vz - (z3 - z1) * vx) / D, u = ((x3 - x1) * uz - (z3 - z1) * ux) / D;
      if (t < 0 || t > 1 || u < 0 || u > 1) continue;
      const y1 = c.py[i] + (c.py[i + 1] - c.py[i]) * t, y2 = e.py[j] + (e.py[j + 1] - e.py[j]) * u;
      if (Math.abs(y1 - y2) > 5) continue;
      const s0 = (i + t) * ds, s = (j + u) / e.n * e.len, x = x1 + ux * t, z = z1 + uz * t;
      if (ends.some(q => (q.edge === e.id || (q.node !== undefined && (q.node === e.a || q.node === e.b))) && Math.hypot(q.x - x, q.z - z) < 14)) continue;
      if (Math.abs(y1 - y2) > 1.2) { bad('Nincs elég magasság a kereszteződésnél'); continue; }
      if (Math.abs(D) / (Math.hypot(ux, uz) * Math.hypot(vx, vz)) < .38) bad('Túl lapos szögű kereszteződés');
      const h: Hit = { t: s0 / c.len, x, z };
      if (s < 10) h.node = e.a; else if (e.len - s < 10) h.node = e.b; else { h.edge = e.id; h.s = s; }
      if (!hits.some(q => (h.node !== undefined && q.node === h.node) || Math.abs(q.t - h.t) * c.len < 3)) hits.push(h);
      if (type.rail !== this.type(e).rail && (type.speed > 90 || this.type(e).speed > 90) && (type.cat === 'palya' || this.type(e).cat === 'palya')) bad('Autópálya és vasút csak külön szinten keresztezheti egymást');
    }
    hits.sort((p, q) => p.t - q.t);
    for (let i = 0; i <= hits.length; i++) if (((hits[i]?.t ?? 1) - (hits[i - 1]?.t ?? 0)) * c.len < 9) bad('Túl közeli csomópontok');
    // squeezing in beside another road, water at the ends, buildings underneath
    for (let i = 0; i <= c.n; i++) {
      const joint = Math.min(...[...ends.map(q => [q.x, q.z]), ...hits.map(h => [h.x, h.z])].map(q => Math.hypot(q[0] - c.px[i], q[1] - c.pz[i])));
      for (const e of cand) { const q = this.nearest(e, c.px[i], c.pz[i]), lim = (type.width + this.type(e).width) / 2 - .6; if (q.d < lim && joint > lim * 2.3 + 5 && Math.abs(this.at(e, q.s).y - c.py[i]) < 5) bad('Túl közel egy másik úthoz'); }
    }
    for (const [id, fixed] of this.under(c as Edge, type.width / 2 - .15)) if (fixed) bad('Egy épület útban van'); else doomed.add(id);
    for (const q of [[a, c.tx[0], c.tz[0]], [b, -c.tx[c.n], -c.tz[c.n]]] as [End, number, number][]) if (q[0].node !== undefined || q[0].edge !== undefined) for (const [dx, dz] of this.dirs(q[0])) if (dx * q[1] + dz * q[2] > .92) bad('Túl éles szögben csatlakozik');
    P.doomed = [...doomed]; P.bridge = bridge; P.cost = Math.round(type.cost * (c.len + bridge * 5) * 10) / 10; P.ok = !P.why;
    return P;
  }
  private dirs(q: End): [number, number][] {
    if (q.edge !== undefined) { const w = this.at(this.edges[q.edge]!, q.s!); return [[w.dx, w.dz], [-w.dx, -w.dz]]; }
    return this.nodes[q.node!]!.e.map(i => this.out(this.edges[i]!, q.node!));
  }
  /** Unit direction in which an edge leaves a node. */
  out(e: Edge, node: number): [number, number] { return e.a === node ? [e.tx[0], e.tz[0]] : [-e.tx[e.n], -e.tz[e.n]]; }

  // ---- changing the network ---------------------------------------------------
  addNode(x: number, z: number, y = 0, ext = false): number { const id = this.nodes.length; this.nodes.push({ id, x, z, y, e: [], ext: ext || undefined, smooth: false, bx: 1, bz: 0 }); this.dirtyN.add(id); return id; }
  addEdge(a: number, b: number, cx: number, cz: number, t: string): Edge {
    const id = this.edges.length, e = { id, a, b, cx, cz, t, cutA: 0, cutB: 0, cells: new Int32Array(0), cols: [], vol: [0, 0], cong: 0, ...this.curve(this.nodes[a]!, this.nodes[b]!, cx, cz) } as Edge;
    this.edges.push(e); this.nodes[a]!.e.push(id); this.nodes[b]!.e.push(id); this.insert(e); this.dirtyE.add(id); this.dirtyN.add(a).add(b); this.version++;
    return e;
  }
  private insert(e: Edge) {
    const keys = new Set<number>(), cells = new Set<number>(), w = this.type(e).width, k = Math.max(1, Math.ceil(e.len / 1.5));
    for (let i = 0; i <= k; i++) { const p = this.at(e, e.len * i / k), [rx, rz] = right(p.dx, p.dz); keys.add(this.key(p.x, p.z)); for (let o = -w / 2 + .3; o <= w / 2 - .2; o += 1.4) { const q = ras(p.x + rx * o, p.z + rz * o); if (q >= 0) cells.add(q); } }
    for (const q of keys) { const l = this.hash.get(q); if (l) l.push(e.id); else this.hash.set(q, [e.id]); }
    e.cells = Int32Array.from(cells); for (const q of e.cells) this.road[q]++;
  }
  private extract(e: Edge) {
    for (const [q, l] of this.hash) { const i = l.indexOf(e.id); if (i >= 0) { l.splice(i, 1); if (!l.length) this.hash.delete(q); } }
    for (const q of e.cells) this.road[q]--;
    this.release(e);
  }
  removeEdge(id: number) {
    const e = this.edges[id]; if (!e) return;
    this.extract(e); this.edges[id] = undefined; this.dirtyE.add(id); this.version++;
    for (const n of [e.a, e.b]) { const q = this.nodes[n]!; q.e = q.e.filter(i => i !== id); this.dirtyN.add(n); if (!q.e.length) this.nodes[n] = undefined; }
  }
  split(id: number, s: number): number {
    const e = this.edges[id]!, p = this.at(e, s), a = this.nodes[e.a]!, b = this.nodes[e.b]!, n = this.addNode(p.x, p.z, p.y);
    // parameter t at arc length s, then de Casteljau
    let lo = 0, hi = 1; const len = (t: number) => { let L = 0, x0 = a.x, z0 = a.z; for (let i = 1; i <= 24; i++) { const q = t * i / 24, u = 1 - q, x = u * u * a.x + 2 * u * q * e.cx + q * q * b.x, z = u * u * a.z + 2 * u * q * e.cz + q * q * b.z; L += Math.hypot(x - x0, z - z0); x0 = x; z0 = z; } return L; };
    for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (len(m) < s) lo = m; else hi = m; }
    const t = (lo + hi) / 2, m = (u: number, v: number) => u + (v - u) * t;
    this.nodes[n]!.x = p.x; const [vf, vb] = e.vol; this.edges[id] = e;
    const keep = [e.a, e.b]; this.nodes[e.a]!.e.push(-1); this.nodes[e.b]!.e.push(-1); this.removeEdge(id);
    const e1 = this.addEdge(keep[0], n, m(a.x, e.cx), m(a.z, e.cz), e.t), e2 = this.addEdge(n, keep[1], m(e.cx, b.x), m(e.cz, b.z), e.t);
    for (const k of keep) this.nodes[k]!.e = this.nodes[k]!.e.filter(i => i !== -1);
    e1.vol = [vf, vb]; e2.vol = [vf, vb]; this.moved.push([id, s, e1.id, e2.id]);
    return n;
  }
  /** Edges replaced by a split since last read: [old id, split position, first half, second half]. */
  moved: [number, number, number, number][] = [];

  build(p: Plan): number[] {
    const end = (q: End) => q.node ?? (q.edge !== undefined ? this.locate(q) : this.addNode(q.x, q.z, q.y)), a = end(p.a), b = end(p.b), A = this.nodes[a]!, B = this.nodes[b]!, out: number[] = [];
    const nodes = [a, ...p.hits.map(h => h.node !== undefined && this.nodes[h.node] ? h.node : this.locate({ x: h.x, z: h.z, y: 0, edge: h.edge, s: h.s })), b], ts = [0, ...p.hits.map(h => h.t), 1];
    for (let i = 0; i < nodes.length - 1; i++) {
      if (nodes[i] === nodes[i + 1]) continue;
      const t0 = ts[i], t1 = ts[i + 1], C = (t: number, u: number, k: 'x' | 'z') => (1 - t) * (1 - u) * A[k] + ((1 - t) * u + t * (1 - u)) * (k === 'x' ? p.cx : p.cz) + t * u * B[k];   // blossom
      const n0 = this.nodes[nodes[i]]!, n1 = this.nodes[nodes[i + 1]]!, mid = Math.hypot(n1.x - n0.x, n1.z - n0.z) < 1;
      if (!mid) out.push(this.addEdge(nodes[i], nodes[i + 1], C(t0, t1, 'x'), C(t0, t1, 'z'), p.type.id).id);
    }
    return out;
  }
  private locate(q: End): number {
    let id = q.edge!, s = q.s!;
    for (const [old, at, e1, e2] of this.moved) if (old === id) { if (s <= at) id = e1; else { id = e2; s -= at; } }
    const e = this.edges[id];
    if (!e) { const n = this.snap(q.x, q.z, q.y); return n.node ?? (n.edge !== undefined ? this.split(n.edge, n.s!) : this.addNode(q.x, q.z, q.y)); }
    return s < 5 ? e.a : e.len - s < 5 ? e.b : this.split(id, s);
  }
  retype(id: number, t: string, flip = false) {
    const e = this.edges[id]; if (!e) return;
    this.extract(e); if (flip) { [e.a, e.b] = [e.b, e.a]; Object.assign(e, this.curve(this.nodes[e.a]!, this.nodes[e.b]!, e.cx, e.cz)); e.vol = [e.vol[1], e.vol[0]]; }
    e.t = t; this.insert(e); this.dirtyE.add(id); this.dirtyN.add(e.a).add(e.b); this.version++;
  }
  /** Buildings a wider replacement road would hit. */
  widen(e: Edge, t: RoadType): number[] {
    return this.under(e, t.width / 2 - 1.5).map(q => q[0]);   // a wider street may take a strip of the front gardens
  }
  /** Buildings within r of a road's centre line, and whether the player placed them. */
  private under(c: Edge, r: number): [number, boolean][] {
    const near = new Set<number>(), k = Math.ceil(c.len / 1.5), out: [number, boolean][] = [];
    for (let i = 0; i <= k; i++) { const p = this.at(c, c.len * i / k), [rx, rz] = right(p.dx, p.dz); for (let o = -r - 2; o <= r + 2; o += 1.5) { const q = ras(p.x + rx * o, p.z + rz * o), id = q < 0 ? 0 : this.bld[q]; if (id) near.add(id); } }
    for (const id of near) { const b = this.onBlocked?.(id); if (b?.pts.some(([x, z]) => this.nearest(c, x, z).d < r)) out.push([id, b.fixed]); } return out;
  }

  /** Refresh junction setbacks and the building columns around everything that changed. Returns the touched ids. */
  settle(): { edges: number[]; nodes: number[] } {
    const nodes = new Set([...this.dirtyN].filter(i => this.nodes[i]));
    for (const id of nodes) this.junction(this.nodes[id]!);
    const edges = new Set([...this.dirtyE]); for (const id of nodes) for (const e of this.nodes[id]!.e) edges.add(e);
    const around = new Set<Edge>();
    for (const id of edges) { const e = this.edges[id]; if (e) for (let s = 0; s <= e.len; s += 40) { const p = this.at(e, s); for (const q of this.near(p.x, p.z, 72)) around.add(q); } }
    const gone = [...this.dirtyE].some(i => !this.edges[i]) ? [...this.all()] : [...around];
    for (const e of gone) this.release(e);
    for (const e of gone.sort((p, q) => p.id - q.id)) this.columns(e);
    const res = { edges: [...edges, ...this.dirtyE], nodes: [...this.dirtyN] };
    this.dirtyE.clear(); this.dirtyN.clear(); this.moved.length = 0;
    return res;
  }
  private junction(n: Node) {
    const L = n.e.map(i => { const e = this.edges[i]!, d = this.out(e, n.id), t = this.type(e), f = e.a === n.id; return { e, d, ang: Math.atan2(d[1], d[0]), hw: t.width / 2, f, cut: 0 }; }).sort((p, q) => p.ang - q.ang);
    n.smooth = false;
    if (L.length === 2) {
      const [p, q] = L, dot = p.d[0] * q.d[0] + p.d[1] * q.d[1], T = this.type(p.e), oneway = T.strips.some((s, i) => { const m = T.strips[T.strips.length - 1 - i]; return s.k !== m.k || Math.abs(s.w - m.w) > .01 || s.dir !== -m.dir; });
      if (p.e.t === q.e.t && dot < -.72 && (!oneway || p.f !== q.f)) {
        n.smooth = true; let x = p.d[0] - q.d[0], z = p.d[1] - q.d[1]; const l = Math.hypot(x, z) || 1; n.bx = x / l; n.bz = z / l;   // direction out along p
        if (!p.f) { n.bx *= -1; n.bz *= -1; }
      }
    }
    if (!n.smooth && L.length > 1) L.forEach((p, i) => {
      for (const [q, th] of [[L[(i + 1) % L.length], 0], [L[(i + L.length - 1) % L.length], 1]] as [typeof p, number][]) {
        let a = th ? p.ang - q.ang : q.ang - p.ang; if (a <= 0) a += 2 * Math.PI;
        if (a < Math.PI * .93) p.cut = Math.max(p.cut, (q.hw + p.hw * Math.cos(a)) / Math.sin(a) + (Math.min(p.hw, q.hw) > 4 ? 3.2 : 1.6));
      }
      p.cut = Math.min(Math.max(p.cut, 1.5), Math.min(46, p.e.len * .46));
    });
    for (const p of L) if (p.f) p.e.cutA = n.smooth || L.length < 2 ? 0 : p.cut; else p.e.cutB = n.smooth || L.length < 2 ? 0 : p.cut;
  }

  // ---- lots -------------------------------------------------------------------
  private ck(x: number, z: number) { return Math.floor((x + 4096) / 8) * 2048 + Math.floor((z + 4096) / 8); }
  private cellAt(c: Col, j: number): [number, number] { return [c.x + c.nx * (4 + 8 * j), c.z + c.nz * (4 + 8 * j)]; }
  cell = this.cellAt;
  private release(e: Edge) { for (const c of e.cols) for (let j = 0; j < c.n; j++) { const [x, z] = this.cellAt(c, j), k = this.ck(x, z), l = this.claims.get(k); if (l) { const r = l.filter(q => q !== c); if (r.length) this.claims.set(k, r); else this.claims.delete(k); } } e.cols = []; }
  /** Whether a point lies on a carriageway or pavement. The raster only rules points out: its 2 m cells overhang slanted roads. */
  onRoad(x: number, z: number, m = .15): boolean { const k = ras(x, z); if (k < 0 || !this.road[k]) return false; for (const e of this.near(x, z, 30)) if (this.nearest(e, x, z).d < this.type(e).width / 2 - m) return true; return false; }
  private columns(e: Edge) {
    const T = this.type(e); if (!T.zone || Math.max(this.nodes[e.a]!.y, this.nodes[e.b]!.y) > .5) return;
    const u = e.len - Math.max(e.cutA, 1) - Math.max(e.cutB, 1), n = Math.floor((u + .5) / 8); if (n < 1) return;
    const s0 = Math.max(e.cutA, 1) + (u - n * 8) / 2 + 4;
    for (const side of [1, -1] as const) for (let i = 0; i < n; i++) {
      const p = this.at(e, s0 + i * 8), [rx, rz] = right(p.dx, p.dz), nx = rx * side, nz = rz * side, off = T.width / 2 + .2, c: Col = { e: e.id, side, i, s: s0 + i * 8, x: p.x + nx * off, z: p.z + nz * off, nx, nz, n: 0 };
      for (let j = 0; j < DEPTH; j++) {
        const [x, z] = this.cellAt(c, j); let ok = inMap(x, z, 10) && height(this.map, x, z) > -.15;
        if (ok) for (const [a, b] of [[0, 0], [-3, -3], [3, -3], [3, 3], [-3, 3]]) { const X = x + p.dx * a + nx * b, Z = z + p.dz * a + nz * b, k = ras(X, Z); if (k < 0 || this.onRoad(X, Z) || height(this.map, X, Z) < -.3) { ok = false; break; } }
        if (ok) loop: for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) for (const o of this.claims.get(this.ck(x + q * 8, z + r * 8)) ?? []) for (let m = 0; m < o.n; m++) { if (o === c) continue; const [X, Z] = this.cellAt(o, m); if (Math.hypot(X - x, Z - z) < 6.6) { ok = false; break loop; } }
        if (!ok) break;
        c.n++; const k = this.ck(x, z), l = this.claims.get(k); if (l) l.push(c); else this.claims.set(k, [c]);
      }
      if (c.n) e.cols.push(c);
    }
  }

  // ---- routing ----------------------------------------------------------------
  /** Dijkstra over nodes. weight() gets the edge and whether it is driven a->b; return Infinity to forbid. */
  search(src: [number, number][], weight: (e: Edge, fwd: boolean) => number, max = Infinity, goal?: (n: number, d: number) => boolean): { d: Float64Array; via: Int32Array } {
    const N = this.nodes.length, d = new Float64Array(N).fill(Infinity), via = new Int32Array(N).fill(-1), H: number[] = [], K: number[] = [];
    const push = (n: number, k: number) => { let i = H.length; H.push(n); K.push(k); while (i) { const p = (i - 1) >> 1; if (K[p] <= k) break; H[i] = H[p]; K[i] = K[p]; i = p; } H[i] = n; K[i] = k; };
    const pop = (): [number, number] => { const n = H[0], k = K[0], hn = H.pop()!, hk = K.pop()!; if (H.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= H.length) break; if (c + 1 < H.length && K[c + 1] < K[c]) c++; if (K[c] >= hk) break; H[i] = H[c]; K[i] = K[c]; i = c; } H[i] = hn; K[i] = hk; } return [n, k]; };
    for (const [n, k] of src) if (this.nodes[n] && k < d[n]) { d[n] = k; push(n, k); }
    while (H.length) {
      const [n, k] = pop(); if (k > d[n]) continue; if (goal?.(n, k)) break;
      for (const id of this.nodes[n]!.e) { const e = this.edges[id]!, f = e.a === n, w = k + weight(e, f), m = f ? e.b : e.a; if (w < d[m] && w <= max) { d[m] = w; via[m] = id; push(m, w); } }
    }
    return { d, via };
  }
  /** Edge list [id, driven forward] from the search origin to a node. */
  path(via: Int32Array, to: number): [number, boolean][] { const out: [number, boolean][] = []; let n = to, g = 0; while (via[n] >= 0 && g++ < 5000) { const e = this.edges[via[n]]!, f = e.b === n; out.push([e.id, f]); n = f ? e.a : e.b; } return out.reverse(); }
  /** Connected component per node, any road type. */
  components(): Int32Array { const c = new Int32Array(this.nodes.length).fill(-1); let k = 0; for (const n of this.allNodes()) if (c[n.id] < 0) { const st = [n.id]; c[n.id] = k; while (st.length) { const q = this.nodes[st.pop()!]!; for (const id of q.e) { const e = this.edges[id]!, m = e.a === q.id ? e.b : e.a; if (c[m] < 0) { c[m] = k; st.push(m); } } } k++; } return c; }
}
