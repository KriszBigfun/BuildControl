// Shared PBR material: texture arrays, window interiors, signs, street-light map, snow, rain and night glow.
import * as THREE from 'three';
import colUrl from '../assets/col.webp';
import hgtUrl from '../assets/hgt.webp';
import nrUrl from '../assets/nr.webp';
import { LAYERS, signs, tileSize, type Packed } from '../geo/geo';
import { HALF } from '../sim/map';

/** Smooth random numbers used to be worked out from four sines at every pixel; now they are read from this small tiling table with a single look-up. */
function noiseMap(): THREE.DataTexture {
  const N = 256, d = new Uint8Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; d[j * N + i] = Math.floor((v - Math.floor(v)) * 256); }
  const t = new THREE.DataTexture(d, N, N, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
/** GLSL body of a value-noise function on that table. */
export const NOISE = 'vec2 i = floor(p), f = p - i; return textureLod(tNoise, (i + f * f * (3. - 2. * f) + .5) / 256., 0.).r;';
export const U = {
  tCol: { value: null as THREE.DataArrayTexture | null }, tNr: { value: null as THREE.DataArrayTexture | null }, tHgt: { value: null as THREE.DataArrayTexture | null }, tSign: { value: null as THREE.Texture | null }, tNoise: { value: noiseMap() }, uGrass: { value: new THREE.Color(.1, .16, .04) }, tLamp: { value: null as THREE.DataTexture | null }, /** light of headlights seen from above, and where that picture lies: middle, 1 / size, strength */ tBeam: { value: null as THREE.Texture | null }, uBeam: { value: new THREE.Vector4() },
  /** The room the player is in (roomlight.ts): light from all sides, which lamp is seen from where, the lamps, and the people who stand in their light. */ tRoom: { value: null as THREE.Data3DTexture | null }, tVis: { value: null as THREE.Data3DTexture | null }, uRoomA: { value: new THREE.Vector3() }, uRoomB: { value: new THREE.Vector3(1, 1, 1) }, uRoomN: { value: new THREE.Vector3(2, 2, 2) }, uRoomE: { value: .3 }, uBox: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] }, uLampP: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uLampC: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uDollA: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, -9, 0, 0)) }, uDollB: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, -9, 0, 0)) },
  uNight: { value: 0 }, uTime: { value: 0 }, uSnow: { value: 0 }, uWet: { value: 0 }, uFade: { value: 0 }, uAutumn: { value: 0 },
  /** Whom the camera follows, and 1 while it does: crowns in between open up. */ uWatch: { value: new THREE.Vector4() },
  uSunD: { value: new THREE.Vector3(0, 1, 0) }, uGlowC: { value: new THREE.Color(0, 0, 0) }, uHaze: { value: .00012 }, uCloudS: { value: 0 }, uDeep: { value: 0 }, /** How much finer textures are looked up than the drawn picture would need: it is put together into a larger one (see post.ts). */ uFoc: { value: 1 }, /** Close-up detail (micro.py): colour, shape, and whether they are there. */ tFineC: { value: null as THREE.DataArrayTexture | null }, tFineN: { value: null as THREE.DataArrayTexture | null }, uFine: { value: 0 }, /** Seated people for the windows of vehicles. */ tSeat: { value: null as THREE.Texture | null }, uSeat: { value: 0 }, uShaft: { value: 0 }, uLite: { value: 0 }, /** Number of the picture, for noise that changes with each one. */ uTick: { value: 0 }, uOpen: { value: new THREE.Vector3(.7, .8, 1) },
};
/** Soft shadows (PCSS): sharp where a thing touches the ground, wider the farther away it stands. `shadowRadius` holds the width per unit of depth. */
{
  const C = THREE.ShaderChunk as Record<string, string>, k = 'shadowmap_pars_fragment', old = /float depth = textureLod\( shadowMap, shadowCoord\.xy, 0\.0 \)\.r;\s*#ifdef USE_REVERSED_DEPTH_BUFFER\s*shadow = step\( depth, shadowCoord\.z \);\s*#else\s*shadow = step\( shadowCoord\.z, depth \);\s*#endif/, at = C[k].lastIndexOf('float getShadow( sampler2D shadowMap');
  if (!old.test(C[k]) || at < 0) throw new Error('shadow chunk changed');
  C[k] = C[k].slice(0, at) + /* glsl */`
#ifndef BC_FRAME
#define BC_FRAME
uniform float uTick;
#endif
float bcTurn() { return 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * uTick, vec2(.06711056, .00583715)))); }
float pcss(sampler2D m, vec2 size, float width, vec3 c) {
  float phi = bcTurn(), px = 1. / size.x, reach = clamp(width * .035, px * 2.2, px * 40.), z = 0., hits = 0., lean = .022 / max(width, 1e-5);
  // what throws the shadow? Two looks close by find thin things, four farther off find tall ones. Few of them do: every picture looks elsewhere, and pictures are joined over time
  for (int i = 0; i < 6; i++) { float a = float(i) * (i < 2 ? 3.1415927 : 2.3999632) + phi, r = i < 2 ? px * 1.7 : sqrt((float(i) - 1.6) / 4.) * reach, d = textureLod(m, c.xy + vec2(cos(a), sin(a)) * r, 0.).r; if (d < c.z - r * lean) { z += d; hits++; } }
  if (hits < .5) return 1.; float w = clamp((c.z - z / hits) * width, px * 1.7, px * 40.), lit = 0.; if (hits > 5.5 && w <= reach) return 0.;
  #ifdef ROOM
  const int LOOKS = 16;   // the edge of a patch of sun on a smooth floor shows every grain
  #else
  const int LOOKS = 6;
  #endif
  for (int i = 0; i < LOOKS; i++) { float a = float(i) * 2.3999632 + phi * 1.7, r = sqrt((float(i) + .5) / float(LOOKS)) * w; lit += step(c.z - r * lean, textureLod(m, c.xy + vec2(cos(a), sin(a)) * r, 0.).r); }
  return lit / float(LOOKS);
}
` + C[k].slice(at).replace(old, 'shadow = pcss( shadowMap, shadowMapSize, shadowRadius, shadowCoord.xyz );');
  // the two lighter settings let the graphics chip compare and smooth depths by itself: one look-up, or four
  const hw = /vec2 texelSize = vec2\( 1\.0 \) \/ shadowMapSize;[\s\S]*?\) \* 0\.2;/, q = 'float getShadow( sampler2DShadow shadowMap'; if (!hw.test(C[k]) || !C[k].includes(q)) throw new Error('shadow chunk changed');
  C[k] = C[k].replace(hw, 'shadow = pcf( shadowMap, shadowMapSize.x, shadowRadius, shadowCoord.xyz );').replace(q, /* glsl */`#ifndef BC_FRAME
#define BC_FRAME
uniform float uTick;
#endif
float pcf(sampler2DShadow m, float size, float width, vec3 c) {
  float phi = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * uTick, vec2(.06711056, .00583715)))); if (size < 1500.) return .5 * (texture(m, vec3(c.xy + vec2(cos(phi), sin(phi)) * .7 / size, c.z)) + texture(m, vec3(c.xy - vec2(cos(phi), sin(phi)) * .7 / size, c.z))); vec2 a = vec2(cos(phi), sin(phi)) * clamp(width * .0026, .9 / size, 2.6 / size), b = vec2(-a.y, a.x) * .55;
  return .25 * (texture(m, vec3(c.xy + a, c.z)) + texture(m, vec3(c.xy - a, c.z)) + texture(m, vec3(c.xy + b, c.z)) + texture(m, vec3(c.xy - b, c.z)));
}
${q}`);
}
/** Shared by everything outdoors: value noise, drifting cloud shadows and haze that glows towards the sun. */
const AIR = /* glsl */`
uniform vec3 uSunD, uGlowC; uniform float uHaze, uCloudS, uShaft; uniform sampler2D tBeam; uniform vec4 uBeam;
/** Light of passing cars: brightest low down and on what faces them. */
vec3 bcBeam(vec3 p, vec3 n) { vec2 q = (p.xz - uBeam.xy) * uBeam.z + .5, e = min(q, 1. - q); if (uBeam.w <= 0. || min(e.x, e.y) <= 0.) return vec3(0.); vec4 b = texture2D(tBeam, q); if (b.a < .003) return vec3(0.); vec3 r = b.xyz / b.a; float I = b.a * uBeam.w * smoothstep(0., .06, min(e.x, e.y)) * smoothstep(1.9, .5, p.y - r.z) * (max(n.y, 0.) * .85 + 1.7 * max(0., -dot(n.xz, r.xy))); return vec3(1., .93, .80) * I / (1. + .35 * I); }
#ifndef BC_NOISE
#define BC_NOISE
uniform sampler2D tNoise;
#endif
float bcH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float bcN(vec2 p) { ${NOISE} }
float bcCloud(vec2 p) { return 1. - uCloudS * smoothstep(.46, .72, bcN(p / 520. + uTime * .009) * .64 + bcN(p / 190. - uTime * .007) * .36); }`;
/** Indoors: light from the room's own volume, four lamps with soft shadows, and people who take light away from what is behind them. */
const ROOM = /* glsl */`
#ifdef ROOM
uniform highp sampler3D tRoom, tVis; uniform vec3 uRoomA, uRoomB, uRoomN, uBox[3]; uniform float uRoomE; uniform vec4 uLampP[4], uLampC[4], uDollA[4], uDollB[4];
void bcRoom(vec3 p, vec3 n, out vec3 E, out vec3 way, out vec4 vis) {
  vec3 h = .5 / uRoomN, q = clamp((p + n * .15 - uRoomA) * uRoomB, h, 1. - h); vis = texture(tVis, q); q.y /= 3.; vec4 r = texture(tRoom, q), g = texture(tRoom, q + vec3(0., 1. / 3., 0.)), b = texture(tRoom, q + vec3(0., 2. / 3., 0.));
  vec3 a = vec3(r.x, g.x, b.x); E = max(a + vec3(dot(r.yzw, n), dot(g.yzw, n), dot(b.yzw, n)), a * .16) * .94 + uRoomE * .22; way = r.yzw * .3 + g.yzw * .55 + b.yzw * .15; }
/** How much of a cone of light towards d (its width grows by k with every metre) the people leave. */
float bcDoll(vec3 p, vec3 d, float k, float far) { float s = 1.;
  for (int i = 0; i < 4; i++) { vec3 a = uDollA[i].xyz - p, ab = uDollB[i].xyz - uDollA[i].xyz; float R = uDollB[i].w; if (R <= 0. || dot(a + ab * .5, a + ab * .5) > 9.) continue;
    float e = dot(ab, d), f = dot(ab, ab), g = dot(a, d), h = dot(a, ab), den = max(f - e * e, 1e-4), u = clamp((e * g - h) / den, 0., 1.), t = clamp(g + u * e, 0., far); u = clamp((t * e - h) / f, 0., 1.); t = clamp(g + u * e, 0., far); if (t <= .01) continue;
    float w = t * k + .02, c = length(a + ab * u - d * t); s *= 1. - uDollA[i].w * clamp((R + w - c) / (2. * w), 0., 1.) * min(1., R * R * 1.6 / (w * w)) * smoothstep(3., 2., length(a + ab * u)); } return s; }
/** Mirror picture of the room, bent as if the walls stood where they are. */
vec3 bcMirror(vec3 p, vec3 v, vec3 n, float rough) { vec3 r = normalize(mix(reflect(-v, n), n, rough * rough * rough * rough)), t = max((uBox[0] - p) / r, (uBox[1] - p) / r); float d = min(min(t.x, t.y), t.z); vec3 q = p + r * max(d, .1) - uBox[2]; return textureLod(envMap, normalize(q), roughnessToMip(rough)).rgb; }
#endif`;
const HAZE = /* glsl */`
#if defined(USE_FOG) && !defined(ROOM)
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
const SHADE = `{ float bcL = 1.;
#ifdef ROOM
bcL = 0.;   // what looks away from the sun must not lend its light to the next pixel
#endif
 if (receiveShadow && dot(geometryNormal, directLight.direction) > 0.) bcL = $1;
#ifdef ROOM
 vec2 bcO = mod(floor(gl_FragCoord.xy), 2.) - .5; bcL -= dFdx(bcL) * bcO.x; bcL -= dFdy(bcL) * bcO.y;
#endif
 directLight.color *= clamp(bcL, 0., 1.); }`;
const INSIDE = /* glsl */`
#ifdef ROOM
float bcC = 1.; vec3 bcNw = (vec4(normal, 0.) * viewMatrix).xyz, bcV = normalize(cameraPosition - vWp), bcE, bcW; vec4 bcS; bcRoom(vWp, bcNw, bcE, bcW, bcS); float bcO1 = 1.; if (vWp.y > 2.63 || (vWp.y < .2 && max(abs(vWp.x) - 6.01, abs(vWp.z) - 4.21) > 0.)) { bcC = 0.; bcE = vec3(uRoomE * .7); bcS = vec4(0.); }   // where walls are cut open: no sun
#ifndef SELF
  { float l = length(bcW); if (l > 1e-4) bcO1 = mix(1., bcDoll(vWp + bcNw * .02, bcW / l, .55, 3.), clamp(1.5 * l / (dot(bcE, vec3(.4)) + 1e-3), .3, .85)); }
