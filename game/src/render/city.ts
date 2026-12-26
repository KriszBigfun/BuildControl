// Buildings and roads on the map: variant cache, level of detail, construction, lights, smoke, warning icons.
import * as THREE from 'three';
import { construct, DEF, type Params } from '../data/buildings';
import { srgb, type Geo, type Light, type Packed, type Prop, type Spot } from '../geo/geo';
import type { Bld, Game, Problem } from '../sim/game';
import { HALF } from '../sim/map';
import type { Rect } from '../sim/land';
import { Net } from '../sim/net';
import { Batch, LAMPN, lampMap, U } from './material';
import { Props } from './props';
import { edgeMesh, foundation, nodeMesh } from './roadmesh';
import type { Trees } from './trees';
import { chartOf, Doors, type Chart, type Entry, type Layout } from './ways';

interface Var { key: string; geo: [number, number]; refs: number; lights: Light[]; trees: Spot[]; props: Prop[]; done?: boolean; smoke: [number, number, number][]; top: number; plan?: Layout }
interface View { id: number; key: string; def: string; look: Partial<Params>; seed: number; inst: number; lod: number; x: number; y: number; z: number; rot: number; rise: number; owned: boolean; dim: number; bare?: boolean }
const SEEDS = 4;

const C1 = new THREE.Color(), hash = (a: number, b: number) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
/** Sun and rain leave no two houses quite the same colour. */
const weather = (x: number, z: number) => { const x0 = Math.round(x), z0 = Math.round(z), l = .93 + hash(x0, z0) * .13, w = (hash(z0, x0) - .5) * .05; return C1.setRGB(l + w, l, l - w); };
const CAR = new Set(['hatch', 'sedan', 'suv', 'city', 'kombi', 'mpv', 'coupe', 'pickup', 'oldie', 'van']);
export class City {
  private fresh = false; group = new THREE.Group(); private bat = new Batch(1200, 900_000, 1_400_000); private road = new Batch(900, 500_000, 700_000); private vars = new Map<string, Var>(); private views = new Map<number, View>(); private queue = new Set<number>(); private roads = new Map<string, { geo: number; inst: number; lights: Light[] }>(); private lampDirty = true; private lampT = 0; private lodT = 0;
  near = 330; g!: Game; selected = 0; private smoke: THREE.Points; private smokeDirty = true; icons: THREE.Points; private iconT = 0; private ident = new THREE.Matrix4(); rotors!: THREE.InstancedMesh; private outer: THREE.Mesh | null = null; loading = 0; private netQ = new Set<string>();
  constructor(private props: Props, private trees: Trees, private mat: THREE.Material) {
    this.road.mesh.renderOrder = .5; this.group.add(this.bat.mesh, this.road.mesh);
    const sm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uNight: U.uNight, uSunD: U.uSunD, uGlowC: U.uGlowC, uPx: { value: 900 } }, vertexShader: 'attribute vec4 aP; varying float vA, vF, vT; varying vec2 vS; uniform float uTime, uPx; uniform vec3 uSunD; void main(){ float l=fract(uTime*aP.y+aP.x); vec3 p=position; float s=aP.z*(1.3+l*5.2); p.y+=(l*9.+sqrt(l)*2.5)*aP.z; p.x+=l*l*aP.z*8.+sin(aP.x*40.+l*4.)*aP.z*.5; p.z+=l*aP.z*2.2+cos(aP.x*31.)*aP.z*.4; vA=(1.-l)*(1.-l*.4)*smoothstep(0.,.10,l); vF=aP.w*(1.-smoothstep(.0,.42,l)); vT=aP.x*17.+l*1.6; vec4 m=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; vS=(viewMatrix*vec4(uSunD,0.)).xy; gl_PointSize=min(480.,s*uPx/-m.z); }',
      fragmentShader: 'varying float vA, vF, vT; varying vec2 vS; uniform float uNight; uniform vec3 uGlowC; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); } void main(){ vec2 q=(gl_PointCoord-.5)*2.; q.y=-q.y; float c=cos(vT),s=sin(vT); vec2 r=mat2(c,s,-s,c)*q; float k=n(r*2.1+vT*3.)*.62+n(r*5.3-vT*2.)*.38, d=length(q), a=smoothstep(1.,.15,d+(k-.5)*.75)*vA; float lit=clamp(.62+dot(q,vS)*.42+(k-.5)*.7,.25,1.25); vec3 col=mix(mix(vec3(.60,.61,.63)*lit+uGlowC*.10*lit,vec3(.075,.08,.095)*lit,uNight),vec3(4.4,1.35,.22)*(.6+k*.8),vF); gl_FragColor=vec4(col,a*mix(.42,.9,vF)); }' });
    this.smoke = new THREE.Points(new THREE.BufferGeometry(), sm); this.smoke.frustumCulled = false; this.smoke.renderOrder = 4; this.icons = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ transparent: true, depthTest: false, uniforms: { tI: { value: null }, uPx: { value: 1 }, uEx: { value: 1.75 } }, vertexShader: 'attribute float aI; varying float vI; uniform float uPx; void main(){ vI=aI; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=clamp(5200./-m.z,13.,30.)*uPx; }', fragmentShader: 'varying float vI; uniform sampler2D tI; uniform float uEx; void main(){ vec2 u=gl_PointCoord; vec4 c=texture2D(tI,vec2((mod(vI,4.)+u.x)/4.,(floor(vI/4.)+u.y)/4.)); if(c.a<.05) discard; vec3 y=pow(min(c.rgb,vec3(1.)),vec3(2.2))*.93, A=1.-y*.983729, B=.0245786-y*.432951; gl_FragColor=vec4((-B+sqrt(B*B+4.*A*(.0000905+y*.238081)))/(2.*A)/uEx,c.a); }' }));
    this.icons.frustumCulled = false; this.icons.renderOrder = 9; this.group.add(this.smoke, this.icons);
  }
  setGame(g: Game) {
    this.g = g; this.fresh = true; this.later.clear(); this.props.clear(); this.doors.clear(); this.posed.clear(); for (const v of this.views.values()) this.drop(v); this.views.clear(); this.queue.clear(); for (const [k, r] of this.roads) { this.road.drop(r.geo); this.trees.set(k, null); } this.roads.clear(); this.netQ.clear();
    this.emitters(); this.selected = 0; for (const b of g.all()) this.see(b, true); for (const e of g.net.all()) this.netQ.add('e' + e.id); for (const n of g.net.allNodes()) this.netQ.add('n' + n.id); this.extend(); this.lampDirty = true;
  }
  /** Motorway and railway running on beyond the edge of the map. */
  private extend() {
    if (this.outer) { this.group.remove(this.outer); this.outer.geometry.dispose(); } const N = new Net(this.g.map), P: Packed[] = []; for (const n of this.g.net.allNodes()) if (n.ext) for (const id of n.e) { const e = this.g.net.edges[id]!, a = N.addNode(n.x, n.z), b = N.addNode(n.x - 3600, n.z), q = N.addEdge(b, a, n.x - 1800, n.z, e.t); P.push(edgeMesh(N, q).finish()); }
    if (!P.length) return; let nv = 0, ni = 0; for (const p of P) { nv += p.pos.length / 3; ni += p.idx.length; } const o: Packed = { pos: new Float32Array(nv * 3), nor: new Int8Array(nv * 4), uv: new Float32Array(nv * 2), col: new Uint8Array(nv * 4), aM: new Uint8Array(nv * 4), idx: new Uint32Array(ni) }; let v = 0, i = 0; for (const p of P) { o.pos.set(p.pos, v * 3); o.nor.set(p.nor, v * 4); o.uv.set(p.uv, v * 2); o.col.set(p.col, v * 4); o.aM.set(p.aM, v * 4); for (let k = 0; k < p.idx.length; k++) o.idx[i + k] = p.idx[k] + v; v += p.pos.length / 3; i += p.idx.length; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(o.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(o.nor, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(o.uv, 2)); g.setAttribute('aC', new THREE.BufferAttribute(o.col, 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(o.aM, 4)); g.setIndex(new THREE.BufferAttribute(o.idx, 1)); this.outer = new THREE.Mesh(g, this.mat); this.group.add(this.outer);
  }

  // ---- roads ------------------------------------------------------------------------
  /** The ground has changed shape: walls beside roads and plots are built again. */
  ground(R: Rect[]) {
    const N = this.g.net; if (!N.land.on) return; for (const r of R) { const x = (r[0] + r[2]) / 2, z = (r[1] + r[3]) / 2, hit = (b: Rect) => b[0] < r[2] && b[2] > r[0] && b[1] < r[3] && b[3] > r[1]; for (const e of Math.hypot(r[2] - r[0], r[3] - r[1]) > 500 ? N.all() : N.near(x, z, Math.hypot(r[2] - r[0], r[3] - r[1]) / 2)) if (hit(e.box)) { this.netQ.add('e' + e.id); this.netQ.add('n' + e.a); this.netQ.add('n' + e.b); } for (const b of this.g.all()) if (hit([b.x - 30, b.z - 30, b.x + 30, b.z + 30])) this.netQ.add('f' + b.id); }
  }
  net(edges: number[], nodes: number[]) { for (const e of edges) this.netQ.add('e' + e); for (const n of nodes) this.netQ.add('n' + n); }
  private buildRoads(budget: number) {
    const t0 = performance.now(), N = this.g.net; for (const k of this.netQ) {
      this.netQ.delete(k); const id = +k.slice(1), old = this.roads.get(k); let geo: Geo | null = null; if (k[0] === 'f') { const b = this.g.blds[id]; if (b) geo = foundation(N, b, DEF[b.def].lot); } else if (k[0] === 'e') { if (N.edges[id]) geo = edgeMesh(N, N.edges[id]!); } else if (N.nodes[id]) geo = nodeMesh(N, N.nodes[id]!);
      if (old) { this.road.drop(old.geo); this.roads.delete(k); this.trees.set(k, null); this.props.set(k, null); this.lampDirty = true; }
      if (geo && geo.idx.length) { const p = geo.finish(), gi = this.road.add(p), inst = this.road.instance(gi, this.ident); this.roads.set(k, { geo: gi, inst, lights: geo.lights }); this.trees.set(k, geo.trees); this.props.set(k, geo.props); if (geo.lights.length) this.lampDirty = true; }
      if (performance.now() - t0 > budget) break;
    }
  }

  // ---- buildings --------------------------------------------------------------------
  private keyOf(b: Bld): { key: string; look: Partial<Params>; seed: number } { const look = this.g.looks(b), seed = 1 + (b.look || b.id) % SEEDS, o = { ...look } as Record<string, unknown>; delete o.level; if (b.level > 1) o.level = b.level; return { key: b.def + '|' + JSON.stringify(o, Object.keys(o).sort()) + '|' + seed, look, seed }; }
  /** Whether somebody is on the paths of a building; it takes its new shape only when they are free. */ busy: (id: number) => boolean = () => false; /** Buildings that wait for this, since when. */ later = new Map<number, number>();
  private settle(now: number) { for (const [id, t] of this.later) { const b = this.g.blds[id]; if (!b) { this.later.delete(id); continue; } if (now - t < 60 && this.busy(id)) continue; this.later.delete(id); this.see(b, false, true); } }
  see(b: Bld, instant = false, sure = false) {
    const k = this.keyOf(b), o = this.views.get(b.id); if (o) { if (o.key !== k.key && !b.own && !sure && this.busy(b.id)) { if (!this.later.has(b.id)) this.later.set(b.id, this.clock); this.queue.add(b.id); return; } if (o.key !== k.key) { Object.assign(o, { look: k.look, seed: k.seed }); this.swap(o, k.key); } o.dim = -1; this.queue.add(b.id); return; }
    const v: View = { id: b.id, key: k.key, def: b.def, look: k.look, seed: k.seed, inst: -1, lod: -1, x: b.x, y: b.y, z: b.z, rot: b.rot, rise: instant ? b.built : 0, owned: b.own, dim: -1 }; this.views.set(b.id, v); this.ref(k.key).refs++; this.queue.add(b.id); this.trees.touch(b.x, b.z, 24);
  }
  private ref(key: string): Var { let v = this.vars.get(key); if (!v) this.vars.set(key, v = { key, geo: [-1, -1], refs: 0, lights: [], trees: [], props: [], smoke: [], top: 10 }); return v; }
  private unref(key: string) { const v = this.vars.get(key); if (v && --v.refs <= 0) { for (const g of v.geo) if (g >= 0) this.bat.drop(g); this.vars.delete(key); } }
  private swap(o: View, key: string) { const old = o.key; o.key = key; this.ref(key).refs++; o.lod = -1; this.old.push([old, o.id]); }
  private old: [string, number][] = [];
  gone(id: number) { const v = this.views.get(id); if (!v) return; this.drop(v); this.views.delete(id); this.doors.forget(id); this.netQ.add('f' + id); this.queue.delete(id); this.trees.touch(v.x, v.z, 30); this.lampDirty = this.smokeDirty = true; if (this.selected === id) this.selected = 0; }
  private drop(v: View) { if (v.inst >= 0) this.bat.mesh.deleteInstance(v.inst); v.inst = -1; this.trees.set('b' + v.id, null); this.props.set('b' + v.id, null); for (const [k, id] of this.old) if (id === v.id) this.unref(k); this.old = this.old.filter(q => q[1] !== v.id); this.unref(v.key); }
  private make(v: View, lod: number): Var {
    const r = this.ref(v.key); if (r.geo[lod] < 0) { const g = construct(DEF[v.def], v.look, v.seed, lod), p = g.finish(); r.geo[lod] = this.bat.add(p); if (!r.done) { r.done = true; r.props = g.props; r.trees = g.trees; r.lights = g.lights; r.smoke = g.smoke; } let t = 4; for (let i = 1; i < p.pos.length; i += 3) if (p.pos[i] > t) t = p.pos[i]; r.top = t; } return r;
  }
  /** The building on a plot seen from above in half metre squares: how high it reaches, and where its walls and rooms are. */
  private chart(x: number, z: number): [Chart, number, View] | null {
    const id = this.g.net.houseAt(x, z), v = id ? this.views.get(id) : undefined; if (!v) return null; const r = this.vars.get(v.key); if (!r) return null;
    const R = this.plan(v, r).chart, c = Math.cos(v.rot), s = Math.sin(v.rot), dx = x - v.x, dz = z - v.z, X = Math.floor((dx * c - dz * s) * 2 + R.w / 2), Z = Math.floor((dx * s + dz * c) * 2 + R.h / 2); return X < 0 || Z < 0 || X >= R.w || Z >= R.h ? null : [R, Z * R.w + X, v];
  }
  /** The furniture of a plot. Cars get a name, because they may drive off. */
  private lay(v: View, r: Var) { const L = Props.move(r.props, v.x, v.y, v.z, v.rot); L.forEach((p, i) => { if (CAR.has(p.n)) p.id = `b${v.id}:${i}`; }); return L; }
  private plan(v: View, r: Var): Layout { if (!r.plan) { const g = construct(DEF[v.def], v.look, v.seed, 1); r.plan = { chart: chartOf(g.finish(), DEF[v.def].lot), props: r.done ? r.props : g.props, trees: r.done ? r.trees : g.trees }; } return r.plan; }
  // ---- doors --------------------------------------------------------------------------
  doors = new Doors(() => this.g, id => { const v = this.views.get(id), b = this.g.blds[id]; return v && b && b.built >= 1 && v.rise >= 1 && !b.dead && this.vars.get(v.key)?.done ? v : null; }, p => this.plan(p as View, this.vars.get(p.key)!));
  /** Moves the leaves of the doors that are being used. */
  swing(G: Iterable<Entry>) { const on = new Set<string>(); for (const e of G) { const v = this.views.get(e.b), d = v && this.vars.get(v.key)?.plan?.doors?.[e.n]; if (!d) continue; on.add(e.id); const P = this.props.of('b' + e.b), a = e.open * e.open * (3 - 2 * e.open); d.parts.forEach((i, k) => { if (P[i]) this.props.pose(P[i], d.kind === 'leaf' ? { r: d.in ? a * 1.72 : -a * 1.85, x: 0, up: 0 } : d.kind === 'slide' ? { r: 0, x: (k ? 1 : -1) * a * .53, up: 0 } : { r: 0, x: 0, up: a * .94 }); }); } for (const [id, L] of this.posed) if (!on.has(id)) { for (const p of L) this.props.pose(p, null); this.posed.delete(id); } for (const e of G) { const d = this.vars.get(this.views.get(e.b)?.key ?? '')?.plan?.doors?.[e.n], P = this.props.of('b' + e.b); if (d && on.has(e.id)) this.posed.set(e.id, d.parts.map(i => P[i]).filter(Boolean)); } }
  private posed = new Map<string, Prop[]>();
  /** How high the building over a point reaches there, 0 outside: gardens and yards stay open to the camera. */
  roofAt(x: number, z: number): number { const q = this.chart(x, z); return q && q[0].y[q[1]] ? q[2].y + q[0].y[q[1]] * Math.max(.04, q[2].rise) : 0; }
  /** What is at a point: 0 nothing, 1 a wall or fence, 2 the inside of a house, 3 paving. */
  solid(x: number, z: number): number { const q = this.chart(x, z); return q ? q[0].in[q[1]] : 0; }
  topOf(id: number) { const v = this.views.get(id); return v ? this.vars.get(v.key)?.top ?? 10 : 10; }
  private matrix(v: View) { return new THREE.Matrix4().makeRotationY(v.rot).scale(new THREE.Vector3(1, Math.max(.04, v.rise), 1)).setPosition(v.x, v.y, v.z); }
  private apply(v: View, lod: number) {
    const r = this.make(v, lod); if (v.inst < 0) { v.inst = this.bat.instance(r.geo[lod], this.matrix(v)); } else this.bat.mesh.setGeometryIdAt(v.inst, r.geo[lod]);
    v.lod = lod; if (this.old.length) { for (const [k, id] of this.old) if (id === v.id) this.unref(k); this.old = this.old.filter(q => q[1] !== v.id); }
    const c = Math.cos(v.rot), s = Math.sin(v.rot); this.trees.set('b' + v.id, r.trees.map(t => ({ ...t, y: v.y, x: v.x + t.x * c + t.z * s, z: v.z - t.x * s + t.z * c }))); if (v.rise >= 1) this.props.set('b' + v.id, this.lay(v, r)); else v.bare = true; this.lampDirty = this.smokeDirty = true;
  }
  /** Per-frame work: stream geometry within a time budget, raise new buildings. */
  private clock = 0;
  update(dt: number, now: number, cam: THREE.Vector3, budget: number) {
    this.clock = now; if (this.later.size) this.settle(now);
    if (this.fresh) budget = Math.max(60, Math.min(140, dt * 700)); this.buildRoads(budget); const B = this.bat.mesh, t0 = performance.now();   // a town that has just been opened stands there at once
    if (now - this.lodT > .3) { this.lodT = now; for (const v of this.views.values()) { const want = Math.hypot(v.x - cam.x, v.z - cam.z, cam.y) < this.near * (v.lod === 0 ? 1.12 : 1) ? 0 : 1; if (v.lod !== want) this.queue.add(v.id); } }
    if (this.queue.size) { const L = [...this.queue].map(i => this.views.get(i)!).filter(Boolean).map(v => [Math.hypot(v.x - cam.x, v.z - cam.z, cam.y), v] as const).sort((a, b) => (a[1].inst < 0 ? 0 : 1) - (b[1].inst < 0 ? 0 : 1) || a[0] - b[0]); for (const [d, v] of L) { this.queue.delete(v.id); const want = d < this.near * (v.lod === 0 ? 1.12 : 1) ? 0 : 1; if (v.lod !== want || v.inst < 0) this.apply(v, v.inst < 0 && L.length > 60 ? 1 : want); if (performance.now() - t0 > budget) break; } }
    this.loading = this.queue.size + this.netQ.size; if (this.loading < 5) this.fresh = false; const C = new THREE.Color();
    for (const v of this.views.values()) { if (v.inst < 0) continue; const b = this.g.blds[v.id]; if (!b) continue; if (v.rise < b.built) { v.rise = Math.min(b.built, v.rise + dt * .55); B.setMatrixAt(v.inst, this.matrix(v)); } if (v.bare && v.rise >= 1) { v.bare = false; const r = this.vars.get(v.key); if (r) this.props.set('b' + v.id, this.lay(v, r)); } const d = b.dead ? .34 : b.fire ? .55 : b.off ? .6 : v.id === this.selected ? 1.5 : 1; if (d !== v.dim) { v.dim = d; B.setColorAt(v.inst, b.dead ? C.setRGB(.42, .39, .35) : v.id === this.selected ? C.setRGB(1.35, 1.5, 1.7) : d === 1 ? weather(v.x, v.z) : C.setRGB(d, d, d)); } }
    if (this.lampDirty && now - this.lampT > .5) { this.lampT = now; this.lampDirty = false; this.lamps(); } if ((this.smokeDirty || this.fires !== this.countFires()) && now - this.smT > .6) { this.smT = now; this.smokeDirty = false; this.emitters(); } if (now - this.iconT > .7) { this.iconT = now; this.warn(); } this.turn(now);
  }
  private smT = 0; private fires = 0; private countFires() { let n = 0; for (const b of this.g.all()) if (b.fire) n += b.id; return n; }
  private lamps() {
    lampMap.fill(0); const S = HALF * 2 / LAMPN, put = (x: number, z: number, r: number) => { const i0 = Math.max(0, Math.floor((x - r + HALF) / S)), i1 = Math.min(LAMPN - 1, Math.ceil((x + r + HALF) / S)), j0 = Math.max(0, Math.floor((z - r + HALF) / S)), j1 = Math.min(LAMPN - 1, Math.ceil((z + r + HALF) / S)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot((i + .5) * S - HALF - x, (j + .5) * S - HALF - z) / r; if (d < 1) { const k = j * LAMPN + i, a = (1 - d) * (1 - d) * 235; lampMap[k] = Math.min(255, lampMap[k] + a); } } };
    for (const r of this.roads.values()) for (const l of r.lights) put(l.x, l.z, l.r); for (const v of this.views.values()) { const r = this.vars.get(v.key); if (!r) continue; const c = Math.cos(v.rot), s = Math.sin(v.rot); for (const l of r.lights) put(v.x + l.x * c + l.z * s, v.z - l.x * s + l.z * c, l.r); } if (U.tLamp.value) U.tLamp.value.needsUpdate = true;
  }
  private emitters() {
    const pos: number[] = [], p: number[] = []; this.fires = this.countFires(); for (const v of this.views.values()) { const r = this.vars.get(v.key), b = this.g.blds[v.id]; if (!r || !b) continue; const c = Math.cos(v.rot), s = Math.sin(v.rot); if (b.built >= 1 && !b.dead && !b.off) for (const q of r.smoke) { const big = DEF[v.def].cat === 'lako' ? .55 : 2.1; for (let i = 0; i < 9; i++) { pos.push(v.x + q[0] * c + q[2] * s, v.y + q[1], v.z - q[0] * s + q[2] * c); p.push(i / 9 + v.id * .13, big > 1 ? .085 : .16, big, 0); } } if (b.fire) { const d = DEF[v.def]; for (let i = 0; i < 46; i++) { const a = Math.sin(i * 91.7) * .5, e = Math.cos(i * 47.3) * .5, x = a * d.lot[0] * 6, z = e * d.lot[1] * 4; pos.push(v.x + x * c + z * s, v.y + r.top * (.25 + (i % 7) / 9), v.z - x * s + z * c); p.push(i / 46, .3 + (i % 5) * .05, 1.7 + (i % 4) * .5, i % 3 ? 1 : 0); } } }
    const g = this.smoke.geometry; g.dispose(); this.smoke.geometry = new THREE.BufferGeometry(); this.smoke.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); this.smoke.geometry.setAttribute('aP', new THREE.Float32BufferAttribute(p, 4));
  }
  static ICON: Problem[] = ['aram', 'viz', 'szennyviz', 'szemet', 'ut', 'munkas', 'vevo', 'aru', 'tuz', 'elhagyott', 'bunozes', 'szennyezes', 'zaj', 'beteg'];
  showIcons = true;
  private warn() { const pos: number[] = [], a: number[] = []; if (this.showIcons) for (const b of this.g.all()) { if (!b.prob.length || b.built < 1 || pos.length > 2400) continue; const q = b.prob.find(p => ['tuz', 'elhagyott', 'aram', 'viz', 'ut', 'szennyviz', 'szemet', 'beteg'].includes(p)) ?? (b.bad > 20 ? b.prob[0] : undefined); if (!q) continue; pos.push(b.x, b.y + this.topOf(b.id) + 5, b.z); a.push(City.ICON.indexOf(q)); } const g = this.icons.geometry; g.dispose(); this.icons.geometry = new THREE.BufferGeometry(); this.icons.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); this.icons.geometry.setAttribute('aI', new THREE.Float32BufferAttribute(a, 1)); this.icons.visible = pos.length > 0; }
  private turn(now: number) { const R = this.rotors; if (!R) return; let k = 0; const M = new THREE.Matrix4(), Q = new THREE.Matrix4(); for (const v of this.views.values()) if (v.def === 'szelturbina' && v.rise >= 1 && k < 90) { M.makeRotationY(v.rot).setPosition(v.x + Math.sin(v.rot) * 2.5, v.y + 52.6, v.z + Math.cos(v.rot) * 2.5); Q.makeRotationZ(-now * 1.1 - v.id); M.multiply(Q); R.setMatrixAt(k, M); R.setColorAt(k++, new THREE.Color(1, 1, 1)); } if (R.count !== k || k) { R.count = k; R.instanceMatrix.needsUpdate = true; if (R.instanceColor) R.instanceColor.needsUpdate = true; } }
  recolor() { for (const v of this.views.values()) v.dim = -1; }
  tris() { return this.bat.mesh.count; }
  /** Building under a ray: the closest lot whose box is hit. */
  pick(ray: THREE.Ray): number { let best = 0, bd = 1e9; const inv = new THREE.Matrix4(), R = new THREE.Ray(), box = new THREE.Box3(), hit = new THREE.Vector3(); for (const v of this.views.values()) { const d = DEF[v.def], r = Math.hypot(d.lot[0], d.lot[1]) * 4, top = this.topOf(v.id); const to = Math.hypot(v.x - ray.origin.x, v.z - ray.origin.z); if (to - r > bd) continue; inv.makeRotationY(v.rot).setPosition(v.x, v.y, v.z).invert(); R.copy(ray).applyMatrix4(inv); const w = d.lot[0] * 4 - (top > 9 ? 1.5 : 0), l = d.lot[1] * 4 - (top > 9 ? 1.5 : 0); box.min.set(-w, 0, -l); box.max.set(w, top * .92, l); if (R.intersectBox(box, hit)) { const t = hit.distanceTo(R.origin); if (t < bd) { bd = t; best = v.id; } } } return best; }
}
export const tint = (h: string) => new THREE.Color(...srgb(h));
