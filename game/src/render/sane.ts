// Keeps broken numbers out of the picture. A single "not a number", or a glint too bright for the format, is spread over a whole blurred
// mirror picture, and as every new mirror picture shows the one before it, the room would stay white from then on.
import * as THREE from 'three';

/** bcSane(c, top): invalid numbers become black, everything else ends at `top`. Looks at the bits, because graphics drivers may leave out a comparison of a number with itself, and min(NaN, 60.) is 60. on many of them. */
export const SANE = /* glsl */`
#ifndef BC_SANE
#define BC_SANE
highp float bcSane1(highp float x, float top) { highp uint b = floatBitsToUint(x); return b == 0x7f800000u ? top : (b & 0x7f800000u) == 0x7f800000u ? 0. : clamp(x, 0., top); }
vec3 bcSane(highp vec3 c, float top) { return vec3(bcSane1(c.x, top), bcSane1(c.y, top), bcSane1(c.z, top)); }
#endif`;

/** Six pictures of a scene around a point, cleaned, then blurred for surfaces of every roughness. */
export class Surround {
  private raw: THREE.WebGLCubeRenderTarget; private clean: THREE.WebGLCubeRenderTarget; private eye: THREE.CubeCamera; private lens: THREE.CubeCamera; private pm: THREE.PMREMGenerator; private out: THREE.WebGLRenderTarget | null = null;
  private box = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 5), new THREE.ShaderMaterial({ uniforms: { t: { value: null as THREE.Texture | null }, top: { value: 1 } }, vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec3 d; uniform samplerCube t; uniform float top;${SANE}\nvoid main() { gl_FragColor = vec4(bcSane(textureLod(t, d, 0.).rgb, top), 1.); }`, side: THREE.BackSide, depthTest: false, depthWrite: false, blending: THREE.NoBlending }));
  /** `top` is the brightest light that may be seen in a mirror. */
  constructor(private gl: THREE.WebGLRenderer, size: number, near: number, far: number, top: number) {
    const o = { type: THREE.HalfFloatType, generateMipmaps: false, colorSpace: THREE.LinearSRGBColorSpace } as const; this.raw = new THREE.WebGLCubeRenderTarget(size, { ...o, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.clean = new THREE.WebGLCubeRenderTarget(size, { ...o, depthBuffer: false });
    this.eye = new THREE.CubeCamera(near, far, this.raw); this.lens = new THREE.CubeCamera(1, 10, this.clean); const pm = this.pm = new THREE.PMREMGenerator(gl), q = pm as unknown as { _setSize?: () => void; _cubeSize: number }; if (q._setSize) q._setSize = () => { q._cubeSize = size; };   // small pictures stay small
    const m = this.box.material; m.uniforms.t.value = this.raw.texture; m.uniforms.top.value = top;
  }
  get map(): THREE.Texture | null { return this.out?.texture ?? null; }
  move(x: number, y: number, z: number) { const e = this.eye, c = this.gl.coordinateSystem; if (e.coordinateSystem !== c) { e.coordinateSystem = c; e.updateCoordinateSystem(); } e.position.set(x, y, z); e.updateMatrixWorld(true); }
  /** One of the six sides. */
  side(scene: THREE.Scene, i: number) { const gl = this.gl, old = gl.getRenderTarget(), auto = gl.autoClear; gl.autoClear = true; gl.setRenderTarget(this.raw, i); gl.render(scene, this.eye.children[i] as THREE.Camera); gl.setRenderTarget(old); gl.autoClear = auto; }
  /** Puts the six sides together; the last picture is given up only now. */
  finish(): THREE.Texture { const gl = this.gl, old = gl.getRenderTarget(), auto = gl.autoClear, was = this.out; gl.autoClear = true; this.lens.update(gl, this.box as unknown as THREE.Scene); this.out = this.pm.fromCubemap(this.clean.texture) as unknown as THREE.WebGLRenderTarget; was?.dispose(); gl.setRenderTarget(old); gl.autoClear = auto; return this.out.texture; }
}
