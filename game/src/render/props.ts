// Street furniture, parked cars, doors, roof machinery: kit models drawn instanced, detailed near the camera, simpler further off, not at all when tiny.
import * as THREE from 'three';
import { srgb, type Prop } from '../geo/geo';
import { kit, kitSize } from '../geo/kit';
import { HALF } from '../sim/map';
import { geometry, painted } from './material';

const CHN = 20, CHS = HALF * 2 / CHN;
interface Kind { near: THREE.InstancedMesh; far: THREE.InstancedMesh; r0: number; r1: number; a: number; b: number; /** too small for a shadow from afar */ tiny: boolean }
const HINGED = new Set(['leaf', 'gleaf', 'garage']), TMP = new THREE.Matrix4();
export class Props {
  group = new THREE.Group(); private kinds = new Map<string, Kind>(); private own = new Map<string, Prop[]>(); private chunk: Prop[][] = Array.from({ length: CHN * CHN }, () => []); private span: [number, number][] = Array.from({ length: CHN * CHN }, () => [0, 0]); private dirty = new Set<number>(); private last = new THREE.Vector3(1e9, 0, 0); private dir = new THREE.Vector3(); private t = 0;
  range = 1; shadows = true; count = 0;
  /** Furniture near a point, and that of one owner. */
  near(x: number, z: number, r: number): Prop[] { const o: Prop[] = [], c = (v: number) => Math.min(CHN - 1, Math.max(0, Math.floor((v + HALF) / CHS))); for (let j = c(z - r); j <= c(z + r); j++) for (let i = c(x - r); i <= c(x + r); i++) for (const p of this.chunk[j * CHN + i]) if (Math.abs(p.x - x) < r && Math.abs(p.z - z) < r) o.push(p); return o; }
  of(id: string): readonly Prop[] { return this.own.get(id) ?? []; }
  clear() { this.own.clear(); for (const c of this.chunk) c.length = 0; this.dirty.clear(); this.moved.clear(); this.slot.clear(); this.away.clear(); this.named.clear(); this.last.set(1e9, 0, 0); }
  /** Doors that stand open: how far the leaf is turned, pushed aside or drawn up. */
  private moved = new Map<Prop, { r: number; x: number; up: number }>(); private slot = new Map<Prop, [Kind, boolean, number]>();
  pose(p: Prop, m: { r: number; x: number; up: number } | null) { if (m) this.moved.set(p, m); else this.moved.delete(p); const s = this.slot.get(p); if (!s) return; const I = s[1] ? s[0].near : s[0].far; if (s[2] < I.count) { I.setMatrixAt(s[2], this.matrix(p, TMP)); I.instanceMatrix.needsUpdate = true; } }
  /** Parked cars that have driven off, by their parking space. */
  private away = new Set<string>(); private named = new Map<string, Prop>();
  hide(id: string, off: boolean) { if (off === this.away.has(id)) return; if (off) this.away.add(id); else this.away.delete(id); const q = this.named.get(id); if (q) this.pose(q, null); }
  private matrix(q: Prop, M: THREE.Matrix4) { if (q.id && this.away.has(q.id)) return M.makeScale(0, 0, 0).setPosition(q.x, -50, q.z); const d = this.moved.get(q), r = q.r + (d?.r ?? 0), c = Math.cos(r), s = Math.sin(r), sy = q.s[1] * (1 - (d?.up ?? 0)), x = q.x + (d?.x ?? 0) * Math.cos(q.r), z = q.z - (d?.x ?? 0) * Math.sin(q.r), y = q.y + (d?.up ?? 0) * 2.3 * q.s[1]; return M.set(c * q.s[0], 0, s * q.s[2], x, 0, sy, 0, y, -s * q.s[0], 0, c * q.s[2], z, 0, 0, 0, 1); }
  private ck(p: Prop) { const c = (v: number) => Math.min(CHN - 1, Math.max(0, Math.floor((v + HALF) / CHS))); return c(p.z) * CHN + c(p.x); }
  set(owner: string, L: Prop[] | null) { const o = this.own.get(owner); if (!o && !L?.length) return; for (const p of [...(o ?? []), ...(L ?? [])]) this.dirty.add(this.ck(p)); for (const p of o ?? []) if (p.id) this.named.delete(p.id); for (const p of L ?? []) if (p.id) this.named.set(p.id, p); if (L?.length) this.own.set(owner, L); else this.own.delete(owner); }
  /** The same list seen from a building that stands at x, z and is turned by `rot`. */
  static move(L: Prop[], x: number, y: number, z: number, rot: number): Prop[] { const c = Math.cos(rot), s = Math.sin(rot); return L.map(p => ({ ...p, y: p.y + y, x: x + p.x * c + p.z * s, z: z - p.x * s + p.z * c, r: p.r + rot })); }
  private kind(n: string): Kind {
    let k = this.kinds.get(n); if (k) return k; const mk = (name: string, cap: number) => { const m = new THREE.InstancedMesh(geometry(kit(name)), painted, cap); m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.setColorAt(0, new THREE.Color(...srgb('#ffffff'))); this.group.add(m); return m; }, z = kitSize(n);
    const near = mk(n, 256); near.userData.low = geometry(kit(n + '~')); this.kinds.set(n, k = { near, far: mk(n + '~', 1024), r0: z > 3 ? 30 + z * 5 : 26 + z * 13, r1: 90 + z * 78, a: 0, b: 0, tiny: z < 1.25 }); if (n === 'hedge') { k.r0 = 20; k.r1 = 62; } else if (n === 'flowers') { k.r0 = 22; k.r1 = 110; } return k;   // a hedge has its leafy core underneath
  }
  private grow(m: THREE.InstancedMesh): THREE.InstancedMesh { const cap = m.instanceMatrix.count * 2, n = new THREE.InstancedMesh(m.geometry, m.material, cap); n.frustumCulled = false; n.castShadow = m.castShadow; n.receiveShadow = m.receiveShadow; n.userData = { ...m.userData }; (n.instanceMatrix.array as Float32Array).set(m.instanceMatrix.array); n.setColorAt(0, new THREE.Color()); (n.instanceColor!.array as Float32Array).set(m.instanceColor!.array); this.group.remove(m); this.group.add(n); m.dispose(); return n; }
  update(cam: THREE.PerspectiveCamera, now: number) {
    const d = cam.getWorldDirection(new THREE.Vector3()), p = cam.position, force = this.dirty.size > 0 && now - this.t > .3; if (!force && p.distanceTo(this.last) < Math.max(2, p.y * .05) && d.distanceTo(this.dir) < .05) return; if (!force && now - this.t < .05) return;
    this.t = now; this.last.copy(p); this.dir.copy(d);
    if (this.dirty.size) { for (const k of this.dirty) this.chunk[k].length = 0; for (const L of this.own.values()) for (const q of L) { const k = this.ck(q); if (this.dirty.has(k)) this.chunk[k].push(q); } for (const k of this.dirty) { const L = this.chunk[k]; let lo = L[0]?.y ?? 0, hi = lo; for (const q of L) { if (q.y < lo) lo = q.y; if (q.y > hi) hi = q.y; } this.span[k] = [lo, hi]; } this.dirty.clear(); }
    const F = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)), S = new THREE.Sphere(), M = new THREE.Matrix4(), C = new THREE.Color(); this.slot.clear(); for (const k of this.kinds.values()) k.a = k.b = 0; const max = 900 * this.range;
    for (let j = 0; j < CHN; j++) for (let i = 0; i < CHN; i++) {
      const L = this.chunk[j * CHN + i]; if (!L.length) continue; const [lo, hi] = this.span[j * CHN + i]; S.center.set(-HALF + (i + .5) * CHS, Math.max(6, (lo + hi) / 2), -HALF + (j + .5) * CHS); S.radius = CHS * .8 + Math.max(0, hi - lo) / 2; if (S.center.distanceTo(p) - S.radius > max || (!F.intersectsSphere(S) && Math.hypot(S.center.x - p.x, S.center.z - p.z) > CHS)) continue;
      for (const q of L) {
        const k = this.kind(q.n), D = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z), z = Math.max(q.s[0], q.s[1], q.s[2]) * this.range; if (D > k.r1 * z) continue; const near = D < k.r0 * z; let m = near ? k.near : k.far; const n = near ? k.a++ : k.b++; if (n >= m.instanceMatrix.count) { m = this.grow(m); if (near) k.near = m; else k.far = m; }
        m.setMatrixAt(n, this.matrix(q, M)); if (q.id || HINGED.has(q.n)) this.slot.set(q, [k, near, n]); m.setColorAt(n, C.setRGB(q.c[0], q.c[1], q.c[2]));
      }
    }
    this.count = 0; for (const k of this.kinds.values()) for (const [m, n] of [[k.near, k.a], [k.far, k.b]] as const) { m.count = n; m.visible = n > 0; m.castShadow = m === k.near || (this.shadows && !k.tiny); this.count += n; if (n) { m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; } }
  }
}
