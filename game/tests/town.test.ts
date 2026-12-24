// The sample town behind the start menu: every planned street gets built and reaches the utilities.
import { describe, expect, it } from 'vitest';
import { SAMPLE, town } from '../src/sim/demo';
import { Game } from '../src/sim/game';

describe('sample town', () => {
  for (const seed of [3, 7, 11, 2030]) it(`seed ${seed}: no street is blocked, no building is cut off`, () => {
    const g = new Game('folyo', seed), y = town(g, 34), off = [...g.all()].filter(b => b.built >= 1 && ['aram', 'viz', 'szennyviz'].every(p => b.prob.includes(p as never)));
    expect(y.log.filter(l => l.startsWith('road') && l.includes('Egy épület'))).toEqual([]); expect(off.map(b => b.def)).toEqual([]); expect(g.pop).toBeGreaterThan(2000); expect(g.money).toBeGreaterThan(0);
  }, 30000);
  it('behind the start menu has no shortage and no ruins', () => {
    const g = new Game('folyo', SAMPLE.seed); town(g, SAMPLE.months); for (const k of ['power', 'water', 'sewage', 'garbage'] as const) expect(g.util[k][1], k).toBeLessThan(g.util[k][0]); expect([...g.all()].filter(b => b.dead).length).toBe(0); expect(g.hap).toBeGreaterThan(55); expect(g.balance()).toBeGreaterThan(0);
  }, 30000);
});
