// Nothing drives or walks through anything else, and everybody keeps to the rules of the road.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Flow } from '../src/render/flow';
import { onCurve, type Conn, type Control } from '../src/sim/junction';
import { SAMPLE, town } from '../src/sim/demo';
import { MODELS } from '../src/render/vehicles';
import { Game } from '../src/sim/game';
import { lay, rng, show, touch, watch } from './traffic';

describe('traffic in the sample town', () => {
  let g: Game; beforeAll(() => { g = new Game('folyo', SAMPLE.seed); town(g, SAMPLE.months); }, 60000);
  it.each((process.env.SEEDS ?? '5,6,7,8').split(',').map(Number))('nobody passes through anybody (%i)', seed => { const r = watch(g, 100, seed, { hour: [8, 13, 17, 22][(seed - 5) % 4] }); const list = [...r.crash.values()]; if (process.env.SEE) console.log(list.slice(0, 40).join('\n'), { n: list.length, cars: r.cars, people: r.people, moving: r.moving, jump: r.jump, bump: r.bump, pairs: r.pairs, stuck: r.stuck, st: r.F.stats }); expect(list).toEqual([]); expect(r.cars).toBeGreaterThan(20); expect(r.people).toBeGreaterThan(20); expect(r.moving).toBeGreaterThan(.35); expect(r.jump).toBe(0); expect(r.stuck).toBeLessThan(3); expect(r.bump / r.pairs).toBeLessThan(.02); }, 120000);
});

/** A grid of 3 by 3 streets with a kind of road each way. */
const grid = (A: string, B: string, step = 130) => { const g = new Game('folyo', 1); g.free = true; for (let i = 0; i < 3; i++) lay(g, -900, i * step - step, -900 + step * 4, i * step - step, A); for (let i = 1; i < 4; i++) lay(g, -900 + i * step, -step * 1.7, -900 + i * step, step * 1.7, B); return g; };
/** Sends cars, lorries, bicycles and people out along random ways. */
const feed = (g: Game, seed: number, n = 90) => { const r = rng(seed), E = [...g.net.all()]; return (F: Flow) => { if (F.veh.length < n) { const e = E[Math.floor(r() * E.length)], T = g.net.type(e), f = T.fwd && T.back ? r() < .5 : T.fwd > 0, kind = r() < .16 ? 'teher' : r() < .16 ? 'bringa' : 'auto'; if (!T.rail && F.lanesFor(kind, T, f).length) { const path: [number, boolean][] = [[e.id, f]]; F.wander(path, 2, kind); const [i, h] = path[path.length - 1], L = g.net.edges[i]!; F.spawn({ mode: kind, path, s0: e.len * (.2 + r() * .6), s1: L.len * (h ? .7 : .3) }); } } if (F.people.L.length < 80) { const e = E[Math.floor(r() * E.length)]; if (g.net.type(e).walk) { const path: [number, boolean][] = [[e.id, r() < .5]]; for (let k = 0; k < 4; k++) { const [i, f] = path[path.length - 1], n = g.net.nodes[f ? g.net.edges[i]!.b : g.net.edges[i]!.a]!, X = n.e.filter(q => q !== i && g.net.type(g.net.edges[q]!).walk); if (!X.length) break; const q = X[Math.floor(r() * X.length)]; path.push([q, g.net.edges[q]!.a === n.id]); } F.people.add(path, e.len * r(), 30, false); } } }; };
describe('traffic at every kind of junction', () => {
  const K: [string, string, string, Control | null][] = [['small streets', 'lakoutca', 'lakoutca', null], ['main road and side street', 'negy', 'lakoutca', null], ['lights', 'negy', 'negy', null], ['big lights', 'hat_busz', 'korut', null], ['lights with left phase and walk phase', 'negy_fa', 'gyujto', { rule: 'lampa', left: true, walk: true }], ['stop signs', 'gyujto', 'gyujto', { rule: 'stop' }], ['trams', 'villamos_utca', 'villamos_utca', null], ['bicycles', 'gyujto_ker', 'egyir_kerek', null], ['one way', 'egyir2', 'egyir_park', null], ['parking', 'lako_park', 'gyujto_teljes', null], ['dirt and walks', 'foldut', 'setany', null], ['no left turn', 'negy', 'gyujto', { rule: 'lampa', noleft: true }]];
  it.each(K)('%s', (_n, A, B, c) => { const g = grid(A, B); if (c) for (const n of g.net.allNodes()) if (n.e.length > 3) g.net.control(n.id, { ...c }); g.net.settle(); const r = watch(g, 90, 3, { feed: feed(g, 11) }); show(r); expect([...r.crash.values()]).toEqual([]); expect(r.jump).toBe(0); expect(r.stuck).toBe(0); expect(r.moving).toBeGreaterThan(.25); expect(r.F.stats.done).toBeGreaterThan(5); expect(r.bump / Math.max(200, r.pairs)).toBeLessThan(.02); }, 60000);
});

