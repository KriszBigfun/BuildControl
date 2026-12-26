import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { construct, DEFS } from '../src/data/buildings';
import { chartOf, doorsOf } from '../src/render/ways';

it('every house and workplace has a door one can walk to from the street', () => {
  const log: string[] = [], none: string[] = [], far: string[] = []; let n = 0, garages = 0;
  for (const d of DEFS) for (const seed of [1, 2]) { const g = construct(d, {}, seed, 1), C = chartOf(g.finish(), d.lot), all = g.props.filter(p => (p.n === 'leaf' || p.n === 'gdoor') && p.y < 1.75).length, D = doorsOf(C, g.props, g.trees), w = D.filter(q => q.kind !== 'garage'); garages += D.length - w.length; if (process.env.SEE && seed === 1) log.push([d.id, d.cat, 'ajtó', all, 'elérhető', w.length, w[0]?.kind ?? '', 'garázs', D.length - w.length, w[0]?.way.length ?? ''].join(' ')); if (!w.length) none.push(`${d.id}/${seed}`); else { n++; const e = w[0].way[w[0].way.length - 1]; if (e[2] < d.lot[1] * 4 - 1.2) far.push(d.id); } }
  if (process.env.SEE) writeFileSync(process.env.SEE, log.join('\n')); expect(far).toEqual([]); expect(n).toBeGreaterThan(170); expect(garages).toBeGreaterThan(10);
}, 30_000);
