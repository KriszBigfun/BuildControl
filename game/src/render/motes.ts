// Small things in the air around the point the camera looks at: seeds in summer sunlight, falling leaves in autumn, fireflies on warm evenings.
import * as THREE from 'three';
import { U } from './material';

const N = 900, BOX = 90;
export class Motes {
  mesh: THREE.Points; on = true; private m: THREE.ShaderMaterial;
  constructor() {
    const p = new Float32Array(N * 3), r = new Float32Array(N); for (let i = 0; i < N * 3; i++) p[i] = Math.random(); for (let i = 0; i < N; i++) r[i] = Math.random(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aR', new THREE.BufferAttribute(r, 1));
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uSunD: U.uSunD, uC: { value: new THREE.Vector3() }, uPx: { value: 900 }, uSeed: { value: 0 }, uLeaf: { value: 0 }, uFly: { value: 0 } },
      vertexShader: /* glsl */`attribute float aR; varying float vR, vA, vK, vS; uniform float uTime, uPx, uSeed, uLeaf, uFly; uniform vec3 uC, uSunD;
        void main() { vR = aR; float a = aR * 61.; vK = uFly > .01 && aR < .22 ? 2. : uLeaf > .01 ? 1. : 0.; vec3 v = vK > 1.5 ? vec3(0.) : vK > .5 ? vec3(1.1, -1.25, .5) : vec3(.55, -.05, .3), B = vec3(${BOX}., vK > 1.5 ? 5. : 22., ${BOX}.); vec3 w = vK > 1.5 ? vec3(sin(uTime * .5 + a), sin(uTime * .8 + a * 2.) * .5, cos(uTime * .4 + a * 3.)) * 1.8 : vec3(sin(uTime * 1.3 + a), 0., cos(uTime * 1.1 + a * 2.)) * .6;
          vec3 q = fract(position + (v * uTime * (.7 + .6 * aR) + w - uC) / B) * B - B * .5; q.y = (q.y + B.y * .5); vec3 p = vec3(uC.x + q.x, uC.y + q.y, uC.z + q.z); vec4 m = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m; float d = -m.z;
          vS = uTime * (2. + 3. * aR) + a; vA = smoothstep(1.5, 7., d) * smoothstep(${BOX}. * .5, ${BOX}. * .36, length(q.xz)) * smoothstep(0., 1., q.y) * smoothstep(B.y, B.y * .7, q.y) * (vK > 1.5 ? uFly * smoothstep(.2, 1., sin(uTime * 1.6 + a * 5.)) : vK > .5 ? uLeaf * step(aR, .75) : uSeed * (.35 + .65 * pow(max(dot(normalize(p - cameraPosition), uSunD), 0.), 2.)));
          float px = (vK > 1.5 ? .10 : vK > .5 ? .34 : .09) * uPx / d; if (vK < .5) vA *= step(aR, .4) * smoothstep(.0, -.07, normalize(p - cameraPosition).y); vA *= min(1., px * px / 5.); gl_PointSize = clamp(px, 2.2, vK > 1.5 ? 13. : 40.);   // specks smaller than a pixel or two fade instead of flickering; seeds only show against the ground, on the sky they look like faults
           if (vA < .004) gl_Position = vec4(2., 2., 2., 1.); }`,
      fragmentShader: /* glsl */`varying float vR, vA, vK, vS; void main() { vec2 q = (gl_PointCoord - .5) * 2.; float a; vec3 c;
          if (vK > 1.5) { float d = length(q); a = smoothstep(1., 0., d) * .55 + smoothstep(.35, .1, d); c = vec3(2.6, 3.4, .7); }
          else if (vK > .5) { float s = sin(vS), k = cos(vS); q = mat2(k, s, -s, k) * q; q.y /= .32 + .5 * abs(sin(vS * .7)); a = smoothstep(.12, 0., abs(q.y) - .62 * (1. - q.x * q.x)) * step(abs(q.x), 1.); c = mix(vec3(.62, .28, .04), vec3(.66, .46, .07), vR) * (.7 + .5 * abs(k)); }
          else { a = smoothstep(1., .2, length(q)); c = vec3(1.25, 1.2, 1.05); }
          gl_FragColor = vec4(c, a * vA); }` });
    this.mesh = new THREE.Points(g, this.m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.visible = false;
  }
  /** `px` turns metres at one metre's distance into pixels. */
  update(p: THREE.Vector3, dist: number, px: number, day: number, night: number, autumn: number, snow: number, wet: number) {
    const u = this.m.uniforms, dry = 1 - Math.min(1, wet * 2), warm = snow < .05 ? 1 : 0, k = Math.min(1, Math.max(0, (190 - dist) / 60)); u.uSeed.value = k * day * dry * warm * (1 - autumn) * .8; u.uLeaf.value = k * Math.min(1, autumn * 1.6) * (1 - night * .6); u.uFly.value = k * night * dry * warm * (1 - Math.min(1, autumn * 2)); this.mesh.visible = this.on && u.uSeed.value + u.uLeaf.value + u.uFly.value > .02; u.uC.value.copy(p); u.uPx.value = px;
  }
}