#endif
for (int i = 0; i < 4; i++) { if (uLampC[i].a <= 0. || bcS[i] <= .004) continue; vec3 to = uLampP[i].xyz - vWp; float d2 = dot(to, to), d = sqrt(d2); to /= d; float c = dot(bcNw, to); if (c <= 0.) continue; float e = bcS[i] * uLampC[i].a / (d2 + .42) * 1.12 * (uLampP[i].w > .5 ? clamp(to.y * 2.2 + .2, .06, 1.) : 1.);
  #ifndef SELF
    e *= bcDoll(vWp + bcNw * .02, to, .09, d);
  #endif
  vec3 irr = c * e * uLampC[i].rgb; reflectedLight.directDiffuse += irr * BRDF_Lambert(material.diffuseContribution); vec3 lv = normalize((viewMatrix * vec4(to, 0.)).xyz); reflectedLight.directSpecular += irr * BRDF_GGX(lv, normalize(vViewPosition), normal, material); }
#else
float bcC = bcCloud(vWp.xz); if (uBeam.w > 0.) reflectedLight.directDiffuse += diffuseColor.rgb * bcBeam(vWp, (vec4(normal, 0.) * viewMatrix).xyz);
#endif
`;
/** Adds cloud shadows and haze to a lit material that has `varying vec3 vWp` and `uTime`. */
export function air(s: { fragmentShader: string }, matte = false) {
  const sun = 'getDirectionalLightInfo( directionalLight, directLight );', sh = /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? (getShadow\( directionalShadowMap\[ i \][^;]*?\)) : 1\.0;/, L = THREE.ShaderChunk.lights_fragment_begin, maps = THREE.ShaderChunk.lights_fragment_maps, rad = 'vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', irr = 'irradiance += getIBLIrradiance( geometryNormal );'; if (!L.includes(sun) || !sh.test(L) || !maps.includes(rad) || !maps.includes(irr)) throw new Error('light chunk changed');
  // surfaces turned away from the sun do not look up its shadow
  s.fragmentShader = s.fragmentShader.replace('void main() {', AIR + ROOM + '\nvoid main() {').replace('#include <lights_fragment_begin>', INSIDE + L.replace(sun, `${sun} directLight.color *= bcC;`).replace(sh, SHADE)).replace('#include <lights_fragment_maps>', maps.replace(irr, `\n#ifdef ROOM\nvec3 bcI = bcE * bcO1;\n#else\nvec3 bcI = ${irr.slice(14)}\n#endif\nirradiance += bcI;`).replace(rad, `vec3 iblRadiance = bcI * RECIPROCAL_PI;\n#ifdef ROOM\nif (material.roughness < .62) iblRadiance = mix(bcMirror(vWp, bcV, bcNw, material.roughness) * clamp(dot(bcI, vec3(.4)) / uRoomE, .25, 1.6) * bcO1, iblRadiance, smoothstep(.45, .62, material.roughness));\n#else\nif (material.roughness < .5) iblRadiance = ${rad.slice(19)}\n#endif\n`)).replace('#include <fog_fragment>', HAZE).replace('#include <lights_physical_pars_fragment>', LIGHT(matte));
}
export const LAMPN = 1024;
/** The mean colour of every surface, for the light it hands on. */
export const MEAN: number[][] = [];
export const lampMap = new Uint8Array(LAMPN * LAMPN);

