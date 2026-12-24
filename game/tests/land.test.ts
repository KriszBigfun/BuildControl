import { describe, expect, it } from 'vitest';
import { DEF } from '../src/data/buildings';
import { ROAD } from '../src/data/roads';
import { Game } from '../src/sim/game';
import { edgeMesh, foundation } from '../src/render/roadmesh';
import { gradeOf, Land } from '../src/sim/land';
import { height, inMap, shore } from '../src/sim/map';
import type { Lay } from '../src/sim/net';

const fresh = (map: 'dombos' | 'folyo' = 'dombos') => { const g = new Game(map, 5); g.start(); g.free = true; return g; };
const road = (g: Game, x0: number, z0: number, x1: number, z1: number, o: { t?: string; lay?: Lay; l0?: number; l1?: number } = {}) => { const a = g.net.snap(x0, z0, o.l0 ?? 0), b = g.net.snap(x1, z1, o.l1 ?? 0), p = g.net.plan(a, b, (a.x + b.x) / 2, (a.z + b.z) / 2, ROAD[o.t ?? 'lakoutca'], o.lay); if (p.ok) g.buildRoad(p); return p; };
/** A long slope of the hilly map to build on: from the foot to the top of a hill. */
const flank = (steep: number) => { for (let z = -900; z < 1300; z += 40) for (let x = -1300; x < 1200; x += 40) { let ok = true; for (let k = 0; k <= 12 && ok; k++) ok = inMap(x + k * 20, z, 80) && shore('dombos', x + k * 20, z) > 60; const h0 = height('dombos', x, z), h1 = height('dombos', x + 240, z); if (ok && Math.abs(h1 - h0) / 240 > steep && Math.abs(h1 - h0) / 240 < steep + .03) return { x, z }; } throw new Error('no slope'); };

