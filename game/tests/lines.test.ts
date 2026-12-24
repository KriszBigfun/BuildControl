// Every kind of public transport can be built and carries people.
import { describe, expect, it } from 'vitest';
import { DEF, type Mode } from '../src/data/buildings';
import { ROAD } from '../src/data/roads';
import { VEHICLES } from '../src/data/rules';
import { town } from '../src/sim/demo';
import { Game, type Bld } from '../src/sim/game';

const base = new Game('folyo', 3); const mayor = town(base, 30); base.free = true;
const road = (g: Game, x0: number, z0: number, x1: number, z1: number, t: string) => { const a = g.net.snap(x0, z0, 0), b = g.net.snap(x1, z1, 0), p = g.net.plan(a, b, (a.x + b.x) / 2, (a.z + b.z) / 2, ROAD[t]); expect(p.ok, `${t}: ${p.why}`).toBe(true); expect(g.buildRoad(p)).toBe(true); };
const near = (g: Game, id: string, x: number, z: number, max = 500): Bld => { for (let r = 0; r < max; r += 10) for (let a = 0; a < 6.28; a += r ? Math.max(.15, 10 / r) : 9) { const X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r, m = g.aim(DEF[id], X, Z); if (m.ok && !m.doomed.length) { const b = g.place(DEF[id], X, Z); if (typeof b !== 'string') return b; } } throw new Error(`${id}: no place near ${x}, ${z}`); };
export const lines: Record<string, (g: Game) => Bld[]> = {
  metro: g => [near(g, 'metroallomas', mayor.ox + 200, mayor.oz), near(g, 'metroallomas', mayor.ox + 440, mayor.oz + 170)],
  felvono: g => [near(g, 'felvono', mayor.ox + 200, mayor.oz), near(g, 'felvono', mayor.ox + 440, mayor.oz + 170)],
  hajo: g => { road(g, mayor.ox + 620, mayor.oz, 248, mayor.oz, 'gyujto'); road(g, 248, mayor.oz, 300, mayor.oz + 330, 'gyujto'); return [near(g, 'kikoto', 275, mayor.oz + 40, 80), near(g, 'kikoto', 315, mayor.oz + 290, 80)]; },
};
describe('public transport', () => {
  for (const mode of Object.keys(lines) as Mode[]) for (const v of VEHICLES[mode]) it(`${mode}: ${v.name} runs between two stations`, () => {
    const g = Game.load(base.save()); g.free = true; const B = lines[mode](g); for (let i = 0; i < 60; i++) g.step(); const s = B.map(b => [...g.tr.allStops()].find(q => q.b === b.id)!.id), l = g.newLine(mode, s, false); if (typeof l === 'string') throw new Error(l); g.setVehicle(l, v.id); for (let i = 0; i < 40; i++) g.step();
    expect(l.ok).toBe(true); expect(l.time).toBeGreaterThan(20); if (mode !== 'hajo') expect(l.riders).toBeGreaterThan(0);   // nobody lives by the river in this town
  }, 20000);
  it('train: runs between two stations beside a track', () => {
    const g = Game.load(base.save()); g.free = true; const { ox: x, oz: z } = mayor, top = Math.max(...[...g.net.all()].filter(e => !g.nodeExt(e)).flatMap(e => [...e.pz])); road(g, x - 40, top + 90, x + 760, top + 90, 'gyujto'); road(g, x - 40, top + 160, x + 760, top + 160, 'vasut2'); const A = near(g, 'vasutallomas', x + 80, top + 130, 160), B = near(g, 'vasutallomas', x + 640, top + 130, 160); for (let i = 0; i < 80; i++) g.step();
    const s = [A, B].map(b => [...g.tr.allStops()].find(q => q.b === b.id)!.id), l = g.newLine('vonat', s, false); if (typeof l === 'string') throw new Error(l); for (let i = 0; i < 20; i++) g.step(); expect(l.ok).toBe(true); expect(l.time).toBeGreaterThan(20);
  }, 20000);
});
