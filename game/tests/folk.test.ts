import { beforeAll, describe, expect, it } from 'vitest';
import { SAMPLE, town } from '../src/sim/demo';
import { DEF } from '../src/data/buildings';
import { Game } from '../src/sim/game';
import { ACTS, LIFE, type Folk } from '../src/sim/folk';
import { look } from '../src/render/looks';
import { PACE } from '../src/sim/clock';

let g: Game, F: Folk; const days = (n: number) => { for (let i = 0; i < 24 * PACE * n; i++) { g.clock += 1 / PACE; if (i % PACE === 0) F.tick(); } };
beforeAll(() => { g = new Game('folyo', SAMPLE.seed); town(g, SAMPLE.months); F = g.folk; }, 60000);

describe('residents', () => {
  it('are a sample of the town with homes, families and jobs', () => {
    const L = F.s.L; expect(L.length).toBeGreaterThan(80); expect(L.length).toBeLessThan(330); expect(new Set(L.map(c => c.id)).size).toBe(L.length);
    for (const c of L) { const h = g.blds[c.home]!; expect(h.pop).toBeGreaterThan(0); if (c.job) { const b = g.blds[c.job]!; expect(DEF[b.def].stats.jobs).toBeGreaterThan(0); expect(F.age(c)).toBeGreaterThanOrEqual(17.9); expect(F.age(c)).toBeLessThan(65.6); } if (c.mate) expect(F.get(c.mate)?.mate).toBe(c.id); for (const k of c.kids ?? []) if (F.get(k)) expect(F.age(F.get(k)!)).toBeLessThan(F.age(c)); }
    const A = L.filter(c => F.age(c) >= 18 && F.age(c) < 65); expect(A.filter(c => c.job).length / A.length).toBeGreaterThan(.6); expect(L.filter(c => F.age(c) < 18).length / L.length).toBeGreaterThan(.08); expect(new Set(L.map(c => c.name)).size).toBeGreaterThan(L.length * .7);
  });
  it('do not change the town around them', () => { const run = (on: boolean) => { const q = new Game('folyo', 77); if (!on) q.folk.tick = () => {}; town(q, 14); return [q.pop, q.money, [...q.all()].length]; }; expect(run(true)).toEqual(run(false)); });
  it('have a day in order that starts and ends at home, and a different one at weekends', () => {
    let work = 0, rest = 0, n = 0; const kinds = new Set<string>(); for (const c of F.s.L) for (let d = 0; d < 7; d++) { const P = F.week(c)[d]; n++; expect(P[0].from).toBe(0); for (let i = 1; i < P.length; i++) expect(P[i].from).toBeGreaterThanOrEqual(P[i - 1].from - 1e-9); for (const q of P) { kinds.add(q.act); expect(ACTS[q.act]).toBeTruthy(); if (q.act !== 'kutya') expect(g.blds[q.at], q.act).toBeTruthy(); } if (c.job && P.some(q => q.act === 'munka')) d < 5 ? work++ : rest++; }
    expect(work).toBeGreaterThan(rest * 8); expect(kinds.size).toBeGreaterThan(7); expect(n).toBeGreaterThan(0);
  });
  it('are at work in the morning and asleep at night', () => {
    const t = g.clock, D = Math.floor(t / 24); let d = D; while (d % 7 > 4) d++; const at = (h: number) => { g.clock = d * 24 + h; const n: Record<string, number> = {}; for (const c of F.s.L) { const a = F.now(c).act; n[a] = (n[a] ?? 0) + 1; } return n; }; expect(at(3).alszik / F.s.L.length).toBeGreaterThan(.85); const m = at(10.5); expect(m.munka + (m.iskola ?? 0)).toBeGreaterThan(F.s.L.length * .4); g.clock = t;
  });
  it('dress to their own taste: the same on one day, in the same style on others', () => {
    const c = F.s.L.find(q => F.age(q) > 25 && F.age(q) < 50)!, w = F.who(c, 'seta'); expect(look(w)).toEqual(look({ ...w })); const S = new Set<string>(); for (let d = 0; d < 6; d++) { const k = look({ ...w, day: d }); S.add(k.top); expect(k.skin).toBe(look(w).skin); expect(k.hair).toBe(look(w).hair); } expect(S.size).toBeGreaterThan(1); expect(S.size).toBeLessThan(6);
    const all = F.s.L.map(q => JSON.stringify(look(F.who(q, 'seta')))); expect(new Set(all).size).toBeGreaterThan(all.length * .97);
  });
  it('move from place to place on foot near the camera', () => {
    const t = g.clock, d = Math.floor(t / 24) + (7 - Math.floor(t / 24) % 7); let n = 0, ok = 0, sit = 0; for (let h = 7; h < 20; h += .5) { g.clock = d * 24 + h; const c = g.blds[F.s.L[0].home]!; for (const q of F.out(c.x, c.z, 400)) { if (q.from === q.to) continue; n++; const w = g.footway(g.blds[q.from]!, g.blds[q.to]!); if (!w) continue; ok++; for (let i = 1; i < w.path.length; i++) { const [a, fa] = w.path[i - 1], [b, fb] = w.path[i], A = g.net.edges[a]!, B = g.net.edges[b]!; expect(fa ? A.b : A.a).toBe(fb ? B.a : B.b); } } sit += F.sitting(c.x, c.z, 400).length; } g.clock = t; expect(n).toBeGreaterThan(40); expect(ok / n).toBeGreaterThan(.5); expect(sit).toBeGreaterThan(0);
  });
  it('never walk to the end of a street only to turn back', () => {
    const L = [...g.all()].filter(b => g.net.edges[b.e] && g.net.type(g.net.edges[b.e]!).walk); let n = 0, same = 0; for (let i = 0; i < L.length; i += 3) for (let j = 1; j < L.length; j += 7) { const a = L[i], b = L[(i + j) % L.length], w = a === b ? null : g.footway(a, b, 1e5); if (!w) continue; n++; if (a.e === b.e) same++; for (let k = 1; k < w.path.length; k++) expect(w.path[k][0], `${a.s} ${JSON.stringify(w.path)}`).not.toBe(w.path[k - 1][0]); expect(w.len).toBeGreaterThanOrEqual(Math.hypot(a.x - b.x, a.z - b.z) - 90); }
    expect(n).toBeGreaterThan(200); expect(same).toBeGreaterThan(3); let t = 0; for (let k = 0; k < 40; k++) { g.trips.length = 0; g.step(); for (const q of g.trips) { t++; for (let i = 1; i < q.path.length; i++) expect(q.path[i][0], `${q.mode} ${JSON.stringify(q.path)}`).not.toBe(q.path[i - 1][0]); } } expect(t).toBeGreaterThan(20);
  });
  it('are saved with the town', () => {
    const q = Game.load(g.save()), L = q.folk.s.L; expect(L.length).toBe(F.s.L.length); for (let i = 0; i < L.length; i++) { const a = L[i], b = F.s.L[i]; expect(a.name).toBe(b.name); expect(q.blds[a.home]!.def).toBe(g.blds[b.home]!.def); expect(q.blds[a.home]!.x).toBeCloseTo(g.blds[b.home]!.x, 1); if (b.job) expect(q.blds[a.job]!.def).toBe(g.blds[b.job]!.def); } expect(JSON.stringify(g.extra.folk).length).toBeLessThan(120000);
  });
  it('grow older, and their lives move on', () => {
    const c = F.s.L.find(q => F.age(q) < 30)!, a = F.age(c), before = new Set(F.s.L.map(q => q.id)); days(20); expect(F.age(c)).toBeCloseTo(a + 20 * LIFE, 3); const text = F.s.L.flatMap(q => q.log.map(l => l[1])).join('|'); expect(text).toMatch(/Gyermeke született/); expect(text).toMatch(/Nyugdíjba ment|Iskolába ment/); expect(text).toMatch(/Összeköltözött/); expect(F.s.L.some(q => !before.has(q.id))).toBe(true); expect(F.s.L.length).toBeLessThan(330); for (const q of F.s.L) { expect(F.age(q)).toBeLessThan(112); if (F.age(q) >= 66) expect(q.job).toBe(0); }
  });
  it('find a new home when theirs is pulled down, and a passer-by can become one of them', () => {
    const c = F.s.L[0], old = c.home; g.raze(old); days(.1); expect(F.s.L.includes(c) ? c.home : -1).not.toBe(old); const n = F.meet({ seed: 1234, sex: 'f', age: 33 }); expect(F.age(n)).toBeCloseTo(33, 0); expect(n.home).toBeGreaterThan(0); expect(F.title(n)).not.toBe('');
  });
});
