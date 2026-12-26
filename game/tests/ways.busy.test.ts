import { expect, it } from 'vitest';
import { town } from '../src/sim/demo';
import { Game } from '../src/sim/game';
import { blind } from '../src/render/ways';
import { watch } from './traffic';

it('no car turns in where the way of a house comes out, even if the house was not known when it set off', () => {
  const g = new Game('folyo', 7); town(g, 14); let bad = 0, seen = 0;
  watch(g, 110, 6, { pre: F => { F.doors = blind(g); F.hide = () => {}; F.solid = () => 3; F.view = () => true; const D = F.doors, of = D.of.bind(D); let k = 0; D.of = (id, now = true) => { D.fuel = 3; return !now && F.now < 1e9 && k < 1 ? null : of(id, now); };
    const bay = (F as unknown as { bay: (...a: unknown[]) => unknown }).bay.bind(F); (F as unknown as { bay: unknown }).bay = (...a: unknown[]) => { k = 0; const r = bay(...a); k = 1; return r; };   // the plans are drawn only after the place has been chosen
    const was = new Set<number>(), step = F.step.bind(F); F.step = dt => { k = 1; step(dt); for (const v of F.veh) if (v.pull === 'be' && v.bay?.kind === 'udvar' && !was.has(v.id)) { was.add(v.id); seen++; const c = v.bay.c, n = c.n * 6, P = c.P; if ((F as unknown as { blocks: (x: number, z: number, a: number, b: number, l: number) => boolean }).blocks(v.bay.X, v.bay.Z, P[n + 3], P[n + 4], v.m.rear + v.m.front)) bad++; } }; } });
  expect(seen).toBeGreaterThan(0); expect(bad).toBe(0);
}, 90_000);

it('a house that somebody is walking out of is known to be in use until they have reached the street', () => {
  const g = new Game('folyo', 7); town(g, 14); let used = 0, on = 0, off = 0;
  watch(g, 40, 5, { pre: F => { F.doors = blind(g); const step = F.step.bind(F); F.step = dt => { F.doors!.fuel = 3; step(dt); for (const p of F.people.L) { const G = p.S.find(s => s.gate)?.gate; if (!G) continue; used++; if (F.inUse(G.b)) on++; else off++; } }; } });
  expect(used).toBeGreaterThan(100); expect(off).toBe(0); expect(on).toBe(used);
}, 60_000);
