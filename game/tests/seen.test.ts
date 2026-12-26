// Nobody appears out of thin air or vanishes into it while the camera is on them.
import { writeFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { SAMPLE, town } from '../src/sim/demo';
import { Game } from '../src/sim/game';
import { Flow } from '../src/render/flow';
import { blind } from '../src/render/ways';
import { rng } from './traffic';

describe('comings and goings in view', () => {
  let g: Game; beforeAll(() => { g = new Game('folyo', SAMPLE.seed); town(g, SAMPLE.months); }, 60000);
  const run = (R: number, secs: number, seed: number, hour: number, solid?: (x: number, z: number) => number) => {
    const F = new Flow(rng(seed)); let fx = 0, fz = 0, n = 0; for (const b of g.all()) { fx += b.x; fz += b.z; n++; } fx /= n; fz /= n; const e0 = [...g.net.all()].filter(e => g.net.type(e).walk).sort((a, b) => Math.hypot(a.cx - fx, a.cz - fz) - Math.hypot(b.cx - fx, b.cz - fz))[0]; fx = e0.cx; fz = e0.cz;
    F.setGame(g); F.hour = hour; F.fx = fx; F.fz = fz; F.doors = blind(g); F.hide = () => {}; if (solid) F.solid = solid; F.fresh = true; let open = false; const see = (x: number, z: number) => Math.hypot(x - fx, z - fz) < R; F.view = (x, z) => open && see(x, z); F.transit();
    const S: Record<string, number> = { cars: 0, people: 0 }, bad: string[] = [], up = (k: string) => { S[k] = (S[k] ?? 0) + 1; }, V = new Map<number, { x: number; z: number; how: string }>(), P = new Map<number, { x: number; z: number; how: string }>(); let runs = 0;
    for (let t = 0, k = 0; t < secs; t += .07, k++) {
      if (t > 2 && !open) { open = true; F.fresh = false; } F.doors.fuel = 3; if (k % 14 === 0) { g.trips.length = 0; g.step(); for (const q of g.trips) F.spawn(q); } F.people.residents(fx, fz, 100); F.people.stroll(fx, fz, 100); F.cruise(fx, fz, 100); F.step(.07); runs++; S.cars += F.veh.length; S.people += F.people.L.length;
      for (const v of F.veh) if (open && v.bay?.kind === 'udvar' && v.pull && see(v.X, v.Z)) S.yard = (S.yard ?? 0) + 1; const v1 = new Map<number, { x: number; z: number; how: string }>(), p1 = new Map<number, { x: number; z: number; how: string }>();
      for (const v of F.veh) if (!v.out && v.kind !== 'metro') { v1.set(v.id, { x: v.X, z: v.Z, how: `${v.kind}/${v.m.id} ${v.pull ?? ''} ${v.bay?.kind ?? ''} ${v.fade ? 'fade' : ''} calm${v.calm.toFixed(0)} age${v.age.toFixed(0)}` }); const o = V.get(v.id); if (open && see(v.X, v.Z)) { if (!o && Math.hypot(v.X - fx, v.Z - fz) > R - 2) continue; if (!o) { if (v.bay?.kind === 'garazs') up('from garage'); else if (v.paint) up(v.bay?.kind === 'allo' ? 'from a drive' : 'from the kerb'); else bad.push(`t${t.toFixed(1)} car appears ${v1.get(v.id)!.how} at ${v.X.toFixed(0)},${v.Z.toFixed(0)}`); } else if (Math.hypot(o.x - v.X, o.z - v.Z) > 4 + v.v * .1) bad.push(`t${t.toFixed(1)} car jumps ${o.how} -> ${v1.get(v.id)!.how}`); } }
      for (const p of F.people.L) { const s = p.S[0]; p1.set(p.id, { x: p.X, z: p.Z, how: `${s?.gate ? 'gate' : s?.spot ? 'spot' : s?.door ? 'lead' : 'walk'} s${p.s.toFixed(1)}/${s?.len.toFixed(1)} S${p.S.length} b${p.b} age${p.age.toFixed(0)} ${p.then ? 'then' : ''}` }); const o = P.get(p.id); if (open && see(p.X, p.Z)) { if (!o && Math.hypot(p.X - fx, p.Z - fz) > R - 1) continue; if (!o) { if (s.gate && p.s < .1) up('out of a door'); else if (s.door && p.grow < .9 && !p.then) up('out of a car'); else bad.push(`t${t.toFixed(1)} person appears ${p1.get(p.id)!.how}`); } else if (Math.hypot(o.x - p.X, o.z - p.Z) > .5) bad.push(`t${t.toFixed(1)} person jumps ${Math.hypot(o.x - p.X, o.z - p.Z).toFixed(1)} ${o.how} -> ${p1.get(p.id)!.how}`); } }
      if (open) { for (const [id, o] of V) if (!v1.has(id) && see(o.x, o.z)) { if (o.how.includes('all garazs')) up('into a garage'); else bad.push(`t${t.toFixed(1)} car vanishes ${o.how} at ${o.x.toFixed(0)},${o.z.toFixed(0)}`); } for (const [id, o] of P) if (!p1.has(id) && see(o.x, o.z)) { if (o.how.startsWith('gate')) up('through a door'); else if (o.how.includes('then')) up('into a car'); else bad.push(`t${t.toFixed(1)} person vanishes ${o.how} at ${o.x.toFixed(0)},${o.z.toFixed(0)}`); } }
      V.clear(); P.clear(); for (const [a, b] of v1) V.set(a, b); for (const [a, b] of p1) P.set(a, b);
    }
    S.cars = Math.round(S.cars / runs); S.people = Math.round(S.people / runs); S.lost = F.stats.lost; S.done = F.stats.done; if (process.env.SEE) writeFileSync(`${process.env.SEE}.${R}.${hour}`, JSON.stringify(S) + '\n' + bad.length + '\n' + bad.slice(0, 40).join('\n') + '\n'); return { S, bad };
  };
  it.each([[70, 8], [160, 17], [420, 12]])('within %i m at %i o\'clock', (R, h) => { const { S, bad } = run(R, 110, 5, h); expect(bad.slice(0, 6)).toEqual([]); expect(S['out of a door']).toBeGreaterThan(0); expect(S['through a door']).toBeGreaterThan(0); }, 100000);
  it('no car drives onto a lawn: without paving behind the pavement it goes on', () => { const { S, bad } = run(160, 110, 6, 12, () => 0); expect(S.yard ?? 0).toBe(0); expect(bad.slice(0, 6)).toEqual([]); expect(S.cars).toBeGreaterThan(5); }, 100000);
});