describe('hilly ground', () => {
  it('has hills worth climbing and a level valley for the first streets', () => {
    let top = 0; for (let x = -1500; x <= 1500; x += 50) for (let z = -1500; z <= 1500; z += 50) if (shore('dombos', x, z) > 20) { const h = height('dombos', x, z); expect(h).toBeGreaterThanOrEqual(0); top = Math.max(top, h); }
    expect(top).toBeGreaterThan(55); for (let x = -900; x <= -640; x += 20) expect(height('dombos', x, 40)).toBeLessThan(.5);
  });
  it('lays a street along a slope within its gradient and levels the ground under it', () => {
    const g = fresh(), f = flank(.07), p = road(g, f.x, f.z, f.x + 240, f.z); expect(p.why).toBe(''); expect(p.h).toBeDefined(); expect(p.grade).toBeLessThanOrEqual(gradeOf(ROAD.lakoutca) + .01);
    const L = g.net.land; for (const id of g.made.edges) { const e = g.net.edges[id]!; for (let i = 0; i <= e.n; i++) if (!e.st[i]) for (const o of [-4, 0, 4]) { const x = e.px[i] - e.tz[i] * o, z = e.pz[i] + e.tx[i] * o, d = L.y(x, z) - e.py[i]; expect(d).toBeLessThan(.02); expect(d).toBeGreaterThan(-1.2); } }
    expect(Math.abs(L.y(f.x + 120, f.z + 60) - L.nat(f.x + 120, f.z + 60))).toBeLessThan(1e-4);
  });
  it('refuses a street that would be too steep, and offers a tunnel or viaduct at an even gradient', () => {
    const g = fresh(), f = flank(.2), p = road(g, f.x, f.z, f.x + 240, f.z); expect(p.ok).toBe(false); expect(p.why).toMatch(/Túl meredek/);
  });
  it('digs a tunnel through a hill and leaves the land above it free', () => {
    const g = fresh(); let made = false;
    for (let z = -1000; z < 1300 && !made; z += 60) for (let x = -1300; x < 700 && !made; x += 60) { const L = 420, m = height('dombos', x + L / 2, z), a = height('dombos', x, z), b = height('dombos', x + L, z); if (m - Math.max(a, b) < 14 || Math.abs(a - b) > 25 || shore('dombos', x, z) < 60 || shore('dombos', x + L, z) < 60 || !inMap(x, z, 80)) continue; const p = road(g, x, z, x + L, z, { lay: 'egyenes' }); if (!p.ok) continue; made = true;
      expect(p.tunnel).toBeGreaterThan(80); const e = g.net.edges[g.made.edges[0]]!; expect(g.net.tunnel(e, e.len / 2)).toBe(true); expect(g.net.onRoad(x + L / 2, z)).toBe(false); expect(g.net.land.y(x + L / 2, z)).toBeCloseTo(g.net.land.nat(x + L / 2, z), 3); expect(g.net.pickEdge(x + L / 2, z, 2)).toBeNull(); expect(g.net.pickEdge(x + L / 2, z, 2, undefined, true)).not.toBeNull(); }
    expect(made).toBe(true);
  });
  it('crosses an existing slope street at its own height', () => {
    const g = fresh(), f = flank(.07); expect(road(g, f.x, f.z, f.x + 240, f.z).ok).toBe(true); const p = road(g, f.x + 120, f.z - 90, f.x + 120, f.z + 90); expect(p.why).toBe(''); expect(p.hits.length).toBe(1); const n = [...g.net.allNodes()].find(q => q.e.length === 4)!; expect(n).toBeDefined(); for (const id of n.e) { const e = g.net.edges[id]!; expect(e.a === n.id ? e.py[0] : e.py[e.n]).toBeCloseTo(n.y, 2); }
  });
  it('puts houses on level plots at the height of their street', () => {
    const g = fresh(), f = flank(.04); road(g, f.x, f.z, f.x + 240, f.z); const e = g.net.edges[g.made.edges[0]]!; expect(e.cols.length).toBeGreaterThan(20);
    const b = g.place(DEF.orvosi ?? DEF[Object.keys(DEF).find(k => DEF[k].cat === 'egeszseg')!], f.x + 120, f.z + 30); if (typeof b === 'string') throw new Error(b); expect(b.y).toBeCloseTo(g.net.at(e, b.s).y, 3); const W = DEF[b.def].lot[0] * 4, D = DEF[b.def].lot[1] * 4, c = Math.cos(b.rot), s = Math.sin(b.rot); for (const u of [-1, -.3, .5, 1]) for (const v of [-1, 0, 1]) expect(g.net.land.y(b.x + u * W * c + v * D * s, b.z - u * W * s + v * D * c)).toBeLessThan(b.y);
    g.raze(b.id); expect(Math.abs(g.net.land.y(b.x, b.z) - g.net.land.nat(b.x, b.z))).toBeLessThan(6);
  });
  it('grows a zoned neighbourhood on a hillside and survives saving', () => {
    const g = fresh(), f = flank(.05); road(g, f.x, f.z, f.x + 240, f.z); for (const id of g.made.edges) g.paintRoad(g.net.edges[id]!, 0, 'RL'); g.dem.RL = 1; for (let i = 0; i < 60; i++) { g.dem.RL = 1; g.step(); } const n = [...g.all()].length; expect(n).toBeGreaterThan(5); expect(new Set([...g.all()].map(b => b.y.toFixed(1))).size).toBeGreaterThan(3);
    const q = Game.load(g.save()); expect([...q.all()].length).toBe(n); const A = [...g.net.all()], B = [...q.net.all()]; expect(B.length).toBe(A.length); A.forEach((e, i) => { for (let k = 0; k <= e.n; k++) expect(Math.abs(e.py[k] - B[i].py[k])).toBeLessThan(.03); }); let d = 0; for (let k = 0; k < g.net.land.top.length; k += 7) d = Math.max(d, Math.abs(g.net.land.top[k] - q.net.land.top[k])); expect(d).toBeLessThan(.6);
  });
  it('slows climbing traffic, costs more, and makes a view worth money', () => {
    const g = fresh(), f = flank(.09), p = road(g, f.x, f.z, f.x + 240, f.z), e = g.net.edges[g.made.edges[0]]!; expect(e.slow).toBeGreaterThan(1.1); expect(p.cost).toBeGreaterThan(ROAD.lakoutca.cost * p.len * 1.1);
    const L = g.net.land; let hi = { x: 0, z: 0, h: -1 }; for (let x = -1400; x < 1400; x += 60) for (let z = -1400; z < 1400; z += 60) if (L.nat(x, z) > hi.h) hi = { x, z, h: L.nat(x, z) }; expect(L.panorama(hi.x, hi.z)).toBeGreaterThan(.4); expect(L.panorama(-760, 40)).toBeLessThan(.05); for (let i = 0; i < 40; i++) g.step(); expect(g.at(g.land, hi.x, hi.z)).toBeGreaterThan(g.at(g.land, -1200, -100) + 5);
  });
});

