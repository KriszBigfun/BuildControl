// The people made in Blender (blender/modern/humans.py, faces.py): shapes with bones, their pictures, and the material that moves and colours them.
import * as THREE from 'three';
import { unpack } from '../geo/kit';
import { HALF } from '../sim/map';
import { air, U } from './material';
import { BONES, skeleton, type Skeleton } from './rig';

interface Lod { pos: Float32Array; nor: Int8Array; uv: Uint16Array; /** far shapes: colour of every point and whose it is, instead of a picture */ col?: Uint8Array; bi: Uint8Array; bw: Uint8Array; idx: Uint16Array; n: number }
export interface Piece { tile: number; lod: Lod[] }
/** One row for every person on screen: bones, place, colours. */
export const ROW = 64, ROWS = 768, PLACE = BONES * 3, TINTS = PLACE + 2;
export const who = new THREE.DataTexture(new Float32Array(ROW * ROWS * 4), ROW, ROWS, THREE.RGBAFormat, THREE.FloatType); who.needsUpdate = true;
const pieces = new Map<string, Piece>(), rigs = new Map<string, Skeleton>(), F = { tWho: { value: who }, tFig: { value: null as THREE.DataArrayTexture | null }, tFigN: { value: null as THREE.DataArrayTexture | null }, tFigT: { value: null as THREE.DataArrayTexture | null } };
/** The renderer that draws the people. */
export const link: { gl: THREE.WebGLRenderer | null } = { gl: null };
/** Sends some rows of the table to the graphics card. three.js can only refresh parts of a single row, so this goes straight to WebGL. */
export function upload(from: number, n: number) {
  const gl = link.gl, t = gl && (gl.properties.get(who) as { __webglTexture?: WebGLTexture }).__webglTexture; if (!gl || !t) { who.needsUpdate = true; return; } const c = gl.getContext() as WebGL2RenderingContext, s = gl.state as THREE.WebGLState & { pixelStorei(k: number, v: number | boolean): void };
  s.activeTexture(c.TEXTURE0); s.bindTexture(c.TEXTURE_2D, t); for (const [k, v] of [[c.UNPACK_FLIP_Y_WEBGL, false], [c.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false], [c.UNPACK_ALIGNMENT, 4], [c.UNPACK_ROW_LENGTH, 0], [c.UNPACK_SKIP_PIXELS, 0], [c.UNPACK_SKIP_ROWS, 0]] as [number, number | boolean][]) s.pixelStorei(k, v); c.texSubImage2D(c.TEXTURE_2D, 0, 0, from, ROW, n, c.RGBA, c.FLOAT, who.image.data as Float32Array, from * ROW * 4);
}
export const figureReady = () => pieces.size > 0 && !!F.tFig.value;
export const piece = (n: string) => pieces.get(n), rig = (n: string) => rigs.get(n) ?? rigs.values().next().value!;

export function parseFigures(b: ArrayBuffer) {
  const n = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) as { cols: number; rows: number; tile: number; pieces: Record<string, { t: number; l: [number, number, number, number?][] }>; bones: Record<string, number[][]> }, B = new Uint8Array(b), o = 4 + n; pieces.clear(); rigs.clear();
  for (const [name, p] of Object.entries(h.pieces)) pieces.set(name, { tile: p.t, lod: p.l.map(([at, v, t, plain]) => {
    let q = o + at; const wide = (c: number, m: number, put: (i: number, k: number, v: number) => void) => { const T = c * m; for (let k = 0; k < c; k++) { let s = 0; for (let i = 0; i < m; i++) { const j = q + k * m + i; s = s + (B[j] | B[j + T] << 8) & 65535; put(i, k, s); } } q += T * 2; }, slim = (c: number, put: (i: number, k: number, v: number) => void) => { for (let k = 0; k < c; k++) for (let i = 0; i < v; i++) put(i, k, B[q++]); };
    const L: Lod = { pos: new Float32Array(v * 3), nor: new Int8Array(v * 4), uv: new Uint16Array(v * 2), bi: new Uint8Array(v * 4), bw: new Uint8Array(v * 4), idx: new Uint16Array(t), n: v };
    wide(3, v, (i, k, s) => { L.pos[i * 3 + k] = (s > 32767 ? s - 65536 : s) / 16000; }); if (!plain) wide(2, v, (i, k, s) => { L.uv[i * 2 + k] = s; }); slim(3, (i, k, s) => { L.nor[i * 4 + k] = s > 127 ? s - 256 : s; }); slim(4, (i, k, s) => { L.bi[i * 4 + k] = s; }); slim(4, (i, k, s) => { L.bw[i * 4 + k] = s; }); wide(1, t, (i, _, s) => { L.idx[i] = s; }); if (plain) { L.col = new Uint8Array(v * 4); slim(4, (i, k, s) => { L.col![i * 4 + k] = s; }); } return L;
  }) });
  for (const [k, [S, E, W]] of Object.entries(h.bones)) rigs.set(k, skeleton(S, E, W)); return h;
}
/** Loads the people; `size` is the side of a picture, 512 or 256 pixels. */
export async function loadFigures(base: string, size: number, aniso: number) {
  const pic = async (n: string) => { const img = new Image(); img.src = `${base}${n}.webp`; await img.decode(); return img; };
  const [bin, a, b, c] = await Promise.all([unpack(`${base}emberek.bin`), pic('emberek-szin'), pic('emberek-forma'), pic('emberek-festek')]), h = parseFigures(bin), N = h.cols * h.rows;
  const cut = (img: HTMLImageElement, s: number, srgb: boolean) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = s; const x = cv.getContext('2d', { willReadFrequently: true })!, w = img.width / h.cols, d = new Uint8Array(s * s * 4 * N); x.imageSmoothingQuality = 'high';
    for (let i = 0; i < N; i++) { x.drawImage(img, i % h.cols * w, Math.floor(i / h.cols) * w, w, w, 0, 0, s, s); d.set(x.getImageData(0, 0, s, s).data, i * s * s * 4); }
    const t = new THREE.DataArrayTexture(d, s, s, N); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.onUpdate = () => { t.image.data = null as unknown as Uint8Array; t.onUpdate = null as unknown as () => void; }; return t;   // the copy on the graphics chip is enough
  };
  for (const t of [F.tFig, F.tFigN, F.tFigT]) t.value?.dispose(); F.tFig.value = cut(a, size, true); F.tFigN.value = cut(b, size, false); F.tFigT.value = cut(c, size >> 1, false);
}

