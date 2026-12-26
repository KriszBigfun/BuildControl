// The neighbourhood as seen from the player's home: six small pictures of the real town, one with every frame, blurred like a photograph's background.
import * as THREE from 'three';

export class Backdrop {
  private rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); private eye: THREE.CubeCamera; private pm: THREE.PMREMGenerator; private out: THREE.WebGLRenderTarget | null = null; private face = -1; private key = ''; hour = -99;
  constructor(private gl: THREE.WebGLRenderer) { this.eye = new THREE.CubeCamera(1.2, 2600, this.rt); this.pm = new THREE.PMREMGenerator(gl); }
  get map(): THREE.Texture | null { return this.out?.texture ?? null; }
  /** Asks for a new picture; nothing happens while the last one still fits. */
  want(x: number, y: number, z: number, hour: number, key: string) { const d = Math.abs(hour - this.hour); if (this.face >= 0 || (key === this.key && Math.min(d, 24 - d) < 1.4)) return; this.key = key; this.hour = hour; this.eye.position.set(x, y, z); this.eye.updateMatrixWorld(true); this.face = 0; if (this.eye.coordinateSystem !== this.gl.coordinateSystem) { this.eye.coordinateSystem = this.gl.coordinateSystem; this.eye.updateCoordinateSystem(); this.eye.updateMatrixWorld(true); } }
  /** One side of the picture per call; true when a new one is ready. */
  step(scene: THREE.Scene): boolean {
    if (this.face < 0) return false; const gl = this.gl, old = gl.getRenderTarget(); if (this.face < 6) { this.rt.texture.generateMipmaps = this.face === 5; gl.setRenderTarget(this.rt, this.face); gl.clear(); gl.render(scene, this.eye.children[this.face] as THREE.Camera); gl.setRenderTarget(old); this.face++; return false; }
    const was = this.out; this.out = this.pm.fromCubemap(this.rt.texture) as unknown as THREE.WebGLRenderTarget; was?.dispose(); gl.setRenderTarget(old); this.face = -1; return true;
  }
}
