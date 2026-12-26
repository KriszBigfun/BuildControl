// What people have in their hands: a phone, a mug, a book, a fork or a spoon.
import * as THREE from 'three';
import { srgb } from '../geo/geo';
import { kit } from '../geo/kit';
import type { Look } from './looks';
import { geometry, painted } from './material';
import { rig } from './figures';
import { DO, type Mover } from './rig';

const THINGS: Record<number, string> = { [DO.telefon]: 'phone', [DO.iszik]: 'mug', [DO.olvas]: 'book', [DO.eszik]: 'fork', [DO.foz]: 'ladle' };
const COLS = ['#22262b', '#f0efe9', '#2f5d7c', '#c94f43', '#d9b04a', '#5e7f5a', '#22262b', '#7a4f7d'].map(c => new THREE.Color(...srgb(c)));
const P = new THREE.Vector3(), Q = new THREE.Vector3(), F = new THREE.Vector3(), A = new THREE.Vector3(), N = new THREE.Vector3(), X = new THREE.Vector3(), M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);

/** A hand in the world: `at` is the middle of the palm, `along` runs out to the fingertips. */
export function grip(m: Mover, k: Look, right: boolean, x: number, y: number, z: number, dx: number, dz: number, size: number, at: THREE.Vector3, along?: THREE.Vector3) {
  const J = rig(k.m).J, b = right ? 10 : 7, s = right ? -1 : 1, B = m.m, o = b * 12, c = k.k * size, px = J[b * 3] + s * .5736 * .085, py = J[b * 3 + 1] - .8192 * .085, pz = J[b * 3 + 2] + .012, row = (i: number, u: number, v: number, w: number, t: number) => B[o + i * 4] * u + B[o + i * 4 + 1] * v + B[o + i * 4 + 2] * w + B[o + i * 4 + 3] * t;
  const X = row(0, px, py, pz, 1) * c, Y = row(1, px, py, pz, 1) * c, Z = row(2, px, py, pz, 1) * c; at.set(x + dz * X + dx * Z, y + Y, z - dx * X + dz * Z); if (along) { const u = row(0, s * .5736, -.8192, 0, 0), v = row(1, s * .5736, -.8192, 0, 0), w = row(2, s * .5736, -.8192, 0, 0); along.set(dz * u + dx * w, v, -dx * u + dz * w).normalize(); }
}
/** Just before somebody's mouth. */
function lips(m: Mover, k: Look, x: number, y: number, z: number, dx: number, dz: number, size: number, out: THREE.Vector3) { const B = m.m, o = 4 * 12, c = k.k * size, v = (i: number) => (B[o + i * 4 + 1] * 1.538 + B[o + i * 4 + 2] * .118 + B[o + i * 4 + 3]) * c, X = v(0), Y = v(1), Z = v(2); return out.set(x + dz * X + dx * Z, y + Y, z - dx * X + dz * Z); }
export class Held {
  group = new THREE.Group(); private I: Record<string, THREE.InstancedMesh> = {};
  constructor(private cap: number, private mat: THREE.Material = painted) {}
  begin() { for (const k in this.I) this.I[k].count = 0; }
  /** `pose` is what they do, `n` a number of their own that picks the colour. */
  put(pose: number, m: Mover & { s?: number }, k: Look, x: number, y: number, z: number, dx: number, dz: number, size: number, n: number, what = THINGS[pose]) {
    if (!what) return; const I = this.lot(what), i = I.count; if (i >= this.cap) return;
    grip(m, k, true, x, y, z, dx, dz, size, P, A); F.set(dx, 0, dz); X.set(dz, 0, -dx); const h = (P.y - y) / (k.k * size);   // X: towards the middle of the body
    if (pose === DO.telefon) { if ((m.s ?? 0) < .45) { N.copy(X); A.copy(UP).multiplyScalar(.9).addScaledVector(F, -.38); P.addScaledVector(X, .026).addScaledVector(UP, .015); } else { N.copy(UP).multiplyScalar(.64).addScaledVector(F, -.77); A.copy(UP).multiplyScalar(.77).addScaledVector(F, .64); P.addScaledVector(A, .045).addScaledVector(X, .012); } }
    else if (pose === DO.iszik) { const t = Math.min(1, Math.max(0, (h - 1.36) / .2)); A.copy(UP).addScaledVector(F, -t * .8).normalize(); N.copy(X).negate(); P.addScaledVector(X, .046 * size); }
    else if (pose === DO.olvas) { grip(m, k, false, x, y, z, dx, dz, size, Q); P.add(Q).multiplyScalar(.5); N.copy(UP).multiplyScalar(.72).addScaledVector(F, -.69); A.copy(UP).multiplyScalar(.69).addScaledVector(F, .72); P.addScaledVector(N, .012).addScaledVector(A, .05); }
    else { N.copy(X); if (pose === DO.eszik) { const l = lips(m, k, x, y, z, dx, dz, size, Q).sub(P), d = l.length(), w = Math.min(1, Math.max(0, (.40 - d) / .14)); A.lerp(l.divideScalar(d), w).normalize(); } P.addScaledVector(A, pose === DO.foz ? .07 : .055); }
    A.normalize(); N.addScaledVector(A, -N.dot(A)).normalize(); X.crossVectors(A, N); M.makeBasis(X, A, N).setPosition(P); I.setMatrixAt(i, M); I.setColorAt(i, COLS[Math.abs(n) % COLS.length]); I.count = i + 1;
  }
  private lot(what: string) { let I = this.I[what]; if (!I) { I = this.I[what] = new THREE.InstancedMesh(geometry(kit(what)), this.mat, this.cap); I.count = 0; I.frustumCulled = false; I.castShadow = I.receiveShadow = true; I.setColorAt(0, COLS[0]); this.group.add(I); } return I; }
  /** Something that lies on a table in front of somebody. */
  lay(what: string, x: number, y: number, z: number, dx: number, dz: number, n: number) { const I = this.lot(what), i = I.count; if (i >= this.cap) return; M.set(-dz, 0, -dx, x, 0, 1, 0, y, dx, 0, -dz, z, 0, 0, 0, 1); I.setMatrixAt(i, M); I.setColorAt(i, COLS[Math.abs(n) % COLS.length]); I.count = i + 1; }
  end() { for (const k in this.I) { const I = this.I[k]; I.visible = I.count > 0; if (I.count) { I.instanceMatrix.needsUpdate = true; I.instanceColor!.needsUpdate = true; } } }
}
