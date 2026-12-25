// Shared PBR material: texture arrays, window interiors, signs, street-light map, snow, rain and night glow.
import * as THREE from 'three';
import colUrl from '../assets/col.webp';
import hgtUrl from '../assets/hgt.webp';
import nrUrl from '../assets/nr.webp';
import winUrl from '../assets/win.webp';
import { LAYERS, signs, type Packed } from '../geo/geo';
import { HALF } from '../sim/map';

/** Smooth random numbers used to be worked out from four sines at every pixel; now they are read from this small tiling table with a single look-up. */
function noiseMap(): THREE.DataTexture {
  const N = 256, d = new Uint8Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; d[j * N + i] = Math.floor((v - Math.floor(v)) * 256); }
  const t = new THREE.DataTexture(d, N, N, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
/** GLSL body of a value-noise function on that table. */
export const NOISE = 'vec2 i = floor(p), f = p - i; return textureLod(tNoise, (i + f * f * (3. - 2. * f) + .5) / 256., 0.).r;';
export const U = {
  tCol: { value: null as THREE.DataArrayTexture | null }, tNr: { value: null as THREE.DataArrayTexture | null }, tHgt: { value: null as THREE.DataArrayTexture | null }, tWin: { value: null as THREE.Texture | null }, tSign: { value: null as THREE.Texture | null }, tNoise: { value: noiseMap() }, uGrass: { value: new THREE.Color(.1, .16, .04) }, tLamp: { value: null as THREE.DataTexture | null },
  uNight: { value: 0 }, uTime: { value: 0 }, uSnow: { value: 0 }, uWet: { value: 0 }, uFade: { value: 0 }, uAutumn: { value: 0 },
  uSunD: { value: new THREE.Vector3(0, 1, 0) }, uGlowC: { value: new THREE.Color(0, 0, 0) }, uHaze: { value: .00012 }, uCloudS: { value: 0 }, uDeep: { value: 0 }, uShaft: { value: 0 }, uLite: { value: 0 },
};
/** Soft shadows (PCSS): sharp where a thing touches the ground, wider the farther away it stands. `shadowRadius` holds the width per unit of depth. */
{
  const C = THREE.ShaderChunk as Record<string, string>, k = 'shadowmap_pars_fragment', old = /float depth = textureLod\( shadowMap, shadowCoord\.xy, 0\.0 \)\.r;\s*#ifdef USE_REVERSED_DEPTH_BUFFER\s*shadow = step\( depth, shadowCoord\.z \);\s*#else\s*shadow = step\( shadowCoord\.z, depth \);\s*#endif/, at = C[k].lastIndexOf('float getShadow( sampler2D shadowMap');
  if (!old.test(C[k]) || at < 0) throw new Error('shadow chunk changed');
  C[k] = C[k].slice(0, at) + /* glsl */`
float pcss(sampler2D m, vec2 size, float width, vec3 c) {
  int n = size.x < 3000. ? 8 : 12; float phi = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), px = 1. / size.x, reach = clamp(width * .035, px * 1.5, px * 40.), z = 0., hits = 0., lean = .022 / max(width, 1e-5);
  // what throws the shadow? Four looks close by find thin things, five farther off find tall ones
  for (int i = 0; i < 9; i++) { float a = float(i) * (i < 4 ? 1.5707963 : 2.3999632) + phi, r = i < 4 ? px * 1.25 : sqrt((float(i) - 3.6) / 5.) * reach, d = textureLod(m, c.xy + vec2(cos(a), sin(a)) * r, 0.).r; if (d < c.z - r * lean) { z += d; hits++; } }
  if (hits < .5) return 1.; float w = clamp((c.z - z / hits) * width, px * 1.1, px * 40.), lit = 0.; if (hits > 8.5 && w <= reach) return 0.; if (w < px * 2.2) n = 5;   // only the edges of a shadow need the long way
  for (int i = 0; i < n; i++) { float a = float(i) * 2.3999632 + phi, r = sqrt((float(i) + .5) / float(n)) * w; vec2 q = (c.xy + vec2(cos(a), sin(a)) * r) * size - .5, f = fract(q); q = (floor(q) + .5) * px; float s = c.z - r * lean; vec4 d = vec4(textureLod(m, q, 0.).r, textureLod(m, q + vec2(px, 0.), 0.).r, textureLod(m, q + vec2(0., px), 0.).r, textureLod(m, q + px, 0.).r); d = step(vec4(s), d); lit += mix(mix(d.x, d.y, f.x), mix(d.z, d.w, f.x), f.y); }
  return lit / float(n);
}
` + C[k].slice(at).replace(old, 'shadow = pcss( shadowMap, shadowMapSize, shadowRadius, shadowCoord.xyz );');
  // the two lighter settings let the graphics chip compare and smooth depths by itself: one look-up, or four
  const hw = /vec2 texelSize = vec2\( 1\.0 \) \/ shadowMapSize;[\s\S]*?\) \* 0\.2;/, q = 'float getShadow( sampler2DShadow shadowMap'; if (!hw.test(C[k]) || !C[k].includes(q)) throw new Error('shadow chunk changed');
  C[k] = C[k].replace(hw, 'shadow = pcf( shadowMap, shadowMapSize.x, shadowRadius, shadowCoord.xyz );').replace(q, /* glsl */`float pcf(sampler2DShadow m, float size, float width, vec3 c) {
  if (size < 1500.) return texture(m, c);
  float phi = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); vec2 a = vec2(cos(phi), sin(phi)) * clamp(width * .0026, .9 / size, 2.6 / size), b = vec2(-a.y, a.x) * .55;
  return .25 * (texture(m, vec3(c.xy + a, c.z)) + texture(m, vec3(c.xy - a, c.z)) + texture(m, vec3(c.xy + b, c.z)) + texture(m, vec3(c.xy - b, c.z)));
}
${q}`);
}
/** Shared by everything outdoors: value noise, drifting cloud shadows and haze that glows towards the sun. */
const AIR = /* glsl */`
uniform vec3 uSunD, uGlowC; uniform float uHaze, uCloudS, uShaft;
#ifndef BC_NOISE
#define BC_NOISE
uniform sampler2D tNoise;
#endif
float bcH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float bcN(vec2 p) { ${NOISE} }
float bcCloud(vec2 p) { return 1. - uCloudS * smoothstep(.46, .72, bcN(p / 520. + uTime * .009) * .64 + bcN(p / 190. - uTime * .007) * .36); }`;
const HAZE = /* glsl */`
#ifdef USE_FOG
  { vec3 vd = vWp - cameraPosition; float dl = length(vd), f = 1. - exp(-pow(dl * uHaze, 1.55)); vd /= dl; f *= 1. - .4 * clamp(vWp.y / 420., 0., 1.); float s = max(dot(vd, uSunD), 0.);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor + uGlowC * (pow(s, 5.) * .3 + pow(s, 26.) * .3) * (1. - .7 * uShaft), clamp(f, 0., 1.)); }
#endif`;
/** A leaner light model: the same sun, sky and gloss without the engine's energy bookkeeping. Matt things (ground, leaves) skip reflections altogether. */
const LIGHT = (matte: boolean) => { const args = 'const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight'; return /* glsl */`#include <lights_physical_pars_fragment>
void bcDirect(const in IncidentLight directLight, ${args}) {
  vec3 irr = saturate(dot(geometryNormal, directLight.direction)) * directLight.color; reflectedLight.directDiffuse += irr * (BRDF_Lambert(material.diffuseContribution) * .96${matte ? ' + .012' : ''}); ${matte ? '' : 'if (irr.r + irr.b > .002) reflectedLight.directSpecular += irr * BRDF_GGX(directLight.direction, geometryViewDir, geometryNormal, material);'} }
void bcDiffuse(const in vec3 irradiance, ${args}) { reflectedLight.indirectDiffuse += irradiance * (BRDF_Lambert(material.diffuseContribution) * .96${matte ? ' + .013' : ''}); }
void bcSpecular(const in vec3 radiance, const in vec3 clearcoatRadiance, ${args}) { ${matte ? '' : 'reflectedLight.indirectSpecular += radiance * (material.specularColorBlended * material.dfg.x + material.dfg.y);'} }
#undef RE_Direct
#undef RE_IndirectDiffuse
#undef RE_IndirectSpecular
#define RE_Direct bcDirect
#define RE_IndirectDiffuse bcDiffuse
${matte ? '' : '#define RE_IndirectSpecular bcSpecular'}`; };
/** Every pixel turns its shadow samples another way; the mean of each block of four hides the grain. The differences are taken outside of loops and branches, as Windows drivers demand. */
const SHADE = `{ float bcL = 1.; if (receiveShadow && dot(geometryNormal, directLight.direction) > 0.) bcL = $1; vec2 bcO = mod(floor(gl_FragCoord.xy), 2.) - .5; bcL -= dFdx(bcL) * bcO.x; bcL -= dFdy(bcL) * bcO.y; directLight.color *= clamp(bcL, 0., 1.); }`;
/** Adds cloud shadows and haze to a lit material that has `varying vec3 vWp` and `uTime`. */
export function air(s: { fragmentShader: string }, matte = false) {
  const sun = 'getDirectionalLightInfo( directionalLight, directLight );', sh = /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? (getShadow\( directionalShadowMap\[ i \][^;]*?\)) : 1\.0;/, L = THREE.ShaderChunk.lights_fragment_begin, maps = THREE.ShaderChunk.lights_fragment_maps, rad = 'vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', irr = 'irradiance += getIBLIrradiance( geometryNormal );'; if (!L.includes(sun) || !sh.test(L) || !maps.includes(rad) || !maps.includes(irr)) throw new Error('light chunk changed');
  // surfaces turned away from the sun do not look up its shadow
  s.fragmentShader = s.fragmentShader.replace('void main() {', AIR + '\nvoid main() {').replace('#include <lights_fragment_begin>', 'float bcC = bcCloud(vWp.xz);\n' + L.replace(sun, `${sun} directLight.color *= bcC;`).replace(sh, SHADE)).replace('#include <lights_fragment_maps>', maps.replace(irr, `vec3 bcI = ${irr.slice(14)} irradiance += bcI;`).replace(rad, `vec3 iblRadiance = bcI * RECIPROCAL_PI; if (material.roughness < .5) iblRadiance = ${rad.slice(19)}`)).replace('#include <fog_fragment>', HAZE).replace('#include <lights_physical_pars_fragment>', LIGHT(matte));
}
export const LAMPN = 1024;
export const lampMap = new Uint8Array(LAMPN * LAMPN);

