import { describe, expect, it } from 'vitest';
import { DEF } from '../src/data/buildings';
import { addCustomRoad, ROAD } from '../src/data/roads';
import { town } from '../src/sim/demo';
import { Game } from '../src/sim/game';

describe('city simulation', () => {
  const g = new Game('folyo', 3); town(g, 40);
  const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

  it('grows a town that pays for itself', () => { expect(g.pop).toBeGreaterThan(2000); expect(g.jobs).toBeGreaterThan(800); expect(g.money).toBeGreaterThan(0); expect(g.balance()).toBeGreaterThan(-20); expect([...g.all()].some(b => !b.own && b.level > 1)).toBe(true); });
  it('collects every kind of tax and pays for services', () => { for (const k of ['lakossagi', 'kereskedelmi', 'ipari']) expect(g.last.in[k]).toBeGreaterThan(0); for (const k of ['kozmu', 'oktatas', 'utak', 'jaratok']) expect(g.last.out[k]).toBeGreaterThan(0); });
  it('carries passengers on the bus lines', () => { expect(g.riders).toBeGreaterThan(20); expect(g.share.tomeg).toBeGreaterThan(.01); });
  it('puts cars on the roads', () => { expect(Math.max(...[...g.net.all()].map(e => e.vol[0] + e.vol[1]))).toBeGreaterThan(.5); expect(g.trips.length).toBeGreaterThan(0); });
  it('keeps buildings off the roads and apart', () => { for (const b of g.all()) { const d = DEF[b.def], c = Math.cos(b.rot), q = Math.sin(b.rot), W = d.lot[0] * 4 - .5, D = d.lot[1] * 4 - .5, foot = [-1, -.5, 0, .5, 1].flatMap(u => [-1, -.5, 0, .5, 1].map(v => [b.x + u * W * c + v * D * q, b.z - u * W * q + v * D * c])), on = foot.filter(([x, z]) => g.net.onRoad(x, z)).length, foreign = b.cells.filter(k => g.net.bld[k] !== b.id).length; expect(on, b.def).toBe(0); expect(foreign / b.cells.length, b.def).toBeLessThan(.12); } });
  it('saves and loads without losing anything', () => {
    const s = g.save(), h = Game.load(s); expect([...h.all()].length).toBe([...g.all()].length); expect([...h.net.all()].length).toBe([...g.net.all()].length); expect(h.money).toBeCloseTo(g.money, 1); expect(h.pop).toBeCloseTo(g.pop, -1); expect([...h.tr.allLines()].filter(l => l.ok).length).toBe([...g.tr.allLines()].filter(l => l.ok).length);
    for (let i = 0; i < 60; i++) h.step(); expect(h.pop).toBeGreaterThan(g.pop * .85); expect(s.length).toBeLessThan(3e6);
  });
  it('reacts to high taxes', () => { const h = Game.load(g.save()), p = h.pop, inc = h.last.in.lakossagi; h.tax.R = 20; for (let i = 0; i < 30; i++) h.step(); expect(h.last.in.lakossagi).toBeGreaterThan(inc); for (let i = 0; i < 300; i++) h.step(); expect(h.hap).toBeLessThan(g.hap - 6); expect(h.pop).toBeLessThan(p); });
  it('suffers without power', () => { const h = Game.load(g.save()); for (const b of [...h.all()]) if (DEF[b.def].stats.power) h.raze(b.id); for (let i = 0; i < 40; i++) h.step(); expect([...h.all()].some(b => b.prob.includes('aram'))).toBe(true); expect(h.hap).toBeLessThan(g.hap); });
  it('customizes, extends and upgrades a building', () => {
    const h = Game.load(g.save()); h.money = 9000; h.best = 1e5; const b = [...h.all()].find(q => q.def === 'altalanos')!; expect(b).toBeDefined(); const c0 = h.mul(b), m0 = h.money;
    expect(h.setCustom(b, { wall: 'plaster#3377aa', sign: 'PETŐFI ISKOLA' })).toBeNull(); expect(h.money).toBe(m0); expect(h.addMod(b, 'szarny')).toBeNull(); expect(h.setCustom(b, { floors: 4 })).toBeNull(); expect(h.upgrade(b)).toBeNull(); expect(h.mul(b)).toBeGreaterThan(c0 * 1.8); expect(h.money).toBeLessThan(m0);
    expect(h.looks(b).wall).toBe('plaster#3377aa');
  });
  it('builds, retypes and removes a custom road under existing houses safely', () => {
    const h = Game.load(g.save()); h.money = 9000; const t = addCustomRoad('sajat1', 'Saját út', 's2 t1.5 <d3 >d3 >c1.75 s2', { speed: 40, surface: 'aszfalt', wires: false }); const e = [...h.net.all()].find(q => q.t === 'lakoutca' && q.cols.length)!, n = [...h.all()].length;
    expect(h.retype(e, t)).toBeNull(); expect(h.net.edges[e.id]!.t).toBe('sajat1'); expect([...h.all()].length).toBeGreaterThan(n - 12); const k = Game.load(h.save()); expect([...k.net.all()].some(q => q.t === 'sajat1')).toBe(true); expect(ROAD.sajat1).toBeDefined();
    expect(h.razeRoad(e.id)).toBe(true); for (let i = 0; i < 20; i++) h.step();
  });
  it('lends and collects', () => { const h = Game.load(g.save()), m = h.money; expect(h.borrow(0)).toBe(true); expect(h.money).toBe(m + 1500); expect(h.borrow(0)).toBe(false); for (let i = 0; i < 30; i++) h.step(); expect(h.loans[0].left).toBeLessThan(1500 * 1.09); });
});