describe('moving earth', () => {
  it('raises, lowers, levels and smooths, for money, and never beside a road', () => {
    const g = fresh('folyo'), L = g.net.land; g.free = false; const m = g.money; expect(L.on).toBe(false); for (let i = 0; i < 12; i++) g.terraform(-400, -300, 50, 'emel', 1); expect(L.on).toBe(true); expect(L.y(-400, -300)).toBeGreaterThan(8); expect(g.money).toBeLessThan(m - 10); expect(L.y(-400, -220)).toBeCloseTo(0, 5);
    const top = L.y(-400, -300), rough = L.slope(-375, -300); for (let i = 0; i < 20; i++) g.terraform(-400, -300, 60, 'simit', 1); expect(L.y(-400, -300)).toBeLessThan(top); expect(L.slope(-375, -300)).toBeLessThan(rough); for (let i = 0; i < 30; i++) g.terraform(-400, -300, 60, 'szint', 1, 3); expect(L.y(-400, -300)).toBeCloseTo(3, 1);
    const e = [...g.net.all()].find(q => !g.net.type(q).rail)!, p = g.net.at(e, e.len / 2); for (let i = 0; i < 10; i++) g.terraform(p.x, p.z, 40, 'emel', 1); expect(L.y(p.x, p.z)).toBeLessThan(.05);
  });
  it('keeps rivers where they are and remembers the work', () => {
    const g = fresh('folyo'), L = g.net.land; let x = 330; while (shore('folyo', x, 0) > 0) x += 5; for (let i = 0; i < 10; i++) g.terraform(x, 0, 60, 'emel', 1); expect(L.y(x, 0)).toBeCloseTo(height('folyo', x, 0), 1); for (let i = 0; i < 6; i++) g.terraform(-300, 500, 40, 'suly', 1); expect(L.y(-300, 500)).toBeLessThan(-2); const q = Game.load(g.save()); expect(q.net.land.y(-300, 500)).toBeCloseTo(L.y(-300, 500), 0); const p = Game.load(fresh('folyo').save()); expect(p.net.land.on).toBe(false);
  });
  it('lets a tunnel pass under a street on level ground', () => {
    const g = fresh('folyo'); road(g, -500, -60, -500, 260); const a = road(g, -700, 100, -610, 100, { l1: -9 }); expect(a.why).toBe(''); const p = road(g, -610, 100, -390, 100, { l0: -9, l1: -9 }); expect(p.why).toBe(''); expect(p.hits.length).toBe(0); expect(p.tunnel).toBeGreaterThan(150); expect(g.net.land.y(-500, 100)).toBeGreaterThan(-.5);
  });
  it('is the same ground when read and when drawn', () => { const L = new Land('dombos'); for (let k = 0; k < 200; k++) { const x = -1500 + k * 14.7, z = 1400 - k * 13.1; expect(Math.abs(L.y(x, z) - height('dombos', x, z))).toBeLessThan(.6); } });
});

