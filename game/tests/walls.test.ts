import { expect, it } from 'vitest';
import { town } from '../src/sim/demo';
import { Game } from '../src/sim/game';
import { show, watch } from './traffic';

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
