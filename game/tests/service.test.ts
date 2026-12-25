// Fares, tunnels, boat courses, depots, night services and lines to the region.
import { describe, expect, it } from 'vitest';
import { DEF, type Mode } from '../src/data/buildings';
import { ROAD } from '../src/data/roads';
import { town } from '../src/sim/demo';
import { Game, type Bld } from '../src/sim/game';
import { shore, type MapId } from '../src/sim/map';
import type { Line } from '../src/sim/transit';
import { curve, sail } from '../src/sim/water';

const base = new Game('folyo', 3), mayor = town(base, 60); base.free = true; const json = base.save();
const fresh = () => { const g = Game.load(json); g.free = true; return g; };
const near = (g: Game, id: string, x: number, z: number, max = 700): Bld => { for (let r = 0; r < max; r += 10) for (let a = 0; a < 6.28; a += r ? Math.max(.15, 10 / r) : 9) { const m = g.aim(DEF[id], x + Math.cos(a) * r, z + Math.sin(a) * r); if (m.ok && !m.doomed.length) { const b = g.place(DEF[id], x + Math.cos(a) * r, z + Math.sin(a) * r); if (typeof b !== 'string') return b; } } throw new Error(`${id}: no place`); };
const line = (l: Line | string): Line => { if (typeof l === 'string') throw new Error(l); return l; };
const bus = (g: Game): Line => { const E = [...g.net.all()].filter(e => !g.nodeExt(e) && g.tr.fits('busz', e) && [...g.all()].some(b => b.e === e.id)).sort((a, b) => a.cx + a.cz - b.cx - b.cz), pick = [E[0], E[E.length >> 1], E[E.length - 1]]; return line(g.newLine('busz', pick.map(e => { const p = g.net.at(e, e.len / 2); return g.tr.addStop('busz', e.id, e.len / 2, p.x, p.z, 'x').id; }))); };
const riders = (set: (g: Game, l: Line) => void, days = 90) => { const g = fresh(), l = bus(g); set(g, l); let s = 0; for (let i = 0; i < days; i++) { g.step(); if (i > 30) s += l.riders; } return { r: s / (days - 31), g, l }; };

