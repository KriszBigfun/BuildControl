// Pictures of everything that moves: vehicles, people, traffic lights, stops and cables.
import * as THREE from 'three';
import { Crowd, palm } from './crowd';
import { Sitters, type Sitter } from './sitters';
import type { Props } from './props';
import { anyone, look } from './looks';
import { srgb } from '../geo/geo';
import type { Game, Trip } from '../sim/game';
import { lit, type Junction } from '../sim/junction';
import { right } from '../sim/net';
import { Flow } from './flow';
import { geometry, painted } from './material';
import { arms, signal } from './roadmesh';
import { Held } from './held';
import { rigid } from './motion';
import { DOG } from './people';
import { PARTS } from './vehicles';

const COLS = ['#f1f1ed', '#dfe3e5', '#a9b1b7', '#3a4047', '#23272c', '#d0463a', '#c23b30', '#2f6fb5', '#5b9bd5', '#4d8a6c', '#eadfc4', '#e8a03c', '#7d8790'].map(c => new THREE.Color(...srgb(c)));
const paint = (L: string[]) => L.map(c => new THREE.Color(...srgb(c))), BIKES = paint(['#2b2f35', '#7c2f35', '#3b6f8f', '#d9d4c6', '#4f7a5c', '#c98a2f', '#8b9299', '#a8c3cf']), SHADES = paint(['#1f2430', '#23262b', '#7c2f35', '#2f4f73', '#c9a24a', '#5d6b52', '#b5b9bd', '#8a3f5d', '#d8573f']);