async function bitmap(url: string): Promise<{ d: Uint8ClampedArray; w: number; h: number }> {
  const img = new Image(); img.src = url; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(img, 0, 0);
  return { d: x.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height };
}
/** How many samples a slanted surface may take. */
export function sharpness(n: number) { for (const t of [U.tCol.value, U.tNr.value, U.tSign.value, U.tFineC.value, U.tFineN.value]) if (t && t.anisotropy !== n) { t.anisotropy = n; t.needsUpdate = true; } }
/** Pictures standing one under another become the layers of a texture. */
async function strip(url: string, n: number, srgb: boolean, one: boolean, aniso: number): Promise<THREE.DataArrayTexture> {
  const b = await bitmap(url), one8 = one ? new Uint8Array(b.w * b.h) : null; if (one8) for (let i = 0; i < one8.length; i++) one8[i] = b.d[i * 4]; const t = new THREE.DataArrayTexture(one8 ?? new Uint8Array(b.d.buffer), b.w, b.h / n, n);
    t.format = one ? THREE.RedFormat : THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
export const MICRO = ['gyep', 'aszfalt', 'asvany', 'lomb', 'talaj'];
let fine: Promise<void> | null = null;
/** Fetches the close-up detail when a quality level first asks for it. */
export function loadFine(on: boolean, aniso: number) {
  U.uFine.value = on && U.tFineC.value ? 1 : 0; if (!on || fine) return; fine = Promise.all([strip('art/apro-szin.webp', MICRO.length, false, false, aniso), strip('art/apro-forma.webp', MICRO.length, false, false, aniso)]).then(([c, n]) => { U.tFineC.value = c; U.tFineN.value = n; U.uFine.value = 1; for (const t of [c, n]) t.onUpdate = () => { t.image.data = null as unknown as Uint8Array; t.onUpdate = null as unknown as () => void; }; }).catch(() => { fine = null; });
}
export async function loadTextures(aniso: number) {
  const arr = (url: string, srgb: boolean, one = false) => strip(url, LAYERS.length, srgb, one, aniso);
  const [c, n, h] = await Promise.all([arr(colUrl, true), arr(nrUrl, false), arr(hgtUrl, false, true)]); U.tCol.value = c; U.tNr.value = n; U.tHgt.value = h;
  { const d = c.image.data as Uint8Array, w = c.image.width * c.image.height * 4, o = LAYERS.indexOf('grass') * w, s = [0, 0, 0]; let k = 0; for (let i = 0; i < w; i += 28) { for (let j = 0; j < 3; j++) s[j] += (d[o + i + j] / 255) ** 2.2; k++; } U.uGrass.value.setRGB(s[0] / k, s[1] / k, s[2] / k); }   // the mean colour of the lawn, for grass seen from afar
  { const d = c.image.data as Uint8Array, w = c.image.width * c.image.height * 4; for (let l = 0; l < LAYERS.length; l++) { const q = [0, 0, 0]; let k = 0; for (let i = 0; i < w; i += 412) { for (let j = 0; j < 3; j++) q[j] += (d[l * w + i + j] / 255) ** 2.2; k++; } MEAN[l] = q.map(v => v / k); } }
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
attribute vec4 aC; attribute vec4 aM; varying vec3 vOP, vOV; flat varying float vSeat; varying vec4 vC; varying vec2 vU; flat varying vec4 vM; varying vec3 vWp; uniform float uTime;`;
/** How deep a pattern really is, metres. */
const RELIEF: Record<string, number> = { brick_red: .022, brick_yellow: .022, brick_dark: .022, brick_white: .018, stone: .05, slate: .035, corrugated: .05, tile_red: .075, tile_brown: .075, tile_light: .075, wood_warm: .025, wood_grey: .025, pavers: .014, cobble: .035, gravel: .03, bark: .03, panel: .02, alu: .012, rock: .3 };
const PARS_F = /* glsl */`
precision highp sampler2DArray;
varying vec3 vOP, vOV; flat varying float vSeat;
varying vec4 vC; varying vec2 vU; flat varying vec4 vM; varying vec3 vWp;
uniform sampler2DArray tCol, tNr, tHgt; uniform sampler2D tSign, tLamp; uniform float uNight, uTime, uSnow, uWet, uFade, uDeep, uLite, uFoc; uniform vec3 uGrass, uOpen;
#ifndef BC_FRAME
#define BC_FRAME
uniform float uTick;
#endif
float cbH(vec2 p); uniform sampler2DArray tFineC, tFineN; uniform float uFine, uSeat; uniform sampler2D tSeat; float bcN(vec2 p);
/** Which close-up square belongs to a pattern, and how much finer it lies. */
const vec2 FINE[${LAYERS.length}] = vec2[](${LAYERS.map(n => { const k = n === 'grass' || n === 'crops' ? [0, 1.3] : n === 'asphalt' ? [1, .8] : /^(brick|plaster|concrete|stone|slate|tile|pavers|cobble|panel)/.test(n) ? [2, .62] : /^(gravel|bark|sand)$/.test(n) ? [4, 1.1] : [0, 0]; return `vec2(${k[0].toFixed(1)}, ${(k[1] ? tileSize(n) / k[1] : 0).toFixed(3)})`; }).join(', ')});
/** What a smooth thing mirrors in a street: sky, clouds, a line of roofs and trees, the road. px: how blurred. */
vec3 street(vec3 R, float px, vec3 sky, float day) {
  vec3 img = mix(sky * 1.04, sky * vec3(.42, .62, .98), sqrt(clamp(R.y * 1.3, 0., 1.))); vec2 dir = R.xz / max(length(R.xz), .01); float s = dot(dir, abs(dir.x) > abs(dir.y) ? vec2(0., 1.) : vec2(1., 0.)) * 3.2 + (dir.x + dir.y > 0. ? 7. : 0.) + (vWp.x + vWp.z) * .017, tr = .05 + .20 * bcN(vec2(s * 5., 3.)) * bcN(vec2(s * 1.3, 9.)) + .02 * bcN(vec2(s * 40., 1.)), hs = cbH(vec2(floor(s * 4.), 2.)), bl = hs > .45 ? .06 + .22 * hs * hs : 0., dy = .02 + px * .4;
  if (R.y > 0.) img = mix(img, vec3(1.) * dot(sky, vec3(.36)), smoothstep(.5, .85, bcN(dir * 3. / (R.y + .25) + uTime * .01)) * .5 * day); img = mix(mix(sky * .34, sky * vec3(.42, .39, .35), hs), img, smoothstep(bl - dy, bl + dy, R.y)); return mix(sky * vec3(.13, .17, .09), img, smoothstep(tr - dy, tr + dy, R.y)); }
const float DEPTH[${LAYERS.length}] = float[](${LAYERS.map(n => (RELIEF[n] ?? 0).toFixed(3)).join(',')});
/** The room behind a window. p: metres from the middle of the sill, d: line of sight (z leads inwards), W: size of the window; a, b: what makes this room differ; kind 0 home, 1 office, 2 shop. Returns the colour, and light of its own in w. */
/** Somebody in a room: photographed from the real figures (studio.ts). q: metres from the feet, or from the floor below the seat when row is 0. */
vec4 person(vec2 q, float who, float row) { vec2 u = row > 2.5 ? vec2(q.x / 1.9 + .5, (q.y + .02) / 1.9) : vec2(q.x / 1.1 + .5, (q.y - .355) / 1.1); if (uSeat < .5 || min(u.x, u.y) < .01 || max(u.x, u.y) > .99) return vec4(0.); return textureLod(tSeat, vec2((floor(fract(who) * 7.99) + u.x) / 8., (row + 1. - u.y) * .25), clamp(log2(length(vWp - cameraPosition) / 14.), 0., 4.)); }
vec4 inside(vec2 p, vec3 d, vec2 W, float a, float b, float kind) {
  float dz = kind > 1.5 ? 4.2 : kind > .5 ? 6. : 3.3, rw = kind > .5 ? W.x * .5 + 1. + 3. * b : W.x * .5 + .35 + b, off = kind > .5 ? 0. : (a - .5) * .6, low = W.y > 2.05 ? -.05 : -.88, hi = max(W.y, 1.5) + .28; p.x += off;
  float tx = ((d.x > 0. ? rw : -rw) - p.x) / (abs(d.x) < 1e-3 ? 1e-3 : d.x), ty = ((d.y > 0. ? hi : low) - p.y) / (abs(d.y) < 1e-3 ? 1e-3 : d.y), tz = dz / max(d.z, .04), t = min(tx, min(ty, tz)); vec3 H = vec3(p, 0.) + d * t, c; float own = 0., fl = low;
  vec3 wall = kind > .5 ? vec3(.66, .67, .66) : b < .3 ? vec3(.70, .62, .50) : b < .52 ? vec3(.54, .62, .53) : b < .75 ? vec3(.48, .57, .66) : vec3(.70, .48, .34);
  if (t == ty) { if (d.y > 0.) { c = vec3(.78); if (kind > .5) { vec2 g = abs(fract(vec2(H.x / 1.7 + a, H.z / 1.5)) - .5); if (g.x < .28 && g.y < .12) { c = vec3(1.); own = 1.; } } } else c = kind > 1.5 ? vec3(.42, .39, .35) : kind > .5 ? vec3(.17, .18, .20) : vec3(.34, .21, .12) * (.8 + .4 * cbH(vec2(floor(H.x * 7.), 1.))); }
  else if (t == tz) { c = wall; float y = H.y - fl;
    if (kind > 1.5) { vec2 g = vec2(H.x / .19, y / .42), i = floor(g), f = fract(g); float k = cbH(i + floor(a * 90.)); c = f.y < .1 ? vec3(.5, .42, .33) : f.y < .35 + .55 * k && f.x > .08 && y < 2.3 ? mix(vec3(.75, .22, .16), mix(vec3(.18, .38, .62), mix(vec3(.85, .68, .22), vec3(.30, .52, .30), step(.75, k)), step(.5, k)), step(.25, k)) : vec3(.16, .14, .12); }
    else if (kind > .5) { float g = abs(fract(H.x / 2.4 + a) - .5); c = g < .12 && y < 2.1 ? vec3(.30, .34, .37) : wall; if (y > 1. && y < 1.9 && g > .3 && b > .5) c = vec3(.80, .82, .80); }
    else { vec2 q = abs(vec2(H.x - (a - .5) * 1.5, y - 1.62)) - vec2(.20 + .22 * b, .24); float e = max(q.x, q.y); if (e < 0.) c = e > -.035 ? vec3(.10, .08, .06) : mix(vec3(.30, .42, .52), vec3(.66, .46, .24), smoothstep(-.2, .2, H.y - fl - 1.62 + sin(H.x * 9.) * .06)); if (fract(a * 3.7) < .55 && H.x > rw - 1.15 && y < 2.) { vec2 g = vec2(H.x * 17., y / .36); float k = cbH(floor(g)); c = fract(g.y) < .12 || fract(g.y) > .55 + .4 * k ? vec3(.20, .12, .07) : mix(vec3(.55, .20, .14), mix(vec3(.16, .28, .40), vec3(.64, .58, .44), step(.66, k)), step(.33, k)); } } }
  else c = wall * .82;
  float z1 = kind > 1.5 ? .5 : kind > .5 ? 1.7 : 1.5, tm = z1 / max(d.z, .04); if (tm < t) { vec2 q = p + d.xy * tm; q.y -= fl; vec3 m = vec3(-1.);
    if (kind > 1.5) { float g = q.x / .8 + a * 5., i = floor(g), k = cbH(vec2(i, floor(b * 70.))); q.x = (fract(g) - .5) * .8; if (q.y < .32) m = vec3(.55, .50, .44); else if (k > .62) { vec4 s = person(q - vec2(0., .10), k * 9.7, 3.); if (s.a > .5) m = s.rgb; } else if (abs(q.x) < .14 + .2 * k && q.y < .5 + .75 * k) m = mix(vec3(.70, .34, .16), vec3(.20, .42, .46), step(.3, k)) * (.8 + .4 * step(.5, fract(q.y * 5.))); }
    else if (kind > .5) { float g = q.x / 1.7 + a * 7., i = floor(g), k = cbH(vec2(i, floor(b * 70.))); q.x = (fract(g) - .5) * 1.7; if (k > .55) { vec4 s = person(q - vec2(.05, .0), k * 7.3, 0.); if (s.a > .5) m = s.rgb; } if (abs(q.x + .05) < .27 && q.y > .86 && q.y < 1.16) { m = vec3(.05, .06, .07); } if (abs(q.x) < .74 && q.y > .70 && q.y < .76) m = vec3(.60, .52, .42); if (abs(abs(q.x) - .70) < .03 && q.y < .7) m = vec3(.25); }
    else { float x0 = (b - .5) * 1.3; vec2 s = vec2(abs(q.x - x0), q.y); if (max(s.x - .92, s.y - .78) < 0. && !(s.x < .74 && s.y > .44 && s.y < .46)) m = mix(vec3(.30, .34, .40), mix(vec3(.46, .30, .20), vec3(.24, .36, .30), step(.66, a)), step(.33, a)) * (s.x > .74 || s.y < .45 ? .85 : 1.); vec2 l = vec2(q.x - x0 - 1.18, q.y); if (abs(l.x) < .012 && l.y < 1.4) m = vec3(.1); if (l.y > 1.28 && l.y < 1.55 && abs(l.x) < .20 - (l.y - 1.28) * .35) { m = vec3(1., .86, .60); own = 1.; }
      if (fract(a * 7.1) > .55) { vec2 g = q - vec2(x0 - 1.25, .85); if (length(g * vec2(1., .72)) < .30 + .10 * sin(atan(g.y, g.x) * 9.)) m = vec3(.12, .26, .09); if (abs(g.x) < .13 && q.y < .42) m = vec3(.62, .36, .22); }
      if (fract(a * 11.3) > .80) { vec4 s = person(q - vec2(x0 + .3, 0.), b * 5.1, 3.); if (s.a > .5) m = s.rgb; } }
    if (m.x >= 0.) { c = m; t = tm; H = vec3(p, 0.) + d * t; if (own > 0. && kind > .5) own = 0.; } }
  return vec4(c / (1. + .22 * H.z), own);
}
float cbH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
/** What is behind the glass of a vehicle: seats, people, floor, and the light of the windows on the other side. Lengths in metres in the space of the model, +z ahead. */
vec3 cabin(vec3 P, vec3 V, float belt, float top, float kind, float h, out float glow) {
  vec3 N = normalize(cross(dFdx(P), dFdy(P))), D = normalize(V), E = mix(min(D, vec3(-1e-3)), max(D, vec3(1e-3)), step(vec3(0.), D)); bool coach = kind > 40., side = abs(N.x) > .6; float w = max(.5, coach ? 1.1 : kind > 1.5 ? 1.05 : .62), fl = belt - (coach ? .75 : .62), seat = coach ? belt + .28 : belt + .20, tx = (D.x > 0. ? w - P.x : -w - P.x) / E.x, ty = ((D.y > 0. ? top - .03 : fl) - P.y) / E.y, tz = coach ? 9. : ((D.z > 0. ? .75 : kind > 1.5 ? -99. : -1.35) - P.z) / E.z;
  if (kind > 1.5 && !coach) tz = 1.5 / max(.05, abs(D.z)); if (tz < .02) tz = 9.; float t = min(max(tx, .05), min(ty, tz)); vec3 H = P + D * t; vec3 c; glow = 0.;
  if (t == ty) c = D.y > 0. ? vec3(.34) : vec3(.05); else { float zz = fract(H.z / 1.5); bool win = H.y > belt + .03 && H.y < top - (coach ? .1 : .14) && !(kind > 1.5 && !coach && t == tz) && (t == tz || (zz > .05 && zz < .95)); c = vec3(.05, .053, .057); if (win) { float az = D.x / (abs(D.x) + abs(D.z)) * 9. + h * 40., tr = .03 + .11 * bcN(vec2(az, sign(D.z) * 3.)) + .03 * bcN(vec2(az * 5., 7.)), sk = smoothstep(tr - .012, tr + .012, D.y); c = mix(mix(vec3(.085, .088, .085), vec3(.075, .10, .055), smoothstep(-.05, .0, D.y)), mix(vec3(.36, .42, .46), vec3(.24, .33, .42), clamp(D.y * 2., 0., 1.)), sk) * (coach ? .95 : .72); glow = sk; } }
  vec3 cloth = coach ? vec3(.05, .10, .22) : mix(vec3(.05), vec3(.16, .13, .10), step(.7, h));
  for (int i = 1; i >= 0; i--) { // far column of seats first, the near one over it
    float f = float(i); vec2 q; float id, tq;
    if (side) { float col = coach ? .74 : .36, x = (i == 0 ? sign(P.x) : -sign(P.x)) * col; tq = (x - P.x) / E.x; vec3 Q = P + D * tq; float row = coach ? kind / 100. : .92, z0 = coach ? 0. : kind > 1.5 ? P.z : -.02, k = floor((z0 - Q.z) / row + .5); if (!coach && (k < 0. || k > 1.)) continue; if (kind > 1.5 && !coach) continue; q = vec2(Q.z - z0 + k * row, Q.y - seat); id = coach ? k * 3.1 + sign(x) * 7. + h * 91. : k * 2. + (x > 0. ? 0. : 1.) + 1000.; if (k == 0. && x > 0. && !coach) id = -1.; }
    else { float z = coach ? 1. : kind > 1.5 ? .7 : (i == 0 ? (N.z > 0. ? 1. : 0.) : (N.z > 0. ? 0. : 1.)); tq = coach || kind > 1.5 ? (.75 + f * .9) / max(.05, abs(D.z)) : ((z > .5 ? -.02 : -.94) - P.z) / E.z; vec3 Q = P + D * tq; float s = sign(Q.x), col = coach ? .6 : kind > 1.5 ? .55 : .36; q = vec2((abs(Q.x) - col) * .62, Q.y - seat); id = coach ? s * 7. + z * 3. + h * 57. : (z > .5 ? 0. : 2.) + (s > 0. ? 0. : 1.) + 1000.; if (s > 0. && z > .5 && (N.z > 0. || !coach)) id = -1.; if (coach && (f > .5 || (N.z > 0. && s < 0.))) continue; }
    if (tq < .02 || tq > t) continue; float shade = 1. / (1. + tq * .55);
    float back = side ? max(abs(q.x + .13 + q.y * .12) - .055, q.y - .02) : max(abs(q.x) - .135, abs(q.y + .30) - .31), rest = side ? max(abs(q.x + .13) - .04, abs(q.y - .09) - .055) : max(abs(q.x) - .075, abs(q.y - .09) - .055); if (min(back, rest) < 0. || (side && max(abs(q.x - .04) - .20, abs(q.y + .42) - .06) < 0.)) { c = cloth * (1.2 + .6 * smoothstep(-.4, .1, q.y)) * shade; glow = 0.; }
    if (!side && N.z < 0. && min(back, rest) < 0.) continue; // from behind, the seat hides whoever sits in it
    if (h >= 0. && (id < 0. || (id > 999. ? cbH(vec2(id - 999.5, h * 91. + 3.7)) : cbH(vec2(id, 3.7))) > (coach ? .42 : .74))) { float g = id < 0. ? h : id > 999. ? fract(h + (id - 1000.) * .3751) : fract(id * .38197); if (uSeat > .5) { vec2 u = vec2((side ? q.x + .10 : q.x / .62) / 1.1 + .5, (q.y + .275) / 1.1 + .5); if (min(u.x, u.y) > 0. && max(u.x, u.y) < 1.) { vec4 s = textureLod(tSeat, vec2((floor(g * 7.99) + clamp(u.x, .01, .99)) / 8., (side ? 1. : N.z > 0. ? 0. : 2.) * .25 + (1. - clamp(u.y, .01, .99)) * .25), clamp(log2(length(vWp - cameraPosition) / 9.), 0., 4.)); if (s.a > .5) { c = s.rgb * shade * 1.25; glow = 0.; } } continue; } vec2 o = q - vec2(side ? .0 : 0., .075); float hd = length(o * vec2(side ? 1. : 1.5, .84)) - .098, bd = length((q - vec2(0., -.30)) * vec2(side ? 1. : .9, .62)) - .165; if (bd < 0.) { c = mix(vec3(.10, .13, .2), mix(vec3(.42, .12, .1), vec3(.5, .48, .42), step(.66, g)), step(.33, g)) * shade * 1.25; glow = 0.; } if (hd < 0.) { c = (o.y > .03 || (side && o.x < -.02) ? mix(vec3(.05, .035, .025), vec3(.3, .2, .1), step(.8, g)) : mix(vec3(.62, .40, .28), vec3(.3, .17, .1), step(.85, fract(g * 7.)))) * shade * 1.2; glow = 0.; } }
  }
  return c;
}
float lampAt(vec3 p) { return texture2D(tLamp, p.xz / ${(HALF * 2).toFixed(1)} + .5).r * exp(-max(0., p.y) * .16); }`;
const COLOR = /* glsl */`
float L = floor(vM.x + .5); vec3 gGlow = vec3(0.); float seen = length(vWp - cameraPosition), fine = uLite > .5 ? 0. : 1. - smoothstep(190., 330., seen);   // small bumps and stains fade out where no pixel could show them
 vec3 tint = vC.rgb; vec3 leafN = vec3(0.); bool isCab = L > 89.5 && L < 90.5, isLeafy = L > 90.5 && L < 91.5; if (isCab) L = 0.; bool isWin = L > 99.5 && L < 101.5, isSign = L > 101.5, isPool = !isCab && L < .5 && vM.y > 16.5 && vM.y < 17.5 && vM.z < .5; vec3 nrm = vec3(.5, .5, 1.);
#ifdef PAINT
  #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
    tint *= mix(vColor.rgb, vec3(1.), vC.a);
  #endif
#endif
if (isWin) { vec2 F = vU * 8., f = (F - floor(F) - .024) / .952, a = dFdx(F), b = dFdy(F); f.y = 1. - f.y; vec3 e0 = dFdx(vWp), e1 = dFdy(vWp), N = inverseTransformDirection(normalize(vNormal), viewMatrix), wv = (vWp - cameraPosition) / seen;
  float det = a.x * b.y - b.x * a.y, px = max(length(vec2(a.x, b.x)), length(vec2(a.y, b.y))), h1 = floor(vM.y) / 255., h2 = floor(vM.z) / 255., bars = floor(vM.w + .5), kind = bars > 127.5 ? 2. : L > 100.5 ? 1. : 0.; bool on = fract(h1 * 7.31 + h2 * 3.17) < (kind > 1.5 ? uOpen.z : kind > .5 ? uOpen.y : uOpen.x);
  if (abs(det) < 1e-14) det = 1e-14; vec3 T = (e0 * b.y - e1 * a.y) / det, B = (e0 * b.x - e1 * a.x) / det; vec2 W = clamp(floor(vec2(length(T), length(B)) * 19.04 + .5) * .05, .2, 9.); if (abs(N.y) < .2) { vec3 t = normalize(vec3(N.z, 0., -N.x)); T = t * sign(dot(t, T)); B = cross(N, T); B *= sign(B.y); } vec4 c = vec4(kind > 1.5 ? vec3(.36, .29, .23) : kind > .5 ? vec3(.34, .35, .36) : mix(vec3(.38, .30, .22), vec3(.27, .31, .33), h2), 0.);
  if (uLite < .5 && px < .12) { vec3 d = vec3(dot(wv, normalize(T)), dot(wv, normalize(B)), max(.03, -dot(wv, N))); c = mix(inside(vec2((f.x - .5) * W.x, f.y * W.y), d, W, h1, h2, kind), c, smoothstep(.06, .12, px)); }
  vec3 bulb = kind > 1.5 ? vec3(1., .86, .64) : kind > .5 ? vec3(.86, .93, 1.) : h2 > .94 ? vec3(.42, .58, 1.) * (.75 + .25 * sin(uTime * 7. + h1 * 50.) * sin(uTime * 3.1)) : mix(vec3(1., .62, .30), vec3(1., .80, .56), fract(h2 * 9.)), sky = vec3(.6, .68, .75) * (1. - uNight);
  #ifdef USE_FOG
    sky = fogColor;
  #endif
  float lamp = float(on), day = 1. - uNight, m = 0., fold = 1.; gGlow = c.rgb * (sky * .34 * day + bulb * lamp * (1.25 * uNight + .16 * day)) + c.a * bulb * lamp * (.8 * uNight + .35 * day);
  vec3 cc = vec3(.80, .77, .70); float k = fract(h1 * 5.7), shut = kind < .5 && on ? uNight * step(.5, fract(h2 * 11.3)) : 0., ax = .6 * px + .001;
  if (kind < .5) { float q = fract(h1 * 13.1) * 6.; cc = q < 2. ? vec3(.80, .78, .73) : q < 3. ? vec3(.52, .50, .47) : q < 4. ? vec3(.62, .52, .38) : q < 5. ? vec3(.30, .42, .46) : vec3(.60, .36, .26);
    if (k < .52) { float w = mix(.10 + .16 * h2, .52, shut); m = 1. - smoothstep(w - ax, w + ax, .5 - abs(f.x - .5)); float z = W.x * 34.; fold = 1. + .26 * sin(f.x * z + h1 * 40.) * (1. - smoothstep(.6, 2., px * z)); }
    else if (k < .72) { float w = 1. - mix(.10 + .55 * h2 * h2, .94, shut); m = smoothstep(w - ax, w + ax, f.y); cc = mix(cc, vec3(.78, .76, .70), .6); fold = 1. - .25 * smoothstep(w + .05, w, f.y); }
    else if (k < .88) { m = .46 + .3 * shut; cc = vec3(.84); float z = W.x * 60.; fold = 1. + .2 * sin(f.x * z) * (1. - smoothstep(.6, 2., px * z)); } }
  else if (kind < 1.5 && h1 < .36) { float w = 1. - (.2 + .7 * h2); m = smoothstep(w - ax, w + ax, f.y); cc = vec3(.66, .68, .68); float z = W.y * 90.; fold = .88 + .3 * sin(f.y * z) * (1. - smoothstep(.6, 2., px * z)); }
  diffuseColor.rgb = cc * fold * m * .62 + .012; gGlow = gGlow * (1. - m) + cc * fold * m * bulb * lamp * uNight * (.30 + .5 * f.y) * (1. - 1.6 * (f.x - .5) * (f.x - .5)) * (kind < .5 ? 1. : .62);
  // what the pane mirrors: sky, clouds, a line of roofs and trees, the street
  vec3 R = reflect(wv, normalize(N + (vec3(cbH(vec2(h1, 3.)), cbH(vec2(h2, 5.)), cbH(vec2(h1, h2))) - .5) * .02)); float cosv = clamp(-dot(wv, N), 0., 1.), fr = .13 + .87 * pow(1. - cosv, 4.);
  vec3 img = mix(sky * 1.04, sky * vec3(.42, .62, .98), sqrt(clamp(R.y * 1.3, 0., 1.)));
  if (uLite < .5 && seen < 420.) img = street(R, px, sky, day);
  img = mix(sky * vec3(.24, .25, .22), img, smoothstep(-.12, 0., R.y)); diffuseColor.rgb *= 1. - fr; gGlow = gGlow * (1. - fr) + img * fr;
  gGlow *= tint; diffuseColor.rgb *= tint; float g1 = mod(bars, 8.), g2 = mod(floor(bars / 8.), 8.); if (g1 + g2 > .5) { vec2 g = vec2(max(g1, 1.), max(g2, 1.)), e = (.5 - abs(fract(f * g) - .5)) * W / g; if ((g1 > 1.5 && e.x < .036 && f.x > .02 && f.x < .98) || (g2 > 1.5 && e.y < .036)) { diffuseColor.rgb = mod(floor(bars / 64.), 2.) > .5 ? vec3(.05) : vec3(.78); gGlow = vec3(0.); } } }
else if (isCab) { diffuseColor.rgb = tint; float lt = 0.;
#ifdef PAINT
  float hv = vSeat < .5 ? -1. : fract(vSeat * .618);
  if (seen < 95. && uLite < .5) { vec3 c = cabin(vOP, vOV, floor(vM.y) * .02, floor(vM.z) * .02, floor(vM.w), hv, lt); float k = 1. - smoothstep(65., 95., seen); diffuseColor.rgb = mix(diffuseColor.rgb, c * .62, k); lt *= k; gGlow = lt * vec3(.055, .07, .08) * (1. - uNight); if (vM.w > 40.) gGlow += (c * .9 + .06) * uNight * .8; }
#endif
  if (vM.w > 40. && lt < .01 && seen > 65.) gGlow += vec3(.5, .44, .32) * uNight * .55 * smoothstep(65., 95., seen); }
else if (isLeafy) { // clipped hedges and beds: the face of the foliage, laid on from the side one looks at
  vec3 wx = dFdx(vWp) * uFoc, wy = dFdy(vWp) * uFoc, gn = abs(normalize(cross(wx, wy))); L = 0.; diffuseColor.rgb = tint * (.82 + .36 * bcN(vWp.xz * .8 + vWp.y * .7));
  if (uFine > .5 && seen < 160.) { int ax = gn.y > .6 ? 1 : gn.x > gn.z ? 0 : 2; vec3 lx, ly, lq; if (ax == 1) { lq = vWp.xzy; lx = wx.xzy; ly = wy.xzy; } else if (ax == 0) { lq = vec3(vWp.z, -vWp.y, 0.); lx = vec3(wx.z, -wx.y, 0.); ly = vec3(wy.z, -wy.y, 0.); } else { lq = vec3(vWp.x, -vWp.y, 0.); lx = vec3(wx.x, -wx.y, 0.); ly = vec3(wy.x, -wy.y, 0.); }
    vec3 f = textureGrad(tFineC, vec3(lq.xy / 1.25, 3.), lx.xy / 1.25, ly.xy / 1.25).rgb; float fd = 1. - smoothstep(90., 160., seen); f = mix(vec3(1.), f * f * 4., fd); diffuseColor.rgb *= f * mix(vec3(1.), mix(vec3(.86, .95, 1.1), vec3(1.12, 1.04, .82), clamp(f.g * .5, 0., 1.)), fd); vec2 n = (textureGrad(tFineN, vec3(lq.xy / 1.25, 3.), lx.xy / 1.25, ly.xy / 1.25).rg * 2. - 1.) * fd * .85; leafN = ax == 1 ? vec3(n.x, 0., -n.y) : ax == 0 ? vec3(0., n.y, n.x) : vec3(n.x, n.y, 0.); } }
else if (isSign) { vec3 s = texture2D(tSign, vU, log2(uFoc)).rgb; diffuseColor.rgb = s; gGlow = s * uNight * 1.1; }
else { vec3 uvL = vec3(vU.x, -vU.y, L); float cut = 1.; if (L > .5) { vec2 g0 = dFdx(vU), g1 = dFdy(vU); vec2 uw = vU;
  float deep = DEPTH[int(L)] * (1. - smoothstep(.55 * uDeep, uDeep + .01, seen));
  if (deep > .002) { // parallax: walk the line of sight down into the pattern
    vec3 e0 = dFdx(vWp), e1 = dFdy(vWp), N = normalize(cross(e0, e1)); float det = g0.x * g1.y - g1.x * g0.y; if (abs(det) > 1e-12) {
      vec3 T = (e0 * g1.y - e1 * g0.y) / det, B = (e1 * g0.x - e0 * g1.x) / det, V = (vWp - cameraPosition) / seen; float dn = dot(V, N); if (dn > 0.) { N = -N; dn = -dn; } vec2 go = vec2(dot(V, T) / dot(T, T), dot(V, B) / dot(B, B)) * deep / max(.22, -dn); float lod = max(0., .5 * log2(max(dot(g0, g0), dot(g1, g1)) * 262144.)), h0 = 0., q0 = 1., st = 1. / mix(9., 6., -dn), k = st * fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * uTick, vec2(.06711056, .00583715)))), t0 = 0.;
      for (int i = 0; i < 11; i++) { float q = 1. - textureLod(tHgt, vec3(vU.x + go.x * k, -(vU.y + go.y * k), L), lod).r; if (q <= k || k >= 1.) { float a = h0 - t0, b = k - q; k = mix(t0, k, clamp(a / max(a + b, 1e-4), 0., 1.)); break; } h0 = q; t0 = k; k = min(1., k + st); }
      uw = vU + go * k; cut = 1. - .45 * k * smoothstep(0., .02, deep); } }
  uvL = vec3(uw.x, -uw.y, L); vec2 h0x = vec2(g0.x, -g0.y) * uFoc, h0y = vec2(g1.x, -g1.y) * uFoc; diffuseColor.rgb = textureGrad(tCol, uvL, h0x, h0y).rgb * tint * cut; if (L > 15.5 && L < 16.5) { vec2 gq = vWp.xz; float gd = length(vViewPosition), gn = bcN(gq / 1.7) * .55 + bcN(gq.yx / .6 + 9.) * .45; diffuseColor.rgb = mix(diffuseColor.rgb, uGrass * tint, .74) * vec3(.70, .54, .80) * (1. + (gn - .5) * .42 * (1. - smoothstep(90., 260., gd)) + .055 * sin((gq.x * .94 + gq.y * .34) * 3.6) * (1. - smoothstep(60., 200., gd))); } nrm = fine > 0. ? textureGrad(tNr, uvL, h0x, h0y).rgb : vec3(.5, .5, textureLod(tNr, uvL, 9.).b); if (L > 15.5 && L < 16.5) nrm.xy = mix(vec2(.5), nrm.xy, .4); if (L > 13.5 && L < 14.5) diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.33))), diffuseColor.rgb, .6) * vec3(.92, .88, .83);
  vec2 F = FINE[int(L)]; if (uFine > .5 && F.y > 0. && seen < 36.) { float k = 1. - smoothstep(17., 36., seen); vec3 q = vec3(uw.x * F.y, -uw.y * F.y, F.x), f = textureGrad(tFineC, q, h0x * F.y, h0y * F.y).rgb; diffuseColor.rgb *= mix(vec3(1.), f * f * 4., k * (F.x > 1.5 && F.x < 2.5 ? .8 : F.x > .5 && F.x < 1.5 ? .42 : F.x < .5 ? .5 : 1.)); nrm.xy += (textureGrad(tFineN, q, h0x * F.y, h0y * F.y).rg - .5) * k * .8; } } else diffuseColor.rgb = tint; if (isPool) { float w1 = bcN(vWp.xz * 1.1 + uTime * .22), w2 = bcN(vWp.zx * 1.9 - uTime * .17 + 9.); diffuseColor.rgb = tint * (.62 + .5 * smoothstep(.2, 1., 1. - abs(w1 - w2) * 3.) * fine + .22 * bcN(vWp.xz * .17)); } 
