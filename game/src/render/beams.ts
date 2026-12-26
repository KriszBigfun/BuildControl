// Headlights: a picture from above of all the light that cars throw ahead of them. Every surface looks up how much of it arrives, from which side and at what height.
import * as THREE from 'three';
import { U } from './material';

const N = 512, CAP = 420, LONG = 34, WIDE = 15;
export class Beams {
  private rt = new THREE.WebGLRenderTarget(N, N, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private scene = new THREE.Scene(); private at: THREE.InstancedBufferAttribute; private dir: THREE.InstancedBufferAttribute; private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private n = 0; private empty = true; private box = new THREE.Vector4(); private keep = new THREE.Color();
  constructor() {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.at = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute; this.dir = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute; g.setAttribute('aAt', this.at); g.setAttribute('aDir', this.dir);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, uniforms: { uBox: { value: this.box } }, vertexShader: /* glsl */`attribute vec4 aAt; attribute vec3 aDir; uniform vec4 uBox; varying vec2 q; varying vec2 d; varying float y, w; void main() { q = vec2(position.x * ${(WIDE / 2).toFixed(1)}, position.y * ${LONG.toFixed(1)} - .6); d = aDir.xy; y = aAt.y; w = aDir.z; vec2 p = aAt.xz + d * q.y + vec2(-d.y, d.x) * q.x; gl_Position = vec4((p - uBox.xy) * uBox.z * 2., 0., 1.); }`,
      fragmentShader: /* glsl */`varying vec2 q; varying vec2 d; varying float y, w;
        float lobe(float x, float z) { float s = x / (1.1 + .30 * z), near = smoothstep(-.4, 3.8, z), far = 1. / (1. + z * z * .0105), end = 1. - smoothstep(${(LONG * .42).toFixed(1)}, ${(LONG - 1).toFixed(1)}, z); return exp(-s * s * 2.6) * near * far * end * end; }
        void main() { float c = w * .72, l = lobe(q.x - c - .012 * q.y, q.y) + lobe(q.x + c - .012 * q.y, q.y), I = l * .62 * smoothstep(${(WIDE / 2).toFixed(1)}, ${(WIDE / 2 - 2.5).toFixed(1)}, abs(q.x)); vec2 to = normalize(d * (q.y + 1.2) + vec2(-d.y, d.x) * q.x * .8); gl_FragColor = vec4(to * I, y * I, I); }` })); this.mesh.frustumCulled = false; this.scene.add(this.mesh); U.tBeam.value = this.rt.texture;
  }
  begin() { this.n = 0; }
  /** A car whose lamps are at (x, z), looking along (dx, dz), over ground at height y. */
  put(x: number, y: number, z: number, dx: number, dz: number, w: number) { if (this.n >= CAP) return; const l = Math.hypot(dx, dz) || 1; this.at.setXYZW(this.n, x, y, z, 0); this.dir.setXYZ(this.n++, dx / l, dz / l, w); }
  /** `size`: side of the square that is covered, metres. */
  draw(gl: THREE.WebGLRenderer, x: number, z: number, size: number, k: number) {
    const B = U.uBeam.value as THREE.Vector4; if (!this.n || k <= 0) { B.w = 0; if (this.empty) return; this.empty = true; return; } const t = size / N * 4; this.box.set(Math.round(x / t) * t, Math.round(z / t) * t, 1 / size, 0); B.set(this.box.x, this.box.y, 1 / size, k); this.empty = false;
    for (const [a, s] of [[this.at, 4], [this.dir, 3]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * s); a.needsUpdate = true; } this.mesh.geometry.instanceCount = this.n; const old = gl.getRenderTarget(), auto = gl.autoClear, a = gl.getClearAlpha(), sh = gl.shadowMap.needsUpdate; gl.getClearColor(this.keep); gl.shadowMap.needsUpdate = false; gl.setClearColor(0, 0); gl.setRenderTarget(this.rt); gl.autoClear = true; gl.render(this.scene, this.cam); gl.setRenderTarget(old); gl.autoClear = auto; gl.setClearColor(this.keep, a); gl.shadowMap.needsUpdate = sh;
  }
}