it('cars that turn into the same lane from two sides wait for each other where their ways first meet', () => {
  const g = new Game('folyo', 1), bad: string[] = []; g.free = true; lay(g, -900, 0, -400, 0, 'negy'); lay(g, -650, 0, -480, 95, 'lakoutca'); lay(g, -650, 0, -820, 80, 'lakoutca'); lay(g, -560, -170, -650, 0, 'gyujto'); g.net.settle(); const F = watch(g, 60, 3, { feed: feed(g, 11, 60) }).F; void F; let n = 0;
  for (const nd of g.net.allNodes()) { const J = g.net.junctions.get(nd.id); if (!J) continue; const C = [...(J as unknown as { conns: Map<string, Conn> }).conns.values()].filter(c => c.kind === 'd'); for (const c of C) for (const d of C) if (c !== d && c.to === d.to && c.a !== d.a && J.hit(c, d)) for (let r = 0; r < d.len; r += .5) {
    n++; const s = Math.max(J.merge(c, d, r), J.hit(c, d)!.a0 - .3); if (s < 1) continue; const box = (q: Conn, at: number) => { const [x, , z, dx, dz] = onCurve(q, at); return { x, z, dx, dz, f: 1.9, r: 1.9, w: .78 }; };
    const a = box(c, Math.max(0, s - 2.1)), b = box(d, Math.min(d.len, r + 2.1)); if (touch(a, b)) bad.push(`${J.n.id} ${c.from}>${c.to} × ${d.from}, r ${r.toFixed(1)} s ${s.toFixed(1)}`); } }
  expect(n).toBeGreaterThan(100); expect(bad).toEqual([]);
}, 60000);

it.each([['lakoutca', 'lakoutca', 'szolo'], ['lakoutca', 'lakoutca', 'csuklos'], ['gyujto', 'lakoutca', 'szolo'], ['negy', 'gyujto', 'csuklos']])('buses that turn, or turn back, leave the people on the pavement alone (%s, %s, %s)', (A, B, id) => {
  const g = grid(A, B), r = rng(11), N = g.net; N.settle(); const E = [...N.all()].filter(e => e.len > 60);
  const feed = (F: Flow) => {
    if (F.people.L.length < 160) { const e = E[Math.floor(r() * E.length)], path: [number, boolean][] = [[e.id, r() < .5]]; for (let k = 0; k < 4; k++) { const [i, f] = path[path.length - 1], n = N.nodes[f ? N.edges[i]!.b : N.edges[i]!.a]!, X = n.e.filter(q => q !== i); if (!X.length) break; const q = X[Math.floor(r() * X.length)]; path.push([q, N.edges[q]!.a === n.id]); } F.people.add(path, e.len * r(), 30, false); }
    if (F.veh.length < 22) { const e = E[Math.floor(r() * E.length)], path: [number, boolean][] = [[e.id, r() < .5]]; F.wander(path, 1); const l = path[path.length - 1]; path.push([l[0], !l[1]]); F.wander(path, 1); const n = F.veh.length, z = path[path.length - 1]; F.spawn({ mode: 'teher', path, s0: e.len * .4, s1: N.edges[z[0]]!.len * .5 }); const v = F.veh[n]; if (v) v.m = MODELS[id]; }
  };
  const w = watch(g, 90, 3, { feed }); expect([...w.crash.values()].filter(c => c.includes('ember'))).toEqual([]); expect(w.stuck).toBe(0); expect(w.moving).toBeGreaterThan(.4);
}, 60000);