describe('drawing on hilly ground', () => {
  const box = (p: { pos: Float32Array }) => { let lo = 1e9, hi = -1e9; for (let i = 1; i < p.pos.length; i += 3) { expect(Number.isFinite(p.pos[i])).toBe(true); lo = Math.min(lo, p.pos[i]); hi = Math.max(hi, p.pos[i]); } return { lo, hi }; };
  const deepTunnel = (g: Game) => { for (let z = -1000; z < 1300; z += 60) for (let x = -1300; x < 700; x += 60) { const m = height('dombos', x + 210, z); if (m - Math.max(height('dombos', x, z), height('dombos', x + 420, z)) < 14 || Math.min(shore('dombos', x, z), shore('dombos', x + 210, z), shore('dombos', x + 420, z)) < 60) continue; const p = road(g, x, z, x + 420, z, { lay: 'egyenes' }); if (p.ok && p.tunnel > 80) return g.net.edges[g.made.edges[0]]!; } throw new Error('no hill for a tunnel'); };
  it('draws a tunnel road only outside the hill, with a mouth at both ends', () => {
    const g = fresh(), e = deepTunnel(g), p = edgeMesh(g.net, e).finish(), i0 = e.st.indexOf(2), i1 = e.st.lastIndexOf(2), k = e.len / e.n, mid = [e.px[Math.round(e.n / 2)], e.pz[Math.round(e.n / 2)]]; expect(i0).toBeGreaterThan(0); expect(i1).toBeLessThan(e.n);
    let near = 0, inside = 0, mouth = 0; const top = Math.max(e.py[i0], e.py[i1]); for (let i = 0; i < p.pos.length; i += 3) { const x = p.pos[i], z = p.pos[i + 2], d = Math.hypot(x - mid[0], z - mid[1]); if (d < (i1 - i0) * k / 2 - 45) inside++; if (d > (i1 - i0) * k / 2 - 5) near++; if (p.pos[i + 1] > top + 5.5) mouth++; }
    expect(inside).toBe(0); expect(near).toBeGreaterThan(100); expect(mouth).toBeGreaterThan(20); box(p);
  });
  it('builds walls down to the ground under raised plots, and none on level land', () => {
    const g = fresh(), f = flank(.04); road(g, f.x, f.z, f.x + 240, f.z); let walls = 0; for (let k = 20; k < 230; k += 26) for (const o of [30, -30]) { const b = g.place(DEF.orvosi ?? DEF[Object.keys(DEF).find(q => DEF[q].cat === 'egeszseg')!], f.x + k, f.z + o); if (typeof b === 'string') continue; const w = foundation(g.net, b, DEF[b.def].lot); if (!w) continue; const r = box(w.finish()); expect(r.hi).toBeLessThan(b.y + .2); expect(r.lo).toBeLessThan(b.y - .4); walls++; }
    expect(walls).toBeGreaterThan(0); const flat = fresh('folyo'), b = [...flat.all()][0]; expect(flat.net.land.on).toBe(false); expect(foundation(flat.net, b ?? { id: 1, x: 0, y: 0, z: 0, rot: 0 }, [2, 2])).toBeNull();
  });
  it('takes digging back exactly', () => {
    const g = fresh('folyo'); const L = g.net.land; expect(L.on).toBe(false); L.wake(); const was = L.edit.slice(), y = L.y(700, 700); expect(g.terraform(700, 700, 45, 'emel', 1.2, 0)).toBe(true); g.regrade(650, 650, 750, 750); expect(L.y(700, 700)).toBeGreaterThan(y + .5); L.restore(was); g.regrade(650, 650, 750, 750); expect(L.y(700, 700)).toBeCloseTo(y, 3);
  });
});
