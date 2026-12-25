// Moving things: cars that keep their lane, brake for each other and stop at red; buses, trams, trains, boats, cabins, people.
import * as THREE from 'three';
import type { Strip } from '../data/roads';
import { srgb } from '../geo/geo';
import type { Game, Trip } from '../sim/game';
import { right, type Edge } from '../sim/net';
import type { Line } from '../sim/transit';
import { WATER_Y } from '../sim/map';
import { deep } from './metro';
import { along } from '../sim/water';
import { geometry, painted, walker } from './material';
import { arms, lit, signal } from './roadmesh';
import { MODELS, PARTS, type Model } from './vehicles';

interface Veh {
  m: Model; col: THREE.Color; path: [number, boolean][]; k: number; u: number; end: number; v: number; lane: number; x: number; key: number; kind: string; line?: number; leg: number; wait: number; age: number; off: number; dead?: boolean;
  j?: { p: number[]; len: number; t: number }; tr: number[]; X: number; Y: number; Z: number; dx: number; dz: number; pitch: number; stuck: number; bus?: boolean; id: number; goal?: number; out?: boolean;
}
const COLS = ['#f1f1ed', '#dfe3e5', '#a9b1b7', '#3a4047', '#23272c', '#d0463a', '#c23b30', '#2f6fb5', '#5b9bd5', '#4d8a6c', '#eadfc4', '#e8a03c', '#7d8790'].map(c => new THREE.Color(...srgb(c)));
const CLOTH = ['#e0604f', '#3f7fc4', '#efbf45', '#4f9f78', '#f0ece2', '#9a68ad', '#4b5966', '#ee8a55', '#86b0c8', '#d2608a'].map(c => new THREE.Color(...srgb(c)));
const KINDS: Record<string, string> = { auto: 'd', teher: 'd', busz: 'bd', troli: 'bd', villamos: 'rq', vonat: 'k' };

