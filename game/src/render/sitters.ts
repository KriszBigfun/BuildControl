// People who are not walking: on benches, at café tables and in bus shelters near the camera. Named residents take the seats of the place they are at.
import type { Game } from '../sim/game';
import type { Act } from '../sim/folk';
import type { Prop } from '../geo/geo';
import { anyone, draws, look, type Look, type Who } from './looks';

export interface Halt { id: number; x: number; y: number; z: number; r: number }
export interface Sitter { x: number; y: number; z: number; dx: number; dz: number; look: Look; who: Who; ph: number; pose: number; amp: 0; take: 1; c?: number; act: Act | 'var' | 'ul'; /** the seat */ key: number; /** height of the ground */ g: number; /** in a conversation: stays seated */ hold?: boolean }
interface Seat { x: number; y: number; z: number; dx: number; dz: number; h: number; k: 'pad' | 'kave' | 'var'; stand?: boolean; key: number }
/** Places on the kit models: across, forward, height of the seat, turn. */
const PLACE: Record<string, [number, number, number, number][]> = { bench: [[-.5, .03, .475, 0], [.42, .03, .475, 0]], cafe: [35, 155, 275].map(a => { const t = a * Math.PI / 180; return [.80 * Math.sin(t), .80 * Math.cos(t), .46, Math.PI + t] as [number, number, number, number]; }) };
const HALT: [number, number, number, number, boolean][] = [[-.85, -.92, .50, 0, false], [-.15, -.92, .50, 0, false], [1.12, -.62, .06, .5, true]];
const code = (x: number, z: number, i: number) => (Math.imul(Math.round(x * 4), 73856093) ^ Math.imul(Math.round(z * 4), 19349663) ^ Math.imul(i + 1, 83492791)) >>> 0;

/** Seats of a list of furniture. */
export function seats(L: readonly Prop[]): Seat[] {
  const o: Seat[] = []; for (const p of L) { const P = PLACE[p.n]; if (!P) continue; const c = Math.cos(p.r), s = Math.sin(p.r); P.forEach(([a, b, h, t], i) => o.push({ x: p.x + c * a + s * b, y: p.y, z: p.z - s * a + c * b, dx: Math.sin(p.r + t), dz: Math.cos(p.r + t), h: h * p.s[1], k: p.n === 'cafe' ? 'kave' : 'pad', key: code(p.x, p.z, i) })); } return o;
}
const halts = (h: Halt): Seat[] => { const c = Math.cos(h.r), s = Math.sin(h.r); return HALT.map(([a, b, y, t, stand], i) => ({ x: h.x + c * a + s * b, y: h.y, z: h.z - s * a + c * b, dx: Math.sin(h.r + t), dz: Math.cos(h.r + t), h: y, k: 'var', stand, key: code(h.x, h.z, i + 7) })); };
/** How likely a seat is taken. */
export function taken(k: Seat['k'], hour: number, cold: number, wet: number, pop: number): number {
  const day = hour < 6.5 || hour > 23.2 ? .02 : hour < 9 ? .35 : hour < 18.5 ? .85 : hour < 21.5 ? .7 : .25, rush = hour > 6.3 && hour < 9 ? 1 : hour > 15 && hour < 18.5 ? .9 : hour > 5.5 && hour < 22 ? .45 : .08, n = Math.min(1, pop / 700);
  return k === 'var' ? rush * .62 * n : (k === 'kave' ? .66 : .42) * day * n * Math.max(.04, 1 - cold * 1.15) * (1 - Math.min(.95, wet * (k === 'kave' ? .7 : 1.4)));
}

export class Sitters {
  L: Sitter[] = []; halts: Halt[] = []; private t = -9; private x = 1e9; private z = 1e9; private hour = -1;
  clear() { this.L = []; this.t = -9; this.x = 1e9; }
  /** Looks round once a second; `props` gives the furniture near a point and that of one building. */
  update(now: number, g: Game, props: { near(x: number, z: number, r: number): Prop[]; of(id: string): readonly Prop[] }, fx: number, fz: number, cam: number, cold: number, wet: number, flat: boolean, seen: (x: number, z: number) => boolean = () => false) {
    if (cam > 420) { if (this.L.length) this.L = []; this.x = 1e9; return; } const h = g.clock % 24, moved = Math.hypot(fx - this.x, fz - this.z) > 12; if (!moved && now - this.t < 1.1 && Math.abs(h - this.hour) < .1) return; this.t = now; this.x = fx; this.z = fz; this.hour = h;
    const R = flat ? 150 : 240, old = new Map(this.L.map(s => [`${s.x.toFixed(1)},${s.z.toFixed(1)},${s.who.seed}`, s])), used = new Set<number>(), out: Sitter[] = [], F = g.folk, day = Math.floor(g.clock / 24), put = (q: Seat, who: Who, act: Sitter['act'], c?: number) => { if (used.has(q.key) || out.length > 170) return false; used.add(q.key); const k = `${q.x.toFixed(1)},${q.z.toFixed(1)},${who.seed}`, o = old.get(k); if (o) { if (!out.includes(o)) out.push(o); return true; } if (seen(q.x, q.z)) return false; const l = look(who, cold), r = draws(q.key ^ who.seed), v = r(), turn = (r() - .5) * .5; out.push({ key: q.key, x: q.x, y: q.y + (q.stand ? q.h : q.h - .505 * l.k), z: q.z, dx: q.dx * Math.cos(turn) + q.dz * Math.sin(turn), dz: q.dz * Math.cos(turn) - q.dx * Math.sin(turn), look: l, who, ph: v * 40, pose: q.stand ? (v < .5 ? 1 : 0) : 2, amp: 0, take: 1, act, c, g: q.y }); return true; };
    for (const o of this.L) if (o.hold || seen(o.x, o.z)) { out.push(o); used.add(o.key); }   // nobody gets up or sits down out of nothing
    for (const { c, at, act } of F.sitting(fx, fz, R)) { const S = seats(props.of('b' + at)).filter(q => q.k === (act === 'kave' ? 'kave' : 'pad') || act === 'program'); for (let i = 0; i < S.length; i++) if (put(S[(c.seed + i) % S.length], F.who(c, act), act, c.id)) break; }
    const S = [...seats(props.near(fx, fz, R)), ...this.halts.filter(q => Math.hypot(q.x - fx, q.z - fz) < R).flatMap(halts)];
    for (const q of S) { const u = q.key % 1000 / 1000, turn = Math.floor(g.clock / (q.k === 'var' ? .55 : 1.5) + u), r = draws(q.key + turn * 7907); if (r() < taken(q.k, h, cold, wet, g.pop)) { const w = anyone(Math.floor(r() * 2 ** 31), h, day % 7 > 4); if (w.age < 10 && q.k === 'var') continue; put(q, { ...w, day }, q.k === 'var' ? 'var' : 'ul'); } }
    this.L = out;
  }
}
