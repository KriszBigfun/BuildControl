// A small photo studio: pictures of one person for the resident cards and for making the player's own character.
import * as THREE from 'three';
import { Crowd } from './crowd';
import { link, ROWS } from './figures';
import { look, type Look } from './looks';
import { U } from './material';
import { DO } from './rig';

export type Crop = 'fej' | 'fel' | 'egesz';
const FRAME: Record<Crop, [number, number]> = { fej: [1.62, .20], fel: [1.36, .48], egesz: [.90, .98] };
/** Half floats of the render target to the eight bits of a canvas. */
let lut: Uint8ClampedArray | null = null;
const table = () => { if (!lut) { lut = new Uint8ClampedArray(65536); for (let i = 0; i < 65536; i++) { const v = i & 0x8000 ? 0 : THREE.DataUtils.fromHalfFloat(i), x = Number.isFinite(v) ? v * 1.06 : 9, c = Math.min(1, x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14) * .92 + Math.min(x, 1) * .08); lut[i] = 255 * (c < .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055); } } return lut; };

export class Studio {
  private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(20, 1, .1, 60); private crowd = new Crowd(ROWS - 1, 1); private rt: THREE.WebGLRenderTarget | null = null; private buf = new Uint16Array(0); private gait = { ph: 1.3, amp: 0, pose: 0, take: 1 };
  constructor(private gl: THREE.WebGLRenderer) { link.gl = gl;
    const key = new THREE.DirectionalLight(0xfff1df, 2.5), rim = new THREE.DirectionalLight(0xcfe0ff, 1.2); key.position.set(2.2, 3.4, 4); rim.position.set(-3, 2.5, -2.5); this.scene.add(new THREE.HemisphereLight(0xe6eefc, 0x9c8f80, 1.9), key, rim, key.target, rim.target, this.crowd.group);
  }
  /** Pictures of eight seated people from the front, the side and the back: what one sees through the windows of cars and buses. */
  seats() {
    const S = 128, cv = document.createElement('canvas'), one = document.createElement('canvas'); cv.width = S * 8; cv.height = S * 4; one.width = one.height = S; const x = cv.getContext('2d')!, keep = this.cam;
    const o = new THREE.OrthographicCamera(-.55, .55, .55, -.55, .1, 20); this.cam = o as unknown as THREE.PerspectiveCamera;
    for (let i = 0; i < 8; i++) { const k = { ...look({ seed: 311 + i * 97, sex: i % 2 ? 'f' : 'n', age: [31, 27, 48, 39, 22, 64, 56, 70][i] }), k: 1 }; for (let v = 0; v < 3; v++) { this.sit = v; this.shoot(k, one, 'fel', [0, Math.PI / 2, Math.PI][v], 1 + i, DO.ul, 0, 0); x.drawImage(one, i * S, v * S); }
      o.left = o.bottom = -.95; o.right = o.top = .95; this.sit = 3; this.shoot({ ...k, k: 1 }, one, 'egesz', [.35, -.5, .1, 2.6, -.2, .6, -.7, .25][i], 1 + i, 0, 0, 0); x.drawImage(one, i * S, 3 * S); o.left = o.bottom = -.55; o.right = o.top = .55; }   // and standing, for the rooms behind windows
    this.sit = -1; this.cam = keep; const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; U.tSeat.value?.dispose(); U.tSeat.value = t; U.uSeat.value = 1; return cv;
  }
  private sit = -1; private last = 0;
  /** Draws somebody on a canvas; somebody new does not have to get up from where the last one sat. `yaw` turns them, `still` is the time of their little movements. */
  shoot(k: Look, canvas: HTMLCanvasElement, crop: Crop = 'fel', yaw = .35, time = 0, what = 0, amp = 0, ph = 1.3): boolean {
    const w = canvas.width, h = canvas.height, gl = this.gl; if (!this.rt || this.rt.width !== w || this.rt.height !== h) { this.rt?.dispose(); this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }); this.buf = new Uint16Array(w * h * 4); }
    const [cy, half] = FRAME[crop], s = crop === 'egesz' ? 1 : k.k, d = half * s / Math.tan(10 * Math.PI / 180), child = k.k < .8 && crop === 'egesz' ? k.k * 1.12 : 1; if (this.sit >= 0) { this.cam.position.set(0, this.sit === 3 ? .93 : .905, 5); this.cam.rotation.set(0, 0, 0); this.cam.updateProjectionMatrix(); } else { this.cam.aspect = w / h; this.cam.position.set(0, cy * s * child + (crop === 'egesz' ? .28 : .05), d * Math.max(child, .7)); this.cam.lookAt(0, cy * s * child, 0); this.cam.updateProjectionMatrix(); }
    const now = U.uTime.value; U.uTime.value = time; if (what !== this.gait.pose || time <= this.last) this.gait = { ph, amp, pose: what, take: 1 }; else Object.assign(this.gait, { ph, amp }); this.last = time; this.crowd.begin(); this.crowd.put(k, 0, 0, 0, 0, Math.sin(yaw), Math.cos(yaw), 1, this.gait); this.crowd.end();
    const u = [U.uSnow, U.uWet, U.uNight, U.uHaze, U.uCloudS], keep = u.map(q => q.value); u.forEach(q => { q.value = 0; });
    const old = gl.getRenderTarget(), col = gl.getClearColor(new THREE.Color()), a = gl.getClearAlpha(), auto = gl.autoClear; gl.setRenderTarget(this.rt); gl.setClearColor(0x000000, 0); gl.autoClear = true; gl.clear(); gl.render(this.scene, this.cam); gl.readRenderTargetPixels(this.rt, 0, 0, w, h, this.buf); gl.setRenderTarget(old); gl.setClearColor(col, a); gl.autoClear = auto; u.forEach((q, i) => { q.value = keep[i]; }); U.uTime.value = now;
    const x = canvas.getContext('2d')!, img = x.createImageData(w, h), T = table(), B = this.buf, D = img.data; let seen = false; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const p = ((h - 1 - j) * w + i) * 4, q = (j * w + i) * 4, al = THREE.DataUtils.fromHalfFloat(B[p + 3]); D[q] = T[B[p]]; D[q + 1] = T[B[p + 1]]; D[q + 2] = T[B[p + 2]]; D[q + 3] = al * 255; if (al > .5) seen = true; if (al > 0 && al < .99) for (let c = 0; c < 3; c++) D[q + c] = Math.min(255, D[q + c] / Math.sqrt(al)); }
    for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const q = (j * w + i) * 4, N = [q - 4, q + 4, q - w * 4, q + w * 4]; if (D[q + 3] < 250 || D[q + 1] < 90 || D[q + 1] < Math.max(...N.map(n => D[n + 1])) * 1.5 + 25) continue; for (let c = 0; c < 3; c++) D[q + c] = (D[N[0] + c] + D[N[1] + c] + D[N[2] + c] + D[N[3] + c]) / 4; } // a lone glint is only noise
    x.putImageData(img, 0, 0); return seen;
  }
}