/** Geometry of one or more pieces joined: 255 as the picture stands for the face of that person. */
export function shape(L: [Lod, number][], row: THREE.InstancedBufferAttribute): THREE.InstancedBufferGeometry {
  const n = L.reduce((s, [l]) => s + l.n, 0), t = L.reduce((s, [l]) => s + l.idx.length, 0), g = new THREE.InstancedBufferGeometry(), pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), uv = new Uint16Array(n * 2), bi = new Uint8Array(n * 4), bw = new Uint8Array(n * 4), pic = new Uint8Array(n), idx = new Uint16Array(t), col = L.some(([l]) => l.col) ? new Uint8Array(n * 4).fill(255) : null; let v = 0, k = 0;
  for (const [l, q] of L) { pos.set(l.pos, v * 3); nor.set(l.nor, v * 4); uv.set(l.uv, v * 2); bi.set(l.bi, v * 4); bw.set(l.bw, v * 4); pic.fill(q, v, v + l.n); if (l.col) col!.set(l.col, v * 4); for (const i of l.idx) idx[k++] = i + v; v += l.n; }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aUv', new THREE.BufferAttribute(uv, 2, true)); g.setAttribute('aB', new THREE.BufferAttribute(bi, 4)); g.setAttribute('aW', new THREE.BufferAttribute(bw, 4, true)); g.setAttribute('aT', new THREE.BufferAttribute(pic, 1)); if (col) g.setAttribute('aC', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('aWho', row); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.instanceCount = 0; return g;
}
/** Pictures of the haircuts: between which numbers they are. */
const HAIRS = [32, 47];
export const SKIN = /* glsl */`
attribute vec4 aB, aW; attribute float aT, aWho; uniform highp sampler2D tWho;
vec4 bT(int x) { return texelFetch(tWho, ivec2(x, int(aWho + .5)), 0); }
void bcSkin(inout vec3 p, inout vec3 n) {
  vec4 a = vec4(0.), b = vec4(0.), c = vec4(0.); for (int i = 0; i < 4; i++) { float w = aW[i]; if (w <= 0.) break; int k = int(aB[i] + .5) * 3; a += bT(k) * w; b += bT(k + 1) * w; c += bT(k + 2) * w; }
  vec4 q = vec4(p, 1.); p = vec3(dot(a, q), dot(b, q), dot(c, q)); n = normalize(vec3(dot(a.xyz, n), dot(b.xyz, n), dot(c.xyz, n)));
  vec4 o = bT(${PLACE}); vec2 d = bT(${PLACE + 1}).xy; p *= o.w; p = o.xyz + vec3(d.y * p.x + d.x * p.z, p.y, -d.x * p.x + d.y * p.z); n = vec3(d.y * n.x + d.x * n.z, n.y, -d.x * n.x + d.y * n.z);
}`;
export const person = new THREE.MeshStandardMaterial({ envMapIntensity: 1 });
person.onBeforeCompile = s => {
  Object.assign(s.uniforms, U, F);
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec2 aUv; attribute vec4 aC; varying vec3 vWp, vC; flat varying float vFar; varying vec2 vU; flat varying float vT; flat varying vec3 c0, c1, c2, c3, c4;${SKIN}
vec3 bcHex(float h) { return pow(vec3(mod(h, 256.), mod(floor(h / 256.), 256.), floor(h / 65536.)) / 255., vec3(2.2)); }`)
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 bP = position; bcSkin(bP, objectNormal);')
    .replace('#include <begin_vertex>', `vec3 transformed = bP; vWp = (modelMatrix * vec4(bP, 1.)).xyz; vU = aUv; vT = aT > 254. ? bT(${PLACE + 1}).z : aT;
      if (aT > ${HAIRS[0]}.5 && aT < ${HAIRS[1]}.5) { vec3 e = cameraPosition - transformed; transformed += e * min(.05, .0055 / max(length(e), .05)); }   // cropped hair stays in front of the skin under it
      { vec4 k = bT(${TINTS}); c0 = bcHex(k.x); c1 = bcHex(k.y); c2 = bcHex(k.z); c3 = bcHex(k.w); c4 = bcHex(bT(${TINTS + 1}).x); }
      { int k = int(aC.w * 255. + .5); vFar = k < 6 ? 1. : 0.; vC = k < 6 ? pow(aC.rgb, vec3(2.2)) / .2140 * (k == 0 ? vec3(.2140) : k == 1 ? c1 : k == 2 ? c2 : k == 3 ? c3 : k == 4 ? c4 : c0) : vec3(0.); }   // seen from afar: one colour for every point`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler2DArray; uniform sampler2DArray tFig, tFigN, tFigT; uniform sampler2D tLamp; uniform float uNight, uTime, uSnow, uWet, uLite, uFoc; varying vec3 vWp, vC; flat varying float vFar; varying vec2 vU; flat varying float vT; flat varying vec3 c0, c1, c2, c3, c4;`)
    .replace('#include <map_fragment>', /* glsl */`
vec3 uL = vec3(vU, vT), tw = vec3(0.), nr = vec3(.5, .5, .78), pc = vC; if (vFar < .5) { tw = smoothstep(.33, .67, texture(tFigT, uL, log2(uFoc)).rgb); nr = texture(tFigN, uL, log2(uFoc)).xyz; pc = texture(tFig, uL, log2(uFoc)).rgb; } vec3 no = 1. - tw; float flesh = tw.r * no.g * no.b, fur = tw.r * no.g * tw.b;
diffuseColor.rgb = pc * (vec3(no.r * no.g * no.b) + (c1 * flesh + c2 * fur + c3 * no.r * no.g * tw.b + c4 * tw.g * tw.b + c0 * tw.g * no.b) / .2140);

#ifdef ROOM
diffuseColor.rgb = min(diffuseColor.rgb, vec3(.92)) * .82;
#else
diffuseColor.rgb = min(diffuseColor.rgb, vec3(.92)) * (1. - .22 * uWet);
#endif
`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(nr.z - .12 * uWet, .06, 1.);')
    .replace('#include <normal_fragment_maps>', /* glsl */`
if (vFar < .5) { vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vU), s1 = dFdy(vU); vec3 a = cross(q1, normal), b = cross(normal, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float t = dot(T, T), u = dot(B, B);
  if (t > 0. && u > 0.) { vec2 n = nr.xy * 2. - 1.; normal = normalize(T * inversesqrt(t) * n.x - B * inversesqrt(u) * n.y + normal * sqrt(max(.05, 1. - dot(n, n)))); } }`)
    .replace('#include <emissivemap_fragment>', /* glsl */`
#ifndef ROOM
{ float rim = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.); totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .42, .26) * flesh * rim * .16 * (1. - uNight);   // light that has wandered through the skin
  if (uNight > .01) { vec2 q = vWp.xz / LAMPS + .5; float l = texture2D(tLamp, q).r; if (l > .004) { vec3 to = normalize(vec3((texture2D(tLamp, q + vec2(1.5 / LAMPS, 0.)).r - l) * 9., .75, (texture2D(tLamp, q + vec2(0., 1.5 / LAMPS)).r - l) * 9.)), k = diffuseColor.rgb * vec3(1., .67, .36) * l * exp(-max(0., vWp.y) * .16) * uNight * 2.3 * (.24 + .76 * clamp(dot(normal, (viewMatrix * vec4(to, 0.)).xyz) * .75 + .25, 0., 1.));   // the lamp stands where the pool of light grows
    totalEmissiveRadiance += k / (1. + 1.1 * max(k.r, k.g)); } } }
#endif`.replaceAll('LAMPS', (HALF * 2).toFixed(1)));
  air(s);
};
export const personShade = new THREE.MeshDepthMaterial(); personShade.onBeforeCompile = s => { Object.assign(s.uniforms, { tWho: F.tWho }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + SKIN).replace('#include <begin_vertex>', 'vec3 transformed = position, bN = vec3(0., 1., 0.); bcSkin(transformed, bN);'); };
