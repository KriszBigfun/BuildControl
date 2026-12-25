// Roundabouts and motorway interchanges: they can be built, everybody gets everywhere the legal way, and nobody hits anybody.
import { describe, expect, it } from 'vitest';
import { ROAD } from '../src/data/roads';
import { Game } from '../src/sim/game';
import { lanesOf } from '../src/sim/junction';
import { CROSS, RING, type Cross, type RingSize } from '../src/sim/works';
import { lay, rng, show, watch } from './traffic';

const X = -900;
/** A motorway from west to east with somewhere to go at both ends, and a street at its side. */
const motorway = () => { const g = new Game('folyo', 1); g.free = true; lay(g, X - 330, 0, X + 330, 0, 'ap2'); return g; };
/** Every road end can be reached from every other one without a forbidden turn. */
const reach = (g: Game) => {
  const N = g.net, ends = [...N.allNodes()].filter(n => n.e.length === 1 && !n.ext && Math.hypot(n.x - X, n.z) < 420), miss: string[] = [];
  for (const a of ends) { const R = N.search([[a.id, 0]], (e, f) => (f ? N.type(e).fwd : N.type(e).back) ? e.len : Infinity, Infinity, undefined, true); for (const b of ends) if (a !== b && !Number.isFinite(R.d[b.id])) miss.push(`${a.x.toFixed(0)},${a.z.toFixed(0)} → ${b.x.toFixed(0)},${b.z.toFixed(0)}`); } return { ends: ends.length, miss };
};
/** Traffic between all road ends along the shortest legal ways. */
const across = (g: Game, seed: number, n = 70) => { const N = g.net, r = rng(seed), ends = [...N.allNodes()].filter(q => q.e.length === 1 && !q.ext && Math.hypot(q.x - X, q.z) < 420), P: [number, boolean][][] = []; for (const a of ends) { const R = N.search([[a.id, 0]], (e, f) => (f ? N.type(e).fwd : N.type(e).back) ? e.len : Infinity, Infinity, undefined, true); for (const b of ends) if (a !== b) { const p = N.path(R, b.id); if (p.length) P.push(p); } }
  return (F: Parameters<NonNullable<NonNullable<Parameters<typeof watch>[3]>['feed']>>[0]) => { if (F.veh.length < n && P.length) { const p = P[Math.floor(r() * P.length)], a = N.edges[p[0][0]]!, b = N.edges[p[p.length - 1][0]]!; F.spawn({ mode: r() < .2 ? 'teher' : 'auto', path: [...p], s0: p[0][1] ? 12 : a.len - 12, s1: p[p.length - 1][1] ? b.len - 14 : 14 }); } }; };

describe('roundabouts', () => {
  const K: [RingSize, string, string][] = [['kicsi', 'lakoutca', 'gyujto'], ['kozepes', 'gyujto', 'gyujto_ker'], ['kozepes', 'negy', 'lakoutca'], ['nagy', 'negy', 'hat']];
  it.each(K)('%s with %s and %s', (size, A, B) => {
    const g = new Game('folyo', 1); g.free = true; lay(g, X - 160, 0, X + 160, 0, A); lay(g, X, -160, X, 160, B); expect(g.buildWork({ k: 'kor', x: X + 3, z: 2, size })).toBeNull(); expect(g.net.rings).toHaveLength(1); const r = g.net.rings[0]; expect(Math.hypot(r.x - X, r.z)).toBeLessThan(1.5); expect(Math.abs(r.r - RING[size].r)).toBeLessThan(2);
    expect(reach(g)).toEqual({ ends: 4, miss: [] }); const w = watch(g, 90, 4, { feed: across(g, 5) }); show(w); expect([...w.crash.values()]).toEqual([]); expect(w.stuck).toBe(0); expect(w.jump).toBe(0); expect(w.moving).toBeGreaterThan(.45);
    const h = Game.load(g.save()); expect(h.net.rings).toHaveLength(1); expect(h.dropRing(h.net.rings[0].edges[0])).toBe(true); expect(h.net.rings).toHaveLength(0); expect(reach(h)).toEqual({ ends: 4, miss: [] });
  }, 60000);
  it('a T-junction and a plain street work too, a crowded place does not', () => {
    const g = new Game('folyo', 1); g.free = true; lay(g, X - 160, 0, X + 160, 0, 'lakoutca'); lay(g, X, 0, X, 160, 'lakoutca'); expect(g.tryWork({ k: 'kor', x: X + 90, z: 0, size: 'kicsi' }).ok).toBe(true); expect(g.buildWork({ k: 'kor', x: X, z: 0, size: 'kicsi' })).toBeNull(); expect(reach(g)).toEqual({ ends: 3, miss: [] });
    lay(g, X + 40, 0, X + 40, -120, 'lakoutca'); expect(g.tryWork({ k: 'kor', x: X + 40, z: 0, size: 'kozepes' }).ok).toBe(false); expect(g.tryWork({ k: 'kor', x: X - 400, z: 300, size: 'kicsi' }).ok).toBe(false);
  });
});
describe('interchanges', () => {
  it.each(Object.keys(CROSS) as Cross[])('%s', kind => {
    const g = motorway(), o = { k: 'csomo' as const, x: X, z: 3, kind, cross: 'negy', flip: false }, t = g.tryWork(o); expect(t.why).toBe(''); expect(g.net.edges.filter(Boolean)).toHaveLength(motorway().net.edges.filter(Boolean).length); expect(g.buildWork(o)).toBeNull(); if (kind === 'lohere') for (const q of [1, -1]) lay(g, X, 190 * q, X, 300 * q, 'negy');
    for (const e of g.net.all()) if (e.t === 'lehajto') expect(lanesOf(ROAD.lehajto, true, 'd')).toHaveLength(1); expect(reach(g)).toEqual({ ends: kind === 'trombita' ? 3 : 4, miss: [] });
    const w = watch(g, 100, 4, { feed: across(g, 5) }); show(w); expect([...w.crash.values()]).toEqual([]); expect(w.stuck).toBe(0); expect(w.jump).toBe(0); expect(w.moving).toBeGreaterThan(.45); const h = Game.load(g.save()); expect(h.net.signs).toBe(true); expect(reach(h)).toEqual({ ends: kind === 'trombita' ? 3 : 4, miss: [] });
  }, 60000);
  it('needs a motorway with room', () => { const g = motorway(); expect(g.tryWork({ k: 'csomo', x: X, z: 200, kind: 'rombusz', cross: 'negy', flip: false }).ok).toBe(false); expect(g.tryWork({ k: 'csomo', x: X + 300, z: 0, kind: 'lohere', cross: 'negy', flip: false }).ok).toBe(false); });
});
