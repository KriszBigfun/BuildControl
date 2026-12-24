// Trees: leaf-card crowns with soft normals, drawn instanced in two levels of detail.
import * as THREE from 'three';
import { rng, type Spot } from '../geo/geo';
import { HALF, height, type MapId } from '../sim/map';
import { ras, type Net } from '../sim/net';
import { air, U } from './material';
import { wood } from './terrain';

function leafTexture(): THREE.CanvasTexture {
  const S = 512, c = document.createElement('canvas'); c.width = S; c.height = S; const x = c.getContext('2d')!, r = rng(5);
  // left half: broad leaves, right half: needles; a strip of bark at the bottom
  for (let k = 0; k < 2; k++) for (let i = 0; i < (k ? 760 : 1500); i++) {
    const a = r() * 6.283, d = r() ** .62 * 116, X = 128 + k * 256 + Math.cos(a) * d, Y = 126 + Math.sin(a) * d, l = 150 + r() * 105; x.save(); x.translate(X, Y); x.rotate(k ? a + (r() - .5) : r() * 6.283); x.fillStyle = `rgb(${l * .93 | 0},${l | 0},${l * .8 | 0})`;
    x.beginPath(); if (k) x.ellipse(0, 0, 15, 1.9, 0, 0, 7); else x.ellipse(0, 0, 5 + r() * 2.6, 2.7 + r() * 1.2, 0, 0, 7); x.fill(); x.restore();
  }
  for (let i = 0; i < 512; i++) { const l = 120 + r() * 90; x.fillStyle = `rgb(${l | 0},${l | 0},${l | 0})`; x.fillRect(i, 384, 1 + r() * 3, 128); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = THREE.ClampToEdgeWrapping; return t;
}
function crown(kind: number, lod: number): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [], r = rng(kind * 7 + 3), V = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), H = kind === 0 ? 10.5 : kind === 1 ? 7.4 : kind === 3 ? 1.9 : 12, R = kind === 0 ? 3.9 : kind === 1 ? 2.5 : kind === 3 ? 1.7 : 2.7, cy = kind === 2 ? H * .5 : kind === 3 ? .75 : H - R * (kind ? 1.25 : 1.02);
  const quad = (c: THREE.Vector3, x: THREE.Vector3, y: THREE.Vector3, n: THREE.Vector3, u0: number, v0: number, u1: number, v1: number, sh: number, lean = .55) => { const b = pos.length / 3; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = c.clone().addScaledVector(x, i).addScaledVector(y, j); pos.push(p.x, p.y, p.z); const q = n.clone().multiplyScalar(1 - lean).addScaledVector(p.clone().sub(new THREE.Vector3(0, cy, 0)).normalize(), lean).normalize(); nor.push(q.x, q.y, q.z); uv.push(i < 0 ? u0 : u1, j < 0 ? v0 : v1); col.push(sh, sh, sh); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  const trunk = (r0: number, r1: number, h: number, n: number) => { const b = pos.length / 3; for (let i = 0; i <= n; i++) { const a = 6.283 * i / n; for (const [q, y] of [[r0, 0], [r1, h]]) { pos.push(Math.cos(a) * q, y, Math.sin(a) * q); nor.push(Math.cos(a), 0, Math.sin(a)); uv.push(i / n * .9 + .02, .02 + (y ? .2 : 0)); col.push(-1, -1, -1); } if (i < n) idx.push(b + i * 2, b + i * 2 + 1, b + i * 2 + 2, b + i * 2 + 2, b + i * 2 + 1, b + i * 2 + 3); } };
  if (kind !== 3) trunk(kind === 0 ? .3 : .2, .1, kind === 2 ? H * .8 : cy, lod ? 4 : 7);
  const u0 = kind === 2 ? .5 : 0, n = kind === 2 ? [64, 32, 14][lod] : kind === 3 ? [24, 13, 5][lod] : kind ? [70, 36, 18][lod] : [124, 52, 22][lod];
  for (let i = 0; i < n; i++) {
    if (kind === 2) { const t = (i + .5) / n, y = H * (.12 + .86 * t), q = R * (1 - t) + .25, a = i * 2.4; V.set(Math.cos(a) * q * .55, y, Math.sin(a) * q * .55); X.set(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(q * [.85, .96, 1.15][lod] + .3); Y.set(Math.cos(a), -.55, Math.sin(a)).normalize().multiplyScalar(q * [.72, .8, .95][lod] + .35); quad(V, X, Y, new THREE.Vector3(Math.cos(a) * .7, .7, Math.sin(a) * .7), u0, .52, u0 + .5, 1, .55 + .45 * t + r() * .12, .3); continue; }
    const f = (i + .5) / n, y = 1 - 2 * f, a = i * 2.39996, q = Math.sqrt(1 - y * y), k = .62 + r() * .34; V.set(Math.cos(a) * q * R * k, cy + y * R * k * (kind === 3 ? .52 : kind ? 1.2 : .86), Math.sin(a) * q * R * k); const s = [1.02, 1.42, 1.95][lod] * (kind === 3 ? .62 : kind ? .72 : 1) * (.85 + r() * .4); X.set(r() - .5, r() - .5, r() - .5).normalize(); Y.set(r() - .5, r() - .5, r() - .5).cross(X).normalize(); X.multiplyScalar(s); Y.multiplyScalar(s); quad(V, X, Y, V.clone().sub(new THREE.Vector3(0, cy, 0)).normalize(), u0, .52, u0 + .5, 1, .5 + .34 * (y * .5 + .5) + .2 * k + r() * .1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aS', new THREE.Float32BufferAttribute(col.filter((_, i) => i % 3 === 0), 1)); g.setIndex(idx); return g;
}

const CHN = 16, CHS = HALF * 2 / CHN, TINT = [[.105, .165, .045], [.14, .19, .05], [.045, .095, .045], [.075, .13, .038]], FALL = [[.62, .26, .04], [.68, .42, .05], [.06, .14, .055], [.36, .2, .05]];
export class Trees {
  group = new THREE.Group(); private inst: THREE.InstancedMesh[][] = []; private wild: Spot[][] = []; private far: Spot[] = []; private own = new Map<string, Spot[]>(); private chunk: Spot[][] = []; private dirty = new Set<number>(); private last = new THREE.Vector3(1e9, 0, 0); private lastD = new THREE.Vector3(); private t = 0; private net!: Net; range = 1; near = 210; count = 0; private mat: THREE.MeshStandardMaterial;
  constructor() {
    const m = this.mat = new THREE.MeshStandardMaterial({ map: leafTexture(), alphaTest: .42, side: THREE.DoubleSide, roughness: .85, envMapIntensity: .55 });
    m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aS; varying float vS; varying vec3 vWp; uniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvS = aS; vec4 wq = instanceMatrix * vec4(position, 1.); vWp = wq.xyz; float sw = max(0., position.y - 1.5) * .006; transformed.x += sin(uTime * 1.3 + instanceMatrix[3].x * .13 + position.y * .4) * sw * 1.6; transformed.z += cos(uTime * 1.1 + instanceMatrix[3].z * .11 + position.x) * sw;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vS; varying vec3 vWp; uniform sampler2D tLamp; uniform float uTime, uNight, uSnow, uFade;').replace('#include <color_fragment>', `if (vS >= 0.) { vec3 fv = normalize(vViewPosition), fn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); diffuseColor.a *= mix(smoothstep(.06, .34, abs(dot(fn, fv))), 1., smoothstep(120., 320., length(vViewPosition))); } if (vS < 0.) { diffuseColor.rgb *= vec3(.16, .115, .08); diffuseColor.a = 1.; } else { diffuseColor.rgb *= vColor.rgb * mix(.52, 1.58, smoothstep(.52, 1.12, vS)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.54, .585, .67), uSnow * smoothstep(.66, 1.05, vS) * .72); } diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.33))) + .12, uFade * .7);`)
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;').replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .67, .36) * texture2D(tLamp, vWp.xz / ${(HALF * 2).toFixed(1)} + .5).r * exp(-max(0., vWp.y) * .12) * uNight * 1.7 + (vS < 0. ? vec3(0.) : diffuseColor.rgb * (.05 * (1. - uNight) + uGlowC * pow(max(dot(normalize(vWp - cameraPosition), uSunD), 0.), 4.) * .75));`); air(s); };
    const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: m.map, alphaTest: .42, side: THREE.DoubleSide });
    for (let k = 0; k < 4; k++) { const a: THREE.InstancedMesh[] = []; for (let l = 0; l < 3; l++) { const q = new THREE.InstancedMesh(crown(k, l), m, [2600, 6000, 14000][l]); q.count = 0; q.frustumCulled = false; q.castShadow = true; q.receiveShadow = !l; q.customDepthMaterial = dm; q.setColorAt(0, new THREE.Color(1, 1, 1)); a.push(q); this.group.add(q); } this.inst.push(a); }
  }
  setMap(map: MapId, net: Net) {
    this.net = net; this.own.clear(); this.wild = Array.from({ length: CHN * CHN }, () => []); this.chunk = this.wild.map(() => []); this.far = []; const r = rng(77);
    for (let z = -HALF + 5; z < HALF; z += 9.6) for (let x = -HALF + 5; x < HALF; x += 9.6) { const X = x + (r() - .5) * 8.5, Z = z + (r() - .5) * 8.5, d = wood(map, X, Z), v = r(); if (v < d * .74) this.wild[this.ck(X, Z)].push({ x: X, z: Z, kind: r() < .18 ? 2 : r() < .3 ? 1 : 0, s: .72 + r() * .55 }); }
    for (let i = 0; i < 26000; i++) { const R = HALF + 20 + r() * r() * 3000, a = r() * 6.283, X = Math.cos(a) * R * 1.25, Z = Math.sin(a) * R * 1.25; if (Math.max(Math.abs(X), Math.abs(Z)) < HALF + 8 || (X < -HALF && Math.min(Math.abs(Z - 160), Math.abs(Z + 560)) < 40)) continue; if (r() < wood(map, X, Z) * .8) this.far.push({ x: X, z: Z, kind: height(map, X, Z) > 60 || r() < .4 ? 2 : 0, s: 1 + r() * .7 }); }
    for (let i = 0; i < CHN * CHN; i++) this.dirty.add(i); this.last.set(1e9, 0, 0);
  }
  private ck(x: number, z: number) { const c = (v: number) => Math.min(CHN - 1, Math.max(0, Math.floor((v + HALF) / CHS))); return c(z) * CHN + c(x); }
  /** Trees that belong to a building or a road. */
  set(owner: string, spots: Spot[] | null) { const o = this.own.get(owner); if (!o && !spots?.length) return; for (const s of [...(o ?? []), ...(spots ?? [])]) this.dirty.add(this.ck(s.x, s.z)); if (spots?.length) this.own.set(owner, spots); else this.own.delete(owner); }
  touch(x: number, z: number, r: number) { for (const a of [-r, 0, r]) for (const b of [-r, 0, r]) this.dirty.add(this.ck(x + a, z + b)); }
  touchAll() { for (let i = 0; i < CHN * CHN; i++) this.dirty.add(i); }
  /** Trees far away throw shadows only on better settings. */
  farShadows(mid: boolean, far: boolean) { for (const a of this.inst) { a[1].castShadow = a[1].receiveShadow = mid; a[2].castShadow = a[2].receiveShadow = far; } this.mat.needsUpdate = true; }
  private rebuild() { const by = new Map<number, Spot[]>(); for (const l of this.own.values()) for (const s of l) { const k = this.ck(s.x, s.z); if (this.dirty.has(k)) { const a = by.get(k); if (a) a.push(s); else by.set(k, [s]); } } const free = (x: number, z: number) => { for (const [a, b] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) { const k = ras(x + a, z + b); if (k >= 0 && (this.net.road[k] || this.net.bld[k])) return false; } return true; }; for (const k of this.dirty) this.chunk[k] = [...this.wild[k].filter(s => free(s.x, s.z)), ...(by.get(k) ?? [])]; this.dirty.clear(); }
  update(cam: THREE.PerspectiveCamera, now: number) {
    const dir = cam.getWorldDirection(new THREE.Vector3()), force = this.dirty.size > 0 && now - this.t > .35; if (!force && cam.position.distanceTo(this.last) < Math.max(4, cam.position.y * .06) && dir.distanceTo(this.lastD) < .05) return; if (!force && now - this.t < .06) return;
    this.t = now; this.last.copy(cam.position); this.lastD.copy(dir); if (this.dirty.size) this.rebuild();
    const F = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)), S = new THREE.Sphere(), M = new THREE.Matrix4(), C = new THREE.Color(), n = this.inst.map(() => [0, 0, 0]), p = cam.position, au = U.uAutumn.value, max = 2600 * this.range;
    const put = (s: Spot, y: number) => {
      const d = Math.hypot(s.x - p.x, s.z - p.z, y - p.y); if (d > max || (p.y < 16 && d < 9)) return; let l = d < this.near ? 0 : d < this.near * 3.3 ? 1 : 2; while (l < 2 && n[s.kind][l] >= this.inst[s.kind][l].instanceMatrix.count) l++; const q = this.inst[s.kind][l]; if (n[s.kind][l] >= q.instanceMatrix.count) return; const h = Math.abs(Math.sin(s.x * 12.9 + s.z * 78.2)) * 43.5 % 1, a = h * 6.283, c = Math.cos(a) * s.s, v = Math.sin(a) * s.s, t = TINT[s.kind], f = FALL[s.kind], w = Math.min(1, Math.max(0, au * 1.6 - h * .6)), k = .8 + h * .42, e = h * 7.3 % 1; M.set(c, 0, v, s.x, 0, s.s * (.9 + h * .25), 0, y, -v, 0, c, s.z, 0, 0, 0, 1); const i = n[s.kind][l]++; q.setMatrixAt(i, M); q.setColorAt(i, C.setRGB((t[0] + (f[0] - t[0]) * w) * k * (.82 + e * .42), (t[1] + (f[1] - t[1]) * w) * k, (t[2] + (f[2] - t[2]) * w) * k));
    };
    for (let j = 0; j < CHN; j++) for (let i = 0; i < CHN; i++) { S.center.set(-HALF + (i + .5) * CHS, 5, -HALF + (j + .5) * CHS); S.radius = CHS * .8; if (S.center.distanceTo(p) - S.radius > max || (!F.intersectsSphere(S) && Math.hypot(S.center.x - p.x, S.center.z - p.z) > CHS * 1.6)) continue; for (const s of this.chunk[j * CHN + i]) put(s, -.1); }
    S.radius = 14; if (this.range > .5) for (const s of this.far) { const y = height(this.net.map, s.x, s.z) - .3; S.center.set(s.x, y + 5, s.z); if (F.intersectsSphere(S)) put(s, y); }
    this.count = 0; this.inst.forEach((a, k) => a.forEach((q, l) => { q.count = n[k][l]; this.count += q.count; q.instanceMatrix.needsUpdate = true; if (q.instanceColor) q.instanceColor.needsUpdate = true; }));
  }
}
