// Shared PBR material: texture arrays, window interiors, signs, street-light map, snow, rain and night glow.
import * as THREE from 'three';
import colUrl from '../assets/col.webp';
import nrUrl from '../assets/nr.webp';
import winUrl from '../assets/win.webp';
import { LAYERS, signs, type Packed } from '../geo/geo';
import { HALF } from '../sim/map';

export const U = {
  tCol: { value: null as THREE.DataArrayTexture | null }, tNr: { value: null as THREE.DataArrayTexture | null }, tWin: { value: null as THREE.Texture | null }, tSign: { value: null as THREE.Texture | null }, tLamp: { value: null as THREE.DataTexture | null },
  uNight: { value: 0 }, uTime: { value: 0 }, uSnow: { value: 0 }, uWet: { value: 0 }, uFade: { value: 0 }, uAutumn: { value: 0 },
  uSunD: { value: new THREE.Vector3(0, 1, 0) }, uGlowC: { value: new THREE.Color(0, 0, 0) }, uHaze: { value: .00012 }, uCloudS: { value: 0 },
};
/** Shared by everything outdoors: value noise, drifting cloud shadows and haze that glows towards the sun. */
const AIR = /* glsl */`
uniform vec3 uSunD, uGlowC; uniform float uHaze, uCloudS;
float bcH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float bcN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(bcH(i), bcH(i + vec2(1, 0)), f.x), mix(bcH(i + vec2(0, 1)), bcH(i + 1.), f.x), f.y); }
float bcCloud(vec2 p) { return 1. - uCloudS * smoothstep(.46, .72, bcN(p / 520. + uTime * .009) * .64 + bcN(p / 190. - uTime * .007) * .36); }`;
const HAZE = /* glsl */`
#ifdef USE_FOG
  { vec3 vd = vWp - cameraPosition; float dl = length(vd), f = 1. - exp(-pow(dl * uHaze, 1.55)); vd /= dl; f *= 1. - .4 * clamp(vWp.y / 420., 0., 1.); float s = max(dot(vd, uSunD), 0.);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor + uGlowC * (pow(s, 5.) * .3 + pow(s, 26.) * .3), clamp(f, 0., 1.)); }
#endif`;
/** Adds cloud shadows and haze to a lit material that has `varying vec3 vWp` and `uTime`. */
export function air(s: { fragmentShader: string }) {
  const sun = 'getDirectionalLightInfo( directionalLight, directLight );', L = THREE.ShaderChunk.lights_fragment_begin; if (!L.includes(sun)) throw new Error('light chunk changed');
  s.fragmentShader = s.fragmentShader.replace('void main() {', AIR + '\nvoid main() {').replace('#include <lights_fragment_begin>', 'float bcC = bcCloud(vWp.xz);\n' + L.replace(sun, `${sun} directLight.color *= bcC;`)).replace('#include <fog_fragment>', HAZE);
}
export const LAMPN = 1024;
export const lampMap = new Uint8Array(LAMPN * LAMPN);

async function bitmap(url: string): Promise<{ d: Uint8ClampedArray; w: number; h: number }> {
  const img = new Image(); img.src = url; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(img, 0, 0);
  return { d: x.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height };
}
export async function loadTextures(aniso: number) {
  const arr = async (url: string, srgb: boolean) => {
    const b = await bitmap(url), n = LAYERS.length, t = new THREE.DataArrayTexture(new Uint8Array(b.d.buffer), b.w, b.h / n, n);
    t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
  };
  const [c, n] = await Promise.all([arr(colUrl, true), arr(nrUrl, false)]); U.tCol.value = c; U.tNr.value = n;
  const w = await new THREE.TextureLoader().loadAsync(winUrl); w.flipY = false; w.colorSpace = THREE.SRGBColorSpace; w.anisotropy = 4; U.tWin.value = w;
  const L = new THREE.DataTexture(lampMap, LAMPN, LAMPN, THREE.RedFormat); L.minFilter = L.magFilter = THREE.LinearFilter; L.needsUpdate = true; U.tLamp.value = L;
  signAtlas();
}

/** Every distinct sign text gets a strip of a 2048 px atlas. */
function signAtlas() {
  const S = 2048, H = 64, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d')!; x.fillStyle = '#222'; x.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; U.tSign.value = t;
  const slots = new Map<string, [number, number, number, number]>(); let cx = 0, cy = 0;
  signs.slot = (text, bg, fg) => {
    const k = text + bg + fg, o = slots.get(k); if (o) return o;
    const w = Math.min(1024, Math.round(H * (1 + text.length * .62))); if (cx + w > S) { cx = 0; cy += H; } if (cy + H > S) { cx = 0; cy = 0; slots.clear(); }
    const css = (v: string) => v.startsWith('#') ? v : '#20252b'; x.fillStyle = css(bg); x.fillRect(cx, cy, w, H); x.fillStyle = css(fg); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `700 ${H * .62}px Geist, "Arial Narrow", Arial, sans-serif`; x.fillText(text, cx + w / 2, cy + H * .54, w - 16);
    t.needsUpdate = true; const r: [number, number, number, number] = [cx / S + .0008, cy / S + .0008, (cx + w) / S - .0008, (cy + H) / S - .0008]; cx += w; slots.set(k, r); return r;
  };
}

