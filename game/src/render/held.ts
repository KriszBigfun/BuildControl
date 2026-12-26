// What people have in their hands: a phone, a mug, a book, a fork or a spoon.
import * as THREE from 'three';
import { srgb } from '../geo/geo';
import { kit } from '../geo/kit';
import type { Look } from './looks';
import { geometry, painted } from './material';
import { rig } from './figures';
import { DO, type Mover } from './rig';
import type { Where } from './deeds';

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
  /** One of the things of a step: in a hand, between both hands, on the head or somewhere in the room. */
  prop(what: string, at: Where, size: number | [number, number, number], m: Mover, k: Look, x: number, y: number, z: number, dx: number, dz: number, n: number) {
    const I = this.lot(what), i = I.count; if (i >= this.cap) return; const [sx, sy, sz] = typeof size === 'number' ? [size, size, size] : size; if (sx < .02) return;
    if (typeof at !== 'string') { const c = Math.cos(at[3]), s = Math.sin(at[3]); M.set(c * sx, 0, s * sz, at[0], 0, sy, 0, at[1], -s * sx, 0, c * sz, at[2], 0, 0, 0, 1); }
    else {
      F.set(dx, 0, dz); X.set(dz, 0, -dx); /* to the left of the body */ grip(m, k, at !== 'b', x, y, z, dx, dz, 1, P, A); if (at === 'k' || at === 'fej') { grip(m, k, false, x, y, z, dx, dz, 1, Q); P.add(Q).multiplyScalar(.5); }
      if (at === 'fej') { A.copy(UP).addScaledVector(F, .25); N.copy(F); P.y -= .02; P.addScaledVector(F, -.05); }
      else if (at === 'k') { A.copy(UP); N.copy(F); P.y += .012; P.addScaledVector(F, .03); }
      else if (what === 'kes') { A.copy(F).addScaledVector(UP, -.42).addScaledVector(X, .30); N.copy(UP).negate(); P.addScaledVector(A.normalize(), .055).addScaledVector(UP, -.004); }
      else if (what === 'ladle') { A.copy(F).multiplyScalar(.35).addScaledVector(UP, -1).addScaledVector(X, .25); N.copy(F); P.addScaledVector(A.normalize(), .05); }
      else if (what === 'fogkefe') { lips(m, k, x, y, z, dx, dz, 1, Q); A.copy(Q).sub(P).normalize(); N.copy(F).negate(); P.addScaledVector(A, .045); }
      else if (what === 'ontozo') { const t = .30 + .06 * Math.sin(y * 9 + P.x * 14 + P.z * 11); A.copy(UP).addScaledVector(F, t); N.copy(F).addScaledVector(UP, -t); P.addScaledVector(A.normalize(), -.088); }
      else if (what === 'sulyzo') { A.copy(F).addScaledVector(X, at === 'b' ? -.25 : .25); N.copy(UP); }
      else if (what === 'tavka') { A.copy(F).addScaledVector(UP, .18); N.copy(UP); P.addScaledVector(A.normalize(), .045).addScaledVector(UP, .012); }
      else if (what === 'papir') { A.copy(UP).addScaledVector(F, .30); N.copy(F).negate(); P.addScaledVector(F, .02); }
      else if (what === 'tanyer') { A.copy(F).multiplyScalar(-.55).addScaledVector(UP, .8); N.copy(F); P.addScaledVector(X, -.05).addScaledVector(F, .07); }
      else if (what === 'sandwich' || what === 'repa') { A.copy(F); N.copy(X); P.addScaledVector(A, .045).addScaledVector(UP, .02); if (what === 'repa') { A.copy(UP); N.copy(X); } }
      else { A.copy(UP); N.copy(F); }
      A.normalize(); N.addScaledVector(A, -N.dot(A)).normalize(); X.crossVectors(A, N); M.set(X.x * sx, A.x * sy, N.x * sz, P.x, X.y * sx, A.y * sy, N.y * sz, P.y, X.z * sx, A.z * sy, N.z * sz, P.z, 0, 0, 0, 1);
      if (what === 'etel') { M.elements[13] += .007; }
    }
    I.setMatrixAt(i, M); I.setColorAt(i, COLS[Math.abs(n) % COLS.length]); I.count = i + 1; if (what === 'ontozo' && at === 'j') this.rose.set(0, .081, .249).applyMatrix4(M);
  }
  /** Where the water comes out of the watering can that was drawn last. */
  rose = new THREE.Vector3();
  end() { for (const k in this.I) { const I = this.I[k]; I.visible = I.count > 0; if (I.count) { I.instanceMatrix.needsUpdate = true; I.instanceColor!.needsUpdate = true; } } }
}