describe('fares', () => {
  it('fewer people ride when the ticket is dearer, more when it is free', () => {
    const [free, usual, dear] = [0, 350, 1200].map(p => riders((_g, l) => { l.price = p; }).r); expect(usual).toBeGreaterThan(5); expect(free).toBeGreaterThan(usual * 1.15); expect(dear).toBeLessThan(usual * .6);
  }, 60000);
  it('the highest price does not bring the most money', () => { const at = (p: number) => { const q = riders((_g, l) => { l.price = p; }); return q.r * p; }; expect(at(1200)).toBeLessThan(at(500)); }, 60000);
  it('a season ticket softens a high price', () => { const plain = riders((_g, l) => { l.price = 800; }).r, pass = riders((g, l) => { l.price = 800; g.toggle('berlet'); }).r; expect(pass).toBeGreaterThan(plain * 1.1); }, 60000);
});
describe('boats', () => {
  const landings: [MapId, number, number, number, number][] = [['folyo', 300, -900, 360, 900], ['sziget', -100, -1200, 90, 1200], ['to', 620, 1000, 300, -300]];
  it.each(landings)('%s: the course stays on the water', (map, ax, az, bx, bz) => {
    const wet = (x: number, z: number) => { for (let r = 0; r < 400; r += 6) for (let a = 0; a < 6.28; a += .3) if (shore(map, x + Math.cos(a) * r, z + Math.sin(a) * r) < -20) return [x + Math.cos(a) * r, z + Math.sin(a) * r]; throw new Error('dry'); }, A = wet(ax, az), B = wet(bx, bz), P = sail(map, A[0], A[1], B[0], B[1])!;
    expect(P.length).toBeGreaterThan(8); for (let i = 1; i < P.length; i++) for (const t of [0, .5]) expect(shore(map, P[i][0] * (1 - t) + P[i - 1][0] * t, P[i][1] * (1 - t) + P[i - 1][1] * t)).toBeLessThan(-5); expect(sail(map, B[0], B[1], A[0], A[1])).toEqual([...P].reverse());
  });
  it('separate river arms are not connected', () => { expect(sail('delta', -640, 0, 820, 0)).toBeNull(); });
});
describe('metro', () => {
  it('the curve passes through every point', () => { const P: [number, number][] = [[0, 0], [300, 40], [420, 380], [100, 500]], C = curve(P); expect(C.length).toBe(3); C.forEach((c, i) => { expect(c[0][0]).toBeCloseTo(P[i][0]); expect(c[c.length - 1][1]).toBeCloseTo(P[i + 1][1]); }); expect(curve(P, true).length).toBe(4); });
  it('digging costs money, bends are kept in a save, and a shared tunnel is paid once', () => {
    const g = fresh(), st = [[200, 0], [440, 170], [60, 190]].map(([x, z]) => near(g, 'metroallomas', mayor.ox + x, mayor.oz + z)); const ids = st.map(b => [...g.tr.allStops()].find(s => s.b === b.id)!.id), bends = [{ a: ids[0], b: ids[1], pts: [[st[0].x + 60, st[0].z + 160]] as [number, number][] }];
    g.free = false; g.money = 5000; g.best = 9999; const straight = line(g.newLine('metro', ids)); const cost = 5000 - g.money, len = straight.legs[0].len; expect(cost).toBeGreaterThan(g.vehCost(straight) * 2 + 60); g.dropLine(straight); expect(g.tr.stops[ids[0]]).toBeTruthy();
    const l = line(g.newLine('metro', ids, false, bends)); expect(l.legs[0].len).toBeGreaterThan(len * 1.05); expect(l.legs.length).toBe(4); expect(g.tr.digging(l)).toBeGreaterThan(100); const m = g.money, two = line(g.newLine('metro', ids.slice(0, 2))); expect(m - g.money).toBeCloseTo(g.vehCost(two) * 2);
    const h = Game.load(g.save()), k = [...h.tr.allLines()].find(q => q.bends)!; expect(k.legs[0].len).toBeCloseTo(l.legs[0].len, 0);
  }, 30000);
});
describe('depots and nights', () => {
  it('a bus garage makes buses cheaper and brings passengers', () => {
    const none = riders(() => {}), dep = riders(g => { near(g, 'buszgarazs', mayor.ox + 200, mayor.oz); }); expect(none.g.depotOf('busz')!.fit).toBe(0); expect(dep.g.depotOf('busz')!.fit).toBeGreaterThanOrEqual(30); expect(dep.g.lineCost(dep.l)).toBeCloseTo(none.g.lineCost(none.l) * .8, 3); expect(dep.g.vehCost(dep.l)).toBeLessThan(none.g.vehCost(none.l)); expect(dep.g.tr.cover.busz).toBe(1);
  }, 60000);
  it('night services cost more and carry the late crowd', () => { const day = riders(() => {}), night = riders((_g, l) => { l.night = true; }); expect(night.g.lineCost(night.l)).toBeCloseTo(day.g.lineCost(day.l) * 1.25, 3); expect(night.r).toBeGreaterThan(day.r); }, 60000);
});
describe('regional lines', () => {
  it('a bus station sends coaches to the motorway and brings visitors', () => {
    const g = fresh(); expect(typeof g.newRegional('busz')).toBe('string'); expect([...g.tr.allStops()].some(s => s.ext)).toBe(false); near(g, 'buszpalyaudvar', mayor.ox + 200, mayor.oz); for (let i = 0; i < 8; i++) g.step(); const l = line(g.newRegional('busz')); expect(l.ok).toBe(true); expect(g.tr.regional(l)).toBe(true); for (let i = 0; i < 60; i++) g.step(); expect(l.riders).toBeGreaterThan(1); expect(g.region).toBeGreaterThan(1);
    const h = Game.load(g.save()), k = [...h.tr.allLines()].find(q => h.tr.regional(q))!; expect(h.tr.regional(k) && k.ok).toBe(true); expect(h.region).toBeCloseTo(g.region); g.dropLine(l); expect([...g.tr.allStops()].some(s => s.ext)).toBe(false);
  }, 60000);
  it('trains need a track from the station to the map edge', () => {
    const g = fresh(), a = g.net.snap(-1080, -560, 0), b = g.net.snap(-700, -560, 0); g.buildRoad(g.net.plan(a, b, -890, -560, ROAD.vasut2)); for (const b of [...g.all()]) if (Math.abs(b.x + 760) < 90 && b.z < 60) g.remove(b.id); const c = g.net.snap(-760, 40, 0), d = g.net.snap(-740, -488, 0), r = g.net.plan(c, d, -790, -200, ROAD.gyujto); expect(g.buildRoad(r), r.why).toBe(true); const e = g.net.snap(-740, -488, 0), f = g.net.snap(-1000, -488, 0), q = g.net.plan(e, f, -870, -488, ROAD.gyujto); expect(g.buildRoad(q), q.why).toBe(true);
    near(g, 'vasutallomas', -870, -515, 200); const l = line(g.newRegional('vonat')); expect(l.ok).toBe(true); for (let i = 0; i < 40; i++) g.step(); expect(l.riders).toBeGreaterThan(1);
  }, 60000);
});
export type { Mode };
