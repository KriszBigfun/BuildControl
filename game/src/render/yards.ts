// The land between houses: every stretch of street front gets a parcel behind it with a lawn, a vegetable plot, an orchard or a hedge.
import * as THREE from 'three';
import cardUrl from '../assets/fu.webp';
import { DEF } from '../data/buildings';
import type { Spot } from '../geo/geo';
import type { Game } from '../sim/game';
import { HALF, noise, shore, SIZE } from '../sim/map';
import { ras, right } from '../sim/net';
import { air, U } from './material';
import { FIELD, heat, wood } from './terrain';

const N = 1024, S = SIZE / N, C = 256, CS = SIZE / C, DEEP = 54, VERGE = 13;
const h1 = (n: number) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
export class Yards {
  /** r garden soil, g lawn tone (above .8 gravel), b hedge line, a strength */
  data = new Uint8Array(N * N * 4); spots: Spot[] = []; private tex: THREE.DataTexture; private id = new Int32Array(N * N); private d = new Float32Array(N * N); private home = new Uint8Array(C * C); private work = new Uint8Array(C * C);
  constructor() { const t = this.tex = new THREE.DataTexture(this.data, N, N, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; heat.tYard.value = t; }
  update(g: Game) {
    const { id, d, home, work, data } = this, net = g.net; id.fill(0); d.fill(1e9); home.fill(0); work.fill(0); data.fill(0); this.spots = [];
    for (const b of g.all()) { const D = DEF[b.def], a = D.cat === 'ipar' && D.zone !== 'A' ? work : D.cat === 'park' || D.zone === 'A' || D.cat === 'kozmu' ? null : home; if (!a) continue; const r = 34 + Math.max(D.lot[0], D.lot[1]) * 4, n = Math.ceil(r / CS), ci = Math.floor((b.x + HALF) / CS), cj = Math.floor((b.z + HALF) / CS); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const x = ci + i, z = cj + j; if (x >= 0 && z >= 0 && x < C && z < C && Math.hypot(i, j) * CS <= r) a[z * C + x] = 1; } }
    const px = (x: number, z: number) => { const i = Math.floor((x + HALF) / S), j = Math.floor((z + HALF) / S); return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i; };
    const free = (x: number, z: number) => { const k = ras(x, z); return k >= 0 && !net.road[k] && !net.bld[k]; };
    for (const e of net.all()) {
      const T = net.type(e), open = T.cat === 'palya' || T.rail, wide = 15 + h1(e.id) * 7;
      for (let s = 0; s <= e.len; s += 2.2) { const p = net.at(e, s); if (net.land.on ? Math.abs(p.y - net.land.y(p.x, p.z)) > 1 : p.y > 1) continue; const [rx, rz] = right(p.dx, p.dz), lot = Math.floor(s / wide); for (const sd of [-1, 1]) for (let q = 0; q < (open ? T.width / 2 + VERGE : DEEP); q += 2.2) {
        const x = p.x + rx * sd * q, z = p.z + rz * sd * q, k = px(x, z); if (k < 0) break; if (q < T.width / 2 + VERGE) { const i = k % N, cx = (i + .5) * S - HALF, cz = ((k - i) / N + .5) * S - HALF, D = Math.abs((cx - p.x) * rx + (cz - p.z) * rz), v = 110 * Math.min(1, Math.max(0, (T.width / 2 + VERGE - 3 - D) / 8)); if (v > data[k * 4 + 3]) data[k * 4 + 3] = v; } if (open || q < T.width / 2 + 1.4) continue; const c = Math.floor((z + HALF) / CS) * C + Math.floor((x + HALF) / CS); if (!home[c] && !work[c]) continue; const r = ras(x, z); if (net.road[r] && q > T.width / 2 + 6) break; if (d[k] <= q) continue; d[k] = q; id[k] = (e.id * 128 + lot * 2 + (sd > 0 ? 1 : 0)) * 2 + (home[c] ? 0 : 1) + 2; } }
    }
    for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
      const k = j * N + i, m = id[k]; if (!m) continue; const x = (i + .5) * S - HALF, z = (j + .5) * S - HALF; if (shore(g.map, x, z) < 12) continue; const h = h1(m * .731), v = h1(k * .377), works = m & 1, a = k * 4, open = free(x, z) && free(x + 2.4, z) && free(x - 2.4, z) && free(x, z + 2.4) && free(x, z - 2.4), edge = (id[k + 1] && id[k + 1] !== m) || (id[k + N] && id[k + N] !== m); data[a + 3] = 255;
      if (works) { data[a + 1] = 255; if (open && edge && v < .16) this.spots.push({ x, z, kind: v < .05 ? 0 : 3, s: .8 + v * 2 }); continue; }
      const deep = d[k] > 21; data[a + 1] = 20 + h * 165; if (h > .86) data[a + 1] = 120 + v * 70;
      if (edge) { if (h > .22) data[a + 2] = 255; if (open && h > .4 && v > .12) this.spots.push({ x: x + S * .5, z: z + S * .5, kind: 3, s: .72 + v * .4 }); else if (open && v < .035) this.spots.push({ x, z, kind: 0, s: .62 + h * .3 }); continue; }
      if (!open || !deep) { if (open && v < .012) this.spots.push({ x, z, kind: v < .006 ? 3 : 1, s: .6 + v * 20 }); continue; }
      if (h < .3) { if (((i >> 1) + (j >> 1)) % 2) data[a] = 255; else data[a] = 210; if (v < .012) this.spots.push({ x, z, kind: 1, s: .5 }); }                                       // vegetables
      else if (h < .52) { if (i % 2 && j % 2 && v < .88) this.spots.push({ x: x + (v - .4) * 1.6, z: z + (h1(k * 1.31) - .5) * 1.6, kind: 1, s: .36 + v * .16 }); }                        // orchard
      else if (h < .8) { if (v < .034) this.spots.push({ x, z, kind: v < .007 ? 2 : 0, s: .56 + h1(k) * .32 }); else if (v < .06) this.spots.push({ x, z, kind: 3, s: .7 + h1(k) * .7 }); }   // garden
      else if (v < .1) this.spots.push({ x, z, kind: v < .05 ? 0 : v < .06 ? 2 : 1, s: .6 + h1(k) * .45 });                                                                              // small wood
    }
    this.tex.needsUpdate = true;
  }
}