/** Where the parts of a vehicle were in the last picture. */
interface Ways { was?: number[] }
interface Lamp { J: Junction; arm: number; left: boolean; x: number; y: number; z: number; dx: number; dz: number }
/** Draws what moves in the streets; who goes where and when is up to the flow. */
export class Traffic {
  group = new THREE.Group(); /** Copies of all that moves, for the picture of their ways. */ moving = new THREE.Scene(); private twin: Record<string, THREE.InstancedMesh> = {}; private turnNo = 0; flow = new Flow(); crowd = new Crowd(); private held = new Held(48); sitters = new Sitters(); /** Somebody standing off the pavements: the player's character in front of a bench. */ guest: Sitter | null = null; props?: Props; private inst: Record<string, THREE.InstancedMesh> = {}; private n: Record<string, number> = {}; private sig: THREE.InstancedMesh; private sigs: Lamp[] = []; private M = new THREE.Matrix4();
  fine = 1; stops: THREE.InstancedMesh; private g!: Game; lines = new THREE.Group(); private glow: THREE.InstancedMesh;
  constructor() {
    const cap: Record<string, number> = { hatch: 300, sedan: 220, kombi: 200, suv: 240, city: 200, mpv: 140, van: 160, bike: 120, bike2: 120, umbrella: 160, dog: 24, truck: 120, tractor: 90, trailer: 90 };
    for (const id of Object.keys(PARTS)) { const c = cap[id.replace('~', '')] ?? 90, m = new THREE.InstancedMesh(geometry(PARTS[id]()), painted, c); m.count = 0; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.setColorAt(0, COLS[0]); this.inst[id] = m; if (id !== 'stop' && id !== 'rotor') { m.geometry.setAttribute('aWay', new THREE.InstancedBufferAttribute(new Float32Array(c * 3), 3).setUsage(THREE.DynamicDrawUsage)); const w = this.twin[id] = new THREE.InstancedMesh(m.geometry, rigid, 1); w.instanceMatrix = m.instanceMatrix; w.count = 0; w.frustumCulled = false; this.moving.add(w); } if (id !== 'rotor' && id !== 'stop') this.group.add(m); } for (const id in this.inst) if (this.inst[id + '~']) this.inst[id].userData.low = this.inst[id + '~'].geometry;
    this.moving.add(this.crowd.ways); const ls = this.inst.leash = new THREE.InstancedMesh(leash(), new THREE.MeshStandardMaterial({ roughness: .8 }), 48); ls.count = 0; ls.frustumCulled = false; ls.setColorAt(0, LEASH); this.group.add(ls, this.held.group, this.crowd.group); this.stops = this.inst.stop; this.group.add(this.stops, this.lines); const sg = new THREE.SphereGeometry(.15, 8, 6); this.sig = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ toneMapped: false }), 1200); this.sig.count = 0; this.sig.frustumCulled = false; this.sig.setColorAt(0, new THREE.Color(1, 1, 1)); this.group.add(this.sig);
    const gg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, .5); this.glow = new THREE.InstancedMesh(gg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){u=uv;gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u; uniform float k; void main(){float y=1.-u.y;float d=abs(u.x-.5)*2.;float w=mix(.35,1.,y);gl_FragColor=vec4(vec3(1.,.9,.7)*pow(1.-y,1.4)*smoothstep(w,w*.2,d)*smoothstep(0.,.08,y)*.42*k,1.);}' }), 600); this.glow.count = 0; this.glow.frustumCulled = false; this.glow.renderOrder = 3; this.group.add(this.glow);
  }
  get rotor() { return this.inst.rotor; }
  get veh() { return this.flow.veh; }
  setGame(g: Game) { this.g = g; this.guest = null; this.sitters.clear(); this.flow.setGame(g); this.netChanged(); this.transit(); }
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
    this.sitters.halts = []; for (const s of g.tr.allStops()) { const e = g.net.edges[s.e]; if (s.b !== undefined || s.ext || !e || k > 86) continue; const m = Math.min(7, (e.len - e.cutA - e.cutB) / 2), p = g.net.at(e, Math.max(e.cutA + m, Math.min(e.len - e.cutB - m, s.s))), [rx, rz] = right(p.dx, p.dz), T = g.net.type(e); for (const sd of [-1, 1]) { const o = sd * (T.width / 2 - 1.35); const a = Math.atan2(-rx * sd, -rz * sd); this.sitters.halts.push({ id: s.id, x: p.x + rx * o, y: p.y + .14, z: p.z + rz * o, r: a }); this.M.makeRotationY(a).setPosition(p.x + rx * o, p.y + .14, p.z + rz * o); this.stops.setMatrixAt(k, this.M); this.stops.setColorAt(k++, col.setRGB(...srgb(s.mode === 'busz' ? '#2f7fd0' : s.mode === 'troli' ? '#d0463a' : '#efb12d'))); } } this.stops.count = k; this.stops.instanceMatrix.needsUpdate = true; this.stops.instanceColor!.needsUpdate = true;
    for (const c of [...this.lines.children]) { this.lines.remove(c); (c as THREE.Mesh).geometry.dispose(); }
    for (const l of g.tr.allLines()) if (l.ok && l.on) {
      
      if (l.mode === 'felvono') for (const leg of l.legs) if (leg.pts) { const [a, b] = leg.pts, L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 110)), pos: number[] = [], ang = Math.atan2(b[0] - a[0], b[1] - a[1]); for (let i = 1; i < n; i++) { const t = i / n, m = new THREE.Mesh(new THREE.CylinderGeometry(.5, 1.1, 24, 8), new THREE.MeshStandardMaterial({ color: 0x8d9698, roughness: .6 })); const gy = this.g.net.land.y(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t); m.position.set(a[0] + (b[0] - a[0]) * t, Math.max(-6, gy) + 12, a[1] + (b[1] - a[1]) * t); m.castShadow = true; this.lines.add(m); const c = new THREE.Mesh(new THREE.BoxGeometry(7, .6, .8), m.material); c.position.set(m.position.x, m.position.y + 12, m.position.z); c.rotation.y = ang; this.lines.add(c); } for (const o of [-3, 3]) { const x = Math.cos(ang) * o, z = -Math.sin(ang) * o; for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) for (const f of [j / 4, (j + 1) / 4]) { const t = (i + f) / n; pos.push(a[0] + (b[0] - a[0]) * t + x, this.flow.sag(t, n) + this.flow.lift(leg.pts, t, n), a[1] + (b[1] - a[1]) * t + z); } } const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); this.lines.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x2a2f33 }))); }
    }
  }
  update(dt: number, cam: THREE.Vector3, night: number, range: number, focus = cam) {
    const F = this.flow; F.fx = focus.x; F.fz = focus.z; if (dt > 0) { dt = Math.min(dt, .2); F.people.residents(focus.x, focus.z, cam.y); F.people.stroll(focus.x, focus.z, cam.y); F.cruise(focus.x, focus.z, cam.y); const n = Math.ceil(dt / .07); for (let i = 0; i < n; i++) F.step(dt / n); }
    if (this.props) this.sitters.update(performance.now() / 1000, this.g, this.props, focus.x, focus.z, cam.y - focus.y, F.cold, F.wet, this.fine < .6, (x, z) => F.seen(x, z, 400));
    this.crowd.fine = this.fine; this.crowd.begin(); this.held.begin(); for (const k in this.inst) if (k !== 'rotor' && k !== 'stop') this.n[k] = 0; let gl = 0; this.turnNo++; const M = this.M, G = this.glow, R = range * range, P = R * .12;
    const draw = (part: string, D: number, far: number, x: number, y: number, z: number, dx: number, dz: number, pitch: number, c: number, col: THREE.Color, seat = 0, o?: Ways, part2 = 0) => { const id = part + (D > far * this.fine ? '~' : ''), I = this.inst[id], i = this.n[id]; if (i >= I.instanceMatrix.count) return; const s = Math.sin(Math.atan(pitch)); M.set(dz * c, 0, dx * c, x, 0, c, s * c, y, -dx * c, 0, dz * c, z, 0, 0, 0, 1); I.setMatrixAt(i, M); I.setColorAt(i, col); const A = I.geometry.attributes.aWay?.array as Float32Array | undefined; if (A) { const k = i * 3; if (o) { const w = o.was ??= [], q = part2 * 4, old = w[q + 3] === this.turnNo - 1; A[k] = old ? x - w[q] : 0; A[k + 1] = old ? y - w[q + 1] : 0; A[k + 2] = old ? z - w[q + 2] : 0; w[q] = x; w[q + 1] = y; w[q + 2] = z; w[q + 3] = this.turnNo; } else A[k] = A[k + 1] = A[k + 2] = 0; } if (seat) (I.instanceColor!.array as Float32Array)[i * 3] += seat * 2; this.n[id] = i + 1; };
    for (const v of F.veh) {
      if (v.out || v.kind === 'metro' || v.grow <= 0) continue; const D = (v.X - cam.x) ** 2 + (v.Z - cam.z) ** 2 + cam.y * cam.y; if (D > R) continue; const col = v.line !== undefined ? this.lineCol(v.line) : v.paint ? this.shade(v.paint) : COLS[v.col % COLS.length], far = v.m.len > 7 ? 12000 : v.m.len > 1.8 ? 4600 : 2600, lift = v.kind === 'vonat' ? .24 : .02;
      if (v.kind === 'bringa') { const L = v.look ??= look(anyone(v.col * 7919 + v.id, F.hour), F.cold), s = .94 + .06 * L.k; v.ph = ((v.ph ?? v.col) + (v.v > .4 ? v.v * dt * 1.25 : 0)) % 62.832; draw(L.m[0] === 'm' ? 'bike' : 'bike2', D, 2600, v.X, v.Y + .02, v.Z, v.dx, v.dz, v.pitch, v.grow * s, BIKES[v.col % BIKES.length], 0, v as Ways); const G5 = v.gait ??= { ph: 0, amp: 0, pose: 5, take: 1 }; G5.ph = v.ph; this.crowd.put(L, D, v.X, v.Y + .02, v.Z, v.dx, v.dz, v.grow * s / L.k, G5); continue; }
      if (v.m.parts.length < 2) draw(v.m.parts[0], D, far, v.X, v.Y + lift, v.Z, v.dx, v.dz, v.pitch, v.grow, col, v.empty || v.pull === 'all' ? 0 : 1 + v.id % 60, v as Ways); else v.m.parts.forEach((part, p) => { const g = v.m.gap[p], a = F.at(v, g - 3), b = F.at(v, g + 3), x = a[0] - b[0], z = a[2] - b[2], l = Math.hypot(x, z) || 1; draw(part, D, far, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + lift, (a[2] + b[2]) / 2, x / l, z / l, (a[1] - b[1]) / l, v.grow, col, 1 + (v.id + p * 7) % 60, v as Ways, p); });
      if (night > .25 && gl < 600 && D < R * .5 && v.m.len > 3 && v.pull !== 'all' && v.kind !== 'hajo' && v.kind !== 'felvono') { const h = v.m.front; M.set(v.dz * 5, 0, v.dx * 17, v.X + v.dx * h, 0, 1, 0, v.Y + .07, -v.dx * 5, 0, v.dz * 17, v.Z + v.dz * h, 0, 0, 0, 1); G.setMatrixAt(gl++, M); }
    }
    for (const p of F.people.L) { const D = (p.X - cam.x) ** 2 + (p.Z - cam.z) ** 2 + cam.y * cam.y; if (D >= P || p.grow <= 0) continue; const mv = this.crowd.put(p.look, D, p.X, p.Y, p.Z, p.dx, p.dz, p.grow * Math.min(1, (P - D) / (P * .22)), p);   // far off they dwindle instead of going out
      if (p.pose === 4 && p.take > .5 && mv) { const k = p.look.k * p.grow, h = palm(mv, p.look, true, p.X, p.Y, p.Z, p.dx, p.dz, p.grow, HAND); draw('umbrella', D, 1600, h.x, h.y, h.z, p.dx, p.dz, 0, k * (p.take - .5) * 2, SHADES[Math.floor(p.way * 97) % SHADES.length]); }
      if (p.pose === 1 && p.take > .5 && mv && D < 900) this.held.put(1, mv, p.look, p.X, p.Y, p.Z, p.dx, p.dz, p.grow, p.id);
      if (p.dog) { const u = p.dog, k = p.grow * (.72 + u % 4 * .12), t = p.tuck ?? 0, fo = DOG.ahead * (1 - t) - .72 * t, si = DOG.left * (1 - t), x = p.X + p.dx * fo + p.dz * si, z = p.Z + p.dz * fo - p.dx * si, go = p.v > .12; if (go) p.trot = ((p.trot ?? p.way) + p.v * dt / (.68 * k)) % 1; draw(go ? `dog${Math.floor(p.trot! * 8)}` : 'dog', D, 900, x, p.Y, z, p.dx, p.dz, 0, k, DOGS[u % DOGS.length]);
        if (mv && D < 1600) { const h = palm(mv, p.look, false, p.X, p.Y, p.Z, p.dx, p.dz, p.grow, HAND), I = this.inst.leash, i = this.n.leash; if (i < I.instanceMatrix.count) { const X = x + p.dx * .27 * k - h.x, Y = p.Y + .655 * k - h.y, Z = z + p.dz * .27 * k - h.z; M.set(p.dz, 0, X, h.x, 0, .16 * k, Y, h.y, -p.dx, 0, Z, h.z, 0, 0, 0, 1); I.setMatrixAt(i, M); I.setColorAt(i, LEASH); this.n.leash = i + 1; } } } }
    for (const s of this.sitters.L) { const D = (s.x - cam.x) ** 2 + (s.z - cam.z) ** 2 + cam.y * cam.y; if (D < P) this.crowd.put(s.look, D, s.x, s.y, s.z, s.dx, s.dz, Math.min(1, (P - D) / (P * .22)), s); } { const s = this.guest; if (s) this.crowd.put(s.look, (s.x - cam.x) ** 2 + (s.z - cam.z) ** 2 + cam.y * cam.y, s.x, s.y, s.z, s.dx, s.dz, 1, s); }
    this.crowd.end();
    this.held.end(); for (const k in this.n) { const I = this.inst[k]; I.count = this.n[k]; I.visible = I.count > 0; if (I.count) { I.instanceMatrix.needsUpdate = true; I.instanceColor!.needsUpdate = true; } const w = this.twin[k]; if (w) { w.count = I.count; w.visible = I.count > 0; if (I.count) I.geometry.attributes.aWay.needsUpdate = true; } } G.count = gl; (G.material as THREE.ShaderMaterial).uniforms.k.value = night; if (gl) G.instanceMatrix.needsUpdate = true;
    let k = 0; for (const s of this.sigs) { if (k > 1190) break; if ((s.x - cam.x) ** 2 + (s.z - cam.z) ** 2 > 360000) continue; const st = s.J.light(F.now, s.arm, s.left ? -1 : 0), y = s.y + (st === 2 ? .3 : st === 1 ? 0 : -.3); M.makeTranslation(s.x + s.dx * .32, y, s.z + s.dz * .32); this.sig.setMatrixAt(k, M); this.sig.setColorAt(k++, st === 2 ? RED : st === 1 ? AMBER : GREEN); } this.sig.count = k; if (k) { this.sig.instanceMatrix.needsUpdate = true; this.sig.instanceColor!.needsUpdate = true; }
  }
  private rgb = new THREE.Color(); private cols = new Map<string, THREE.Color>();
  private lineCol(id: number) { return this.shade(this.g.tr.lines[id]?.color ?? '#888888'); }
  private shade(c: string | [number, number, number]) { if (typeof c !== 'string') return this.rgb.setRGB(...c); let q = this.cols.get(c); if (!q) this.cols.set(c, q = new THREE.Color(...srgb(c))); return q; }
}
const HAND = { x: 0, y: 0, z: 0 };
/** Hangs in a shallow bow from the hand (z = 0) to the collar (z = 1). */
const leash = () => new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(), new THREE.Vector3(0, -.6, .5), new THREE.Vector3(0, 0, 1)), 7, .007, 4), LEASH = new THREE.Color(...srgb('#b8322c'));
const DOGS = ['#c79a62', '#3a2a20', '#e9e2d4', '#8a5a34', '#5b5752', '#d9b27c'].map(c => new THREE.Color(...srgb(c)));
const RED = new THREE.Color(3, .12, .06), AMBER = new THREE.Color(3, 1.4, .1), GREEN = new THREE.Color(.1, 2.6, .8);
