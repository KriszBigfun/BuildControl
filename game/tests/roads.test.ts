import { describe, expect, it } from 'vitest';
import { ROADS } from '../src/data/roads';
import { height, MAPS, type MapId } from '../src/sim/map';

describe('road types', () => {
  it('offers at least 50 distinct types', () => {
    expect(ROADS.length).toBeGreaterThanOrEqual(50);
    expect(new Set(ROADS.map(r => r.id)).size).toBe(ROADS.length);
    expect(new Set(ROADS.map(r => r.name)).size).toBe(ROADS.length);
    expect(new Set(ROADS.map(r => r.spec + r.surface + r.wires + r.speed)).size).toBe(ROADS.length);
  });
  it.each(ROADS.map(r => [r.id, r] as const))('%s is consistent', (_id, r) => {
    expect(r.width).toBeGreaterThan(2); expect(r.cost).toBeGreaterThan(0); expect(r.upkeep).toBeGreaterThan(0);
    expect(r.road[1]).toBeGreaterThan(r.road[0]);
    expect(r.fwd + r.back > 0 || r.tram || r.rail || r.bike > 0 || r.walk || r.bus).toBe(true);
  });
  it('every map has land in the centre and water somewhere', () => {
    for (const m of Object.keys(MAPS) as MapId[]) {
      let wet = 0, dry = 0;
      for (let x = -1500; x <= 1500; x += 50) for (let z = -1500; z <= 1500; z += 50) height(m, x, z) < -4 ? wet++ : height(m, x, z) > -.1 && dry++;
      expect(wet).toBeGreaterThan(100); expect(dry / (wet + dry)).toBeGreaterThan(.6);
    }
  });
});
