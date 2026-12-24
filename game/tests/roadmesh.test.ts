import { describe, expect, it } from 'vitest';
import { ROADS } from '../src/data/roads';
import { edgeMesh, nodeMesh } from '../src/render/roadmesh';
import { Net } from '../src/sim/net';

const build = (id: string) => { const n = new Net('folyo'), T = ROADS.find(r => r.id === id)!, go = (x0: number, z0: number, x1: number, z1: number, cx?: number, cz?: number) => { const a = n.snap(x0, z0, 0), b = n.snap(x1, z1, 0), p = n.plan(a, b, cx ?? (a.x + b.x) / 2, cz ?? (a.z + b.z) / 2, T); expect(p.why).toBe(''); n.build(p); }; go(-700, 0, -400, 0); go(-550, -120, -550, 120); go(-400, 0, -200, 160, -260, 0); go(-400, 300, 1000, 300); n.settle(); return n; };
describe('road geometry', () => {
  for (const r of ROADS) it(r.id, () => {
    const n = build(r.id); let up = 0, down = 0, tris = 0;
    for (const p of [...[...n.all()].map(e => edgeMesh(n, e)), ...[...n.allNodes()].map(q => nodeMesh(n, q)).filter(q => q)]) {
      const g = p!.finish(); tris += g.idx.length / 3; expect(g.pos.every(Number.isFinite)).toBe(true); expect(g.uv.every(Number.isFinite)).toBe(true);
      for (let i = 0; i < g.idx.length; i += 3) { const a = g.idx[i] * 3; if (g.nor[g.idx[i] * 4 + 1] > 110) up++; if (g.nor[g.idx[i] * 4 + 1] < -110 && g.pos[a + 1] > -.05) down++; }
    }
    expect(up).toBeGreaterThan(20); expect(down / up).toBeLessThan(r.parking ? .45 : .25); expect(tris).toBeLessThan(90000);
  });
});
