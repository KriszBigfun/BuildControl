// The view below the streets: the town is dimmed and the metro tunnels, stations and moving trains show through the ground.
import * as THREE from 'three';
import { srgb } from '../geo/geo';
import type { Game } from '../sim/game';
import { along, lengths } from '../sim/water';
import type { Traffic } from './traffic';

export const DEEP = -17;
/** How deep a train runs: 17 m under the straight line between the two stations' streets. */
export const deep = (g: Game, P: [number, number][], t: number) => { const L = g.net.land; if (!L.on) return DEEP; const a = L.deck(...P[0]), b = L.deck(...P[P.length - 1]); return a + (b - a) * Math.min(1, Math.max(0, t)) + DEEP; };
const CARS: Record<string, number> = { m3: 3, m5: 5 }, PITCH = 18.6;
/** Boxes merged into one geometry with a colour each; white parts take the colour of the line. */
function boxes(L: [number, number, number, number, number, number, number, number, number][]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = []; for (const [x, y, z, w, h, d, r, g, b] of L) { const q = new THREE.BoxGeometry(w, h, d).translate(x, y, z), k = pos.length / 3; pos.push(...q.attributes.position.array); nor.push(...q.attributes.normal.array); for (let i = 0; i < 24; i++) col.push(r, g, b); idx.push(...[...q.index!.array].map(i => i + k)); q.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
const shade = (o: THREE.ShaderMaterialParameters & { a?: number; rim?: number }) => new THREE.ShaderMaterial({ transparent: true, toneMapped: false, uniforms: { uC: { value: new THREE.Color(1, 1, 1) }, uA: { value: o.a ?? 1 }, uR: { value: o.rim ?? 0 } }, side: o.side ?? THREE.FrontSide, depthWrite: o.depthWrite ?? true, vertexColors: o.vertexColors,
  vertexShader: 'varying vec3 vN, vV, vC; void main(){ mat4 m = modelMatrix;\n#ifdef USE_INSTANCING\nm = m * instanceMatrix;\n#endif\nvC = vec3(1.);\n#ifdef USE_COLOR\nvC = color;\n#endif\n#ifdef USE_INSTANCING_COLOR\nif (vC.r > .99) vC = instanceColor;\n#endif\nvec4 w = m * vec4(position, 1.); vN = normalize(mat3(m) * normal); vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: 'uniform vec3 uC; uniform float uA, uR; varying vec3 vN, vV, vC; void main(){ vec3 n = normalize(vN); float f = abs(dot(n, normalize(vV))), l = .62 + .38 * n.y + .14 * n.x; gl_FragColor = vec4(uC * vC * mix(l, 1.35 - .7 * f, uR), uA * mix(1., .25 + .75 * pow(1. - f, 1.6), uR)); }' });

export class Metro {
  group = new THREE.Group(); on = false; private trains: THREE.InstancedMesh; private M = new THREE.Matrix4(); private g!: Game; private stat = new THREE.Group();
  constructor() {
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'void main(){ gl_FragColor = vec4(.008, .014, .024, .84); }' }));
    veil.frustumCulled = false; veil.renderOrder = 1000; veil.onBeforeRender = gl => { gl.state.buffers.depth.setMask(true); gl.clearDepth(); };   // everything after this is drawn over the town
    this.trains = new THREE.InstancedMesh(boxes([[0, 2, 0, 3.6, 1.5, 18, 1, 1, 1], [0, 3.3, 0, 3.66, 1.1, 17.2, .98, .93, .72], [0, 4.1, 0, 3.4, .6, 17.8, 1, 1, 1], [0, 4.5, 0, 1.6, .4, 12, .86, .89, .92], [0, .8, 0, 3, .9, 16.5, .12, .13, .15]]), shade({ vertexColors: true }), 400); this.trains.count = 0; this.trains.frustumCulled = false; this.trains.renderOrder = 1002; this.trains.setColorAt(0, new THREE.Color());
    this.group.add(veil, this.stat, this.trains); this.group.visible = false;
  }
  setGame(g: Game) { this.g = g; if (this.on) this.build(); }
  show(on: boolean) { if (this.on === on) return; this.on = on; this.group.visible = on; if (on) this.build(); }
  /** Tubes, stations and shafts of every line. */
  build() {
    for (const c of [...this.stat.children] as THREE.Mesh[]) { this.stat.remove(c); c.geometry.dispose(); (c.material as THREE.Material).dispose(); } if (!this.on) return; const T = this.g.tr, C = (c: string) => new THREE.Color(...srgb(c)), seen = new Set<string>();
    const mesh = (g: THREE.BufferGeometry, m: THREE.ShaderMaterial, c: THREE.Color, o: number) => { m.uniforms.uC.value.copy(c); const q = new THREE.Mesh(g, m); q.renderOrder = o; q.frustumCulled = false; this.stat.add(q); return q; };
    for (const l of T.allLines()) if (l.mode === 'metro' && l.ok) { const half = l.loop && l.stops.length > 2 ? l.legs.length : l.stops.length - 1; for (let i = 0; i < half; i++) { const P = l.legs[i].pts!, cu = lengths(P), Y = P.map((_p, i) => deep(this.g, P, cu[i] / (cu[cu.length - 1] || 1))), key = [l.stops[i], l.stops[(i + 1) % l.stops.length]].sort().join(); if (seen.has(key)) continue; seen.add(key); const K = new THREE.CatmullRomCurve3(P.map((p, i) => new THREE.Vector3(p[0], Y[i] + 3, p[1])), false, 'centripetal'), n = Math.max(4, P.length); mesh(new THREE.TubeGeometry(K, n, 5.4, 14), shade({ a: .5, rim: 1, side: THREE.DoubleSide, depthWrite: false }), C(l.color).lerp(new THREE.Color(1, 1, 1), .25), 1003); mesh(ribbon(P, 4.2, Y), shade({ a: .95 }), C(l.color).multiplyScalar(.35), 1001); for (const o of [-3.3, -1.7, 1.7, 3.3]) mesh(ribbon(P, .13, Y.map(y => y + .12), o), shade({ a: 1 }), new THREE.Color(.75, .8, .85), 1001); } }
    for (const s of T.allStops()) if (s.mode === 'metro') { const l = [...T.allLines()].find(q => q.stops.includes(s.id)), i = l ? l.stops.indexOf(s.id) : -1, P = l && (l.legs[i]?.pts ?? l.legs[i - 1]?.pts), a = P ? Math.atan2(P[1][0] - P[0][0], P[1][1] - P[0][1]) : 0, c = l ? C(l.color) : new THREE.Color(.5, .55, .6), top = this.g.net.land.deck(s.x, s.z), bed = top + DEEP;
      const hall = mesh(boxes([[-6.6, .6, 0, 3.6, 1.2, 96, .82, .85, .88], [6.6, .6, 0, 3.6, 1.2, 96, .82, .85, .88], [-8.6, 1.5, 0, .5, 3, 98, 1, 1, 1], [8.6, 1.5, 0, .5, 3, 98, 1, 1, 1]]), shade({ vertexColors: true, a: .92 }), c.clone().lerp(new THREE.Color(1, 1, 1), .35), 1002); hall.position.set(s.x, bed, s.z); hall.rotation.y = a; const h = -DEEP; const shaft = mesh(new THREE.CylinderGeometry(2.6, 2.6, h, 18, 1, true), shade({ a: .55, rim: 1, side: THREE.DoubleSide, depthWrite: false }), new THREE.Color(1, .95, .8), 1004); shaft.position.set(s.x, bed + h / 2, s.z); }
  }
  update(tr: Traffic) {
    if (!this.on) return; let n = 0; const col = new THREE.Color(); for (const v of tr.veh) if (v.kind === 'metro') { const l = this.g.tr.lines[v.line!], leg = l?.legs[v.leg]; if (!l || !leg?.pts) continue; const cars = CARS[l.veh] ?? 3, cum = leg.cum ?? lengths(leg.pts), len = cum[cum.length - 1]; col.setRGB(...srgb(l.color)); for (let i = 0; i < cars && n < 400; i++) { const d = v.u + ((cars - 1) / 2 - i) * PITCH, q = along(leg.pts, cum, Math.max(0, Math.min(len, d))), over = d < 0 ? d : d > len ? d - len : 0; this.M.makeRotationY(Math.atan2(q.dx, q.dz)).setPosition(q.x + q.dx * over - q.dz * 2.5, deep(this.g, leg.pts, d / len), q.z + q.dz * over + q.dx * 2.5); this.trains.setMatrixAt(n, this.M); this.trains.setColorAt(n++, col); } }
    this.trains.count = n; if (n) { this.trains.instanceMatrix.needsUpdate = true; this.trains.instanceColor!.needsUpdate = true; }
  }
}
/** A flat band along a line, shifted sideways. */
function ribbon(P: [number, number][], w: number, y: number[], off = 0): THREE.BufferGeometry { const pos: number[] = [], nor: number[] = [], idx: number[] = []; P.forEach((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = -(b[1] - a[1]) / l, z = (b[0] - a[0]) / l; for (const s of [off - w, off + w]) { pos.push(p[0] + x * s, y[i], p[1] + z * s); nor.push(0, 1, 0); } if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g; }
