// Nothing drives or walks through anything else, and everybody keeps to the rules of the road.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Flow } from '../src/render/flow';
import type { Control } from '../src/sim/junction';
import { SAMPLE, town } from '../src/sim/demo';
import { Game } from '../src/sim/game';
import { lay, rng, show, watch } from './traffic';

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