#ifdef ROOM
  gGlow = tint * vM.w / 255. * mix(.12, .62, uNight);
#else
  gGlow = tint * vM.w / 255. * mix(.12, 3.4, uNight);
#endif

#ifdef PAINT
  if (L < .5 && uLite < .5 && seen < 190. && (isCab || (vM.y < 84. && vM.w < 1.))) { // lacquer: a clear, sharp mirror over the colour
    #ifdef USE_FOG
      vec3 wv = (vWp - cameraPosition) / seen, N = inverseTransformDirection(normalize(vNormal), viewMatrix); if (dot(N, wv) > 0.) N = -N; float cs = clamp(-dot(wv, N), 0., 1.), fr = ((isCab ? .10 : .075) + (isCab ? .90 : .925) * pow(1. - cs, isCab ? 4. : 4.4)) * (1. - smoothstep(120., 190., seen)); vec3 R = reflect(wv, N); gGlow += street(R, .05, fogColor * mix(1.25, .5, uNight), 1. - uNight) * fr * (R.y < -.02 ? .55 : 1.); diffuseColor.rgb *= 1. - fr * .8;
    #endif
  }
#endif
}
#ifdef USE_BATCHING_COLOR
  diffuseColor.rgb *= vColor.rgb;
#endif
#if !defined(PAINT) && !defined(ROOM)
if (L < 99.) { float hi = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), lo = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)); diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3, .55, .15))), diffuseColor.rgb, mix(.86, .60, smoothstep(.45, .95, (hi - lo) / max(hi, .01)))) * .94; }   // paint and brick as daylight shows them, not as a paint chart does
#endif
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.3, .55, .15))) * .5 + .32, uFade);`;
const NORMAL = /* glsl */`
if (L > .5 && L < 99. && fine > 0.) {
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vU), s1 = dFdy(vU); vec3 N0 = normal, a = cross(q1, N0), b = cross(N0, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float d = max(dot(T, T), dot(B, B));
  if (d > 0.) { float k = inversesqrt(d); vec2 n = (nrm.xy * 2. - 1.) * 1.15 * fine; normal = normalize(T * k * n.x + B * k * n.y + N0); }
}
if (isPool && fine > 0.) { vec2 q = vWp.xz * 1.6 + uTime * vec2(.3, .22); float h = bcN(q); normal = normalize(normal + (viewMatrix * vec4(bcN(q + vec2(.35, 0.)) - h, 0., bcN(q + vec2(0., .35)) - h, 0.)).xyz * .22 * fine); }   // ripples on ponds, pools and fountains
if (isLeafy) normal = normalize(normal + (viewMatrix * vec4(leafN, 0.)).xyz);
vec3 wN = inverseTransformDirection(normal, viewMatrix);
float snow = isCab ? 0. : uSnow * smoothstep(.45, .8, wN.y); if (vWp.y < .7 && L > 13.5 && L < 15.5) snow *= L < 14.5 ? .2 : .5; if (L > 15.5 && L < 16.5) snow = max(snow, uSnow * .8); if (uSnow > .05 && !isCab) { vec3 lc = diffuseColor.rgb; float leafy = (1. - smoothstep(.28, .46, lc.b / max(lc.g, .001))) * smoothstep(1.05, 1.35, lc.g / max(lc.r, .001)); diffuseColor.rgb = mix(lc, mix(vec3(dot(lc, vec3(.3, .6, .1))) * vec3(1.32, 1.12, .82), vec3(.50, .55, .62), .30 * bcN(vWp.xz * 2.7 + vWp.y * 3.1)), leafy * uSnow * .85); } /* leaves gone brown, with rime on them */ if (snow > .01) { float d1 = bcN(vWp.xz / 13. + 3.), d2 = bcN(vWp.xz / 2.3), lawn = float(L > 15.5 && L < 16.5); diffuseColor.rgb *= mix(vec3(1.), vec3(2.1, 1.25, 1.1), lawn * uSnow); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.60, .655, .74) * (.86 + .14 * d1 + .12 * d2), snow * (.93 - lawn * .4 * smoothstep(.55, .8, d1 * .6 + d2 * .4))); } diffuseColor.rgb *= 1. - .28 * uWet * float(!isWin);
#ifndef PAINT
if (L > .5 && L < 99. && uLite < .5 && seen < 900.) { // weathering: broad tone changes, streaks down the walls, dirt near the ground, patched asphalt
  float up = abs(wN.y), wl = 1. - smoothstep(.3, .7, up), n1 = bcN(vWp.xz * .13 + vWp.y * .11), n2 = bcN(vec2((vWp.x + vWp.z) * 1.7, vWp.y * .16)); diffuseColor.rgb *= .95 + .1 * n1; diffuseColor.rgb *= 1. - wl * (.035 * n2 + .10 * exp(-max(0., vWp.y) * 1.3));
  if (fine > 0. && (up > .3 && L > 5.5 && L < 13.5 || L > 24.5)) { float ms = smoothstep(.62, .85, bcN(vWp.xz * .31 + 5.) * .6 + bcN(vWp.xz * 1.7) * .4) * smoothstep(-.1, .7, -wN.x * .3 - wN.z + .35); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.12, .145, .05), ms * .28 * fine); } // moss on the shaded side of roofs
  if (L > 13.5 && L < 14.5) { float p1 = bcN(vWp.xz * .045), p2 = bcN(vWp.xz * .55); vec2 cell = floor(vWp.xz / vec2(5.5, 3.6)); diffuseColor.rgb *= (.9 + .2 * p1) * (.96 + .08 * p2) * (bcH(cell) > .975 ? .9 : 1.); }
}
#endif`;
const ROUGH = /* glsl */`float roughnessFactor = isCab ? .045 : vM.y / 255.; if (L > .5 && L < 99.) roughnessFactor = nrm.z; if (isWin) roughnessFactor = .06; roughnessFactor = mix(roughnessFactor, roughnessFactor * .35, uWet * clamp(wUp, 0., 1.)); if (uSnow > .01 && !isCab) roughnessFactor = mix(roughnessFactor, .9, uSnow * step(.6, wUp));`;
const METAL = /* glsl */`float metalnessFactor = isCab ? .12 : isWin ? 0. : vM.z / 255.;`;
const GLOW = /* glsl */`
#ifdef ROOM
totalEmissiveRadiance += gGlow;
#else
{ vec3 bcA = diffuseColor.rgb * vec3(1., .67, .36) * lampAt(vWp) * uNight * 2. * (.74 + .26 * dot(normal, viewMatrix[1].xyz)); totalEmissiveRadiance += gGlow + bcA / (1. + 1.1 * max(bcA.r, bcA.g)); }
#endif`;

