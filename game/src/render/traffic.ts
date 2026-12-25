// Pictures of everything that moves: vehicles, people, traffic lights, stops and cables.
import * as THREE from 'three';
import { srgb } from '../geo/geo';
import type { Game, Trip } from '../sim/game';
import { lit, type Junction } from '../sim/junction';
import { right } from '../sim/net';
import { Flow } from './flow';
import { geometry, painted, walker } from './material';
import { arms, signal } from './roadmesh';
import { PARTS } from './vehicles';

const COLS = ['#f1f1ed', '#dfe3e5', '#a9b1b7', '#3a4047', '#23272c', '#d0463a', '#c23b30', '#2f6fb5', '#5b9bd5', '#4d8a6c', '#eadfc4', '#e8a03c', '#7d8790'].map(c => new THREE.Color(...srgb(c)));
const CLOTH = ['#e0604f', '#3f7fc4', '#efbf45', '#4f9f78', '#f0ece2', '#9a68ad', '#4b5966', '#ee8a55', '#86b0c8', '#d2608a'].map(c => new THREE.Color(...srgb(c)));

interface Lamp { J: Junction; arm: number; left: boolean; x: number; y: number; z: number; dx: number; dz: number }
/** Draws what moves in the streets; who goes where and when is up to the flow. */
export class Traffic {
  group = new THREE.Group(); flow = new Flow(); private inst: Record<string, THREE.InstancedMesh> = {}; private n: Record<string, number> = {}; private sig: THREE.InstancedMesh; private sigs: Lamp[] = []; private M = new THREE.Matrix4();
  fine = 1; stops: THREE.InstancedMesh; private g!: Game; lines = new THREE.Group(); private glow: THREE.InstancedMesh;
  constructor() {
    const cap: Record<string, number> = { hatch: 400, sedan: 400, suv: 300, van: 160, person: 160, person2: 160, person3: 160, person4: 160, bike: 160, truck: 120, tractor: 90, trailer: 90 };
    for (const id of Object.keys(PARTS)) { const c = cap[id.replace('~', '')] ?? 90, m = new THREE.InstancedMesh(geometry(PARTS[id]()), id.startsWith('person') ? walker : painted, c); m.count = 0; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.setColorAt(0, COLS[0]); this.inst[id] = m; if (id !== 'rotor' && id !== 'stop') this.group.add(m); } for (const id in this.inst) if (this.inst[id + '~']) this.inst[id].userData.low = this.inst[id + '~'].geometry;
    this.stops = this.inst.stop; this.group.add(this.stops, this.lines); const sg = new THREE.SphereGeometry(.15, 8, 6); this.sig = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ toneMapped: false }), 1200); this.sig.count = 0; this.sig.frustumCulled = false; this.sig.setColorAt(0, new THREE.Color(1, 1, 1)); this.group.add(this.sig);
    const gg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, .5); this.glow = new THREE.InstancedMesh(gg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){u=uv;gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u; uniform float k; void main(){float y=1.-u.y;float d=abs(u.x-.5)*2.;float w=mix(.35,1.,y);gl_FragColor=vec4(vec3(1.,.9,.7)*pow(1.-y,1.4)*smoothstep(w,w*.2,d)*smoothstep(0.,.08,y)*.42*k,1.);}' }), 600); this.glow.count = 0; this.glow.frustumCulled = false; this.glow.renderOrder = 3; this.group.add(this.glow);
  }
  get rotor() { return this.inst.rotor; }
  get veh() { return this.flow.veh; }
  setGame(g: Game) { this.g = g; this.flow.setGame(g); this.netChanged(); this.transit(); }
  /** The town's own errands. */
  spawn(t: Trip) { if (this.flow.rnd01() < .35 + .65 * Math.min(1, this.flow.rush())) this.flow.spawn(t); }
  netChanged() {
    const N = this.g.net; this.sigs = []; this.flow.netChanged();
    for (const n of N.allNodes()) { if (!lit(N, n)) continue; const J = N.junctions.get(n.id)!, own = J.phases.some(p => p.m === 'left'); for (const a of arms(N, n)) { if (!(a.f ? a.T.back : a.T.fwd)) continue; const s = signal(a), arm = J.arm(a.e.id), o = a.l + 2.2, put = (x: number, y: number, z: number, left: boolean) => this.sigs.push({ J, arm, left, x, y, z, dx: a.dx, dz: a.dz }); put(s.x, a.c.y + 3.2, s.z, false); put(a.c.x + a.c.rx * o, a.c.y + 4.95, a.c.z + a.c.rz * o, false); if (own) { const q = o + 1.1; put(a.c.x + a.c.rx * q, a.c.y + 4.95, a.c.z + a.c.rz * q, true); } } }
  }

  // ---- public transport -----------------------------------------------------------
  /** Between half past midnight and half past four only night services run, with a third of their vehicles. */
  clock(hour: number) { const s = hour > .5 && hour < 4.5; this.flow.hour = hour; if (s !== this.flow.asleep) { this.flow.asleep = s; if (this.g) this.transit(); } }
  /** Lines changed: rebuild vehicles, stops and cables. */
  transit() {
    const g = this.g; this.flow.transit(); let k = 0; const col = new THREE.Color();
    for (const s of g.tr.allStops()) { const e = g.net.edges[s.e]; if (s.b !== undefined || s.ext || !e || k > 86) continue; const m = Math.min(7, (e.len - e.cutA - e.cutB) / 2), p = g.net.at(e, Math.max(e.cutA + m, Math.min(e.len - e.cutB - m, s.s))), [rx, rz] = right(p.dx, p.dz), T = g.net.type(e); for (const sd of [-1, 1]) { const o = sd * (T.width / 2 - 1.35); this.M.makeRotationY(Math.atan2(-rx * sd, -rz * sd)).setPosition(p.x + rx * o, p.y + .14, p.z + rz * o); this.stops.setMatrixAt(k, this.M); this.stops.setColorAt(k++, col.setRGB(...srgb(s.mode === 'busz' ? '#2f7fd0' : s.mode === 'troli' ? '#d0463a' : '#efb12d'))); } } this.stops.count = k; this.stops.instanceMatrix.needsUpdate = true; this.stops.instanceColor!.needsUpdate = true;
    for (const c of [...this.lines.children]) { this.lines.remove(c); (c as THREE.Mesh).geometry.dispose(); }
    for (const l of g.tr.allLines()) if (l.ok && l.on) {
      
      if (l.mode === 'felvono') for (const leg of l.legs) if (leg.pts) { const [a, b] = leg.pts, L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 110)), pos: number[] = [], ang = Math.atan2(b[0] - a[0], b[1] - a[1]); for (let i = 1; i < n; i++) { const t = i / n, m = new THREE.Mesh(new THREE.CylinderGeometry(.5, 1.1, 24, 8), new THREE.MeshStandardMaterial({ color: 0x8d9698, roughness: .6 })); const gy = this.g.net.land.y(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t); m.position.set(a[0] + (b[0] - a[0]) * t, Math.max(-6, gy) + 12, a[1] + (b[1] - a[1]) * t); m.castShadow = true; this.lines.add(m); const c = new THREE.Mesh(new THREE.BoxGeometry(7, .6, .8), m.material); c.position.set(m.position.x, m.position.y + 12, m.position.z); c.rotation.y = ang; this.lines.add(c); } for (const o of [-3, 3]) { const x = Math.cos(ang) * o, z = -Math.sin(ang) * o; for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) for (const f of [j / 4, (j + 1) / 4]) { const t = (i + f) / n; pos.push(a[0] + (b[0] - a[0]) * t + x, this.flow.sag(t, n) + this.flow.lift(leg.pts, t, n), a[1] + (b[1] - a[1]) * t + z); } } const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); this.lines.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x2a2f33 }))); }
    }
  }
  update(dt: number, cam: THREE.Vector3, night: number, range: number, focus = cam) {
    const F = this.flow; if (dt > 0) { dt = Math.min(dt, .2); F.people.stroll(focus.x, focus.z, cam.y); F.cruise(focus.x, focus.z, cam.y); const n = Math.ceil(dt / .07); for (let i = 0; i < n; i++) F.step(dt / n); }
    for (const k in this.inst) if (k !== 'rotor' && k !== 'stop') this.n[k] = 0; let gl = 0; const M = this.M, G = this.glow, R = range * range, P = R * .12;
    const draw = (part: string, D: number, far: number, x: number, y: number, z: number, dx: number, dz: number, pitch: number, c: number, col: THREE.Color) => { const id = part + (D > far * this.fine ? '~' : ''), I = this.inst[id], i = this.n[id]; if (i >= I.instanceMatrix.count) return; const s = Math.sin(Math.atan(pitch)); M.set(dz * c, 0, dx * c, x, 0, c, s * c, y, -dx * c, 0, dz * c, z, 0, 0, 0, 1); I.setMatrixAt(i, M); I.setColorAt(i, col); this.n[id] = i + 1; };
    for (const v of F.veh) {
      if (v.out || v.kind === 'metro' || v.grow <= 0) continue; const D = (v.X - cam.x) ** 2 + (v.Z - cam.z) ** 2 + cam.y * cam.y; if (D > R) continue; const col = v.line !== undefined ? this.lineCol(v.line) : v.kind === 'bringa' ? CLOTH[v.col % CLOTH.length] : COLS[v.col % COLS.length], far = v.m.len > 7 ? 26000 : v.m.len > 1.8 ? 9000 : 2600, lift = v.kind === 'vonat' ? .24 : .02;
      if (v.m.parts.length < 2) draw(v.m.parts[0], D, far, v.X, v.Y + lift, v.Z, v.dx, v.dz, v.pitch, v.grow, col); else v.m.parts.forEach((part, p) => { const g = v.m.gap[p], a = F.at(v, g - 3), b = F.at(v, g + 3), x = a[0] - b[0], z = a[2] - b[2], l = Math.hypot(x, z) || 1; draw(part, D, far, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + lift, (a[2] + b[2]) / 2, x / l, z / l, (a[1] - b[1]) / l, v.grow, col); });
      if (night > .25 && gl < 600 && D < R * .5 && v.m.len > 3 && v.pull !== 'all' && v.kind !== 'hajo' && v.kind !== 'felvono') { const h = v.m.front; M.set(v.dz * 5, 0, v.dx * 17, v.X + v.dx * h, 0, 1, 0, v.Y + .07, -v.dx * 5, 0, v.dz * 17, v.Z + v.dz * h, 0, 0, 0, 1); G.setMatrixAt(gl++, M); }
    }
    for (const p of F.people.L) { const D = (p.X - cam.x) ** 2 + (p.Z - cam.z) ** 2 + cam.y * cam.y; if (D < P && p.grow > 0) draw(p.m.parts[0], D, 2600, p.X, p.Y, p.Z, p.dx, p.dz, 0, p.grow, CLOTH[p.col % CLOTH.length]); }
    for (const k in this.n) { const I = this.inst[k]; I.count = this.n[k]; I.visible = I.count > 0; if (I.count) { I.instanceMatrix.needsUpdate = true; I.instanceColor!.needsUpdate = true; } } G.count = gl; (G.material as THREE.ShaderMaterial).uniforms.k.value = night; if (gl) G.instanceMatrix.needsUpdate = true;
    let k = 0; for (const s of this.sigs) { if (k > 1190) break; if ((s.x - cam.x) ** 2 + (s.z - cam.z) ** 2 > 360000) continue; const st = s.J.light(F.now, s.arm, s.left ? -1 : 0), y = s.y + (st === 2 ? .3 : st === 1 ? 0 : -.3); M.makeTranslation(s.x + s.dx * .32, y, s.z + s.dz * .32); this.sig.setMatrixAt(k, M); this.sig.setColorAt(k++, st === 2 ? RED : st === 1 ? AMBER : GREEN); } this.sig.count = k; if (k) { this.sig.instanceMatrix.needsUpdate = true; this.sig.instanceColor!.needsUpdate = true; }
  }
  private cols = new Map<string, THREE.Color>();
  private lineCol(id: number) { const c = this.g.tr.lines[id]?.color ?? '#888888'; let q = this.cols.get(c); if (!q) this.cols.set(c, q = new THREE.Color(...srgb(c))); return q; }
}
const RED = new THREE.Color(3, .12, .06), AMBER = new THREE.Color(3, 1.4, .1), GREEN = new THREE.Color(.1, 2.6, .8);
