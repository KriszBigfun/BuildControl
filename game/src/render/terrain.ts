// Ground, distant hills, water, zone cells and map overlays.
import * as THREE from 'three';
import { LAYERS } from '../geo/geo';
import { ZONE_IDS, ZONES } from '../data/rules';
import type { Game } from '../sim/game';
import { GRID } from '../sim/game';
import { LN, STEP, type Land, type Rect } from '../sim/land';
import { fbm, HALF, height, noise, shore, SIZE, smooth, WATER_Y, type MapId } from '../sim/map';
import { air, NOISE, U } from './material';

const TOP = -.14, CH = 8, CS = SIZE / CH, CN = 48;
export const heat = { tHeat: { value: null as THREE.DataTexture | null }, uHeat: { value: 0 }, tUrban: { value: null as THREE.DataTexture | null }, tYard: { value: null as THREE.DataTexture | null }, tWood: { value: null as THREE.DataTexture | null } };
const L = (n: string) => LAYERS.indexOf(n).toFixed(1);
/** Where the fields lie: whole plots between green balks, none in town. Shared by the ground and by the wheat standing on it. */
export const FIELD = /* glsl */`
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
#ifndef BC_NOISE
#define BC_NOISE
uniform sampler2D tNoise;
#endif
float vn(vec2 p) { ${NOISE} }
float vx(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + 1.), f.x), f.y); }   // exact, for borders that must stay sharp
float field(vec2 q, out float hh, out float e, out vec2 fr) {
  const vec2 F = vec2(148., 84.); float reg = vx(q / 520. + 3.), rb = reg * 5., an = floor(rb) * .55, rd = min(fract(rb), 1. - fract(rb)) / max(length(vec2(vx((q + vec2(4., 0.)) / 520. + 3.), vx((q + vec2(0., 4.)) / 520. + 3.)) - reg) * 1.25, 1e-5); mat2 R = mat2(cos(an), sin(an), -sin(an), cos(an)); vec2 f = R * q / F; float sl = h2(vec2(floor(f.y), 3.)) * .8; f.x += sl; vec2 id = floor(f), ct = ((id + .5 - vec2(sl, 0.)) * F) * R; fr = fract(f); hh = h2(id + 17.3); e = min(min(min(fr.x, 1. - fr.x) * 148., min(fr.y, 1. - fr.y) * 84.), rd);
  float in0 = step(max(abs(ct.x), abs(ct.y)), ${HALF.toFixed(1)}); if (floor(vx(ct / 520. + 3.) * 5.) != floor(rb)) return 0.; return (1. - step(.3, textureLod(tUrban, ct / ${SIZE.toFixed(1)} + .5, 0.).r * in0)) * step(.48, vx(ct / 640. + 11.)); }`;

function groundMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, heat);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aG; varying vec2 vG; varying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = aG; vWp = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
      precision highp sampler2DArray; varying vec2 vG; varying vec3 vWp; uniform sampler2DArray tCol, tNr, tHgt, tFineC, tFineN; uniform float uFine; uniform sampler2D tLamp, tHeat, tUrban, tYard, tWood; uniform float uTime, uNight, uSnow, uWet, uHeat, uAutumn, uLite, uFoc; uniform vec3 uGrass;${FIELD}`)
      .replace('#include <map_fragment>', /* glsl */`
      vec2 q = vWp.xz; float a = vn(q / 210.) * .6 + vn(q / 61.) * .4, b = vn(q / 17.), dv = length(vViewPosition); bool close = dv < 330. && uLite < .5; vec2 qx = dFdx(q) * uFoc, qy = dFdy(q) * uFoc;   // blades of grass only where they can be seen
      const mat2 GR = mat2(.77, .64, -.64, .77); vec3 g1 = uGrass, g2 = uGrass; if (close) { // two turned copies hide the repeat, a coarse one breaks up the tone
        float tm = smoothstep(.4, .6, vn(q / 11.)); g1 = tm < 1. ? textureGrad(tCol, vec3(q / 9., ${L('grass')}), qx / 9., qy / 9.).rgb : vec3(0.); if (tm > 0.) g1 = mix(g1, textureGrad(tCol, vec3(GR * q / 12.7 + .37, ${L('grass')}), GR * qx / 12.7, GR * qy / 12.7).rgb, tm);
        g2 = textureLod(tCol, vec3(q.yx / 47. + .3, ${L('grass')}), .25 * log2(dot(qx, qx) * dot(qy, qy)) + 3.45).rgb; } vec3 gr = mix(mix(g1, g2, .4), uGrass * (.9 + .2 * vn(q / 37.)), .25 + .75 * smoothstep(50., 330., dv));
      gr *= mix(vec3(.80, .56, .86), vec3(.60, .48, .82), a) * (.90 + .20 * b); gr = mix(gr, gr * vec3(1.32, 1.06, .82), smoothstep(.5, .8, vn(q / 130. + 7.)) * .5 + uAutumn * .4);
      vec3 lw = vec3(.3, .6, .1); float near = close ? 1. - smoothstep(60., 330., dv) : 0., det = clamp(dot(g1, lw) / max(dot(uGrass, lw), .01), .55, 1.6); vec3 tuft = vec3(1.), head = vec3(0.); float dry = 0.; if (close) { // grass is never one tone: tufts, stands of taller grass with pale heads, dry and trodden spots
        float ft = 1. - smoothstep(230., 330., dv), px = max(length(qx), length(qy)), f1 = 1. - smoothstep(.22, .9, px), t1 = vn(q / 1.9), t2 = vn(q.yx * vec2(1., 1.3) / .66 + 9.), tall = smoothstep(.42, .58, vn(q / 8.5 + 3.) * .62 + t1 * .38); dry = smoothstep(.54, .72, (1. - b) * .7 + t1 * .3) * ft * .55;
        tuft = (1. + ((t1 - .5) * .46 + (t2 - .5) * .66 * f1) * ft) * mix(vec3(1.09, 1.06, 1.06), vec3(.70, .82, .62), mix(.38, tall, ft)); head = vec3(.040, .034, .010) * smoothstep(.56, .78, t2) * tall * f1 * ft * smoothstep(14., 50., dv); tuft *= mix(vec3(.66, .72, .60), vec3(1.), smoothstep(5., 24., dv)); /* shade between the blades at one's feet */ gr = gr * tuft + head; gr = mix(gr, vec3(dot(gr, vec3(.4, .5, .1))) * vec3(1.22, 1.04, .62), dry); }
      { float fr0 = smoothstep(160., 560., dv), v1 = vn(q / 29. + 5.), v2 = vn(q.yx / 83.); gr = mix(gr, vec3(dot(gr, vec3(.3, .6, .1))) * vec3(1.05, 1.0, .60), (.30 + .42 * v2) * fr0) * (1. - fr0 * (.10 + .34 * (v1 - .5))); }   // far off, grass loses its glow: hay, pasture and scrub mingle
      vec4 y = texture2D(tYard, q / ${SIZE.toFixed(1)} + .5) * step(max(abs(q.x), abs(q.y)), ${HALF.toFixed(1)});
      vec3 wn = normalize(inverseTransformDirection(normalize(vNormal), viewMatrix));
      float wd = max(vG.y, texture2D(tWood, q / ${SIZE.toFixed(1)} + .5).r * step(max(abs(q.x), abs(q.y)), ${HALF.toFixed(1)}));   // how much wood grows here
      if (y.a < .32 && wd < .42 && vG.x > 24. && vWp.y < 60. && wn.y > .93) { // farmland: whole fields between green balks, none in town or on the verge of a road
        float hh, e; vec2 fr; float fd = field(q, hh, e, fr);
        float on = fd * (1. - smoothstep(.2, .32, y.a)) * (max(abs(q.x), abs(q.y)) > ${HALF.toFixed(1)} ? 1. - smoothstep(.38, .42, vG.y) : 1. - smoothstep(.05, .09, wd + (b - .5) * .05)) * smoothstep(28., 31., vG.x + b * 3.) * smoothstep(60., 20., vWp.y) * smoothstep(.93, .975, wn.y); vec3 crop = hh < .3 ? vec3(.50, .395, .165) : hh < .5 ? vec3(.195, .275, .080) : hh < .64 ? vec3(.235, .165, .108) : hh < .8 ? vec3(.52, .435, .125) : vec3(.150, .240, .078); crop = mix(crop, crop * vec3(1.2, .92, .6), uAutumn);
        float row = sin(fr.y * 84. * 2.6), rf = 1. - smoothstep(60., 420., dv), tr = smoothstep(.45, .1, abs(fract(fr.y * 84. / 21.) * 21. - 10.5) - .75); crop *= .86 + .28 * vn(q / 23.) + row * .2 * rf; crop *= mix(1., det, .6) * (1. + (vn(q / 2.1) - .5) * .34 * near); crop *= 1. - .2 * tr * near; crop = mix(gr * .82, crop, smoothstep(1.3, 2.5, e + (vn(q / 7.) - .5) * .9)); gr = mix(gr, crop, on); }
      float bare = 0.; if (y.a > .55) { // gardens behind the houses: r soil, g tone, b hedge line, a strength; gravel yards have r = b = 0 and g above .8
        float k = smoothstep(.55, .8, y.a), rf = 1. - smoothstep(90., 520., dv); vec3 t1 = mix(mix(g1, g2, .35), uGrass, .35 + .55 * smoothstep(40., 260., dv)), lawn = mix(t1, vec3(dot(t1, vec3(.3, .6, .1))), .2) * mix(vec3(.62, .51, .76), vec3(.80, .62, .82), y.g / .8) * (.95 + .09 * b); lawn = lawn * mix(vec3(1.), tuft, .85) * (1. + .07 * sin((q.x + q.y * .3) * 1.4) * rf) + head * .6; lawn = mix(lawn, vec3(dot(lawn, vec3(.4, .5, .1))) * vec3(1.22, 1.04, .62), dry * .8);
        if (y.r > .3) { float bed = smoothstep(.47, .57, y.r + (b - .5) * .16 + (bcN(q * 2.7) - .5) * .12 * near), rw = sin(q.x * 3.6) * .5 + .5; vec3 plot = mix(vec3(.118, .088, .062) * (.8 + .4 * bcN(q * 1.7)), vec3(.078, .148, .040) * (.55 + .9 * bcN(q * 1.3)), smoothstep(.45, .72, mix(.55, rw, rf) + (bcN(q * .9) - .5) * .8 + (bcN(q * 6.) - .5) * .7 * near)) * mix(1., det * det, .75 * near); lawn = mix(lawn, plot, bed); bare = bed * k; }
        float gv = smoothstep(.82, .95, y.g); if (gv > 0.) { vec3 grit = textureGrad(tCol, vec3(q / 4.5, ${L('gravel')}), qx / 4.5, qy / 4.5).rgb * (.72 + .5 * a) * vec3(1.02, 1., .95); lawn = mix(lawn, mix(grit, lawn * vec3(.9, .88, .8), smoothstep(.55, .8, bcN(q / 7.)) * .7), gv); bare = max(bare, gv * k); }
        lawn = mix(lawn, vec3(.098, .165, .050) * tuft, smoothstep(.5, .85, y.b) * .6); lawn = mix(lawn, lawn * vec3(1.18, .98, .74), uAutumn * .4); gr = mix(gr, lawn, k); }
      float sh = vG.x + (b - .5) * 9.; vec3 c = gr; float k0 = (1. - bare) * smoothstep(5., 11., sh); if (sh < 11.) c = mix(textureGrad(tCol, vec3(q / 7., ${L('sand')}), qx / 7., qy / 7.).rgb * vec3(.92, .90, .86) * mix(.45, 1., smoothstep(-12., 2., sh)), gr, smoothstep(3., 11., sh));
      float inn = step(max(abs(q.x), abs(q.y)), ${HALF.toFixed(1)}), st = (1. - wn.y) * mix(smoothstep(20., 70., vWp.y), 1., inn); vec3 rkN = vec3(0.);
      if (st > .1) { // rock face, projected from three sides; grass holds on where it is flatter and in the joints
        vec3 an = pow(abs(wn), vec3(5.)); an /= an.x + an.y + an.z; float big = smoothstep(110., 380., dv); const float RK = ${L('rock')}; vec3 rk = vec3(0.); vec2 na = vec2(0.), nb = na, nc = na; float rh = 0.;
        for (int o = 0; o < 2; o++) { float z1 = o == 0 ? 9. : 38., m = o == 0 ? 1. - big : big; if (m < .01) continue; vec3 pa = vec3(vec2(vWp.z, -vWp.y) / z1, RK), pb = vec3(vec2(vWp.x, -vWp.y) / z1, RK), pc = vec3(q / z1, RK); vec2 gax = dFdx(pa.xy) * uFoc, gay = dFdy(pa.xy) * uFoc, gbx = dFdx(pb.xy) * uFoc, gby = dFdy(pb.xy) * uFoc, gcx = dFdx(pc.xy) * uFoc, gcy = dFdy(pc.xy) * uFoc;
          rk += m * (textureGrad(tCol, pa, gax, gay).rgb * an.x + textureGrad(tCol, pc, gcx, gcy).rgb * an.y + textureGrad(tCol, pb, gbx, gby).rgb * an.z); rh += m * (textureGrad(tHgt, pa, gax, gay).r * an.x + textureGrad(tHgt, pc, gcx, gcy).r * an.y + textureGrad(tHgt, pb, gbx, gby).r * an.z); na += m * (textureGrad(tNr, pa, gax, gay).rg * 2. - 1.); nb += m * (textureGrad(tNr, pb, gbx, gby).rg * 2. - 1.); nc += m * (textureGrad(tNr, pc, gcx, gcy).rg * 2. - 1.); }
        float k = smoothstep(.17, .30, st + (rh - .5) * .10 + (b - .5) * .09); rk *= (.50 + .5 * rh) * (.72 + .5 * vn(vec2(q.x + q.y, vWp.y * 1.7) / 47.)); rk = mix(rk, vec3(dot(rk, vec3(.33))) * vec3(1.03, 1., .95), big * .5); rk = mix(rk, gr * .72, smoothstep(.5, .8, vn(q / 6.) * .6 + vn(vec2(q.x + q.y, vWp.y * 2.) / 9.) * .4 + (wn.y - .6) * .8) * .7); c = mix(c, rk * vec3(1.02, 1., .95), k); rkN = (vec3(0., na.y, na.x) * an.x + vec3(nc.x, 0., -nc.y) * an.y + vec3(nb.x, nb.y, 0.) * an.z) * k * 1.3; } c = mix(c, c * mix(vec3(.62, .74, .66), vec3(.80, .58, .40), clamp(uAutumn * .8 + smoothstep(.35, .75, vn(q / 5.)) * .45, 0., 1.)), smoothstep(.30, .62, wd + (b - .5) * .2) * .85 * (1. - smoothstep(.3, .6, y.a)));   // shade, moss and old leaves under the trees
      float snow = uSnow * smoothstep(.4, .75, wn.y) * smoothstep(-1.5, 1., vWp.y + 1.); snow = max(snow, smoothstep(300., 420., vWp.y + b * 60.)); if (snow > .01) { vec2 sq = vWp.xz; float d1 = vn(sq / 13. + 3.), d2 = vn(vec2(sq.x * .8 + sq.y * .6, sq.y * .8 - sq.x * .6) / vec2(4.2, 1.5)), d3 = vn(sq / .7), nearS = 1. - smoothstep(60., 240., dv); // drifts across the wind, thin places where last year's grass looks through
        float thin = smoothstep(.56, .80, d1 * .6 + d3 * .22 + vn(sq / 3.1 + 8.) * .28) * .42; c = mix(c * vec3(1.5, 1.2, .9), vec3(.60, .655, .74) * (.80 + .17 * d1 + (.24 * d2 + .10 * d3) * nearS), snow * (.95 - thin)); } c *= 1. - .3 * uWet;
      if (uHeat > .001) { vec4 t = texture2D(tHeat, q / ${SIZE.toFixed(1)} + .5); float in1 = step(max(abs(q.x), abs(q.y)), ${HALF.toFixed(1)}); c = mix(c, vec3(dot(c, vec3(.3, .6, .1))) * .7 + .12, uHeat * .75); c = mix(c, t.rgb, uHeat * t.a * in1); }
      if (uFine > .5 && dv < 46. && k0 > 0.) { // single blades, stalks and clover underfoot
        float k = k0 * (1. - smoothstep(20., 46., dv)) * (1. - uSnow) * (1. - smoothstep(.1, .25, st)), tm = smoothstep(.40, .60, vn(q / 3.1 + 5.)); vec2 p1 = q / 1.45, p2 = GR * q / 1.9 + .43; vec3 f = vec3(0.); vec2 n = vec2(0.);
        if (tm < 1.) { vec3 u = textureGrad(tFineC, vec3(p1, 0.), qx / 1.45, qy / 1.45).rgb; f += (1. - tm) * u * u * 4.; n += (1. - tm) * (textureGrad(tFineN, vec3(p1, 0.), qx / 1.45, qy / 1.45).rg * 2. - 1.); }
        if (tm > 0.) { vec3 u = textureGrad(tFineC, vec3(p2, 0.), GR * qx / 1.9, GR * qy / 1.9).rgb; f += tm * u * u * 4.; n += tm * ((textureGrad(tFineN, vec3(p2, 0.), GR * qx / 1.9, GR * qy / 1.9).rg * 2. - 1.) * GR); }
        c *= mix(vec3(1.), f * mix(vec3(.80, .90, 1.05), vec3(1.16, 1.05, .84), clamp(f.g * .55, 0., 1.)), k * .72); rkN += vec3(n.x, 0., -n.y) * k * .45; }
      diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.96, .5, uWet);').replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(rkN, 0.)).xyz);').replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .67, .36) * texture2D(tLamp, vWp.xz / ${SIZE.toFixed(1)} + .5).r * uNight * 2.;`); air(s, true);
  };
  return m;
}

/** Tiling waves: height, and slope along both axes, 64 cells of 8 texels. */
function ripples(): THREE.DataTexture {
  const C = 64, N = 512, h = (i: number, j: number) => { const v = Math.sin((i % C) * 127.1 + (j % C) * 311.7) * 43758.5453; return v - Math.floor(v); }, d = new Uint16Array(N * N * 4), F = THREE.DataUtils.toHalfFloat;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const p = (x + .5) * C / N, q = (y + .5) * C / N, i = Math.floor(p), j = Math.floor(q), f = p - i, g = q - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), a = h(i, j), b = h(i + 1, j), c = h(i, j + 1), e = h(i + 1, j + 1), k = a - b - c + e, o = (y * N + x) * 4; d[o] = F(a + (b - a) * u + (c - a) * v + k * u * v); d[o + 1] = F(6 * f * (1 - f) * (b - a + k * v)); d[o + 2] = F(6 * g * (1 - g) * (c - a + k * u)); d[o + 3] = F(1); }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
const TN = CS / STEP;
interface Tile { ci: number; cj: number; ring: number[]; pos: THREE.BufferAttribute; nor: THREE.BufferAttribute; ag: THREE.BufferAttribute; geo: THREE.BufferGeometry[]; m: THREE.Mesh; lod: number; busy: boolean; y: number }
export class Terrain {
  group = new THREE.Group(); private mat = groundMaterial(); cells: THREE.InstancedMesh; private map!: MapId; private land!: Land; private grid: Tile[] | null = null; private faces: THREE.BufferAttribute[] = []; fine = 1; water: THREE.Mesh; private tShore: THREE.DataTexture; private shoreData = new Uint8Array(1024 * 1024 * 4); mirror = { tMir: { value: null as THREE.Texture | null }, uMir: { value: 0 }, uMirM: { value: new THREE.Matrix4() } }; heatData = new Uint8Array(GRID * GRID * 4); private urban = new Uint8Array(128 * 128);
  constructor() {
    const t = new THREE.DataTexture(this.heatData, GRID, GRID, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; heat.tHeat.value = t;
    const ub = new THREE.DataTexture(this.urban, 128, 128, THREE.RedFormat); ub.minFilter = ub.magFilter = THREE.LinearFilter; ub.needsUpdate = true; heat.tUrban.value = ub;
    this.tShore = new THREE.DataTexture(this.shoreData, 1024, 1024, THREE.RGBAFormat); this.tShore.minFilter = this.tShore.magFilter = THREE.LinearFilter;
    const w = new THREE.MeshStandardMaterial({ roughness: .06, metalness: 0, transparent: true, envMapIntensity: 1.25 }); w.onBeforeCompile = s => {
      Object.assign(s.uniforms, { tShore: { value: this.tShore }, tRip: { value: ripples() } }, this.mirror, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix * vec4(position, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
        varying vec3 vWp; uniform sampler2D tShore, tLamp, tMir; uniform float uTime, uNight, uMir; uniform mat4 uMirM;
        uniform sampler2D tRip; vec3 nd(vec2 p) { return texture2D(tRip, p / 64.).xyz; }   // height and slope of the ripples, from a table
        /** Ripples carried by the current: two copies drift downstream and take turns, so the pattern never stretches. */
        vec3 drift(vec2 p, vec2 fl, float sc, float per) { float t = uTime / per, a = fract(t), b = fract(t + .5); vec3 u = nd((p - fl * a * per) * sc + floor(t) * 17.3), w = nd((p - fl * b * per) * sc + floor(t + .5) * 31.7 + 5.1); return mix(u, w, abs(a * 2. - 1.)); }`)
        .replace('#include <map_fragment>', /* glsl */`vec4 sf = texture2D(tShore, vWp.xz / 12288. + .5); vec2 flow = (sf.gb * 255. - 128.) / 127. * 2.6; float sd = (sf.r * 255. - 200.) / 4.; float dep = clamp(-(sd - 6.) / 34., 0., 1.);
        float spd = length(flow); vec2 al = spd > .05 ? flow / spd : vec2(0., 1.); diffuseColor.rgb = mix(vec3(.16, .36, .30), vec3(.018, .098, .110), pow(dep, .45)) * (.84 + .32 * nd(vWp.xz * .009 + uTime * .01).x);
        float edge = smoothstep(.20, .02, dep), fo = smoothstep(.60, .92, drift(vWp.xz, flow, .55, 5.).x * .6 + drift(vWp.xz, flow, 1.9, 4.).x * .35 + edge * .42) * edge; float lane = smoothstep(.62, .86, (drift(vWp.xz - al * 1.3, flow, .48, 7.).x + drift(vWp.xz, flow, .48, 7.).x + drift(vWp.xz + al * 1.3, flow, .48, 7.).x) * .25 + drift(vWp.xz, flow, 1.4, 4.).x * .25) * smoothstep(.4, 1.6, spd) * .34 * smoothstep(420., 90., length(vViewPosition)); fo = max(fo * .75, lane); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.66, .72, .71), fo); diffuseColor.a = mix(.42, .97, smoothstep(0., .30, dep)); diffuseColor.a = max(diffuseColor.a, fo); vec3 wN = vec3(0., 1., 0.);`)
        .replace('#include <normal_fragment_maps>', /* glsl */`{ float dist = length(vViewPosition), k = 1. / (1. + dist * .0045); vec2 p = vWp.xz; mat2 r1 = mat2(.8, .6, -.6, .8), r2 = mat2(.28, .96, -.96, .28); vec2 p1 = r1 * p, p2 = r2 * p; vec2 g = nd(p * .031 + uTime * .05).yz * .05 + (nd(p1 * .13 - vec2(uTime * .13, -uTime * .07)).yz * r1) * .10 * (.35 + .65 * k) + drift(p, flow, .30, 7.).yz * .17 * k + (nd(p2 * .37 + vec2(uTime * .24, uTime * .15)).yz * r2) * .07 * k + drift(p, flow, .85, 5.).yz * .16 * k * k + (nd(p1 * 2.3 + uTime * .7).yz * r1) * .10 * k * k * k; g *= 1. - .5 * smoothstep(300., 1500., dist); wN = normalize(vec3(-g.x * .42, 1., -g.y * .42)); normal = normalize((viewMatrix * vec4(wN, 0.)).xyz); }`).replace('#include <opaque_fragment>', /* glsl */`{ vec3 vv = normalize(cameraPosition - vWp); float fr = .02 + .98 * pow(1. - clamp(dot(wN, vv), 0., 1.), 5.); fr = clamp(fr * 1.15 + .03, 0., 1.) * (1. - fo * .8);
          if (uMir > .5) { vec4 mp = uMirM * vec4(vWp, 1.); vec2 mu = mp.xy / mp.w + wN.xz * vec2(.55, 1.1) * clamp(18. / length(vViewPosition) + .05, .05, .30); vec3 mc = texture2D(tMir, clamp(mu, .002, .998)).rgb; outgoingLight = mix(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance, mc, fr) + reflectedLight.directSpecular; } diffuseColor.a = max(diffuseColor.a, fr); }
#include <opaque_fragment>`)
        .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += vec3(1., .67, .36) * texture2D(tLamp, vWp.xz / ${SIZE.toFixed(1)} + .5).r * uNight * .05;`); air(s);
    };
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(12288, 12288).rotateX(-Math.PI / 2), w); this.water.position.y = WATER_Y; this.water.receiveShadow = true; this.water.renderOrder = 1;
    const cg = new THREE.PlaneGeometry(7.3, 7.3).rotateX(-Math.PI / 2); this.cells = new THREE.InstancedMesh(cg, new THREE.MeshBasicMaterial({ transparent: true, opacity: .55, depthWrite: false, toneMapped: false }), 1); this.cells.visible = false; this.cells.frustumCulled = false; this.cells.renderOrder = 2;
    this.group.add(this.water, this.cells);
  }
  /** Density of the woods inside the map, 12 m cells, the densest of five points each. */
  private woods(map: MapId) {
    const N = 256, S = SIZE / N, D = new Uint8Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i + .5) * S - HALF, z = (j + .5) * S - HALF; let w = 0; for (const [a, b] of [[0, 0], [5, 5], [-5, 5], [5, -5], [-5, -5]]) w = Math.max(w, wood(map, x + a, z + b)); D[j * N + i] = Math.min(1, w) * 255; }
    heat.tWood.value?.dispose(); const t = heat.tWood.value = new THREE.DataTexture(D, N, N, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  }
  setMap(map: MapId, land: Land) {
    this.land = land; if (this.map === map && !this.grid && !land.on) return; if (this.map !== map) this.woods(map); this.map = map; this.grid = null; for (const o of [...this.group.children]) if (o.userData.ground) { this.group.remove(o); (o as THREE.Mesh).geometry.dispose(); }
    const N = 1024, S = 12288, D = new Float32Array(N * N), Q = this.shoreData; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) D[j * N + i] = shore(map, (i + .5) / N * S - S / 2, (j + .5) / N * S - S / 2);
    // red: distance from the bank; green and blue: the current, which follows the banks downstream and is strongest in the middle
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = j * N + i, s = D[o]; Q[o * 4] = Math.min(255, Math.max(0, 200 + 4 * s)); Q[o * 4 + 3] = 255; let fx = 0, fz = 0; if (s < 30 && i > 0 && j > 0 && i < N - 1 && j < N - 1) { const gx = D[o + 1] - D[o - 1], gz = D[o + N] - D[o - N], l = Math.hypot(gx, gz) || 1, v = (.25 + .75 * smooth(10, -30, s)) * (map === 'to' ? 1 - .85 * smooth(-45, -90, s) : 1) * (gx < 0 ? 1 : -1) / l; fx = gz * v; fz = -gx * v; } Q[o * 4 + 1] = 128 + 127 * fx; Q[o * 4 + 2] = 128 + 127 * fz; } this.tShore.needsUpdate = true;
    const mesh = (xs: number[], zs: number[], skip?: (i: number, j: number) => boolean) => {
      const nx = xs.length, nz = zs.length, pos = new Float32Array(nx * nz * 3), nor = new Float32Array(nx * nz * 3), ag = new Float32Array(nx * nz * 2), idx: number[] = [];
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const k = j * nx + i, x = xs[i], z = zs[j], h = height(map, x, z) - (land.on && Math.max(Math.abs(x), Math.abs(z)) < HALF + 1 ? 2.5 : 0), e = 3, dx = (height(map, x + e, z) - height(map, x - e, z)) / (2 * e), dz = (height(map, x, z + e) - height(map, x, z - e)) / (2 * e), l = Math.hypot(dx, 1, dz);
        pos.set([x, h + TOP, z], k * 3); nor.set([-dx / l, 1 / l, -dz / l], k * 3); ag.set([Math.min(60, Math.max(-40, shore(map, x, z))), Math.max(Math.abs(x), Math.abs(z)) > HALF ? fbm(x / 420, z / 420, 4) : 0], k * 2);
        if (i < nx - 1 && j < nz - 1 && !skip?.(i, j)) idx.push(k, k + nx, k + 1, k + 1, k + nx, k + nx + 1);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aG', new THREE.BufferAttribute(ag, 2)); g.setIndex(idx); const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; m.renderOrder = 1; m.userData.ground = true; this.group.add(m);
    };
    if (land.on) this.tiles(); else for (let cj = 0; cj < CH; cj++) for (let ci = 0; ci < CH; ci++) {
      const x0 = -HALF + ci * CS, z0 = -HALF + cj * CS; let flat = true; for (let j = 0; j <= 24 && flat; j++) for (let i = 0; i <= 24; i++) if (shore(map, x0 + i * CS / 24, z0 + j * CS / 24) < 60) { flat = false; break; }
      const n = flat ? 4 : CN, xs = Array.from({ length: n + 1 }, (_, i) => x0 + i * CS / n), zs = Array.from({ length: n + 1 }, (_, i) => z0 + i * CS / n); mesh(xs, zs);
    }
    const ax: number[] = []; for (let v = 6100, s = 420; v > HALF + 40; v -= s, s = Math.max(46, s * .86)) ax.push(-v); for (let i = 0; i <= 64; i++) ax.push(-HALF + i * SIZE / 64); for (const v of ax.filter(q => q < -HALF - 1).reverse()) ax.push(-v);
    const B = HALF + .1 - (land.on ? SIZE / 64 : 0); mesh(ax, ax, (i, j) => ax[i] >= -B && ax[i + 1] <= B && ax[j] >= -B && ax[j + 1] <= B);
  }
  /** Uneven ground: 64 tiles on the 4 m grid, each drawn at one of three levels of detail, with a skirt that hides the seams. */
  private tiles() {
    const n = TN, W = n + 1, ring: number[] = []; for (let i = 0; i < n; i++) ring.push(i); for (let j = 0; j < n; j++) ring.push(j * W + n); for (let i = n; i > 0; i--) ring.push(n * W + i); for (let j = n; j > 0; j--) ring.push(j * W);
    if (!this.faces.length) this.faces = [1, 2, 4].map(s => { const I: number[] = []; for (let j = 0; j < n; j += s) for (let i = 0; i < n; i += s) { const k = j * W + i; I.push(k, k + s * W, k + s, k + s, k + s * W, k + s * W + s); } for (let i = 0; i < ring.length; i += s) { const a = i, b = (i + s) % ring.length; I.push(ring[a], ring[b], W * W + a, ring[b], W * W + b, W * W + a); } return new THREE.BufferAttribute(new Uint16Array(I), 1); });
    this.grid = []; for (let cj = 0; cj < CH; cj++) for (let ci = 0; ci < CH; ci++) {
      const N = W * W + ring.length, pos = new THREE.BufferAttribute(new Float32Array(N * 3), 3), nor = new THREE.BufferAttribute(new Float32Array(N * 3), 3), ag = new THREE.BufferAttribute(new Float32Array(N * 2), 2), geo = this.faces.map(f => { const g = new THREE.BufferGeometry(); g.setAttribute('position', pos); g.setAttribute('normal', nor); g.setAttribute('aG', ag); g.setIndex(f); g.boundingSphere = new THREE.Sphere(); return g; }), m = new THREE.Mesh(geo[2], this.mat), t: Tile = { ci, cj, ring, pos, nor, ag, geo, m, lod: 2, busy: false, y: 0 };
      for (let k = 0; k < N; k++) { const v = k < W * W ? k : ring[k - W * W], x = -HALF + ci * CS + (v % W) * STEP, z = -HALF + cj * CS + Math.floor(v / W) * STEP; pos.setXYZ(k, x, 0, z); ag.setXY(k, Math.min(60, Math.max(-40, shore(this.map, x, z))), 0); }
      m.receiveShadow = true; m.renderOrder = 1; m.userData.ground = true; m.userData.tile = true; this.group.add(m); this.grid.push(t); this.lift(t, 0, 0, n, n);
    }
  }
  /** Copies finished heights into a tile, from vertex i0, j0 to i1, j1. */
  private lift(t: Tile, i0: number, j0: number, i1: number, j1: number) {
    const W = TN + 1, T = this.land.top, a0 = t.ci * TN, b0 = t.cj * TN, P = t.pos.array as Float32Array, N = t.nor.array as Float32Array, at = (a: number, b: number) => a < 0 || b < 0 || a >= LN || b >= LN ? height(this.map, a * STEP - HALF, b * STEP - HALF) : T[b * LN + a];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = (j * W + i) * 3, a = a0 + i, b = b0 + j, dx = (at(a + 1, b) - at(a - 1, b)) / (2 * STEP), dz = (at(a, b + 1) - at(a, b - 1)) / (2 * STEP), l = Math.hypot(dx, 1, dz); const sl = Math.hypot(dx, dz); P[k + 1] = T[b * LN + a] + TOP + (sl > .5 && i > 0 && j > 0 && i < TN && j < TN ? (noise(a * .83, b * .83) - .5) * 1.7 * Math.min(1, (sl - .5) * 3) : 0); N[k] = -dx / l; N[k + 1] = 1 / l; N[k + 2] = -dz / l; }
    let lo = 1e9, hi = -1e9; for (let k = 1; k < W * W * 3; k += 3) { if (P[k] < lo) lo = P[k]; if (P[k] > hi) hi = P[k]; } t.ring.forEach((v, i) => { const k = (W * W + i) * 3; P[k + 1] = P[v * 3 + 1] - 5; N[k] = N[v * 3]; N[k + 1] = N[v * 3 + 1]; N[k + 2] = N[v * 3 + 2]; });
    t.y = (lo + hi) / 2; for (const g of t.geo) { g.boundingSphere!.center.set(-HALF + (t.ci + .5) * CS, t.y, -HALF + (t.cj + .5) * CS); g.boundingSphere!.radius = Math.hypot(CS * .71, (hi - lo) / 2 + 5); } t.pos.needsUpdate = t.nor.needsUpdate = true;
  }
  /** Follows changes of the ground. */
  reshape(R: Rect[]) {
    if (!this.grid) { this.setMap(this.map, this.land); return; } for (const t of this.grid) { let i0 = 1e9, j0 = 1e9, i1 = -1, j1 = -1; for (const r of R) { const c = (v: number, o: number) => (v + HALF) / STEP - o * TN, a = Math.max(0, Math.floor(c(r[0], t.ci)) - 1), b = Math.max(0, Math.floor(c(r[1], t.cj)) - 1), d = Math.min(TN, Math.ceil(c(r[2], t.ci)) + 1), e = Math.min(TN, Math.ceil(c(r[3], t.cj)) + 1); if (a > d || b > e) continue; i0 = Math.min(i0, a); j0 = Math.min(j0, b); i1 = Math.max(i1, d); j1 = Math.max(j1, e); } if (i1 >= i0) this.lift(t, i0, j0, i1, j1); }
  }
  /** Nearer tiles are drawn finer, and those with streets for longer. */
  update(cam: THREE.Vector3) { if (!this.grid) return; for (const t of this.grid) { const d = Math.hypot(-HALF + (t.ci + .5) * CS - cam.x, -HALF + (t.cj + .5) * CS - cam.z, cam.y - t.y) - CS * .6, k = this.fine * (t.busy ? 2.4 : 1), l = d < 420 * k ? 0 : d < 1100 * k ? 1 : 2; if (l !== t.lod) { t.lod = l; t.m.geometry = t.geo[l]; } } }
  /** Where the town is: farmland gives way to grass around streets. */
  town(g: Game) { const S = SIZE / 128, a = new Float32Array(128 * 128); for (const e of g.net.all()) { if (g.net.type(e).cat === 'palya' || g.net.type(e).rail) continue; for (let i = 0; i <= e.n; i++) { const x = (e.px[i] + HALF) / S, z = (e.pz[i] + HALF) / S; for (let q = -5; q <= 5; q++) for (let p = -5; p <= 5; p++) { const X = Math.floor(x) + p, Z = Math.floor(z) + q; if (X < 0 || Z < 0 || X > 127 || Z > 127) continue; const d = Math.hypot(X + .5 - x, Z + .5 - z); a[Z * 128 + X] = Math.max(a[Z * 128 + X], 1.6 - d * .42); } } } for (let i = 0; i < a.length; i++) this.urban[i] = Math.min(1, Math.max(0, a[i])) * 255; heat.tUrban.value!.needsUpdate = true; if (this.grid) for (const t of this.grid) t.busy = false; if (this.grid) for (const e of g.net.all()) for (let i = 0; i <= e.n; i += 3) { const x = Math.floor((e.px[i] + HALF) / CS), z = Math.floor((e.pz[i] + HALF) / CS); if (x >= 0 && z >= 0 && x < CH && z < CH) this.grid[z * CH + x].busy = true; } }
  /** Zoning cells beside the roads. */
  showCells(g: Game, on: boolean) {
    this.cells.visible = on; if (!on) return;
    let n = 0; for (const e of g.net.all()) for (const c of e.cols) n += c.n;
    if (n > this.cells.instanceMatrix.count) { const m = new THREE.InstancedMesh(this.cells.geometry, this.cells.material, Math.ceil(n * 1.4)); m.frustumCulled = false; m.renderOrder = 2; this.group.remove(this.cells); this.cells.dispose(); this.cells = m; this.group.add(m); }
    const M = new THREE.Matrix4(), L = g.net.land, X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), col = ZONE_IDS.map(z => new THREE.Color(ZONES[z].color)), none = new THREE.Color('#dfe6e2'); let k = 0;
    for (const e of g.net.all()) for (const c of e.cols) { const rot = Math.atan2(c.nx, c.nz); for (let j = 0; j < c.n; j++) { const [x, z] = g.net.cell(c, j), v = g.zoneOf(x, z); if (L.on) { Y.set((L.y(x - 3, z) - L.y(x + 3, z)) / 6, 1, (L.y(x, z - 3) - L.y(x, z + 3)) / 6).normalize(); X.set(Math.cos(rot), 0, -Math.sin(rot)).addScaledVector(Y, -Y.x * Math.cos(rot) + Y.z * Math.sin(rot)).normalize(); Z.crossVectors(X, Y); M.makeBasis(X, Y, Z).setPosition(x, L.y(x, z) + .22, z); } else M.makeRotationY(rot).setPosition(x, .16, z); this.cells.setMatrixAt(k, M); this.cells.setColorAt(k++, v ? col[v - 1] : none); } }
    this.cells.count = k; this.cells.instanceMatrix.needsUpdate = true; if (this.cells.instanceColor) this.cells.instanceColor.needsUpdate = true;
  }
  /** Colour the ground by a value per grid cell; null clears the overlay. */
  overlay(fn: ((i: number, x: number, z: number) => [number, number, number, number]) | null) {
    heat.uHeat.value = fn ? 1 : 0; if (!fn) return; const S = SIZE / GRID;
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) { const [r, g, b, a] = fn(j * GRID + i, (i + .5) * S - HALF, (j + .5) * S - HALF); this.heatData.set([r, g, b, a], (j * GRID + i) * 4); } heat.tHeat.value!.needsUpdate = true;
  }
}
/** Density of wild trees at a point, 0..1. */
export function wood(map: MapId, x: number, z: number): number { const s = shore(map, x, z); if (s < 9 || height(map, x, z) > 260) return 0; const f = fbm(x / 420, z / 420, 4), out = Math.max(Math.abs(x), Math.abs(z)) > HALF; return Math.min(1, Math.max(0, (f - (out ? .42 : .5)) * 7)) + (s < 34 && s > 11 ? .22 : 0) + (noise(x / 23, z / 23) > .86 ? .3 : 0) + (map === 'dombos' && !out ? Math.min(.75, Math.max(0, Math.hypot(height(map, x + 6, z) - height(map, x - 6, z), height(map, x, z + 6) - height(map, x, z - 6)) / 12 - .13) * 7) : 0); }
