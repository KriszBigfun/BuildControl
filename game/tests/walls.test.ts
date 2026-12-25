import { expect, it } from 'vitest';
import { ROAD } from '../src/data/roads';
import { town } from '../src/sim/demo';
import { Game } from '../src/sim/game';
import { lay, show, watch } from './traffic';

it('keeps cars and people out of the houses along the street', () => {
  const g = new Game('folyo', 7); town(g, 12); const house = (x: number, z: number) => g.net.houseAt(x, z) ? 2 : 0; let cars = 0, people = 0, seen = 0;
  const r = watch(g, 90, 4, { cam: 160, pre: F => { F.solid = house; const step = F.step.bind(F); F.step = dt => { step(dt); for (const v of F.veh) if (!v.out && v.grow > .9 && !v.fade && v.m.parts.length < 2) { seen++; for (const k of [-v.m.rear + .5, v.m.front - .5]) if (house(v.X + v.dx * k, v.Z + v.dz * k)) { cars++; break; } } for (const p of F.people.L) if (p.grow > .9 && [[1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]].every(([a, b]) => house(p.X + a, p.Z + b))) people++; }; } });
  show(r); expect(seen).toBeGreaterThan(5000); expect(cars / seen).toBeLessThan(.002); expect(people).toBeLessThan(30); expect(r.crash.size).toBe(0);
}, 60000);

it('lets nobody slip sideways or walk into the traffic where streets meet', () => {
  const g = new Game('to', 7); town(g, 14); const E = [...g.net.all()].filter(e => g.net.type(e).walk); let slips = 0, seen = 0, ci = 0;
  const r = watch(g, 110, 4, { cam: 160, pre: F => {
    const step = F.step.bind(F), st = F.people.stroll.bind(F.people), cr = F.cruise.bind(F); let k = 0, x = 0, z = 0; F.people.stroll = () => { if (k++ % 300 === 0) { const e = E[(ci += 37) % E.length]; x = e.cx; z = e.cz; } st(x, z, 160); }; F.cruise = () => cr(x, z, 160);
    F.step = dt => { const was = F.people.L.map(p => [p, p.X, p.Z] as const); step(dt); for (const [p, X, Z] of was) { seen++; if (Math.hypot(p.X - X, p.Z - Z) > .5) slips++; } };
  } });
  show(r); expect(seen).toBeGreaterThan(50000); expect(slips).toBe(0); expect([...r.crash.values()].filter(q => q.includes('ember')).length).toBe(0);
}, 60000);

it('clears the corner when a new street joins a junction', () => {
  const g = new Game('to', 7), N = g.net; town(g, 14); g.free = true; type Way = { x: number; z: number; dx: number; dz: number }; const ways: Way[] = [];
  for (const n of N.allNodes()) { if (n.smooth || n.e.length !== 3) continue; let a = 0, b = 0; for (const id of n.e) { const e = N.edges[id]!, o = N.nodes[e.a === n.id ? e.b : e.a]!, d = Math.hypot(o.x - n.x, o.z - n.z); a -= (o.x - n.x) / d; b -= (o.z - n.z) / d; } const d = Math.hypot(a, b); if (d < .8) continue; a /= d; b /= d; const p = N.plan(N.snap(n.x, n.z, 0), N.snap(n.x + a * 70, n.z + b * 70, 0), n.x + a * 35, n.z + b * 35, ROAD.lakoutca), wide = n.e.every(id => { const e = N.edges[id]!; return (e.a === n.id ? e.cutA : e.cutB) > 11 || N.type(e).id !== 'lakoutca'; }); if (p.ok && !p.doomed.length && wide) ways.push({ x: n.x, z: n.z, dx: a, dz: b }); }
  expect(ways.length).toBeGreaterThan(0); const { x, z, dx, dz } = ways[0]; let k = 0, there = 0; const at: string[] = [];
  watch(g, 60, 3, { pre: F => { const P = F.people, st = P.stroll.bind(P), step = F.step.bind(F); F.cruise = () => {}; P.stroll = () => st(x, z, 90); const across = () => P.L.filter(p => { const u = (p.X - x) * dx + (p.Z - z) * dz, v = Math.abs((p.X - x) * dz - (p.Z - z) * dx); return !p.S[0]?.z && v < 3 && u > 2 && u < 13; });
    F.step = dt => { if (++k > 500 && k < 1e6 && across().length) { there = across().length; lay(g, x, z, x + dx * 70, z + dz * 70, 'lakoutca'); F.netChanged(); k = 1e6; } step(dt); if (k >= 1e6) for (const p of across()) at.push(`${k - 1e6} ${(p.X - x).toFixed(1)},${(p.Z - z).toFixed(1)}`); };
  } });
  expect(there).toBeGreaterThan(0); expect(at.slice(0, 6)).toEqual([]);
}, 60000);
