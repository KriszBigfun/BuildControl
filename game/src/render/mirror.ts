// Planar reflection: the town drawn once more upside down, for the rivers and lakes. Only runs while water is on the screen.
import * as THREE from 'three';
import { hdr } from './post';
import { WATER_Y, shore, type MapId } from '../sim/map';

export class Mirror {
  private rt: THREE.WebGLRenderTarget; private cam = new THREE.PerspectiveCamera(); private v = new THREE.Vector3(); private pl = new THREE.Plane(); private q = new THREE.Vector4(); private c4 = new THREE.Vector4();
  /** Share of the screen's resolution; 0 turns the reflection off. */
  size = 0; private w = 0; private h = 0;
  constructor(private U: { tMir: { value: THREE.Texture | null }; uMir: { value: number }; uMirM: { value: THREE.Matrix4 } }, gl: THREE.WebGLRenderer) { this.rt = new THREE.WebGLRenderTarget(4, 4, { ...hdr(gl), samples: 0 }); this.rt.texture.generateMipmaps = false; }
  resize(w: number, h: number) { this.w = w; this.h = h; const a = Math.max(4, Math.round(w * this.size)), b = Math.max(4, Math.round(h * this.size)); if (this.rt.width !== a || this.rt.height !== b) this.rt.setSize(a, b); }
  /** Whether any of a grid of lines of sight ends on water. */
  sees(cam: THREE.PerspectiveCamera, map: MapId): boolean {
    const e = cam.position; for (let j = 0; j < 9; j++) for (let i = 0; i < 11; i++) { const d = this.v.set(i / 5 - 1, j / 4 - 1, .5).unproject(cam).sub(e); if (d.y > -1e-4) continue; const t = (WATER_Y - e.y) / d.y, x = e.x + d.x * t, z = e.z + d.z * t; if (t > 0 && Math.abs(x) < 5000 && Math.abs(z) < 5000 && shore(map, x, z) < 16) return true; } return false;
  }
  render(gl: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, map: MapId, hide: THREE.Object3D[]) {
    const on = this.size > 0 && cam.position.y > WATER_Y + .5 && this.sees(cam, map); this.U.uMir.value = on ? 1 : 0; if (!on) return;
    const c = this.cam, d = cam.getWorldDirection(this.v); c.position.copy(cam.position); c.position.y = 2 * WATER_Y - cam.position.y; const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion); c.up.set(up.x, -up.y, up.z).negate(); c.lookAt(c.position.x + d.x, c.position.y - d.y, c.position.z + d.z); c.near = cam.near; c.far = cam.far; c.updateMatrixWorld(); c.projectionMatrix.copy(cam.projectionMatrix);
    this.U.uMirM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // the near plane is tilted onto the water, so nothing below the surface shows up in it
    this.pl.set(new THREE.Vector3(0, 1, 0), -(WATER_Y - .05)).applyMatrix4(c.matrixWorldInverse); const p = this.pl, P = c.projectionMatrix.elements, C = this.c4.set(p.normal.x, p.normal.y, p.normal.z, p.constant), q = this.q.set((Math.sign(C.x) + P[8]) / P[0], (Math.sign(C.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); C.multiplyScalar(2 / C.dot(q)); P[2] = C.x; P[6] = C.y; P[10] = C.z + 1; P[14] = C.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const vis = hide.map(o => o.visible), sh = gl.shadowMap.needsUpdate; hide.forEach(o => { o.visible = false; }); gl.shadowMap.needsUpdate = false; gl.setRenderTarget(this.rt); gl.clear(); gl.render(scene, c); gl.setRenderTarget(null); gl.shadowMap.needsUpdate = sh; hide.forEach((o, i) => { o.visible = vis[i]; }); this.U.tMir.value = this.rt.texture;
  }
}
