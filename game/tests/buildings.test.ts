import { describe, expect, it } from 'vitest';
import { construct, DEFS, MODS } from '../src/data/buildings';

describe('building catalogue', () => {
  it('has at least 100 unique buildings', () => {
    expect(DEFS.length).toBeGreaterThanOrEqual(100);
    expect(new Set(DEFS.map(d => d.id)).size).toBe(DEFS.length);
    expect(new Set(DEFS.map(d => d.name)).size).toBe(DEFS.length);
  });
  it.each(DEFS.map(d => [d.id, d] as const))('%s builds in every configuration', (_id, d) => {
    const size = (g: ReturnType<typeof construct>) => { const p = g.finish(); expect(p.pos.every(Number.isFinite)).toBe(true); expect(p.uv.every(Number.isFinite)).toBe(true); return p.idx.length / 3; };
    const a = size(construct(d, {}, 1, 0)), b = size(construct(d, {}, 1, 1));
    expect(a).toBeGreaterThan(40);
    expect(b).toBeLessThanOrEqual(a);
    size(construct(d, { floors: d.floors[2], level: 5, mods: d.mods, wall: 'plaster#3366aa', roof: 'slate', sx: .8 }, 2, 0));
    size(construct(d, { floors: d.floors[1] }, 3, 1));
    for (const m of d.mods) expect(MODS[m]).toBeDefined();
    const { pos } = construct(d, {}, 1, 1).finish();                 // stays on its lot (piers and jetties reach over water)
    let x = 0, z = 0; for (let i = 0; i < pos.length; i += 3) { x = Math.max(x, Math.abs(pos[i])); z = Math.max(z, Math.abs(pos[i + 2])); }
    if (!d.stats.needsWater && d.id !== 'szelturbina') { expect(x).toBeLessThan(d.lot[0] * 4 + 1.6); expect(z).toBeLessThan(d.lot[1] * 4 + 1.6); }
  });
});
