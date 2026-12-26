import { expect, it } from 'vitest';
import { construct, DEFS } from '../src/data/buildings';
import { chartOf, doorsOf } from '../src/render/ways';

it('a footpath that comes near a house door ends at that door', () => {
  const bad: string[] = [];
  for (const d of DEFS) for (const q of [{}, { sx: 1.2 }, { sx: .85 }]) {
    const g = construct(d, q, 1, 1), C = chartOf(g.finish(), d.lot), at = (x: number, z: number) => C.in[Math.floor(z * 2 + C.h / 2) * C.w + Math.floor(x * 2 + C.w / 2)];
    for (const e of doorsOf(C, g.props, [])) { if (e.kind !== 'leaf' || e.dz < .99 || e.y > .65 || !g.paths.some(p => p[1] < -e.z - 1.4 && p[3] > -e.z - 1.7 && Math.min(Math.abs(p[0] - e.x), Math.abs(p[2] - e.x)) < 4.9)) continue; if (![.6, 1.0].some(k => at(e.x, e.z + k) >= 3)) bad.push(`${d.id} ${JSON.stringify(q)} x${e.x.toFixed(1)}`); }
  }
  expect(bad).toEqual([]);
}, 60_000);
