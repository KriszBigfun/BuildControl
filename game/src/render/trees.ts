// Trees: leaf-card crowns with soft normals, drawn instanced in two levels of detail.
import * as THREE from 'three';
import leafUrl from '../assets/leaf.webp';
import skinUrl from '../assets/lomb.webp';
import treeUrl from '../assets/trees.bin.gz?url';
import { rng, type Spot } from '../geo/geo';
import { unpack } from '../geo/kit';
import { HALF, height, type MapId } from '../sim/map';
import { ras, type Net } from '../sim/net';
import { air, U } from './material';
import { wood } from './terrain';

interface Head { [name: string]: [number, number, number, number][] }
/** Crowns sculpted in Blender: byte offset, vertices, indices, scale; per vertex position, normal, shade, uv, part (0 bark, 1 crown, 2 leaf spray). */
async function sculpted(): Promise<Record<string, THREE.BufferGeometry[]>> {
  const b = await unpack(treeUrl), n = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) as Head, o = 4 + n, out: Record<string, THREE.BufferGeometry[]> = {};
  for (const [name, L] of Object.entries(h)) out[name] = L.map(([at, v, t, k]) => {
    const p = new Int16Array(b, o + at, v * 3), q = o + at + v * 6, m = new Int8Array(b, q, v * 3), s = new Uint8Array(b, q + v * 3, v), w = new Uint8Array(b, q + v * 4, v * 2), d = new Uint8Array(b, q + v * 6, v), pos = new Float32Array(v * 3), nor = new Float32Array(v * 3), uv = new Float32Array(v * 2), a = new Float32Array(v * 2);
    for (let i = 0; i < v; i++) { pos.set([p[i * 3] * k, p[i * 3 + 2] * k, -p[i * 3 + 1] * k], i * 3); nor.set([m[i * 3] / 127, m[i * 3 + 2] / 127, -m[i * 3 + 1] / 127], i * 3); uv.set([w[i * 2] / 255, w[i * 2 + 1] / 255], i * 2); a.set([s[i] / 255, d[i]], i * 2); }
    let e = q + v * 7; e += -(e - o) & 3; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aS', new THREE.BufferAttribute(a, 2)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, e, t), 1)); return g;
  });
  return out;
}