async function bitmap(url: string): Promise<{ d: Uint8ClampedArray; w: number; h: number }> {
  const img = new Image(); img.src = url; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(img, 0, 0);
  return { d: x.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height };
}
/** How many samples a slanted surface may take. */
export function sharpness(n: number) { for (const t of [U.tCol.value, U.tNr.value, U.tWin.value, U.tSign.value]) if (t && t.anisotropy !== n) { t.anisotropy = n; t.needsUpdate = true; } }
export async function loadTextures(aniso: number) {
  const arr = async (url: string, srgb: boolean, one = false) => {
    const b = await bitmap(url), n = LAYERS.length, one8 = one ? new Uint8Array(b.w * b.h) : null; if (one8) for (let i = 0; i < one8.length; i++) one8[i] = b.d[i * 4]; const t = new THREE.DataArrayTexture(one8 ?? new Uint8Array(b.d.buffer), b.w, b.h / n, n);
    t.format = one ? THREE.RedFormat : THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
  };
  const [c, n, h] = await Promise.all([arr(colUrl, true), arr(nrUrl, false), arr(hgtUrl, false, true)]); U.tCol.value = c; U.tNr.value = n; U.tHgt.value = h;
  { const d = c.image.data as Uint8Array, w = c.image.width * c.image.height * 4, o = LAYERS.indexOf('grass') * w, s = [0, 0, 0]; let k = 0; for (let i = 0; i < w; i += 28) { for (let j = 0; j < 3; j++) s[j] += (d[o + i + j] / 255) ** 2.2; k++; } U.uGrass.value.setRGB(s[0] / k, s[1] / k, s[2] / k); }   // the mean colour of the lawn, for grass seen from afar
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
/** How deep a pattern really is, metres. */
const RELIEF: Record<string, number> = { brick_red: .022, brick_yellow: .022, brick_dark: .022, brick_white: .018, stone: .05, slate: .035, corrugated: .05, tile_red: .075, tile_brown: .075, tile_light: .075, wood_warm: .025, wood_grey: .025, pavers: .014, cobble: .035, gravel: .03, bark: .03, panel: .02, alu: .012, rock: .3 };
const PARS_F = /* glsl */`
precision highp sampler2DArray;
varying vec4 vC; varying vec2 vU; flat varying vec4 vM; varying vec3 vWp;
uniform sampler2DArray tCol, tNr, tHgt; uniform sampler2D tWin, tSign, tLamp; uniform float uNight, uTime, uSnow, uWet, uFade, uDeep, uLite; uniform vec3 uGrass;
const float DEPTH[${LAYERS.length}] = float[](${LAYERS.map(n => (RELIEF[n] ?? 0).toFixed(3)).join(',')});
float lampAt(vec3 p) { return texture2D(tLamp, p.xz / ${(HALF * 2).toFixed(1)} + .5).r * exp(-max(0., p.y) * .16); }`;
const COLOR = /* glsl */`
float L = floor(vM.x + .5); vec3 gGlow = vec3(0.); float seen = length(vWp - cameraPosition), fine = uLite > .5 ? 0. : 1. - smoothstep(190., 330., seen);   // small bumps and stains fade out where no pixel could show them
 vec3 tint = vC.rgb; bool isWin = L > 99.5 && L < 101.5, isSign = L > 101.5, isPool = L < .5 && vM.y > 16.5 && vM.y < 17.5 && vM.z < .5; vec3 nrm = vec3(.5, .5, 1.);
#ifdef PAINT
  #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
    tint *= mix(vColor.rgb, vec3(1.), vC.a);
  #endif
#endif
if (isWin) { vec3 room = texture2D(tWin, vU).rgb; vec3 lit = uNight > .01 ? texture2D(tWin, vU + vec2(0., .5)).rgb : room; vec3 wv = normalize(vWp - cameraPosition); diffuseColor.rgb = mix(room * .85, vec3(.20, .33, .42), .42 + .3 * clamp(-wv.y, 0., 1.)) * tint; gGlow = lit * mix(.05, 1.35, uNight); }
else if (isSign) { vec3 s = texture2D(tSign, vU).rgb; diffuseColor.rgb = s; gGlow = s * uNight * 1.1; }
else { vec3 uvL = vec3(vU.x, -vU.y, L); float cut = 1.; if (L > .5) { vec2 g0 = dFdx(vU), g1 = dFdy(vU); vec2 uw = vU;
  float deep = DEPTH[int(L)] * (1. - smoothstep(.55 * uDeep, uDeep + .01, seen));
  if (deep > .002) { // parallax: walk the line of sight down into the pattern
    vec3 e0 = dFdx(vWp), e1 = dFdy(vWp), N = normalize(cross(e0, e1)); float det = g0.x * g1.y - g1.x * g0.y; if (abs(det) > 1e-12) {
      vec3 T = (e0 * g1.y - e1 * g0.y) / det, B = (e1 * g0.x - e0 * g1.x) / det, V = (vWp - cameraPosition) / seen; float dn = dot(V, N); if (dn > 0.) { N = -N; dn = -dn; } vec2 go = vec2(dot(V, T) / dot(T, T), dot(V, B) / dot(B, B)) * deep / max(.22, -dn); float lod = max(0., .5 * log2(max(dot(g0, g0), dot(g1, g1)) * 262144.)), h0 = 0., q0 = 1., st = 1. / mix(14., 8., -dn), k = 0., t0 = 0.;
      for (int i = 0; i < 15; i++) { float q = 1. - textureLod(tHgt, vec3(vU.x + go.x * k, -(vU.y + go.y * k), L), lod).r; if (q <= k || k >= 1.) { float a = h0 - t0, b = k - q; k = mix(t0, k, clamp(a / max(a + b, 1e-4), 0., 1.)); break; } h0 = q; t0 = k; k = min(1., k + st); }
      uw = vU + go * k; cut = 1. - .45 * k * smoothstep(0., .02, deep); } }
  uvL = vec3(uw.x, -uw.y, L); vec2 h0x = vec2(g0.x, -g0.y), h0y = vec2(g1.x, -g1.y); diffuseColor.rgb = textureGrad(tCol, uvL, h0x, h0y).rgb * tint * cut; if (L > 15.5 && L < 16.5) diffuseColor.rgb = mix(diffuseColor.rgb, uGrass * tint, .62) * vec3(.97, .77, 1.03); nrm = fine > 0. ? textureGrad(tNr, uvL, h0x, h0y).rgb : vec3(.5, .5, textureLod(tNr, uvL, 9.).b); } else diffuseColor.rgb = tint; if (isPool) { float w1 = bcN(vWp.xz * 1.1 + uTime * .22), w2 = bcN(vWp.zx * 1.9 - uTime * .17 + 9.); diffuseColor.rgb = tint * (.62 + .5 * smoothstep(.2, 1., 1. - abs(w1 - w2) * 3.) * fine + .22 * bcN(vWp.xz * .17)); } gGlow = tint * vM.w / 255. * mix(.12, 3.4, uNight); }
#ifdef USE_BATCHING_COLOR
  diffuseColor.rgb *= vColor.rgb;
#endif
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.3, .55, .15))) * .5 + .32, uFade);`;
const NORMAL = /* glsl */`
if (L > .5 && L < 99. && fine > 0.) {
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vU), s1 = dFdy(vU); vec3 N0 = normal, a = cross(q1, N0), b = cross(N0, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float d = max(dot(T, T), dot(B, B));
  if (d > 0.) { float k = inversesqrt(d); vec2 n = (nrm.xy * 2. - 1.) * 1.15 * fine; normal = normalize(T * k * n.x + B * k * n.y + N0); }
}
if (isPool && fine > 0.) { vec2 q = vWp.xz * 1.6 + uTime * vec2(.3, .22); float h = bcN(q); normal = normalize(normal + (viewMatrix * vec4(bcN(q + vec2(.35, 0.)) - h, 0., bcN(q + vec2(0., .35)) - h, 0.)).xyz * .22 * fine); }   // ripples on ponds, pools and fountains
vec3 wN = inverseTransformDirection(normal, viewMatrix);
float snow = uSnow * smoothstep(.45, .8, wN.y); if (vWp.y < .7 && L > 13.5 && L < 15.5) snow *= L < 14.5 ? .2 : .5; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .77, .85), snow * .92); diffuseColor.rgb *= 1. - .28 * uWet * float(!isWin);
#ifndef PAINT
if (L > .5 && L < 99. && uLite < .5 && seen < 900.) { // weathering: broad tone changes, streaks down the walls, dirt near the ground, patched asphalt
  float up = abs(wN.y), wl = 1. - smoothstep(.3, .7, up), n1 = bcN(vWp.xz * .13 + vWp.y * .11), n2 = bcN(vec2((vWp.x + vWp.z) * 1.7, vWp.y * .16)); diffuseColor.rgb *= .95 + .1 * n1; diffuseColor.rgb *= 1. - wl * (.035 * n2 + .10 * exp(-max(0., vWp.y) * 1.3));
  if (fine > 0. && (up > .3 && L > 5.5 && L < 13.5 || L > 24.5)) { float ms = smoothstep(.62, .85, bcN(vWp.xz * .31 + 5.) * .6 + bcN(vWp.xz * 1.7) * .4) * smoothstep(-.1, .7, -wN.x * .3 - wN.z + .35); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.12, .145, .05), ms * .28 * fine); } // moss on the shaded side of roofs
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
