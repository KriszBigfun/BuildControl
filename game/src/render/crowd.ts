// Draws people: one instanced mesh for each body and distance, with everybody's own colours, height, step and pose.
import * as THREE from 'three';
import { kitNames, kitWalk } from '../geo/kit';
import { srgb } from '../geo/geo';
import type { Look } from './looks';
import { geometry, walker, walkerShade } from './material';

export const BODIES = ['m_tee', 'm_shirt', 'm_suit', 'm_hood', 'm_coat', 'm_old', 'm_work', 'm_shorts', 'm_puffer', 'w_jeans', 'w_dress', 'w_coat', 'w_office', 'w_old', 'w_sport', 'w_knit', 'k_boy', 'k_girl'];
/** What the shader needs to know about a movement: see `bcBody`. */
export interface Gait { ph: number; amp: number; pose: number; take: number }
interface Lot { mesh: THREE.InstancedMesh; look: THREE.InstancedBufferAttribute; gait: THREE.InstancedBufferAttribute; n: number }
const tops = new Map<string, THREE.Color>(); const top = (c: string) => { let q = tops.get(c); if (!q) tops.set(c, q = new THREE.Color(...srgb(c))); return q; };

export class Crowd {
  group = new THREE.Group(); private lots = new Map<string, Lot>(); private M = new THREE.Matrix4();
  private lot(id: string): Lot {
    let l = this.lots.get(id); if (l) return l; const far = id.endsWith('~'), cap = far ? 240 : 96, attr = () => new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute, look = attr(), gait = attr();
    const dress = (n: string) => { const g = geometry(kitWalk(n)); g.setAttribute('aLook', look); g.setAttribute('aGait', gait); return g; }, mesh = new THREE.InstancedMesh(dress(id), walker, cap); mesh.customDepthMaterial = walkerShade; mesh.count = 0; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.setColorAt(0, top('#ffffff')); if (!far) mesh.userData.low = dress(id + '~');
    this.group.add(mesh); this.lots.set(id, l = { mesh, look, gait, n: 0 }); return l;
  }
  begin() { for (const l of this.lots.values()) l.n = 0; }
  /** Somebody at a place, facing (dx, dz). */
  put(k: Look, far: boolean, x: number, y: number, z: number, dx: number, dz: number, size: number, g: Gait) {
    const l = this.lot(k.m + (far ? '~' : '')), i = l.n, c = k.k * size; if (i >= l.mesh.instanceMatrix.count) return; l.n++; this.M.set(dz * c, 0, dx * c, x, 0, c, 0, y, -dx * c, 0, dz * c, z, 0, 0, 0, 1); l.mesh.setMatrixAt(i, this.M); l.mesh.setColorAt(i, top(k.top));
    const a = l.look.array as Float32Array, b = l.gait.array as Float32Array, o = i * 4; a[o] = k.skin; a[o + 1] = k.hair; a[o + 2] = k.bottom; a[o + 3] = k.accent; b[o] = g.ph; b[o + 1] = g.amp; b[o + 2] = g.pose; b[o + 3] = g.take;
  }
  end() { for (const l of this.lots.values()) { l.mesh.count = l.n; l.mesh.visible = l.n > 0; if (!l.n) continue; for (const q of [l.mesh.instanceMatrix, l.mesh.instanceColor!, l.look, l.gait]) { q.clearUpdateRanges(); q.addUpdateRange(0, l.n * q.itemSize); q.needsUpdate = true; } } }
  static ready() { const K = new Set(kitNames()); return BODIES.every(b => K.has(b)); }
}
