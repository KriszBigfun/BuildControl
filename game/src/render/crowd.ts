// Draws people: body, head and hair are pieces of their own, joined by the same bones; three levels of detail with distance.
import * as THREE from 'three';
import { figureReady, person, personShade, piece, PLACE, rig, ROW, ROWS, shape, SKIN, TINTS, upload, who, type Piece } from './figures';
import { features, hex, type Look } from './looks';
import { U } from './material';
import { mover } from './motion';
import { DO, Mover } from './rig';

/** How somebody moves: turn of the step, length of the step, what they are doing (see `DO`) and how far that is taken up. */
export interface Gait { ph: number; amp: number; pose: number; take: number }
const wayOf = mover(SKIN, `P = position; vec3 n = vec3(0., 1., 0.); bcSkin(P, n); D = bT(${TINTS + 1}).yzw;`, { tWho: { value: who } });
interface Lot { way?: THREE.Mesh; mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.Material>; row: THREE.InstancedBufferAttribute; n: number; low?: THREE.InstancedBufferGeometry }
const movers = new WeakMap<Gait, Mover & { s?: number; k?: number; /** where they stood in the last picture */ x?: number; y?: number; z?: number; f?: number }>(); let count = 0;
/** Rows of the table are shared by the town and the photo studio: the studio takes the last one. */
const near = 170, mid = 2300;
/** Clothes that stand off the hips: how much further out the arms hang. */
const WIDE: Record<string, number> = { w_old: .13, w_dress: .11, k_girl: .05 };
/** Rows kept for the people in the player's home. */
export const INDOORS = 8;

export class Crowd {
  group = new THREE.Group(); /** The same people, writing how far they have come. */ ways = new THREE.Group(); private lots = new Map<string, Lot>(); private n = 0; private frame = 0; private now = 0; /** how far details reach, 1 is normal */ fine = 1;
  constructor(private from = 0, private cap = ROWS - 1 - INDOORS, private mat: THREE.Material = person) {}
  private lot(id: string): Lot | null {
    let l = this.lots.get(id); if (l) return l; const [name, L] = [id.slice(0, -1), +id[id.length - 1]], p = piece(name); if (!p) return null; const cap = L === 2 ? this.cap : Math.min(this.cap, L ? 220 : 64), row = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute, body = /^[mwk]_/.test(name), head = piece(name[0] === 'k' ? 'k1' : name[0] === 'w' ? 'w1' : 'm1') as Piece;
    const far = () => shape([[p.lod[p.lod.length - 1], p.tile], [head.lod[2], 255]], row), g = body && L === 2 ? far() : shape([[p.lod[Math.min(L, p.lod.length - 1)], p.tile]], row), mesh = new THREE.Mesh(g, this.mat); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = body || (L < 2 && p.lod[0].n > 900); mesh.customDepthMaterial = personShade; mesh.visible = false; l = { mesh, row, n: 0 };
    if (L < 2 && mesh.castShadow) mesh.userData.low = l.low = body ? far() : shape([[p.lod[2], p.tile]], row); this.group.add(mesh); if (L < 2) { const w = l.way = new THREE.Mesh(g, wayOf); w.frustumCulled = false; this.ways.add(w); } this.lots.set(id, l); return l;
  }
  private add(id: string, row: number) { const l = this.lot(id); if (!l || l.n >= l.row.count) return; (l.row.array as Float32Array)[l.n++] = row; }
  begin() { for (const l of this.lots.values()) l.n = 0; this.n = 0; this.frame++; this.now = U.uTime.value; }
  /** Somebody at a place, facing (dx, dz); D is the square of their distance from the camera. */
  put(k: Look, D: number, x: number, y: number, z: number, dx: number, dz: number, size: number, g: Gait): Mover | null {
    if (this.n >= this.cap || !figureReady()) return null; const row = this.from + this.n++, L = D < near * this.fine ? 0 : D < mid * this.fine ? 1 : 2, f = features(k); let m = movers.get(g); if (!m) { movers.set(g, m = new Mover()); m.k = count++; m.s = m.k * .61803 % 1; }
    const every = L === 0 ? 1 : L === 1 ? 2 : D < 9000 ? 3 : 5; if (m.tick < 0 || this.frame - m.tick >= every || this.frame < m.tick) { m.tick = this.frame - (m.tick < 0 && every > 1 ? m.k! % every : 0); m.step(this.now, g.take > .5 || g.pose === DO.bringa ? g.pose : 0, g.ph, g.amp, m.s!, /old$/.test(k.m) ? .13 : 0, rig(k.m), f.girth, k.m[0] === 'k' ? 1.24 - Math.max(0, k.k - .66) * .55 : 1.075, (WIDE[k.m] ?? 0) + Math.max(0, f.girth - 1.04) * .3); }
    const T = who.image.data as Float32Array, o = row * ROW * 4; T.set(m.m, o); let q = o + PLACE * 4; T[q] = x; T[q + 1] = y; T[q + 2] = z; T[q + 3] = k.k * size; T[q + 4] = dx; T[q + 5] = dz; T[q + 6] = piece(f.face)?.tile ?? 0; q = o + TINTS * 4; T[q] = tone(k.top); T[q + 1] = k.skin; T[q + 2] = k.hair; T[q + 3] = k.bottom; T[q + 4] = k.accent; const old = m.f === this.frame - 1; T[q + 5] = old ? x - m.x! : 0; T[q + 6] = old ? y - m.y! : 0; T[q + 7] = old ? z - m.z! : 0; m.x = x; m.y = y; m.z = z; m.f = this.frame;
    this.add(k.m + L, row); if (L < 2) this.add(f.face + L, row); if (f.cut !== 'kopasz' || L < 2) this.add(f.cut + L, row); if (f.specs && L < 2) this.add(f.specs + L, row); return m;
  }
  end() {
    for (const l of this.lots.values()) { l.mesh.visible = l.n > 0; if (l.way) l.way.visible = l.n > 0; l.mesh.geometry.instanceCount = l.n; if (l.low) l.low.instanceCount = l.n; if (!l.n) continue; l.row.clearUpdateRanges(); l.row.addUpdateRange(0, l.n); l.row.needsUpdate = true; }
    if (this.n) upload(this.from, this.n);
  }
}
const tones = new Map<string, number>(); const tone = (c: string) => { let v = tones.get(c); if (v === undefined) tones.set(c, v = hex(c)); return v; };
/** Where a hand is in the world; `row` is what `put` returned. */
export function palm(m: Mover, k: Look, right: boolean, x: number, y: number, z: number, dx: number, dz: number, size: number, out: { x: number; y: number; z: number }) {
  const J = rig(k.m).J, b = right ? 10 : 7, s = right ? -1 : 1, px = J[b * 3] + s * .5736 * .085, py = J[b * 3 + 1] - .8192 * .085, pz = J[b * 3 + 2] + .012, M = m.m, o = b * 12, c = k.k * size, X = (M[o] * px + M[o + 1] * py + M[o + 2] * pz + M[o + 3]) * c, Y = (M[o + 4] * px + M[o + 5] * py + M[o + 6] * pz + M[o + 7]) * c, Z = (M[o + 8] * px + M[o + 9] * py + M[o + 10] * pz + M[o + 11]) * c; out.x = x + dz * X + dx * Z; out.y = y + Y; out.z = z - dx * X + dz * Z; return out;
}