const PARS_V = /* glsl */`
attribute vec4 aC; attribute vec4 aM; varying vec4 vC; varying vec2 vU; flat varying vec4 vM; varying vec3 vWp; uniform float uTime;`;
const PARS_F = /* glsl */`
precision highp sampler2DArray;
varying vec4 vC; varying vec2 vU; flat varying vec4 vM; varying vec3 vWp;
uniform sampler2DArray tCol, tNr; uniform sampler2D tWin, tSign, tLamp; uniform float uNight, uTime, uSnow, uWet, uFade;
float lampAt(vec3 p) { return texture2D(tLamp, p.xz / ${(HALF * 2).toFixed(1)} + .5).r * exp(-max(0., p.y) * .16); }`;
const COLOR = /* glsl */`
float L = floor(vM.x + .5); vec3 gGlow = vec3(0.); vec3 tint = vC.rgb; bool isWin = L > 99.5 && L < 101.5, isSign = L > 101.5; vec3 nrm = vec3(.5, .5, 1.);
#ifdef PAINT
  #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
    tint *= mix(vColor.rgb, vec3(1.), vC.a);
  #endif
#endif
if (isWin) { vec3 room = texture2D(tWin, vU).rgb; vec3 lit = texture2D(tWin, vU + vec2(0., .5)).rgb; vec3 wv = normalize(vWp - cameraPosition); diffuseColor.rgb = mix(room * .85, vec3(.20, .33, .42), .42 + .3 * clamp(-wv.y, 0., 1.)) * tint; gGlow = lit * mix(.05, 1.35, uNight); }
else if (isSign) { vec3 s = texture2D(tSign, vU).rgb; diffuseColor.rgb = s; gGlow = s * uNight * 1.1; }
else { vec3 uvL = vec3(vU.x, -vU.y, L); if (L > .5) { diffuseColor.rgb = texture(tCol, uvL).rgb * tint; if (L > 15.5 && L < 16.5) diffuseColor.rgb = mix(diffuseColor.rgb, textureLod(tCol, uvL, 9.).rgb * tint, .62) * vec3(.97, .77, 1.03); nrm = texture(tNr, uvL).rgb; } else diffuseColor.rgb = tint; gGlow = tint * vM.w / 255. * mix(.12, 3.4, uNight); }
#ifdef USE_BATCHING_COLOR
  diffuseColor.rgb *= vColor.rgb;
#endif
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.3, .55, .15))) * .5 + .32, uFade);`;
const NORMAL = /* glsl */`
if (L > .5 && L < 99.) {
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vU), s1 = dFdy(vU); vec3 N0 = normal, a = cross(q1, N0), b = cross(N0, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float d = max(dot(T, T), dot(B, B));
  if (d > 0.) { float k = inversesqrt(d); vec2 n = (nrm.xy * 2. - 1.) * 1.15; normal = normalize(T * k * n.x + B * k * n.y + N0); }
}
vec3 wN = inverseTransformDirection(normal, viewMatrix);
float snow = uSnow * smoothstep(.45, .8, wN.y); if (vWp.y < .7 && L > 13.5 && L < 15.5) snow *= L < 14.5 ? .2 : .5; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .77, .85), snow * .92); diffuseColor.rgb *= 1. - .28 * uWet * float(!isWin);
#ifndef PAINT
if (L > .5 && L < 99.) { // weathering: broad tone changes, streaks down the walls, dirt near the ground, patched asphalt
  float up = abs(wN.y), wl = 1. - smoothstep(.3, .7, up), n1 = bcN(vWp.xz * .13 + vWp.y * .11), n2 = bcN(vec2((vWp.x + vWp.z) * 1.7, vWp.y * .16)); diffuseColor.rgb *= .95 + .1 * n1; diffuseColor.rgb *= 1. - wl * (.035 * n2 + .10 * exp(-max(0., vWp.y) * 1.3));
  if (L > 13.5 && L < 14.5) { float p1 = bcN(vWp.xz * .045), p2 = bcN(vWp.xz * .55); vec2 cell = floor(vWp.xz / vec2(5.5, 3.6)); diffuseColor.rgb *= (.9 + .2 * p1) * (.96 + .08 * p2) * (bcH(cell) > .975 ? .9 : 1.); }
}
#endif`;
const ROUGH = /* glsl */`float roughnessFactor = vM.y / 255.; if (L > .5 && L < 99.) roughnessFactor = nrm.z; if (isWin) roughnessFactor = .06; roughnessFactor = mix(roughnessFactor, roughnessFactor * .35, uWet * clamp(wUp, 0., 1.)); if (uSnow > .01) roughnessFactor = mix(roughnessFactor, .9, uSnow * step(.6, wUp));`;
const METAL = /* glsl */`float metalnessFactor = vM.z / 255.; if (isWin) metalnessFactor = .34;`;
const GLOW = /* glsl */`totalEmissiveRadiance += gGlow + diffuseColor.rgb * vec3(1., .67, .36) * lampAt(vWp) * uNight * 2.;`;

