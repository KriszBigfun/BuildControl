// Writes every building, road type and kit colour to disk so Blender can photograph them for the interface.
//   ART_OUT=dir npx vitest run --config tools/art/vitest.config.ts
import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { construct, DEFS } from '../../src/data/buildings';
import { ROADS, SURFACES } from '../../src/data/roads';

it('exports', () => {
  const out = process.env.ART_OUT!; mkdirSync(out, { recursive: true }); const list = [];
  for (const d of DEFS) {
    const g = construct(d, {}, 1, 0).bake().finish(), n = g.pos.length / 3; list.push({ id: d.id, cat: d.cat, lot: d.lot, n, t: g.idx.length, ns: g.nor.length / n, water: !!d.stats.needsWater });
    writeFileSync(`${out}/${d.id}.bin`, Buffer.concat([g.pos, g.nor, g.uv, g.col, g.aM, g.idx].map(a => Buffer.from(a.buffer, a.byteOffset, a.byteLength))));
  }
  writeFileSync(`${out}/index.json`, JSON.stringify({ buildings: list, roads: ROADS.map(r => ({ id: r.id, strips: r.strips, width: r.width, road: r.road, mat: SURFACES[r.surface].mat, wires: r.wires, lamps: r.lamps, walls: r.walls, cat: r.cat })) }));
  expect(list.length).toBe(DEFS.length);
});
