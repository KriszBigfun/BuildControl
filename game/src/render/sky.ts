// Sky dome, sun and moon light, image-based light, clouds, stars and weather.
import * as THREE from 'three';
import { SANE } from './sane';
import { U } from './material';

const V = /* glsl */`varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }`;
const F = /* glsl */`
varying vec3 vD; uniform vec3 uSun, uTop, uHor, uGlow; uniform float uTime, uNight, uCloud, uEnv;${SANE}
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float fb(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * n(p); p = p * 2.03 + 11.3; a *= .5; } return s; }
void main() {
  vec3 d = normalize(vD); float y = max(d.y, 0.), s = max(dot(d, uSun), 0.);
  vec3 c = mix(uHor, uTop, pow(y, .46)); c += uGlow * (pow(s, 5.) * .32 + pow(s, 40.) * .5) * (1. - y * .4);
  if (d.y > 0.) {
    vec2 q = d.xz / (d.y + .16); float a = fb(q * 1.25 + uTime * .004), b = fb(q * 1.25 + uSun.xz * .16 + uTime * .004), cov = mix(.5, .2, uCloud), k = smoothstep(cov, cov + .15, a) * smoothstep(.0, .16, d.y);
    vec3 lit = mix(uHor * 1.12 + uGlow * .5, vec3(1.) * dot(uHor, vec3(.33)) * 2.0 + uGlow * .3, .66); float sh = clamp((a - b) * 3.4 + .68 - .3 * smoothstep(cov + .12, cov + .45, a), .34, 1.25); c = mix(c, lit * mix(sh, .62, uCloud * .7), k * mix(.82, .97, uCloud));
    vec2 st = d.xz / (1. + d.y) * 190.; vec2 g = floor(st); float r = h(g); c += step(.988, r) * smoothstep(.42, .0, length(fract(st) - .5)) * uNight * (1. - k) * (.5 + .5 * sin(uTime * 2. + r * 90.)) * .9 * smoothstep(.02, .2, d.y);
    c += vec3(1., .92, .78) * smoothstep(.99965, .9998, s) * 30. * (1. - uNight) * (1. - k * .95) * uEnv;
    float m = dot(d, normalize(vec3(-uSun.x, max(.35, -uSun.y), -uSun.z + .3))); c += vec3(.85, .9, 1.) * smoothstep(.99985, .9999, m) * uNight * 1.6 * (1. - k);
  } else c = mix(uHor * .55, uHor, smoothstep(-.25, 0., d.y));
  gl_FragColor = vec4(bcSane(c, 60.), 1.);
}`;
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t), sm = (a: number, b: number, v: number) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };

