// Trees, bushes and rocks. Close up: branches with leaf sprays cut out of flat cards. Farther off: one quad per plant showing the
// full Blender model photographed from the nearest of 24 directions, lit by its photographed normals.
import { leaves, PATCH } from './foliage';
import * as THREE from 'three';
import photoUrl from '../assets/fak.webp';
import leafUrl from '../assets/leaf.webp';
import treeUrl from '../assets/trees.bin.gz?url';
import { LAYERS, rng, type Spot } from '../geo/geo';
import { unpack } from '../geo/kit';
import { HALF, height, shore, type MapId } from '../sim/map';
import { ras, type Net } from '../sim/net';
import { air, U } from './material';
import { wood } from './terrain';

/** Byte offset, vertices, indices, scale, height of the middle, photographed radius. */
type Head = Record<string, [number, number, number, number, number, number]>;
const NAMES = ['oak', 'lime', 'fir', 'bush', 'maple', 'birch', 'poplar', 'pine', 'willow', 'szikla', 'oszlop', 'tombok'], COLS = 18, AZ = 8, ROCK = 9, HIDE = 7;   // metres between the camera and a crown where the tree is gone
// summer and autumn colour of each kind, linear
const TINT = [[.088, .118, .036], [.108, .142, .042], [.036, .062, .034], [.076, .108, .034], [.082, .112, .038], [.138, .162, .054], [.100, .138, .044], [.056, .084, .040], [.128, .158, .062], [.34, .33, .31], [.29, .29, .285], [.35, .34, .315]], FALL = [[0.368, 0.16, 0.0315], [0.464, 0.296, 0.045], [.055, .115, .06], [0.272, 0.136, 0.045], [0.416, 0.104, 0.027], [0.528, 0.352, 0.0495], [0.496, 0.352, 0.045], [.09, .15, .07], [0.4, 0.336, 0.072], [.34, .33, .31], [.29, .29, .285], [0.28, 0.272, 0.284]];
const CHN = 16, CHS = HALF * 2 / CHN, arr = (n: string, L: number[][]) => `const vec3 ${n}[${L.length}] = vec3[](${L.map(c => `vec3(${c.map(v => v.toFixed(4)).join(',')})`).join(',')});`;
/** Colour of leaves, bark and stone; shared by both ways of drawing. */
const PAINT = /* glsl */`
${arr('TINT', TINT)} ${arr('FALL', FALL)}
uniform float uAutumn, uSnow, uFade, uNight; uniform sampler2D tLamp;
vec3 plant(int k, float h, float sh, vec3 wn) {
  float w = clamp(uAutumn * 1.6 - h * .6, 0., 1.), v = fract(h * 7.31); vec3 c = mix(TINT[k] * (k < ${ROCK} ? vec3(1.) : vec3(1.)), FALL[k] * .70, w); if (k < ${ROCK}) { c *= .80 + .42 * h; c.r *= .84 + .36 * v; c *= mix(vec3(.30, .38, .36), vec3(1.46, 1.40, 1.16), smoothstep(.0, .9, sh)); } else { c *= (.8 + .4 * h) * (.35 + .95 * sh); c = mix(c, vec3(.105, .135, .035) * (.6 + sh), smoothstep(.35, .85, wn.y + (v - .5) * .5) * .62); }
  if (k != 2 && k != 7 && k < ${ROCK}) c = mix(c, vec3(.175, .145, .110) * (.45 + .8 * sh) * (.8 + .4 * h), smoothstep(.15, .7, uSnow) * .92);   // frosted twigs in winter
  return mix(c, vec3(.58, .635, .72), uSnow * smoothstep(.48, 1., max(sh - .12, wn.y)) * .74);
}
vec3 bark(float tone, float sh, float st) { vec3 c = tone > .9 ? mix(vec3(.55, .54, .50), vec3(.06, .055, .05), step(.72, st)) : tone > .6 ? vec3(.23, .22, .18) : tone > .3 ? vec3(.26, .13, .07) : vec3(.135, .10, .072); return c * (.55 + .6 * sh) * (tone > .9 ? 1. : .72 + .5 * st); }`;
const LAMP = `texture2D(tLamp, vWp.xz / ${(HALF * 2).toFixed(1)} + .5).r * exp(-max(0., vWp.y - vG) * .12) * uNight * 1.7`, THROUGH = `(uGlowC * pow(max(dot(normalize(vWp - cameraPosition), uSunD), 0.), 4.) * .8 + .03 * (1. - uNight))`;