// spot kinds: 0 broad, 1 small, 2 fir, 3 bush; the last two shapes are variants of 0 and 1
const SHAPES = ['oak', 'ball', 'fir', 'bush', 'oak2', 'birch'], CHN = 16, CHS = HALF * 2 / CHN;
const TINT = [[.235, .355, .085], [.31, .41, .10], [.085, .20, .105], [.20, .315, .085], [.20, .33, .10], [.36, .43, .125]], FALL = [[.80, .36, .06], [.86, .56, .08], [.10, .21, .11], [.52, .30, .08], [.72, .25, .06], [.90, .64, .10]];
export class Trees {
  group = new THREE.Group(); private inst: THREE.InstancedMesh[][] = []; private wild: Spot[][] = []; private far: Spot[] = []; private own = new Map<string, Spot[]>(); private chunk: Spot[][] = []; private cy: { y: Float32Array; lo: number; hi: number }[] = []; private dirty = new Set<number>(); private last = new THREE.Vector3(1e9, 0, 0); private lastD = new THREE.Vector3(); private t = 0; private net!: Net; range = 1; near = 210; count = 0; private mat: THREE.MeshStandardMaterial; private skin = { value: null as THREE.Texture | null };
  constructor() {
    const m = this.mat = new THREE.MeshStandardMaterial({ alphaTest: .4, side: THREE.DoubleSide, roughness: .92, envMapIntensity: .7 });
    m.onBeforeCompile = s => { Object.assign(s.uniforms, U, { tSkin: this.skin }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aS; varying vec2 vS; varying vec3 vWp, vL; uniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvS = aS; vL = position; vec4 wq = instanceMatrix * vec4(position, 1.); vWp = wq.xyz; float sw = max(0., position.y - 1.5) * .0055; transformed.x += sin(uTime * 1.2 + instanceMatrix[3].x * .13 + position.y * .4) * sw * 1.6; transformed.z += cos(uTime * 1. + instanceMatrix[3].z * .11 + position.x) * sw;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vS; varying vec3 vWp, vL; uniform sampler2D tLamp, tSkin; uniform float uTime, uNight, uSnow, uFade;')
        .replace('#include <map_fragment>', /* glsl */`float lit0 = vS.x, D0 = length(vViewPosition), fine = 1. - smoothstep(30., 190., D0);
          if (vS.y > 1.5) { vec4 lf = texture2D(map, vMapUv); vec3 fv = normalize(vViewPosition), fn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); diffuseColor.a = lf.a * mix(smoothstep(.04, .3, abs(dot(fn, fv))), 1., smoothstep(120., 320., D0)); diffuseColor.rgb = vec3(1. + (lf.r - .73) * 1.3); }
          vec3 leafN = vec3(0.);
          if (vS.y > .5 && vS.y < 1.5) { vec3 w = vWp * .21, an = abs((vec4(normalize(vNormal), 0.) * viewMatrix).xyz); an = pow(an, vec3(4.)); an /= an.x + an.y + an.z; vec3 a = texture2D(tSkin, w.zy).rgb, b = texture2D(tSkin, w.xz).rgb, c = texture2D(tSkin, w.xy).rgb; float l0 = a.r * an.x + b.r * an.y + c.r * an.z; a = a * 2. - 1.; b = b * 2. - 1.; c = c * 2. - 1.; leafN = (vec3(0., a.b, a.g) * an.x + vec3(b.g, 0., -b.b) * an.y + vec3(c.g, c.b, 0.) * an.z) * fine; diffuseColor.rgb = vec3(1. + (l0 - .66) * 1.5 * fine); }`)
        .replace('#include <color_fragment>', `if (vS.y < .5) diffuseColor.rgb = vec3(.23, .165, .115) * lit0; else { diffuseColor.rgb *= vColor.rgb * mix(vec3(.30, .40, .42), vec3(1.16, 1.12, .98), smoothstep(.12, .92, lit0)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .77, .85), uSnow * smoothstep(.42, .85, lit0) * .8); } diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.33))) + .16, uFade * .7);`)
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal + (viewMatrix * vec4(leafN, 0.)).xyz * .75); vec3 nonPerturbedNormal = normal;').replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .67, .36) * texture2D(tLamp, vWp.xz / ${(HALF * 2).toFixed(1)} + .5).r * exp(-max(0., vWp.y) * .12) * uNight * 1.7 + (vS.y < .5 ? vec3(0.) : diffuseColor.rgb * (.07 * (1. - uNight) + uGlowC * pow(max(dot(normalize(vWp - cameraPosition), uSunD), 0.), 4.) * .55));`); air(s); };
  }
  async init() {
    const T = new THREE.TextureLoader(), [L, map, skin] = await Promise.all([sculpted(), T.loadAsync(leafUrl), T.loadAsync(skinUrl)]); skin.wrapS = skin.wrapT = THREE.RepeatWrapping; skin.colorSpace = THREE.NoColorSpace; skin.anisotropy = 4; this.skin.value = skin; map.colorSpace = THREE.NoColorSpace; map.anisotropy = 4; this.mat.map = map; this.mat.needsUpdate = true;
    const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: .4, side: THREE.DoubleSide }); dm.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aS; varying float vK;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = aS.y;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vK;').replace('#include <map_fragment>', 'if (vK > 1.5) diffuseColor.a = texture2D(map, vMapUv).a;'); };
    for (const n of SHAPES) { const a: THREE.InstancedMesh[] = []; for (let l = 0; l < 3; l++) { const q = new THREE.InstancedMesh(L[n][l], this.mat, [1600, 5000, 14000][l]); q.count = 0; q.frustumCulled = false; q.castShadow = true; q.receiveShadow = !l; q.customDepthMaterial = dm; q.setColorAt(0, new THREE.Color(1, 1, 1)); a.push(q); this.group.add(q); } this.inst.push(a); }
  }
  setMap(map: MapId, net: Net) {
    this.net = net; this.own.clear(); this.wild = Array.from({ length: CHN * CHN }, () => []); this.chunk = this.wild.map(() => []); this.cy = this.wild.map(() => ({ y: new Float32Array(0), lo: 0, hi: 0 })); this.far = []; const r = rng(77);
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
  private rebuild() { const by = new Map<number, Spot[]>(); for (const l of this.own.values()) for (const s of l) { const k = this.ck(s.x, s.z); if (this.dirty.has(k)) { const a = by.get(k); if (a) a.push(s); else by.set(k, [s]); } } const free = (x: number, z: number) => { for (const [a, b] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) { const k = ras(x + a, z + b); if (k >= 0 && (this.net.road[k] || this.net.bld[k])) return false; } return true; }; const land = this.net.land; for (const k of this.dirty) { const L = this.chunk[k] = [...this.wild[k].filter(s => free(s.x, s.z)), ...(by.get(k) ?? [])], y = new Float32Array(L.length); let lo = 0, hi = 0; L.forEach((s, i) => { const v = y[i] = (s.y ?? (land.on ? land.y(s.x, s.z) : 0)) - .1; if (!i || v < lo) lo = v; if (!i || v > hi) hi = v; }); this.cy[k] = { y, lo, hi }; } this.dirty.clear(); }
  update(cam: THREE.PerspectiveCamera, now: number) {
    const dir = cam.getWorldDirection(new THREE.Vector3()), force = this.dirty.size > 0 && now - this.t > .35; if (!force && cam.position.distanceTo(this.last) < Math.max(4, cam.position.y * .06) && dir.distanceTo(this.lastD) < .05) return; if (!force && now - this.t < .06) return;
    this.t = now; this.last.copy(cam.position); this.lastD.copy(dir); if (this.dirty.size) this.rebuild();
    const F = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)), S = new THREE.Sphere(), M = new THREE.Matrix4(), C = new THREE.Color(), n = this.inst.map(() => [0, 0, 0]), p = cam.position, au = U.uAutumn.value, max = 2600 * this.range;
    const put = (s: Spot, y: number) => {
      const d = Math.hypot(s.x - p.x, s.z - p.z, y - p.y); if (d > max || (p.y < 16 && d < 9)) return; const h = Math.abs(Math.sin(s.x * 12.9 + s.z * 78.2)) * 43.5 % 1, kind = s.kind < 2 && h * 13.7 % 1 < .42 ? s.kind + 4 : s.kind; let l = d < this.near ? 0 : d < this.near * 3.6 ? 1 : 2; while (l < 2 && n[kind][l] >= this.inst[kind][l].instanceMatrix.count) l++; const q = this.inst[kind][l]; if (n[kind][l] >= q.instanceMatrix.count) return; const a = h * 6.283, c = Math.cos(a) * s.s, v = Math.sin(a) * s.s, t = TINT[kind], f = FALL[kind], w = Math.min(1, Math.max(0, au * 1.6 - h * .6)), k = .8 + h * .42, e = h * 7.3 % 1; M.set(c, 0, v, s.x, 0, s.s * (.9 + h * .25), 0, y, -v, 0, c, s.z, 0, 0, 0, 1); const i = n[kind][l]++; q.setMatrixAt(i, M); q.setColorAt(i, C.setRGB((t[0] + (f[0] - t[0]) * w) * k * (.82 + e * .42), (t[1] + (f[1] - t[1]) * w) * k, (t[2] + (f[2] - t[2]) * w) * k));
    };
    for (let j = 0; j < CHN; j++) for (let i = 0; i < CHN; i++) { const H = this.cy[j * CHN + i]; S.center.set(-HALF + (i + .5) * CHS, 5 + (H.lo + H.hi) / 2, -HALF + (j + .5) * CHS); S.radius = CHS * .8 + (H.hi - H.lo) / 2; if (S.center.distanceTo(p) - S.radius > max || (!F.intersectsSphere(S) && Math.hypot(S.center.x - p.x, S.center.z - p.z) > CHS * 1.6)) continue; const L = this.chunk[j * CHN + i]; for (let k = 0; k < L.length; k++) put(L[k], H.y[k]); }
    S.radius = 14; if (this.range > .5) for (const s of this.far) { const y = height(this.net.map, s.x, s.z) - .3; S.center.set(s.x, y + 5, s.z); if (F.intersectsSphere(S)) put(s, y); }
    this.count = 0; this.inst.forEach((a, k) => a.forEach((q, l) => { q.count = n[k][l]; this.count += q.count; q.instanceMatrix.needsUpdate = true; if (q.instanceColor) q.instanceColor.needsUpdate = true; }));
  }
}
