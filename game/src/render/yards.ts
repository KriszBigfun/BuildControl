// The land between houses: every stretch of street front gets a parcel behind it with a lawn, a vegetable plot, an orchard or a hedge.
import * as THREE from 'three';
import { DEF } from '../data/buildings';
import type { Spot } from '../geo/geo';
import type { Game } from '../sim/game';
import { HALF, shore, SIZE } from '../sim/map';
import { ras, right } from '../sim/net';
import { heat } from './terrain';

const N = 1024, S = SIZE / N, C = 256, CS = SIZE / C, DEEP = 54;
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
      for (let s = 0; s <= e.len; s += 2.2) { const p = net.at(e, s); if (net.land.on ? Math.abs(p.y - net.land.y(p.x, p.z)) > 1 : p.y > 1) continue; const [rx, rz] = right(p.dx, p.dz), lot = Math.floor(s / wide); for (const sd of [-1, 1]) for (let q = T.width / 2 + 1.4; q < (open ? T.width / 2 + 9 : DEEP); q += 2.2) {
        const x = p.x + rx * sd * q, z = p.z + rz * sd * q, k = px(x, z); if (k < 0) break; if (q < T.width / 2 + 9) data[k * 4 + 3] = 110; if (open) continue; const c = Math.floor((z + HALF) / CS) * C + Math.floor((x + HALF) / CS); if (!home[c] && !work[c]) continue; const r = ras(x, z); if (net.road[r] && q > T.width / 2 + 6) break; if (d[k] <= q) continue; d[k] = q; id[k] = (e.id * 128 + lot * 2 + (sd > 0 ? 1 : 0)) * 2 + (home[c] ? 0 : 1) + 2; } }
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

/** Tufts of grass and wild flowers around the camera. */
export class Grass {
  mesh: THREE.InstancedMesh; on = true; private at = new THREE.Vector3(1e9, 0, 0); private v = -1;
  constructor(mat: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!; for (let i = 0; i < 74; i++) { const a = h1(i) * 124 + 2, t = a + (h1(i + 90) - .5) * 46, H = 40 + h1(i + 30) * 82, l = 150 + h1(i + 60) * 105, w = 2.2 + h1(i + 7) * 2; x.fillStyle = `rgb(${l | 0},${l | 0},${l * .84 | 0})`; x.beginPath(); x.moveTo(a - w, 128); x.quadraticCurveTo(a, 128 - H * .6, t, 128 - H); x.quadraticCurveTo(a + w, 128 - H * .5, a + w, 128); x.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const g = new THREE.BufferGeometry(), pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = []; for (let k = 0; k < 3; k++) { const a = k * 1.047, cx = Math.cos(a) * .5, cz = Math.sin(a) * .5, b = k * 4; pos.push(-cx, 0, -cz, cx, 0, cz, cx, .5, cz, -cx, .5, -cz); uv.push(0, 0, 1, 0, 1, 1, 0, 1); for (let i = 0; i < 4; i++) nor.push(0, 1, 0); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    this.mesh = new THREE.InstancedMesh(g, mat(new THREE.MeshStandardMaterial({ map: t, alphaTest: .4, side: THREE.DoubleSide, roughness: 1, envMapIntensity: .6 })), 9000); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
  }
  /** Rebuilt when the camera has moved; `version` changes with the town. */
  update(g: Game, y: Yards, p: THREE.Vector3, dist: number, version: number) {
    const show = this.on && dist < 170; this.mesh.visible = show; if (!show || (this.v === version && this.at.distanceTo(p) < 9)) return; this.at.copy(p); this.v = version; const R = 72, st = 1.35, M = new THREE.Matrix4(), col = new THREE.Color(), n0 = Math.floor((p.x - R) / st), m0 = Math.floor((p.z - R) / st), W = Math.ceil(2 * R / st); let k = 0;
    for (let j = 0; j < W && k < 9000; j++) for (let i = 0; i < W && k < 9000; i++) {
      const a = n0 + i, b = m0 + j, r = h1(a * 1.37 + b * 57.3), x = (a + h1(r * 91)) * st, z = (b + h1(r * 47)) * st, D = Math.hypot(x - p.x, z - p.z); if (D > R || r > .62) continue; const q = ras(x, z); if (q < 0 || g.net.road[q] || g.net.bld[q] || shore(g.map, x, z) < 10) continue;
      const c = (Math.floor((z + HALF) / S) * N + Math.floor((x + HALF) / S)) * 4, soil = y.data[c], works = y.data[c + 1] > 205, mown = y.data[c + 3] > 180 && !works && y.data[c + 2] < 90; if (soil > 90 ? r > .3 : works ? r > .12 : mown && r > .34) continue; const s = (mown && soil < 90 ? .42 : .85) * (.6 + h1(r * 13) * .7) * Math.min(1, (R - D) / 14), an = r * 40, cs = Math.cos(an) * s * 1.2, sn = Math.sin(an) * s * 1.2; M.set(cs, 0, sn, x, 0, s * .9, 0, g.net.land.y(x, z) - .12, -sn, 0, cs, z, 0, 0, 0, 1); this.mesh.setMatrixAt(k, M);
      const f = h1(r * 771), w = .75 + h1(r * 5) * .5; if (f > .965 && !mown) col.setRGB(...([[.9, .75, .12], [.85, .85, .8], [.55, .2, .5], [.8, .15, .12]][Math.floor(h1(r * 3) * 4)] as [number, number, number])); else col.setRGB(.42 * w, .84 * w, .17 * w); this.mesh.setColorAt(k++, col);
    }
    this.mesh.count = k; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true;
  }
}