/** What grows around the camera: lawn tufts, meadow grass, wild flowers, ferns in the woods, reeds on the banks, wheat on the fields. */
export class Grass {
  mesh: THREE.Mesh; on = true; private at = new THREE.Vector3(1e9, 0, 0); private v = -1; cap = 13000; private buf = new THREE.InstancedInterleavedBuffer(new Float32Array(13000 * 8), 8); private mat: THREE.MeshStandardMaterial;
  constructor() {
    const g = new THREE.InstancedBufferGeometry(), pos: number[] = [], uv: number[] = [], idx: number[] = []; for (let k = 0; k < 3; k++) { const a = k * 1.047 + .2, cx = Math.cos(a) * .5, cz = Math.sin(a) * .5, b = k * 4; pos.push(-cx, 0, -cz, cx, 0, cz, cx, 1, cz, -cx, 1, -cz); uv.push(0, 0, 1, 0, 1, 1, 0, 1); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); this.buf.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', new THREE.InterleavedBufferAttribute(this.buf, 4, 0)); g.setAttribute('aQ', new THREE.InterleavedBufferAttribute(this.buf, 4, 4)); g.instanceCount = 0;
    const t = new THREE.TextureLoader().load(cardUrl); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = this.mat = new THREE.MeshStandardMaterial({ alphaTest: .4, side: THREE.DoubleSide, roughness: 1, envMapIntensity: .7 });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U, heat, { tCard: { value: t } });
      s.vertexShader = s.vertexShader.replace('#include <common>', /* glsl */`#include <common>
        attribute vec4 aP, aQ; varying vec2 vC; varying vec3 vWp; varying float vH, vR; flat varying float vK; uniform float uTime, uSnow; uniform sampler2D tUrban, tYard, tWood;${FIELD}`).replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
        { const vec2 SZ[8] = vec2[](vec2(.95, .42), vec2(1.15, .92), vec2(1.55, .95), vec2(1.7, 2.5), vec2(1.1, .78), vec2(1.75, .86), vec2(1.1, .80), vec2(.85, .50));   // width and height of each card, metres
          float kd = aQ.x, s = aP.w, hh, e; vec2 fr; if (aQ.z > 24. && kd != 3. && aP.y < 40.) { float f = field(aP.xz, hh, e, fr) * step(1.6, e) * (1. - step(.26, texture2D(tYard, aP.xz / ${SIZE.toFixed(1)} + .5).a)) * step(texture2D(tWood, aP.xz / ${SIZE.toFixed(1)} + .5).r, .07) * step(aQ.w, .4); if (f > .5) { if (hh < .3 || hh > .64 && hh < .8) { kd = 5.; s = min(1.05, s * 1.25); } else if (hh < .5 || hh >= .8) { kd = 0.; s *= .8; } else s = 0.; } }
          s *= kd == 5. ? 1. - smoothstep(.10, .45, uSnow) : kd == 3. ? 1. : 1. - smoothstep(.1, .7, uSnow); int k = int(kd + .5); vK = kd; vH = position.y; vR = fract(aQ.y * 3.71); float c = cos(aQ.y), d = sin(aQ.y); vec3 p = position * vec3(SZ[k].x, SZ[k].y, SZ[k].x) * s; p.xz = vec2(c * p.x + d * p.z, c * p.z - d * p.x); float gust = sin(uTime * 1.5 + aP.x * .21 + aP.z * .17) * .6 + sin(uTime * 3.1 + aP.x * .9 + aP.z * .7) * .4, bow = vH * vH * p.y * .16; p.xz += vec2(gust * bow, gust * bow * .4); transformed = aP.xyz + p; vWp = transformed; vC = (vec2(mod(kd, 4.), 1. - floor(kd / 4.)) + uv * vec2(.98, .985) + vec2(.01, .006)) / vec2(4., 2.); }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vC; varying vec3 vWp; varying float vH, vR; flat varying float vK; uniform sampler2D tCard, tLamp; uniform float uSnow, uFade, uAutumn, uNight, uTime;')
        .replace('#include <map_fragment>', /* glsl */`vec4 cd = texture2D(tCard, vC); diffuseColor = cd; float lw = step(vK, 1.5), leaf = step(.012, cd.g - cd.r) * step(abs(vK - 5.), .5) * -1. + step(.012, cd.g - cd.r); diffuseColor.rgb *= mix(1.25, 1.85, vH) * (.82 + .36 * vR); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.165, .248, .072) * (.72 + .36 * vR + .25 * vH), max(leaf, 0.) * mix(.40, .70, lw) * mix(1., .72, vH)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.172, .258, .080) * (.85 + .25 * vR), max(leaf, 0.) * smoothstep(20., 110., length(vViewPosition)) * .8); // the foot of a tuft takes the colour of the ground diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.4, .6, .1))) * vec3(1.35, 1.0, .42), uAutumn * .55); if (abs(vK - 5.) < .5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.60, .48, .17) * (.62 + .42 * vH) * (.92 + .16 * vR), .62);   // ears of wheat keep to the colour of their field
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36, .29, .17) * (.5 + .7 * vH), smoothstep(.1, .5, uSnow) * .8); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.60, .65, .74), uSnow * .5 * vH); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42), uFade * .7);`)
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal), nonPerturbedNormal = normal; float faceDirection = 1.;').replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb * (vec3(1., .67, .36) * texture2D(tLamp, vWp.xz / ${SIZE.toFixed(1)} + .5).r * uNight * 1.7 + vH * uGlowC * pow(max(dot(normalize(vWp - cameraPosition), uSunD), 0.), 4.) * .7);`); air(s, true); };
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
  }
  style(soft: boolean) { if (this.mat.alphaToCoverage !== soft) { this.mat.alphaToCoverage = soft; this.mat.needsUpdate = true; } }
  /** Rebuilt when the camera has moved; `version` changes with the town. */
  update(g: Game, y: Yards, p: THREE.Vector3, dist: number, version: number) {
    const show = this.on && dist < 190; this.mesh.visible = show; if (!show || (this.v === version && this.at.distanceTo(p) < 9)) return; this.at.copy(p); this.v = version;
    const R = 78, st = 1.2, L = g.net.land, A = this.buf.array as Float32Array, n0 = Math.floor((p.x - R) / st), m0 = Math.floor((p.z - R) / st), W = Math.ceil(2 * R / st); let k = 0;
    for (let j = 0; j < W && k < this.cap; j++) for (let i = 0; i < W && k < this.cap; i++) {
      const a = n0 + i, b = m0 + j, r = h1(a * 1.37 + b * 57.3), x = (a + h1(r * 91)) * st, z = (b + h1(r * 47)) * st, D = Math.hypot(x - p.x, z - p.z); if (D > R) continue; const q = ras(x, z); if (q < 0 || g.net.road[q] || g.net.bld[q]) continue;
      const sh = shore(g.map, x, z), gy = L.y(x, z), r2 = h1(r * 771), clump = noise(x / 13 + 40, z / 13), fade = Math.min(1, (R - D) / 16); let kind = 0, s = .75 + r2 * .5;
      if (sh < 11) { if (sh < -3.4 || sh > 5 || clump < .52 || r > .85) continue; kind = 3; }
      else {
        const c = (Math.floor((z + HALF) / S) * N + Math.floor((x + HALF) / S)) * 4, soil = y.data[c], works = y.data[c + 1] > 205, yard = y.data[c + 3] > 180, mown = yard && !works && y.data[c + 2] < 90;
        if (soil > 90) { if (r > .42) continue; kind = r2 < .75 ? 7 : 4; s *= .75; }
        else if (works) { if (r > .16) continue; kind = r2 < .6 ? 1 : 7; s *= .8; }
        else if (mown) { if (r > .30) continue; s *= .55; if (r2 > .93) { kind = 7; s *= .8; } }
        else { const w = wood(g.map, x, z); if (w > .42) { if (r > .5) continue; kind = r2 < .5 ? 2 : r2 < .75 ? 7 : 1; } else { const bloom = noise(x / 31 - 9, z / 31); kind = clump > .56 ? 1 : 0; if (bloom > .60 && r2 > .55) kind = noise(x / 90, z / 90 + 5) > .5 ? 4 : 6; else if (r2 > .95) kind = 7; else if (r2 < .02) kind = 6; if (yard) { kind = 0; } } }
      }
      const o = k++ * 8; A[o] = x; A[o + 1] = gy - .13; A[o + 2] = z; A[o + 3] = s * fade; A[o + 4] = kind; A[o + 5] = r * 40; A[o + 6] = sh; A[o + 7] = L.on ? Math.hypot(L.y(x + 1.5, z) - gy, L.y(x, z + 1.5) - gy) / 1.5 : 0;
    }
    (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = k; this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, k * 8); this.buf.needsUpdate = true;
  }
}