export function patch(m: THREE.MeshStandardMaterial, o: { paint?: boolean } = {}): THREE.MeshStandardMaterial {
  if (o.paint) m.defines = { ...m.defines, PAINT: 1 };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + PARS_V).replace('#include <begin_vertex>', `#include <begin_vertex>
      vC = aC; vU = uv; vM = aM;
      vec4 wq = vec4(transformed, 1.);
      #ifdef USE_BATCHING
        wq = batchingMatrix * wq;
      #endif
      #ifdef USE_INSTANCING
        wq = instanceMatrix * wq;
      #endif
      vWp = (modelMatrix * wq).xyz; vOP = transformed; vOV = vec3(0.); vSeat = 0.;
      #if defined(USE_INSTANCING) && defined(PAINT)
        { vec3 rel = vWp - cameraPosition; mat3 im = mat3(instanceMatrix); vOV = rel * im / dot(im[0], im[0]); }
        #ifdef USE_INSTANCING_COLOR
          vSeat = floor(instanceColor.r * .5); vColor.r -= vSeat * 2.; // who sits inside is packed on top of the colour; 0 is empty
        #endif
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + PARS_F).replace('#include <map_fragment>', COLOR).replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', 'float wUp = inverseTransformDirection(normalize(vNormal), viewMatrix).y;' + ROUGH).replace('#include <metalnessmap_fragment>', METAL)
      .replace('#include <normal_fragment_maps>', NORMAL).replace('#include <emissivemap_fragment>', GLOW); air(s);
  };
  m.customProgramCacheKey = () => 'bc' + (o.paint ? 'p' : '');
  return m;
}
export const solid = patch(new THREE.MeshStandardMaterial({ envMapIntensity: 1 }));
export const painted = patch(new THREE.MeshStandardMaterial(), { paint: true });
/** The same material as it looks in a room: `own` for people, who do not stand in their own light. */
export function indoors<M extends THREE.MeshStandardMaterial>(m: M, own = false): M { const k = m.clone() as M; k.onBeforeCompile = m.onBeforeCompile; const key = m.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey ? m.onBeforeCompile.toString() : m.customProgramCacheKey(); k.customProgramCacheKey = () => key + (own ? 'R' : 'r'); k.defines = { ...m.defines, ROOM: 1, ...(own ? { SELF: 1 } : {}) }; return k; }

export function geometry(p: Packed): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(p.nor, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2));
  g.setAttribute('aC', new THREE.BufferAttribute(p.col, 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(p.aM, 4)); g.setIndex(new THREE.BufferAttribute(p.idx, 1));
  return g;
}

/** Growing pool of geometries drawn in one batch. */
export class Batch {
  mesh: THREE.BatchedMesh; private verts: number; private inds: number; private cap: number; private usedV = 0; private usedI = 0; private size = new Map<number, [number, number]>(); private holes = 0;
  constructor(cap: number, verts: number, inds: number, mat: THREE.Material = solid) { this.cap = cap; this.verts = verts; this.inds = inds; this.mesh = new THREE.BatchedMesh(cap, verts, inds, mat); this.mesh.sortObjects = true; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; }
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