export class Traffic {
  group = new THREE.Group(); veh: Veh[] = []; private lanes = new Map<number, Veh[]>(); private inst: Record<string, THREE.InstancedMesh> = {}; private n: Record<string, number> = {}; private sig: THREE.InstancedMesh; private sigs: { n: number; g: number; x: number; y: number; z: number; dx: number; dz: number }[] = []; private sigOf = new Map<number, number>(); private M = new THREE.Matrix4(); private t = 0; private uid = 1;
  fine = 1; max = 420; maxPed = 260; stops: THREE.InstancedMesh; private g!: Game; lines = new THREE.Group(); private glow: THREE.InstancedMesh;
  constructor() {
    const cap: Record<string, number> = { hatch: 400, sedan: 400, suv: 300, van: 160, person: 160, person2: 160, person3: 160, person4: 160, bike: 160, truck: 120, tractor: 90, trailer: 90 };
    for (const id of Object.keys(PARTS)) { const c = cap[id.replace('~', '')] ?? 90, m = new THREE.InstancedMesh(geometry(PARTS[id]()), id.startsWith('person') ? walker : painted, c); m.count = 0; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.setColorAt(0, COLS[0]); this.inst[id] = m; if (id !== 'rotor' && id !== 'stop') this.group.add(m); } for (const id in this.inst) if (this.inst[id + '~']) this.inst[id].userData.low = this.inst[id + '~'].geometry;
    this.stops = this.inst.stop; this.group.add(this.stops, this.lines); const sg = new THREE.SphereGeometry(.15, 8, 6); this.sig = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ toneMapped: false }), 1200); this.sig.count = 0; this.sig.frustumCulled = false; this.sig.setColorAt(0, new THREE.Color(1, 1, 1)); this.group.add(this.sig);
    const gg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, .5); this.glow = new THREE.InstancedMesh(gg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){u=uv;gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u; uniform float k; void main(){float y=1.-u.y;float d=abs(u.x-.5)*2.;float w=mix(.35,1.,y);gl_FragColor=vec4(vec3(1.,.9,.7)*pow(1.-y,1.4)*smoothstep(w,w*.2,d)*smoothstep(0.,.08,y)*.42*k,1.);}' }), 600); this.glow.count = 0; this.glow.frustumCulled = false; this.glow.renderOrder = 3; this.group.add(this.glow);
  }
  get rotor() { return this.inst.rotor; }
  setGame(g: Game) { this.g = g; this.veh = []; this.lanes.clear(); this.netChanged(); this.transit(); }

  private walkerOf() { return MODELS[['person', 'person2', 'person3', 'person4'][Math.random() * 4 | 0]]; }
  // ---- lanes and lights ---------------------------------------------------------
  private strips(e: Edge, fwd: boolean, kinds: string): Strip[] { const d = fwd ? 1 : -1, S = this.g.net.type(e).strips; for (const k of kinds) { const r = S.filter(s => s.k === k && (s.dir === d || s.dir === 0)); if (r.length) return r; } return []; }
  netChanged() {
    const N = this.g.net; this.sigs = []; this.sigOf.clear();
    for (const n of N.allNodes()) if (lit(N, n)) { const A = arms(N, n), a0 = A[0]; for (const a of A) { const grp = Math.abs(a.dx * a0.dx + a.dz * a0.dz) > .7 ? 0 : 1; this.sigOf.set(a.e.id * 2 + (a.f ? 0 : 1), n.id * 2 + grp); if (!(a.f ? a.T.back : a.T.fwd)) continue; const s = signal(a), o = a.l + 2.2; this.sigs.push({ n: n.id, g: grp, x: s.x, y: a.c.y + 3.2, z: s.z, dx: a.dx, dz: a.dz }, { n: n.id, g: grp, x: a.c.x + a.c.rx * o, y: a.c.y + 4.95, z: a.c.z + a.c.rz * o, dx: a.dx, dz: a.dz }); } }
    for (const v of this.veh) if (v.path.some(([id]) => !N.edges[id])) v.dead = true;
    this.sweep();
  }
  /** 0 green, 1 amber, 2 red for a group at a node. */
  private light(node: number, grp: number): number { const t = (this.t + node * 7.3) % 26, p = grp ? (t + 13) % 26 : t; return p < 10 ? 0 : p < 12 ? 1 : 2; }
  private enter(v: Veh) {
    const [id, f] = v.path[v.k], e = this.g.net.edges[id]; if (!e) { v.dead = true; return; }
    const L = v.kind === 'gyalog' || v.kind === 'bringa' ? [] : this.strips(e, f, KINDS[v.kind] ?? 'd'); if (!L.length && !(v.kind === 'gyalog' || v.kind === 'bringa')) { v.dead = true; return; }
    if (L.length) {
      const by = [...L].sort((a, b) => (f ? 1 : -1) * (a.x - b.x)); let i = v.bus ? by.length - 1 : Math.min(by.length - 1, Math.floor(((v.id * .618) % 1) * by.length)); const nx = v.path[v.k + 1], e2 = nx && this.g.net.edges[nx[0]];
      if (e2 && by.length > 1 && !v.bus) { const o = this.g.net.out(e2, f ? e.b : e.a), d = this.g.net.at(e, f ? e.len : 0), s = f ? 1 : -1, c = d.dx * s * o[1] - d.dz * s * o[0]; if (c > .5) i = by.length - 1; else if (c < -.5) i = 0; }
      v.lane = i; v.x = by[i].x; v.key = id * 32 + (f ? 16 : 0) + i;
    } else {
      const T = this.g.net.type(e), S = T.strips, s = v.off > 0 ? 1 : -1, d = f ? 1 : -1; let q: Strip | undefined; if (v.kind === 'bringa') { q = S.find(a => a.k === 'c' && a.dir === d) ?? S.filter(a => a.k === 'd' && a.dir === d).pop(); v.x = q ? q.x + (q.k === 'd' ? d * q.w * .3 : 0) : d * T.width * .3; } else { const w = S.filter(a => a.k === 's' || a.k === 'w'); q = s > 0 ? w[w.length - 1] : w[0]; v.x = q ? q.x + (Math.abs(v.off) - .5) * (q.w - .7) : s * (T.width / 2 - .5); } v.key = -1;
    }
    const last = v.k === v.path.length - 1; v.end = last ? v.end : e.len - (f ? e.cutB : e.cutA);
  }
  private put(v: Veh) { if (v.key < 0) return; const L = this.lanes.get(v.key); if (!L) { this.lanes.set(v.key, [v]); return; } let i = 0; while (i < L.length && L[i].u > v.u) i++; L.splice(i, 0, v); }
  private take(v: Veh) { const L = this.lanes.get(v.key); if (!L) return; const i = L.indexOf(v); if (i >= 0) L.splice(i, 1); if (!L.length) this.lanes.delete(v.key); }
  private sweep() { for (const v of this.veh) if (v.dead) this.take(v); this.veh = this.veh.filter(v => !v.dead); }
  private make(kind: string, m: Model, col: THREE.Color, path: [number, boolean][], s0: number, s1: number): Veh | null {
    const N = this.g.net, e = N.edges[path[0][0]], l = N.edges[path[path.length - 1][0]]; if (!e || !l) return null;
    const v: Veh = { m, col, path, k: 0, u: path[0][1] ? s0 : e.len - s0, end: 0, v: 0, lane: 0, x: 0, key: -1, kind, leg: 0, wait: 0, age: 0, off: (Math.random() < .5 ? -1 : 1) * Math.random(), tr: [], X: 0, Y: 0, Z: 0, dx: 0, dz: 1, pitch: 0, stuck: 0, id: this.uid++ };
    v.end = path.length === 1 ? (path[0][1] ? s1 : e.len - s1) : 0; if (path.length === 1 && v.end < v.u + 2) return null; v.goal = s1; this.enter(v); if (v.dead) return null; this.place(v); return v;
  }
  spawn(t: Trip) {
    if (this.veh.length > this.max + this.maxPed) return; const r = Math.random(); let m = MODELS.hatch, col = COLS[Math.random() * COLS.length | 0];
    if (t.mode === 'gyalog') { if (this.veh.filter(v => v.kind === 'gyalog').length > this.maxPed) return; m = this.walkerOf(); col = CLOTH[Math.random() * CLOTH.length | 0]; } else if (t.mode === 'bringa') { m = MODELS.bike; col = CLOTH[Math.random() * CLOTH.length | 0]; }
    else if (t.mode === 'teher') m = r < .45 ? MODELS.van : r < .8 ? MODELS.truck : MODELS.semi; else m = r < .4 ? MODELS.hatch : r < .7 ? MODELS.sedan : r < .93 ? MODELS.suv : r < .97 ? MODELS.taxi : r < .985 ? MODELS.police : MODELS.van;
    const v = this.make(t.mode, m, col, t.path, t.s0, t.s1); if (!v) return; if (v.key >= 0) { const L = this.lanes.get(v.key); if (L?.some(o => Math.abs(o.u - v.u) < 7)) return; } this.put(v); this.veh.push(v);
  }

  /** People out for a walk near the camera, besides those with an errand. */
  private near: Edge[] = []; private strollT = 0;
  private stroll(cam: THREE.Vector3, focus: THREE.Vector3, night: number) {
    if (cam.y > 260) return; const N = this.g.net; if (this.t > this.strollT) { this.strollT = this.t + 2; this.near = [...N.all()].filter(e => { const T = N.type(e); return T.walk && T.speed <= 60 && !T.rail && Math.hypot(e.cx - focus.x, e.cz - focus.z) < 190; }); }
    if (!this.near.length) return; const len = this.near.reduce((s, e) => s + e.len, 0), want = Math.min(this.maxPed * .75, len / 15 * Math.min(1, this.g.pop / 500) * (1 - .8 * night)); let n = 0; for (const v of this.veh) if (v.kind === 'gyalog') n++; if (n >= want) return;
    for (let q = 0; q < 3; q++) { const e = this.near[Math.floor(Math.random() * this.near.length)]; if (!N.edges[e.id]) continue; const path: [number, boolean][] = [[e.id, Math.random() < .5]]; for (let k = 0; k < 3; k++) { const [id, f] = path[path.length - 1], c = N.edges[id]!, node = N.nodes[f ? c.b : c.a], next = node?.e.filter(i => i !== id && N.edges[i] && N.type(N.edges[i]!).walk) ?? []; if (!next.length) break; const i = next[Math.floor(Math.random() * next.length)]; path.push([i, N.edges[i]!.a === node!.id]); }
      const l = N.edges[path[path.length - 1][0]]!, v = this.make('gyalog', this.walkerOf(), CLOTH[Math.random() * CLOTH.length | 0], path, e.len * (.1 + Math.random() * .8), l.len * (path[path.length - 1][1] ? .8 : .2)); if (v) this.veh.push(v); }
  }

  /** Cars passing through the part of town in view, so that streets are not empty right after loading. */
  private round: Edge[] = []; private cruiseT = 0;
  private cruise(cam: THREE.Vector3, focus: THREE.Vector3, night: number) {
    if (cam.y > 900) return; const N = this.g.net; if (this.t > this.cruiseT) { this.cruiseT = this.t + 2.5; this.round = [...N.all()].filter(e => !N.type(e).rail && e.len > 30 && Math.hypot(e.cx - focus.x, e.cz - focus.z) < 420 && (this.strips(e, true, 'd').length || this.strips(e, false, 'd').length)); }
    if (!this.round.length) return; const len = this.round.reduce((s, e) => s + e.len, 0), want = Math.min(this.max * .4, len / 70 * Math.min(1, this.g.pop / 1500) * (1 - .72 * night)); let n = 0; for (const v of this.veh) if (v.key >= 0 && !v.bus) n++; if (n >= want) return;
    for (let q = 0; q < 3; q++) {
      const e = this.round[Math.floor(Math.random() * this.round.length)]; if (!N.edges[e.id] || (this.t > 9 && Math.hypot(e.cx - focus.x, e.cz - focus.z) < 170)) continue; const f0 = Math.random() < .5, f = this.strips(e, f0, 'd').length ? f0 : !f0, path: [number, boolean][] = [[e.id, f]];
      for (let k = 0; k < 9; k++) { const [id, g] = path[path.length - 1], c = N.edges[id]!, node = N.nodes[g ? c.b : c.a]; if (!node) break; const next = node.e.filter(i => i !== id && N.edges[i] && !N.type(N.edges[i]!).rail).map((i): [number, boolean] => [i, N.edges[i]!.a === node.id]).filter(([i, h]) => this.strips(N.edges[i]!, h, 'd').length && !path.some(o => o[0] === i)); if (!next.length) break; path.push(next[Math.floor(Math.random() * next.length)]); }
      const l = path[path.length - 1], L = N.edges[l[0]]!; this.spawn({ mode: Math.random() < .1 ? 'teher' : 'auto', path, s0: e.len * (f ? .2 + Math.random() * .5 : .3 + Math.random() * .5), s1: L.len * (l[1] ? .8 : .2) });
    }
  }

  // ---- public transport -----------------------------------------------------------
  /** Between half past midnight and half past four only night services run, with a third of their vehicles. */
  asleep = false; clock(hour: number) { const s = hour > .5 && hour < 4.5; if (s !== this.asleep) { this.asleep = s; if (this.g) this.transit(); } }
  /** Lines changed: rebuild vehicles, stops and cables. */
  transit() {
    for (const v of this.veh) if (v.line !== undefined) v.dead = true; this.sweep(); const g = this.g; let k = 0; const col = new THREE.Color();
    for (const s of g.tr.allStops()) { const e = g.net.edges[s.e]; if (s.b !== undefined || s.ext || !e || k > 86) continue; const p = g.net.at(e, s.s), [rx, rz] = right(p.dx, p.dz), T = g.net.type(e); for (const sd of [-1, 1]) { const o = sd * (T.width / 2 - 1.35); this.M.makeRotationY(Math.atan2(-rx * sd, -rz * sd)).setPosition(p.x + rx * o, p.y + .14, p.z + rz * o); this.stops.setMatrixAt(k, this.M); this.stops.setColorAt(k++, col.setRGB(...srgb(s.mode === 'busz' ? '#2f7fd0' : s.mode === 'troli' ? '#d0463a' : '#efb12d'))); } } this.stops.count = k; this.stops.instanceMatrix.needsUpdate = true; this.stops.instanceColor!.needsUpdate = true;
    for (const c of [...this.lines.children]) { this.lines.remove(c); (c as THREE.Mesh).geometry.dispose(); }
    for (const l of g.tr.allLines()) if (l.ok && l.on) {
      const vis = this.asleep ? l.night ? Math.ceil(l.n / 3) : 0 : Math.min(l.n, l.mode === 'felvono' ? 40 : 14); for (let i = 0; i < vis; i++) this.addLine(l, i / vis);
      if (l.mode === 'felvono') for (const leg of l.legs) if (leg.pts) { const [a, b] = leg.pts, L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 110)), pos: number[] = [], ang = Math.atan2(b[0] - a[0], b[1] - a[1]); for (let i = 1; i < n; i++) { const t = i / n, m = new THREE.Mesh(new THREE.CylinderGeometry(.5, 1.1, 24, 8), new THREE.MeshStandardMaterial({ color: 0x8d9698, roughness: .6 })); const gy = this.g.net.land.y(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t); m.position.set(a[0] + (b[0] - a[0]) * t, Math.max(-6, gy) + 12, a[1] + (b[1] - a[1]) * t); m.castShadow = true; this.lines.add(m); const c = new THREE.Mesh(new THREE.BoxGeometry(7, .6, .8), m.material); c.position.set(m.position.x, m.position.y + 12, m.position.z); c.rotation.y = ang; this.lines.add(c); } for (const o of [-3, 3]) { const x = Math.cos(ang) * o, z = -Math.sin(ang) * o; for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) for (const f of [j / 4, (j + 1) / 4]) { const t = (i + f) / n; pos.push(a[0] + (b[0] - a[0]) * t + x, this.sag(t, n) + this.lift(leg.pts, t, n), a[1] + (b[1] - a[1]) * t + z); } } const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); this.lines.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x2a2f33 }))); }
    }
  }
  /** Ground height carried from pylon to pylon under a cable car. */
  private lift(P: [number, number][], t: number, n: number): number { const L = this.g.net.land; if (!L.on) return 0; const [a, b] = [P[0], P[P.length - 1]], i = Math.min(n - 1, Math.floor(t * n)), f = t * n - i, y = (q: number) => Math.max(-6, L.y(a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q)); return y(i / n) * (1 - f) + y((i + 1) / n) * f; }
  private sag(t: number, n: number) { const f = t * n % 1, up = Math.min(1, Math.min(t, 1 - t) * 8); return 7 + 17 * up - Math.sin(f * Math.PI) * 1.6; }
  private addLine(l: Line, phase: number) {
    const total = l.legs.reduce((s, q) => s + q.len, 0); let d = phase * total, i = 0; while (i < l.legs.length - 1 && d > l.legs[i].len) d -= l.legs[i++].len; const leg = l.legs[i], m = MODELS[l.veh] ?? MODELS.szolo, col = new THREE.Color(...srgb(l.color));
    if (leg.pts) { const v: Veh = { m, col, path: [], k: 0, u: d, end: leg.len, v: 0, lane: 0, x: 0, key: -1, kind: l.mode, line: l.id, leg: i, wait: 0, age: 9, off: 0, tr: [], X: leg.pts[0][0], Y: 0, Z: leg.pts[0][1], dx: 0, dz: 1, pitch: 0, stuck: 0, id: this.uid++, bus: true }; this.veh.push(v); return; }
    const N = this.g.net; let k = 0, first = true, s0 = leg.s0; for (; k < leg.path.length - 1; k++) { const e = N.edges[leg.path[k][0]]!, rem = first ? (leg.path[k][1] ? e.len - s0 : s0) : e.len; if (d < rem) break; d -= rem; first = false; }
    const v = this.make(l.mode, m, col, leg.path, leg.s0, leg.s1); if (!v) return; v.bus = true; v.line = l.id; v.leg = i; if (k) { v.k = k; v.u = 0; } const e = N.edges[leg.path[k][0]]!, last = k === leg.path.length - 1; if (last) v.end = leg.path[k][1] ? leg.s1 : e.len - leg.s1; this.enter(v); if (v.dead) return; v.u = Math.min(v.end - 1, (k ? 0 : v.u) + Math.max(0, d)); this.place(v); this.put(v); this.veh.push(v);
  }
  private nextLeg(v: Veh) {
    const l = this.g.tr.lines[v.line!]; if (!l || !l.ok) { v.dead = true; return; } this.take(v); v.leg = (v.leg + 1) % l.legs.length; const leg = l.legs[v.leg]; v.wait = l.mode === 'felvono' ? .5 : 3.5; if (this.g.tr.stops[this.g.tr.seq(l)[v.leg]]?.ext) { v.wait = 14; v.out = true; v.tr = []; }
    if (leg.pts) { v.u = 0; v.end = leg.len; return; }
    v.path = leg.path; v.k = 0; const e = this.g.net.edges[leg.path[0][0]]; if (!e) { v.dead = true; return; } v.u = leg.path[0][1] ? leg.s0 : e.len - leg.s0; v.end = leg.path.length === 1 ? (leg.path[0][1] ? leg.s1 : e.len - leg.s1) : 0; this.enter(v); if (!v.dead) this.put(v);
  }

  // ---- movement -------------------------------------------------------------------
  private spot(e: Edge, f: boolean, u: number, x: number): [number, number, number, number, number, number] { const p = this.g.net.at(e, f ? u : e.len - u), [rx, rz] = right(p.dx, p.dz), s = f ? 1 : -1; let pitch = 0; if (Math.abs(e.py[0] - e.py[e.n]) > .1) { const q = this.g.net.at(e, f ? u + 2 : e.len - u - 2); pitch = (q.y - p.y) / 2; } return [p.x + rx * x, p.y, p.z + rz * x, p.dx * s, p.dz * s, pitch]; }
  private place(v: Veh) { const e = this.g.net.edges[v.path[v.k][0]]; if (!e) { v.dead = true; return; } [v.X, v.Y, v.Z, v.dx, v.dz, v.pitch] = this.spot(e, v.path[v.k][1], v.u, v.x); }
  private move(v: Veh, dt: number) {
    const N = this.g.net; v.age += dt; if (v.wait > 0) { v.wait -= dt; v.v = 0; return; } v.out = false;
    if (!v.path.length) { const l = this.g.tr.lines[v.line!]; if (!l?.legs[v.leg]?.pts) { v.dead = true; return; } const leg = l.legs[v.leg], sp = this.g.tr.vehicle(l).speed; v.v = Math.min(sp, v.v + dt * 1.2, .6 + Math.sqrt(Math.max(0, v.end - v.u)) * 1.1); v.u += v.v * dt; if (v.u >= v.end - .5) this.nextLeg(v); const t = Math.min(1, v.u / Math.max(1, v.end)), q = along(leg.pts!, leg.cum!, v.u), o = l.mode === 'felvono' ? 3 : l.mode === 'metro' ? 2.5 : 9 * Math.min(1, Math.min(v.u, v.end - v.u) / 60), s = Math.min(1, dt * 1.6); v.X = q.x - q.dz * o; v.Z = q.z + q.dx * o; v.Y = l.mode === 'felvono' ? this.sag(t, Math.max(1, Math.round(v.end / 110))) + this.lift(leg.pts!, t, Math.max(1, Math.round(v.end / 110))) : l.mode === 'metro' ? deep(this.g, leg.pts!, t) : WATER_Y - .1; v.dx += (q.dx - v.dx) * s; v.dz += (q.dz - v.dz) * s; return; }
    const [id, f] = v.path[v.k], e = N.edges[id]; if (!e) { v.dead = true; return; } const T = N.type(e), walk = v.kind === 'gyalog', bike = v.kind === 'bringa';
    if (v.j) { const J = v.j; v.v += Math.max(-6 * dt, Math.min(2.2 * dt, (walk ? 1.35 : bike ? 3.6 : Math.min(8.5, T.speed / 3.6)) - v.v)); J.t += v.v * dt / J.len; if (J.t < 1) { const p = J.p, t = J.t, q = 1 - t; v.X = q * q * p[0] + 2 * q * t * p[3] + t * t * p[6]; v.Y = q * p[1] + t * p[7]; v.Z = q * q * p[2] + 2 * q * t * p[5] + t * t * p[8]; const dx = q * (p[3] - p[0]) + t * (p[6] - p[3]), dz = q * (p[5] - p[2]) + t * (p[8] - p[5]), l = Math.hypot(dx, dz); if (l > .01) { v.dx = dx / l; v.dz = dz / l; } return; } v.u += (J.t - 1) * J.len; v.j = undefined; }
    let want = walk ? 1.1 + (v.id % 7) * .07 : bike ? 4.2 : Math.min(T.speed / 3.6 * (.82 + (v.id % 9) * .03), v.kind === 'vonat' ? 24 : v.bus ? 14 : 99), last = v.k === v.path.length - 1, gap = 1e9;
    if (v.key >= 0) {
      const L = this.lanes.get(v.key), i = L ? L.indexOf(v) : -1; if (i > 0) gap = L![i - 1].u - L![i - 1].m.len / 2 - v.u - v.m.len / 2 - 1.6;
      if (!last) {
        const D = v.end - v.u - v.m.len / 2 - .4, sg = this.sigOf.get(id * 2 + (f ? 1 : 0)); if (sg !== undefined && v.kind !== 'vonat') { const s = this.light(sg >> 1, sg & 1); if (s === 2 || (s === 1 && D > 9)) gap = Math.min(gap, D > -2 ? D - 1.5 : 1e9); }
        const nx = v.path[v.k + 1], e2 = N.edges[nx[0]]; if (e2 && D < 16) { const nl = this.strips(e2, nx[1], KINDS[v.kind] ?? 'd'); let room = 1e9; for (let q = 0; q < nl.length; q++) { const L2 = this.lanes.get(nx[0] * 32 + (nx[1] ? 16 : 0) + q); if (L2?.length) { const w = L2[L2.length - 1]; room = Math.min(room, w.u - w.m.len / 2 - (nx[1] ? e2.cutA : e2.cutB)); } } if (room < v.m.len + 1 && v.stuck < 9) gap = Math.min(gap, D); const o = N.out(e2, f ? e.b : e.a), c = Math.abs(v.dx * o[1] - v.dz * o[0]); if (c > .5) want = Math.min(want, 5.5 + Math.max(0, D) * .4); }
      } else gap = Math.min(gap, v.end - v.u + .2);
      const safe = gap <= 0 ? 0 : Math.sqrt(2 * 3.2 * gap); want = Math.min(want, safe); v.stuck = v.v < .3 ? v.stuck + dt : 0; if (v.stuck > 26 && v.line === undefined) { v.dead = true; return; }
    }
    v.v += Math.max(-9 * dt, Math.min((v.kind === 'vonat' ? .9 : 2.4) * dt, want - v.v)); if (v.v < 0) v.v = 0; v.u += v.v * dt;
    if (v.u >= v.end - (last ? .5 : 0)) {
      if (last) { if (v.line !== undefined) this.nextLeg(v); else v.dead = true; return; }
      const from = this.spot(e, f, v.end, v.x), over = v.u - v.end; this.take(v); v.k++; const [i2, f2] = v.path[v.k], e2 = N.edges[i2]; if (!e2) { v.dead = true; return; } if (v.k === v.path.length - 1) v.end = this.goal(v, e2, f2); this.enter(v); if (v.dead) return; const start = f2 ? e2.cutA : e2.cutB; v.u = start; const to = this.spot(e2, f2, start, v.x); this.put(v);
      const d = Math.hypot(to[0] - from[0], to[2] - from[2]); if (d > .4) { const D = from[3] * to[4] - from[4] * to[3]; let cx = (from[0] + to[0]) / 2, cz = (from[2] + to[2]) / 2; if (Math.abs(D) > .15) { const t = ((to[0] - from[0]) * to[4] - (to[2] - from[2]) * to[3]) / D; if (t > 0 && t < d * 2) { cx = from[0] + from[3] * t; cz = from[2] + from[4] * t; } } const len = (Math.hypot(cx - from[0], cz - from[2]) + Math.hypot(to[0] - cx, to[2] - cz) + d) / 2; v.j = { p: [from[0], from[1], from[2], cx, 0, cz, to[0], to[1], to[2]], len, t: over / len }; v.X = from[0]; v.Z = from[2]; return; }
    }
    this.place(v);
  }
  private goal(v: Veh, e: Edge, f: boolean): number { let s: number; if (v.line !== undefined) s = this.g.tr.lines[v.line]?.legs[v.leg]?.s1 ?? e.len / 2; else s = v.goal ?? e.len / 2; return Math.max((f ? e.cutA : e.cutB) + 1, f ? s : e.len - s); }

  update(dt: number, cam: THREE.Vector3, night: number, range: number, focus = cam) {
    dt = Math.min(dt, .12); this.t += dt; if (dt) { this.stroll(cam, focus, night); this.cruise(cam, focus, night); } for (const v of this.veh) this.move(v, dt); if (this.veh.some(v => v.dead)) this.sweep();
    for (const k in this.inst) if (k !== 'rotor' && k !== 'stop') this.n[k] = 0; let gl = 0; const M = this.M, G = this.glow, R = range * range, P = R * .12;
    for (const v of this.veh) {
      const D = (v.X - cam.x) ** 2 + (v.Z - cam.z) ** 2 + cam.y * cam.y; if (v.m.parts.length > 1) { const t = v.tr, n = t.length; if (!n || Math.hypot(v.X - t[n - 3], v.Z - t[n - 1]) > .7) { t.push(v.X, v.Y, v.Z); const max = Math.ceil(v.m.len * 1.5) * 3; if (t.length > max) t.splice(0, t.length - max); } }
      if (D > R || v.out || v.kind === 'metro' || (v.kind === 'gyalog' && D > P)) continue;
      const grow = v.line === undefined ? Math.min(1, v.age * 1.6) : 1;
      for (let p = 0; p < v.m.parts.length; p++) {
        const id = v.m.parts[p] + (D > (v.m.len > 7 ? 26000 : v.m.len > 1.8 ? 9000 : 2600) * this.fine ? '~' : ''), I = this.inst[id], i = this.n[id]; if (i >= I.instanceMatrix.count) continue; let x = v.X, y = v.Y, z = v.Z, dx = v.dx, dz = v.dz;
        if (p) { const g0 = v.m.gap[p], a = this.back(v, g0 - 3), b = this.back(v, g0 + 3); x = (a[0] + b[0]) / 2; y = (a[1] + b[1]) / 2; z = (a[2] + b[2]) / 2; const l = Math.hypot(a[0] - b[0], a[2] - b[2]) || 1; dx = (a[0] - b[0]) / l; dz = (a[2] - b[2]) / l; }
        const lift = v.kind === 'gyalog' ? .14 : v.kind === 'vonat' ? .24 : .02, c = grow, s = Math.sin(Math.atan(v.pitch)); M.set(dz * c, -dx * s * 0, dx * c, x, 0, c, s * c, y + lift, -dx * c, 0, dz * c, z, 0, 0, 0, 1); I.setMatrixAt(i, M); I.setColorAt(i, v.col); this.n[id] = i + 1;
      }
      if (night > .25 && gl < 600 && D < R * .5 && v.m.len > 3 && v.kind !== 'hajo' && v.kind !== 'felvono') { const h = v.m.parts.length > 1 ? 5 : v.m.len / 2; M.set(v.dz * 5, 0, v.dx * 17, v.X + v.dx * h, 0, 1, 0, v.Y + .07, -v.dx * 5, 0, v.dz * 17, v.Z + v.dz * h, 0, 0, 0, 1); G.setMatrixAt(gl++, M); }
    }
    for (const k in this.n) { const I = this.inst[k]; I.count = this.n[k]; I.visible = I.count > 0; if (I.count) { I.instanceMatrix.needsUpdate = true; I.instanceColor!.needsUpdate = true; } } G.count = gl; (G.material as THREE.ShaderMaterial).uniforms.k.value = night; if (gl) G.instanceMatrix.needsUpdate = true;
    let k = 0; const C = new THREE.Color(); for (const s of this.sigs) { if (k > 1190) break; if ((s.x - cam.x) ** 2 + (s.z - cam.z) ** 2 > 360000) continue; const st = this.light(s.n, s.g), y = s.y + (st === 2 ? .3 : st === 1 ? 0 : -.3); M.makeTranslation(s.x + s.dx * .32, y, s.z + s.dz * .32); this.sig.setMatrixAt(k, M); this.sig.setColorAt(k++, st === 2 ? C.setRGB(3, .12, .06) : st === 1 ? C.setRGB(3, 1.4, .1) : C.setRGB(.1, 2.6, .8)); } this.sig.count = k; if (k) { this.sig.instanceMatrix.needsUpdate = true; this.sig.instanceColor!.needsUpdate = true; }
  }
  private back(v: Veh, d: number): [number, number, number] { const t = v.tr; let x = v.X, y = v.Y, z = v.Z; for (let i = t.length - 3; i >= 0; i -= 3) { const l = Math.hypot(t[i] - x, t[i + 2] - z); if (l >= d && l > 0) { const f = d / l; return [x + (t[i] - x) * f, y + (t[i + 1] - y) * f, z + (t[i + 2] - z) * f]; } d -= l; x = t[i]; y = t[i + 1]; z = t[i + 2]; } return [x - v.dx * d, y, z - v.dz * d]; }
}
