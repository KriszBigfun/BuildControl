// Lots and buildings beside streets at any angle and along bends.
import { describe, expect, it } from 'vitest';
import { DEF } from '../src/data/buildings';
import { ROAD } from '../src/data/roads';
import { Game } from '../src/sim/game';

function street(deg: number, bend: number) {
  const g = new Game('folyo', 3), s = g.start(); g.free = true; const n = g.net, t = deg * Math.PI / 180, x1 = s.x + 60, z1 = s.z, p0 = n.snap(s.x, s.z, 0), p1 = n.snap(x1, z1, 0); g.buildRoad(n.plan(p0, p1, (p0.x + p1.x) / 2, (p0.z + p1.z) / 2, ROAD.lakoutca));
  const X = x1 + Math.cos(t) * 240, Z = z1 + Math.sin(t) * 240, P = n.plan(n.snap(x1, z1, 0), n.snap(X, Z, 0), (x1 + X) / 2 - Math.sin(t) * bend, (z1 + Z) / 2 + Math.cos(t) * bend, ROAD.lakoutca); expect(P.why).toBe(''); g.buildRoad(P); return { g, e: n.edges[g.made.edges[g.made.edges.length - 1]]! };
}
describe('lots beside slanted and curved streets', () => {
  for (const deg of [0, 9, 20, 45, 70]) for (const bend of [0, 60]) it(`${deg} degrees, bend ${bend}`, () => {
    const { g, e } = street(deg, bend), d = DEF.csaladi ?? DEF.tuzorseg; expect(e.cols.reduce((q, c) => q + c.n, 0)).toBeGreaterThan(290);
    for (let k = 20; k < e.len - 20; k += 6) for (const side of [1, -1]) { const w = g.net.at(e, k), m = g.aim(d, w.x - w.dz * 18 * side, w.z + w.dx * 18 * side); expect(m.ok, `${k} ${side}: ${m.why}`).toBe(true); const c = Math.cos(m.rot), s = Math.sin(m.rot), W = d.lot[0] * 4 - .5, D = d.lot[1] * 4 - .5; for (const [u, v] of [[-W, D], [0, D], [W, D], [W, -D], [-W, -D]]) expect(g.net.nearest(e, m.x + u * c + v * s, m.z - u * s + v * c).d).toBeGreaterThan(g.net.type(e).width / 2 - .1); }
    for (const c of e.cols) for (let j = 0; j < c.n; j++) { const [x, z] = g.net.cell(c, j); g.paint(x, z, 5, 'RL', true); } for (let i = 0; i < 500; i++) (g as unknown as { grow(z: string): boolean }).grow('RL');
    const B = [...g.all()].filter(b => !b.own); expect(B.length).toBeGreaterThan(8);
    for (const a of B) for (const b of B) if (a.id < b.id) { const r = Math.min(DEF[a.def].lot[0], DEF[a.def].lot[1]) * 4 + Math.min(DEF[b.def].lot[0], DEF[b.def].lot[1]) * 4; expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(r - .8); }
  });
});