/** A lighter copy for the middle distance: every other spray of leaves, larger, and only the thicker branches. */
export function lighter(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const I = g.index!.array, P = g.attributes.position.array as Float32Array, S = g.attributes.aS.array as Float32Array, n = P.length / 3, up = Int32Array.from({ length: n }, (_, i) => i), find = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < I.length; i += 3) { up[find(I[i])] = find(I[i + 1]); up[find(I[i + 1])] = find(I[i + 2]); } const parts = new Map<number, { t: number[]; v: number[]; leaf: boolean; size: number }>();
  for (let i = 0; i < n; i++) { const r = find(i), q = parts.get(r) ?? { t: [], v: [], leaf: S[i * 2 + 1] > 1.5, size: 0 }; q.v.push(i); parts.set(r, q); } for (let i = 0; i < I.length; i += 3) parts.get(find(I[i]))!.t.push(I[i], I[i + 1], I[i + 2]);
  const wood: { t: number[]; size: number }[] = [], idx: number[] = [], pos = P.slice(); let k = 0; for (const q of parts.values()) {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const v of q.v) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], P[v * 3 + a]); hi[a] = Math.max(hi[a], P[v * 3 + a]); }
    if (!q.leaf) { q.size = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]); wood.push(q); continue; } if (k++ % 2) continue; idx.push(...q.t); const c = [0, 1, 2].map(a => (lo[a] + hi[a]) / 2); for (const v of q.v) for (let a = 0; a < 3; a++) pos[v * 3 + a] = c[a] + (P[v * 3 + a] - c[a]) * 1.38;
  }
  wood.sort((a, b) => b.size - a.size); let left = Math.max(wood[0]?.t.length ?? 0, idx.length * .7); for (const q of wood) { if (left < q.t.length) break; left -= q.t.length; idx.push(...q.t); }
  const o = g.clone(); o.setAttribute('position', new THREE.BufferAttribute(pos, 3)); o.setIndex(new THREE.BufferAttribute(new Uint16Array(idx), 1)); return o;
}
export class Trees {
  group = new THREE.Group(); private mesh: THREE.InstancedMesh[] = []; private thin: THREE.InstancedMesh[] = []; private photo!: THREE.Mesh; /** Shadows of the plants drawn as models: one picture each, only shown to the sun. */ shade!: THREE.Mesh; private sbuf = new THREE.InstancedInterleavedBuffer(new Float32Array(4000 * 8), 8); private buf = new THREE.InstancedInterleavedBuffer(new Float32Array(56000 * 8), 8); private frame = { value: NAMES.map(() => new THREE.Vector2(5, 6)) }; private wild: Spot[][] = []; private own = new Map<string, Spot[]>(); private data: Float32Array[] = []; private far: Float32Array = new Float32Array(0); private span: [number, number][] = []; private dirty = new Set<number>(); private last = new THREE.Vector3(1e9, 0, 0); private lastD = new THREE.Vector3(); private t = 0; private net!: Net; private map!: MapId; range = 1; near = 90; count = 0; private mat: THREE.MeshStandardMaterial; private flat: THREE.MeshStandardMaterial;
  constructor() {
    const m = this.mat = new THREE.MeshStandardMaterial({ alphaTest: .42, side: THREE.DoubleSide, roughness: .85, envMapIntensity: .75 }), sway = /* glsl */`float sw = max(0., position.y - 1.) * .0045 * step(aS.y, 2.5); transformed.x += sin(uTime * 1.2 + instanceMatrix[3].x * .13 + position.y * .4) * sw * 1.6; transformed.z += cos(uTime + instanceMatrix[3].z * .11 + position.x) * sw; if (aS.y > 1.5 && aS.y < 2.5) transformed.y += sin(uTime * 2.3 + position.x * 1.9 + position.z * 1.3 + instanceMatrix[3].x) * .025;`;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aS; attribute vec2 aK; varying vec2 vS, vT; flat varying vec2 vK; flat varying float vN, vO; varying vec3 vWp, vL; varying float vG; uniform float uTime; uniform vec4 uWatch;').replace('#include <begin_vertex>', `#include <begin_vertex>\n{ float size = length(instanceMatrix[1].xyz); vN = aK.x > 8.5 || aK.x > 2.5 && aK.x < 3.5 ? 1. : smoothstep(${HIDE.toFixed(1)}, ${(HIDE + 4).toFixed(1)}, distance(cameraPosition, instanceMatrix[3].xyz + vec3(0., 5.5 * size, 0.)) - 4.2 * size); vO = 1.; if (uWatch.w > .5 && vN > .0 && (aK.x < 2.5 || aK.x > 3.5 && aK.x < 8.5)) { vec3 mid = instanceMatrix[3].xyz + vec3(0., 5.5 * size, 0.), way = uWatch.xyz - cameraPosition, q; float along = dot(mid - cameraPosition, way) / dot(way, way); q = cameraPosition + way * clamp(along, 0., 1.); vO = max(smoothstep(.9, 1.5, length((mid - q) * vec3(1., .7, 1.)) - 3.3 * size), smoothstep(.9, .93, dot(instanceMatrix[3].xyz - cameraPosition, way) / dot(way, way))); } } vS = aS; vT = uv; vK = aK; vL = position; vWp = (instanceMatrix * vec4(position, 1.)).xyz; vG = instanceMatrix[3].y; ${sway}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nprecision highp sampler2DArray; varying vec2 vS, vT; flat varying vec2 vK; flat varying float vN, vO; varying vec3 vWp, vL; varying float vG; uniform sampler2D tLeaf; uniform sampler2DArray tCol; uniform float uTime;${PAINT}`)
        .replace('#include <map_fragment>', /* glsl */`if (vN < 1. || vO < 1.) { float thin = min(smoothstep(.0, .9, vN), max(.26, vO)); if (vS.y < 1.5 && vN >= 1.) thin = mix(1., thin, smoothstep(.3, 3., vL.y)); if (fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * uTick, vec2(.06711056, .00583715)))) >= thin) discard; }   // a tree the camera is about to enter, or one that hides whom it follows, turns to gauze as a whole: leaves without a branch, or a bare branch in June, would look like a fault. The trunk dissolves from its foot up.
          int kd = int(vK.x + .5); vec3 leafN = vec3(0.), wn0 = normalize(inverseTransformDirection(normalize(vNormal), viewMatrix)); float glowK = 0.;
          if (vS.y > 2.5) { vec3 an = pow(abs(wn0), vec3(4.)); an /= an.x + an.y + an.z; vec3 r = texture(tCol, vec3(vL.zy * .22, ${LAYERS.indexOf('rock')}.)).rgb * an.x + texture(tCol, vec3(vL.xz * .22, ${LAYERS.indexOf('rock')}.)).rgb * an.y + texture(tCol, vec3(vL.xy * .22, ${LAYERS.indexOf('rock')}.)).rgb * an.z; diffuseColor.rgb = plant(kd, vK.y, vS.x * (.35 + 1.1 * dot(r, vec3(.33))), wn0); }
          else if (vS.y > 1.5) { vec4 lf = texture2D(tLeaf, vT, -.9); vec3 fn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); diffuseColor.a = lf.a * mix(smoothstep(.03, .22, abs(dot(fn, normalize(vViewPosition)))), 1., .25); leafN = vec3(lf.g * 2. - 1., lf.b * 2. - 1., 0.); diffuseColor.rgb = plant(kd, vK.y, clamp(vS.x * (.42 + .82 * lf.r), 0., 1.), wn0) * (.52 + .78 * lf.r); glowK = 1.; }
          else { float an = atan(wn0.z, wn0.x); diffuseColor.rgb = bark(vT.x, vS.x, vT.x > .9 ? bcN(vec2(an * 1.2, vL.y * 5.)) : bcN(vec2(an * 7., vL.y * 1.4))); }`)
        .replace('#include <color_fragment>', 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.33))) + .16, uFade * .7);')
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(normalize(vNormal) + vec3(leafN.xy, 0.) * .4); vec3 nonPerturbedNormal = normal;').replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb * (vec3(1., .67, .36) * ${LAMP} + glowK * ${THROUGH});`); s.uniforms.tLeaf = this.leaf; air(s, true);
    };
    // ---- photographs
    const f = this.flat = new THREE.MeshStandardMaterial({ alphaTest: .4, roughness: .9, envMapIntensity: .75, shadowSide: THREE.FrontSide }); this.flat.onBeforeCompile = s => { Object.assign(s.uniforms, U, { tPhoto: this.photos, tPatch: this.patch, uFrame: this.frame }); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${this.turn('cameraPosition - C')} uniform vec3 uSunD; varying vec3 vWp, vR, vU, vV; varying float vG; flat varying vec2 vK;`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(cameraPosition - aP.xyz);').replace('#include <begin_vertex>', 'vec3 C, X, Y, Z; vec3 transformed = photo(C, X, Y, Z); vWp = transformed; vR = X; vU = Y; vV = Z; vG = aP.y; vK = vec2(aQ.x, aQ.z);').replace('#include <shadowmap_vertex>', `worldPosition = vec4(C + uSunD * uFrame[int(aQ.x + .5)].y * aP.w * 1.05 + (transformed - C) * .3, 1.);\n#include <shadowmap_vertex>`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${this.look} varying vec3 vWp, vR, vU, vV; varying float vG; flat varying vec2 vK; uniform float uTime;${PAINT}`)
        .replace('#include <map_fragment>', /* glsl */`vec4 ph = look(); diffuseColor.a = ph.a; int kd = int(vK.x + .5); vec2 nq = ph.gb * 2. - 1. + (bcLf.gb - .5) * .9; vec3 n3 = vec3(nq, sqrt(max(.04, 1. - dot(nq, nq)))), wn0 = normalize(vR * n3.x + vU * n3.y + vV * n3.z); float leafy = smoothstep(.215, .25, ph.r), sh = clamp((ph.r - .26) / .74 * mix(1., bcLf.r * 2., .62), 0., 1.);
          diffuseColor.rgb = leafy < .5 ? bark(kd == 5 ? 1. : kd == 7 ? .5 : kd == 6 ? .7 : 0., ph.r * 4., .5) : plant(kd, vK.y, sh, wn0); if (kd >= ${ROCK}) leafy = 0.;`)
        .replace('#include <color_fragment>', 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.33))) + .16, uFade * .7);')
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize((viewMatrix * vec4(wn0, 0.)).xyz); vec3 nonPerturbedNormal = normal;').replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb * (vec3(1., .67, .36) * ${LAMP} + leafy * ${THROUGH});`); air(s, true); };
    void f;
  }
  private leaf = { value: null as THREE.Texture | null }; private photos = { value: null as THREE.Texture | null }; private patch = { value: leaves() };
  /** Turns the quad to the eye and picks the photographs taken from there. */
  private turn(eye: string) { return /* glsl */`
    attribute vec4 aP, aQ; uniform vec2 uFrame[${NAMES.length}]; varying vec4 vUv2; varying vec3 vLf; varying float vMix;
    vec3 photo(out vec3 C, out vec3 X, out vec3 Y, out vec3 Z) {
      int k = int(aQ.x + .5); vec2 fr = uFrame[k]; C = aP.xyz + vec3(0., fr.x * aP.w * aQ.w, 0.); Z = normalize(${eye}); X = normalize(cross(vec3(0., 1., 0.), Z) + vec3(1e-5, 0., 0.)); Y = cross(Z, X);
      float c = cos(aQ.y), s = sin(aQ.y), az = atan(-(s * Z.x + c * Z.z), c * Z.x - s * Z.z) / 6.2831853 * ${AZ}. + ${AZ}., i0 = floor(az), e = degrees(asin(clamp(Z.y, -1., 1.))) + (aQ.z - .5) * 12., row = e < 22. ? 0. : e < 48. ? 1. : 2.; vMix = az - i0; vMix = smoothstep(.41, .59, vMix);
      float b = aQ.x * ${AZ * 3}. + row * ${AZ}., n0 = b + mod(i0, ${AZ}.), n1 = b + mod(i0 + 1., ${AZ}.); vec2 q = vec2(uv.x, 1. - uv.y) * .985 + .0075, g = vec2(${COLS}., ${Math.ceil(NAMES.length * AZ * 3 / COLS)}.); vUv2 = vec4((vec2(mod(n0, g.x), floor(n0 / g.x)) + q) / g, (vec2(mod(n1, g.x), floor(n1 / g.x)) + q) / g);
      vLf = vec3(position.xy * vec2(1., aQ.w) * fr.y * aP.w / ${PATCH.toFixed(1)} + fract(aP.xz * .173), k >= ${ROCK} ? 0. : .5 / (fr.y * aP.w)); return C + (X * position.x + Y * position.y * aQ.w) * fr.y * aP.w; }`; }
  private look = /* glsl */`uniform sampler2D tPhoto, tPatch; varying vec4 vUv2; varying vec3 vLf; varying float vMix; vec4 bcLf;
    #ifdef SUN_ONLY
    vec4 look() { return texture2D(tPhoto, vMix < .5 ? vUv2.xy : vUv2.zw) * vec4(1., 1., 1., 1.35); }
    #else
    vec4 look() { bcLf = vLf.z > 0. ? texture2D(tPatch, vLf.xy) : vec4(.5); vec2 g = vec2(${COLS}., ${Math.ceil(NAMES.length * AZ * 3 / COLS)}.), gx = dFdx(vUv2.xy), gy = dFdy(vUv2.xy), d = (abs(gx) + abs(gy)) * g * 144., o = (bcLf.gb - .5) * .42 * vLf.z / g; gx *= .8; gy *= .8;   // the picture is pushed about leaf by leaf: ragged edges in place of smooth lobes. Only a plant half way between two pictures needs both
      vec4 a; if (vMix <= .001) a = textureGrad(tPhoto, vUv2.xy + o, gx, gy); else if (vMix >= .999) a = textureGrad(tPhoto, vUv2.zw + o, gx, gy); else { a = textureGrad(tPhoto, vUv2.xy + o, gx, gy); vec4 b = textureGrad(tPhoto, vUv2.zw + o, gx, gy); float wa = a.a * (1. - vMix) + 1e-4, wb = b.a * vMix + 1e-4; a = vec4((a.rgb * wa + b.rgb * wb) / (wa + wb), max(a.a * min(1., 2. - 2. * vMix), b.a * min(1., 2. * vMix))); }
      a.a *= 1.35 * (1. + .22 * max(0., log2(max(d.x, d.y)))); return a; }
    #endif
`;
  async init() {
    const T = new THREE.TextureLoader(), [bin, leaf, photo] = await Promise.all([unpack(treeUrl), T.loadAsync(leafUrl), T.loadAsync(photoUrl)]); for (const t of [leaf, photo]) { t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.premultiplyAlpha = false; t.anisotropy = 4; } this.leaf.value = leaf; this.photos.value = photo;
    const n = new DataView(bin).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, n))) as Head, o = 4 + n;
    NAMES.forEach((name, i) => {
      const [at, v, t, k, z, R] = h[name], p = new Int16Array(bin, o + at, v * 3), w = new Uint16Array(bin.slice(o + at + v * 6, o + at + v * 10)), q = o + at + v * 10, m = new Int8Array(bin, q, v * 3), s = new Uint8Array(bin, q + v * 3, v), d = new Uint8Array(bin, q + v * 4, v), pos = new Float32Array(v * 3), nor = new Float32Array(v * 3), uv = new Float32Array(v * 2), a = new Float32Array(v * 2);
      for (let j = 0; j < v; j++) { pos.set([p[j * 3] * k, p[j * 3 + 2] * k, -p[j * 3 + 1] * k], j * 3); nor.set([m[j * 3] / 127, m[j * 3 + 2] / 127, -m[j * 3 + 1] / 127], j * 3); uv.set([w[j * 2] / 65535, w[j * 2 + 1] / 65535], j * 2); a.set([s[j] / 255, d[j]], j * 2); }
      let e = q + v * 5; e += -(e - o) & 3; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aS', new THREE.BufferAttribute(a, 2)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin.slice(e, e + t * 2)), 1));
      this.frame.value[i].set(z, R); const cap = 900; for (const [q, L] of [[g, this.mesh], [i < ROCK ? lighter(g) : g.clone(), this.thin]] as const) { q.setAttribute('aK', new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2)); const c = new THREE.InstancedMesh(q, this.mat, cap); c.count = 0; c.frustumCulled = false; c.receiveShadow = true; c.castShadow = i >= ROCK; if (L === this.thin) this.mesh[i].userData.low = q; L.push(c); this.group.add(c); }
    });
    const quads = (b: THREE.InstancedInterleavedBuffer) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('aQ', new THREE.InterleavedBufferAttribute(b, 4, 4)); g.instanceCount = 0; return g; }, g = quads(this.buf);
    const pd = new THREE.MeshDepthMaterial({ alphaTest: .4, side: THREE.DoubleSide }); pd.defines = { SUN_ONLY: 1 }; pd.onBeforeCompile = s => { Object.assign(s.uniforms, { tPhoto: this.photos, tPatch: this.patch, uFrame: this.frame }); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${this.turn('vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])')}`).replace('#include <begin_vertex>', 'vec3 C, X, Y, Z; vec3 transformed = photo(C, X, Y, Z); transformed -= Z * uFrame[int(aQ.x + .5)].y * aP.w * position.y * .35;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${this.look}`).replace('#include <map_fragment>', 'diffuseColor.a = look().a;'); };
    this.photo = new THREE.Mesh(g, this.flat); this.photo.frustumCulled = false; this.photo.receiveShadow = this.photo.castShadow = true; this.photo.customDepthMaterial = pd; this.group.add(this.photo); this.shade = new THREE.Mesh(quads(this.sbuf), this.flat); this.shade.frustumCulled = false; this.shade.castShadow = true; this.shade.customDepthMaterial = pd; this.shade.visible = false; this.group.add(this.shade);
  }
  setMap(map: MapId, net: Net) {
    this.net = net; this.map = map; this.own.clear(); const N = CHN * CHN; this.wild = Array.from({ length: N }, () => []); this.data = this.wild.map(() => new Float32Array(0)); this.span = this.wild.map(() => [0, 0]); const r = rng(77), far: Spot[] = [];
    for (let z = -HALF + 5; z < HALF; z += 9.6) for (let x = -HALF + 5; x < HALF; x += 9.6) { const X = x + (r() - .5) * 8.5, Z = z + (r() - .5) * 8.5, d = wood(map, X, Z), v = r(); if (v < d * .74) this.wild[this.ck(X, Z)].push({ x: X, z: Z, kind: r() < .18 ? 2 : r() < .3 ? 1 : r() < .12 ? 3 : 0, s: .72 + r() * .55 }); }
    for (let z = -HALF + 8; z < HALF; z += 15) for (let x = -HALF + 8; x < HALF; x += 15) { // stones on the banks, on steep ground and here and there in the woods
      const X = x + (r() - .5) * 14, Z = z + (r() - .5) * 14, s = shore(map, X, Z), v = r(), sl = s > 6 ? Math.hypot(height(map, X + 4, Z) - height(map, X - 4, Z), height(map, X, Z + 4) - height(map, X, Z - 4)) / 8 : 0; if (s > -1 && s < 7 ? v < .30 : v < Math.min(.8, Math.max(0, sl - .32) * 2.2) + (wood(map, X, Z) > .6 ? .035 : 0)) this.wild[this.ck(X, Z)].push({ x: X, z: Z, kind: sl > .5 && r() < .5 ? 10 : r() < .5 ? 9 : 11, s: (.5 + r() * .8) * (sl > .5 ? 1.5 : 1) }); }
    for (let i = 0; i < 26000; i++) { const R = HALF + 20 + r() * r() * 3000, a = r() * 6.283, X = Math.cos(a) * R * 1.25, Z = Math.sin(a) * R * 1.25; if (Math.max(Math.abs(X), Math.abs(Z)) < HALF + 8 || (X < -HALF && Math.min(Math.abs(Z - 160), Math.abs(Z + 560)) < 40)) continue; if (r() < wood(map, X, Z) * .8) { const y = height(map, X, Z); far.push({ x: X, z: Z, y: y - .3, kind: y > 60 || r() < .4 ? 2 : 0, s: 1 + r() * .7 }); } }
    this.far = this.pack(far); this.touchAll(); this.last.set(1e9, 0, 0);
  }
  private ck(x: number, z: number) { const c = (v: number) => Math.min(CHN - 1, Math.max(0, Math.floor((v + HALF) / CHS))); return c(z) * CHN + c(x); }
  /** Trees that belong to a building or a road. */
  set(owner: string, spots: Spot[] | null) { const o = this.own.get(owner); if (!o && !spots?.length) return; for (const s of [...(o ?? []), ...(spots ?? [])]) this.dirty.add(this.ck(s.x, s.z)); if (spots?.length) this.own.set(owner, spots); else this.own.delete(owner); }
  touch(x: number, z: number, r: number) { for (const a of [-r, 0, r]) for (const b of [-r, 0, r]) this.dirty.add(this.ck(x + a, z + b)); }
  touchAll() { for (let i = 0; i < CHN * CHN; i++) this.dirty.add(i); }
  /** Trees far away throw shadows only on better settings. */
  style(shadows: boolean) { if (this.photo && this.photo.castShadow !== shadows) { this.photo.castShadow = this.photo.receiveShadow = shadows; this.flat.needsUpdate = true; } }
  /** Eight numbers per plant: place, size; species, turn, chance, stretch. */
  private pack(L: Spot[]): Float32Array {
    const land = this.net.land, D = new Float32Array(L.length * 8); L.forEach((s, i) => { const h = Math.abs(Math.sin(s.x * 12.9 + s.z * 78.2)) * 43.5 % 1, q = h * 13.7 % 1, wet = s.kind === 0 && shore(this.map, s.x, s.z) < 34, k = s.kind >= ROCK ? s.kind : s.kind === 0 ? wet && q < .55 ? 8 : q < .44 ? 4 : q > .93 ? 6 : 0 : s.kind === 1 ? q < .5 ? 5 : 1 : s.kind === 2 ? q < .22 ? 7 : 2 : 3; D.set([s.x, (s.y ?? (land.on ? land.y(s.x, s.z) : 0)) - (k >= ROCK ? .25 * s.s : .1), s.z, s.s, k, h * 6.283, h * 97.3 % 1, .92 + h * .2], i * 8); }); return D;
  }
  private rebuild() {
    const by = new Map<number, Spot[]>(); for (const l of this.own.values()) for (const s of l) { const k = this.ck(s.x, s.z); if (this.dirty.has(k)) { const a = by.get(k); if (a) a.push(s); else by.set(k, [s]); } }
    const free = (x: number, z: number) => { for (const [a, b] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) { const k = ras(x + a, z + b); if (k >= 0 && (this.net.road[k] || this.net.bld[k])) return false; } return true; };
    for (const k of this.dirty) { const D = this.data[k] = this.pack([...this.wild[k].filter(s => free(s.x, s.z)), ...(by.get(k) ?? [])]); let lo = D[1] ?? 0, hi = lo; for (let i = 1; i < D.length; i += 8) { if (D[i] < lo) lo = D[i]; if (D[i] > hi) hi = D[i]; } this.span[k] = [lo, hi]; } this.dirty.clear();
  }
  update(cam: THREE.PerspectiveCamera, now: number) {
    const dir = cam.getWorldDirection(new THREE.Vector3()), force = this.dirty.size > 0 && now - this.t > .35; if (!force && cam.position.distanceTo(this.last) < Math.max(3, cam.position.y * .05) && dir.distanceTo(this.lastD) < .05) return; if (!force && now - this.t < .05) return;
    this.t = now; this.last.copy(cam.position); this.lastD.copy(dir); if (this.dirty.size) this.rebuild();
    const F = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)), S = new THREE.Sphere(), M = new THREE.Matrix4(), B = this.buf.array as Float32Array, Q = this.sbuf.array as Float32Array, n = NAMES.map(() => 0), n2 = NAMES.map(() => 0), p = cam.position, max = 3600 * this.range, full = this.near * .5; let w = 0, sw = 0;
    const list: [number, number][] = []; for (let j = 0; j < CHN; j++) for (let i = 0; i < CHN; i++) { const k = j * CHN + i, [lo, hi] = this.span[k]; if (!this.data[k].length) continue; S.center.set(-HALF + (i + .5) * CHS, 6 + (lo + hi) / 2, -HALF + (j + .5) * CHS); S.radius = CHS * .76 + (hi - lo) / 2 + 8; const d = S.center.distanceTo(p) - S.radius; if (d > max || (!F.intersectsSphere(S) && Math.hypot(S.center.x - p.x, S.center.z - p.z) > CHS * 1.6)) continue; list.push([d, k]); } list.sort((a, b) => a[0] - b[0]);
    for (const [d0, k] of list) { const D = this.data[k]; if (d0 > this.near * 1.1) { const m = Math.min(D.length, B.length - w); B.set(m < D.length ? D.subarray(0, m) : D, w); w += m; continue; }
      for (let i = 0; i < D.length; i += 8) { const x = D[i], y = D[i + 1], z = D[i + 2], d = Math.hypot(x - p.x, z - p.z, y - p.y), kd = D[i + 4]; if (d < 30 && kd < ROCK && kd !== 3 && Math.hypot(x - p.x, z - p.z, y + 5.5 * D[i + 3] - p.y) - 4.2 * D[i + 3] < HIDE - 3) continue; const thin = d > full * (.85 + D[i + 6] * .3), N = thin ? n2 : n; if (d < this.near * (.88 + D[i + 6] * .22) && N[kd] < 900) { const s = D[i + 3], c = Math.cos(D[i + 5]) * s, v = Math.sin(D[i + 5]) * s, q = (thin ? this.thin : this.mesh)[kd]; M.set(c, 0, v, x, 0, s * D[i + 7], 0, y, -v, 0, c, z, 0, 0, 0, 1); q.setMatrixAt(N[kd], M); (q.geometry.attributes.aK as THREE.InstancedBufferAttribute).setXY(N[kd]++, kd, D[i + 6]); if (kd < ROCK && sw < Q.length) { for (let j = 0; j < 8; j++) Q[sw + j] = D[i + j]; sw += 8; } } else if (w < B.length) { for (let j = 0; j < 8; j++) B[w + j] = D[i + j]; w += 8; } } }
    if (this.range > .5) { const m = Math.min(this.far.length, B.length - w); B.set(m < this.far.length ? this.far.subarray(0, m) : this.far, w); w += m; }
    this.count = w / 8; (this.photo.geometry as THREE.InstancedBufferGeometry).instanceCount = this.count; this.photo.visible = w > 0; this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, w); this.buf.needsUpdate = true;
    (this.shade.geometry as THREE.InstancedBufferGeometry).instanceCount = sw / 8; if (sw) { this.sbuf.clearUpdateRanges(); this.sbuf.addUpdateRange(0, sw); this.sbuf.needsUpdate = true; }
    for (const [L, c] of [[this.mesh, n], [this.thin, n2]] as const) L.forEach((q, k) => { q.count = c[k]; q.visible = c[k] > 0; this.count += c[k]; if (!c[k]) return; for (const [a, m] of [[q.instanceMatrix, 16], [q.geometry.attributes.aK as THREE.InstancedBufferAttribute, 2]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, c[k] * m); a.needsUpdate = true; } });
  }
}
