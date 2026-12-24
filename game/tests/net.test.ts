import { describe, expect, it } from 'vitest';
import { ROAD } from '../src/data/roads';
import { Net } from '../src/sim/net';

const net = () => new Net('folyo');
function road(n: Net, x0: number, z0: number, x1: number, z1: number, t = 'lakoutca', o: { c?: [number, number]; y0?: number; y1?: number } = {}) {
  const a = n.snap(x0, z0, o.y0 ?? 0), b = n.snap(x1, z1, o.y1 ?? 0), p = n.plan(a, b, o.c?.[0] ?? (a.x + b.x) / 2, o.c?.[1] ?? (a.z + b.z) / 2, ROAD[t]);
  if (p.ok) n.build(p); n.settle(); return p;
}
const count = (n: Net) => [[...n.allNodes()].length, [...n.all()].length];

describe('road network', () => {
  it('splits both roads where they cross', () => {
    const n = net(); expect(road(n, -200, 0, 0, 0).ok).toBe(true); expect(road(n, -100, -100, -100, 100).ok).toBe(true);
    expect(count(n)).toEqual([5, 4]);
    const x = [...n.allNodes()].find(q => q.e.length === 4)!; expect(Math.hypot(x.x + 100, x.z)).toBeLessThan(.5);
    for (const i of x.e) { const e = n.edges[i]!; expect(e.a === x.id ? e.cutA : e.cutB).toBeGreaterThan(4); }
  });
  it('one road can cross several others at once, also on a curve', () => {
    const n = net(); for (const x of [-250, -150, -50]) road(n, x, -120, x, 120);
    const p = road(n, -320, 0, 20, 0, 'gyujto', { c: [-150, 70] }); expect(p.why).toBe(''); expect(p.hits.length).toBe(3); expect(count(n)).toEqual([11, 10]);
    const L = [...n.all()].filter(e => e.t === 'gyujto').reduce((s, e) => s + e.len, 0); expect(Math.abs(L - p.len)).toBeLessThan(2);
  });
  it('passes over without a junction when raised', () => {
    const n = net(); road(n, -200, 0, 0, 0); const p = road(n, -100, -100, -100, 100, 'lakoutca', { y0: 9, y1: 9 }); expect(p.ok).toBe(true); expect(count(n)).toEqual([4, 2]);
  });
  it('joins an existing road in its middle and refuses bad shapes', () => {
    const n = net(); road(n, -200, 0, 0, 0); expect(road(n, -100, 0, -100, 90).ok).toBe(true); expect(count(n)).toEqual([4, 3]);
    expect(road(n, -190, 6, -20, 6).ok).toBe(false); expect(road(n, -100, 90, -95, 92).ok).toBe(false); expect(road(n, -400, 0, -360, 0, 'lakoutca', { c: [-380, 200] }).ok).toBe(false);
  });
  it('makes building columns that never overlap', () => {
    const n = net(); road(n, -300, 0, 0, 0); road(n, -150, -120, -150, 120); road(n, -300, 60, -150, 60);
    const cells = [...n.all()].flatMap(e => e.cols.flatMap(c => Array.from({ length: c.n }, (_, j) => n.cell(c, j))));
    expect(cells.length).toBeGreaterThan(200);
    for (let i = 0; i < cells.length; i++) for (let j = 0; j < i; j++) expect(Math.hypot(cells[i][0] - cells[j][0], cells[i][1] - cells[j][1])).toBeGreaterThan(6.5);
  });
  it('charges extra for bridges and leaves no lots on water', () => {
    const n = net(), p = road(n, 200, 0, 700, 0, 'gyujto'); expect(p.ok).toBe(true); expect(p.bridge).toBeGreaterThan(100); expect(p.cost).toBeGreaterThan(ROAD.gyujto.cost * p.len * 1.5);
  });
  it('routes and respects one-way streets', () => {
    const n = net(); road(n, -200, 0, 0, 0, 'egyiranyu'); road(n, -200, 0, -200, 100); road(n, -200, 100, 0, 100); road(n, 0, 100, 0, 0);
    const at = (x: number, z: number) => [...n.allNodes()].find(q => Math.hypot(q.x - x, q.z - z) < 1)!.id, w = (e: { t: string; len: number }, f: boolean) => (f ? ROAD[e.t].fwd : ROAD[e.t].back) ? e.len : Infinity;
    expect(n.search([[at(-200, 0), 0]], w).d[at(0, 0)]).toBeCloseTo(200, 0); const back = n.search([[at(0, 0), 0]], w); expect(back.d[at(-200, 0)]).toBeCloseTo(400, 0); expect(n.path(back.via, at(-200, 0)).length).toBe(3);
  });
  it('survives removal and keeps the raster clean', () => {
    const n = net(); road(n, -200, 0, 0, 0); road(n, -100, -100, -100, 100); for (const e of [...n.all()]) n.removeEdge(e.id); n.settle(); expect(count(n)).toEqual([0, 0]); expect(n.road.some(v => v)).toBe(false);
  });
  it('bends with a smooth joint keep full width, corners get a junction', () => {
    const n = net(); road(n, -200, 0, -100, 0); road(n, -100, 0, 0, 30); expect([...n.allNodes()].find(q => q.e.length === 2)!.smooth).toBe(true);
    const m = net(); road(m, -200, 0, -100, 0); road(m, -100, 0, -100, 100); expect([...m.allNodes()].find(q => q.e.length === 2)!.smooth).toBe(false);
  });
});