export function patch(m: THREE.MeshStandardMaterial, o: { paint?: boolean; walk?: boolean } = {}): THREE.MeshStandardMaterial {
  if (o.paint) m.defines = { ...m.defines, PAINT: 1 };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + PARS_V).replace('#include <begin_vertex>', `#include <begin_vertex>
      vC = aC; vU = uv; vM = aM;
      ${o.walk ? `float ph = uTime * 7. + float(gl_InstanceID) * 1.7; transformed.z += sin(ph) * sign(position.x) * max(0., .82 - position.y) * .5 * step(position.y, .82); transformed.y += abs(cos(ph)) * .03;` : ''}
      vec4 wq = vec4(transformed, 1.);
      #ifdef USE_BATCHING
        wq = batchingMatrix * wq;
      #endif
      #ifdef USE_INSTANCING
        wq = instanceMatrix * wq;
      #endif
      vWp = (modelMatrix * wq).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + PARS_F).replace('#include <map_fragment>', COLOR).replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', 'float wUp = inverseTransformDirection(normalize(vNormal), viewMatrix).y;' + ROUGH).replace('#include <metalnessmap_fragment>', METAL)
      .replace('#include <normal_fragment_maps>', NORMAL).replace('#include <emissivemap_fragment>', GLOW); air(s);
  };
  m.customProgramCacheKey = () => 'bc' + (o.paint ? 'p' : '') + (o.walk ? 'w' : '');
  return m;
}
export const solid = patch(new THREE.MeshStandardMaterial({ envMapIntensity: 1 }));
export const painted = patch(new THREE.MeshStandardMaterial(), { paint: true });
export const walker = patch(new THREE.MeshStandardMaterial(), { paint: true, walk: true });

export function geometry(p: Packed): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(p.nor, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2));
  g.setAttribute('aC', new THREE.BufferAttribute(p.col, 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(p.aM, 4)); g.setIndex(new THREE.BufferAttribute(p.idx, 1));
  return g;
}

/** Growing pool of geometries drawn in one batch. */
export class Batch {
  mesh: THREE.BatchedMesh; private verts: number; private inds: number; private cap: number; private usedV = 0; private usedI = 0; private size = new Map<number, [number, number]>(); private holes = 0;
  constructor(cap: number, verts: number, inds: number, mat: THREE.Material = solid) { this.cap = cap; this.verts = verts; this.inds = inds; this.mesh = new THREE.BatchedMesh(cap, verts, inds, mat); this.mesh.sortObjects = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; }
  add(p: Packed): number {
    const v = p.pos.length / 3, i = p.idx.length;
    if (this.usedV + v > this.verts || this.usedI + i > this.inds) {
      if (this.holes > .25 * this.usedV) { this.mesh.optimize(); this.usedV = 0; this.usedI = 0; for (const [a, b] of this.size.values()) { this.usedV += a; this.usedI += b; } this.holes = 0; }
      if (this.usedV + v > this.verts || this.usedI + i > this.inds) { this.verts = Math.ceil(Math.max(this.verts * 1.6, this.usedV + v * 2)); this.inds = Math.ceil(Math.max(this.inds * 1.6, this.usedI + i * 2)); this.mesh.setGeometrySize(this.verts, this.inds); }
    }
    const id = this.mesh.addGeometry(geometry(p)); this.usedV += v; this.usedI += i; this.size.set(id, [v, i]); return id;
  }
  drop(id: number) { const s = this.size.get(id); if (!s) return; this.mesh.deleteGeometry(id); this.size.delete(id); this.holes += s[0]; }
  instance(geo: number, m: THREE.Matrix4): number { if (this.mesh.instanceCount >= this.cap) { this.cap = Math.ceil(this.cap * 1.6); this.mesh.setInstanceCount(this.cap); } const i = this.mesh.addInstance(geo); this.mesh.setMatrixAt(i, m); return i; }
}