export class Sky {
  sun = new THREE.DirectionalLight(0xffffff, 3); hemi = new THREE.HemisphereLight(0xbfd6ee, 0x5b6148, .4); fog: THREE.Fog; dome: THREE.Mesh; dir = new THREE.Vector3();
  private mat: THREE.ShaderMaterial; private pm: THREE.PMREMGenerator; private envScene = new THREE.Scene(); private rt?: THREE.WebGLRenderTarget; private lastEnv = -9; private lastCloud = -1; cloud = .25; night = 0; day = 1;
  constructor(private scene: THREE.Scene, private gl: THREE.WebGLRenderer) {
    const u = { uSun: { value: this.dir }, uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uTime: U.uTime, uNight: { value: 0 }, uCloud: { value: .25 }, uEnv: { value: 1 } };
    this.mat = new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: F, uniforms: u, side: THREE.BackSide, depthWrite: false }); this.dome = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), this.mat); this.dome.frustumCulled = false; this.dome.renderOrder = 2; scene.add(this.dome);
    this.pm = new THREE.PMREMGenerator(gl); { const pm = this.pm as unknown as { _setSize?: () => void; _cubeSize: number }; if (pm._setSize) pm._setSize = () => { pm._cubeSize = 64; }; }   // the sky is all gradients: at the usual 256 every refresh stole a whole frame's time
    this.fog = new THREE.Fog(0xcfdbe6, 900, 7800); scene.fog = this.fog;
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -.0003; this.sun.shadow.normalBias = .35; scene.add(this.sun, this.sun.target, this.hemi);
  }
  /** hour 0..24; focus is the point the camera looks at, reach the shadowed radius. */
  update(hour: number, focus: THREE.Vector3, reach: number, ahead = new THREE.Vector3()) {
    const a = (hour - 6) / 12 * Math.PI, el = Math.sin(a) * .95 + .02; this.dir.set(-Math.cos(a) * .95, el, .26).normalize();
    const day = sm(-.06, .28, el), dusk = sm(-.24, .04, el) * (1 - sm(.06, .42, el)), nt = 1 - sm(-.16, .1, el), c = this.cloud; this.night = nt; U.uNight.value = nt;
    const low = sm(-.1, .5, el); this.day = low; let top = mix([.010, .021, .058], [.095, .255, .62], day), hor = mix([.026, .042, .088], [.55, .70, .86], day); top = mix(top, [.16, .22, .46], dusk * .7); hor = mix(hor, [1.0, .60, .36], dusk * .85);
    const grey = (v: number[], k: number) => { const g = v[0] * .3 + v[1] * .5 + v[2] * .2; return mix(v, [g * .95, g, g * 1.06], k); }; top = grey(top, c * .8).map((v, i) => v + (hor[i] - v) * c * .5); hor = grey(hor, c * .75);
    const S = this.mat.uniforms; S.uTop.value.setRGB(top[0], top[1], top[2]); S.uHor.value.setRGB(hor[0], hor[1], hor[2]); const gl = mix([1, .78, .5], [1, .42, .16], dusk).map(v => v * (day * .55 + dusk * .9) * (1 - c * .7)); S.uGlow.value.setRGB(gl[0], gl[1], gl[2]); S.uNight.value = nt; S.uCloud.value = c;
    const fg = mix(hor, top, .3 - .08 * dusk); this.fog.color.setRGB(fg[0] * .95, fg[1] * .97, fg[2]); this.fog.near = 1100 - 700 * c; this.fog.far = 10500 - 5600 * c; U.uSunD.value.copy(this.dir); U.uGlowC.value.setRGB(gl[0], gl[1], gl[2]); U.uHaze.value = .000135 + .0003 * sm(.35, .9, c) + .00002 * dusk; U.uCloudS.value = .5 * day * (1 - sm(.35, .7, c));
    const moon = el < -.02, L = this.sun, d = moon ? new THREE.Vector3(-this.dir.x, Math.max(.45, -el), -this.dir.z + .3).normalize() : this.dir; const sc = mix([1, .915, .78], [1, .50, .22], dusk); if (moon) L.color.setRGB(.5, .64, 1); else L.color.setRGB(sc[0], sc[1], sc[2]);
    L.intensity = moon ? 1.05 * sm(.02, .2, -el) * (1 - c * .6) : 7.6 * sm(-.03, .2, el) * (1 - c * .78); this.hemi.intensity = .16 + .30 * nt + .22 * dusk + .25 * c * day; this.hemi.color.setRGB(hor[0] * .5 + .15, hor[1] * .5 + .2, hor[2] * .5 + .3);
    const step = reach / 512, ax = focus.x + ahead.x * reach * .34, az = focus.z + ahead.z * reach * .34, f = new THREE.Vector3(Math.round(ax / step) * step, 0, Math.round(az / step) * step); L.target.position.copy(f); L.position.copy(f).addScaledVector(d, 1400); L.target.updateMatrixWorld();
    L.shadow.intensity = 1 - .45 * this.night; const C = L.shadow.camera; if (Math.abs(C.right - reach) > 1) { C.left = C.bottom = -reach; C.right = C.top = reach; C.near = 200; C.far = 2600; C.updateProjectionMatrix(); L.shadow.normalBias = reach / 1200; L.shadow.radius = 2400 * .034 / (2 * reach); }
    if (Math.abs(hour - this.lastEnv) > .3 || Math.abs(c - this.lastCloud) > .06) { this.lastEnv = hour; this.lastCloud = c; S.uEnv.value = 0; this.envScene.add(this.dome); const old = this.rt; this.rt = this.pm.fromScene(this.envScene, 0, .1, 200); this.scene.add(this.dome); S.uEnv.value = 1; this.scene.environment = this.rt.texture; this.scene.environmentIntensity = .86; old?.dispose(); }
    void this.gl;
  }
}
