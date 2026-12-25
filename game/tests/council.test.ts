import { expect, it } from 'vitest';
import { town } from '../src/sim/demo';
import { Game } from '../src/sim/game';
import { Council, DEBATE, GROUP_IDS, MOVES, PARTY_IDS, TERM, VOWS, seatsFor, type Motion } from '../src/sim/council';

const SHOW = !!process.env.SEE, json = (() => { const g = new Game('folyo', 3); town(g, 40); g.money = 9000; return g.save(); })();
/** A grown town with a council, before its first session. */
const city = (change?: (g: Game) => void) => { const g = Game.load(json); change?.(g); const c = new Council(g); c.tick(); return { g, c, s: c.s! }; };
/** Runs only the calendar, not the economy. */
const pass = (g: Game, c: Council, hours: number) => { for (let i = 0; i < hours * 2; i++) { g.clock += .5; c.tick(); } };

it('forms a council once the village is large enough, and not before', () => {
  const g = new Game('folyo', 3), c = new Council(g); c.tick(); expect(c.s).toBeUndefined(); expect(c.rules).toBe(false);
  const { s, g: h } = city(); expect(s.seats.length).toBe(seatsFor(h.pop)); expect(new Set(s.seats.map(q => q.name)).size).toBe(s.seats.length); expect(s.seats.length % 2).toBe(1); expect(s.seats.some(q => q.party === 'kek')).toBe(true);
});
it('sits every day at ten and settles the agenda at five even when the mayor stays away', () => {
  const { g, c, s } = city(); let sat = 0; for (let d = 0; d < 10; d++) { c.news.length = 0; pass(g, c, 24); if (c.news.some(n => n.t === 'session')) sat++; expect(s.live && g.clock % 24 >= 17).toBe(false); expect(s.agenda.filter(m => m.by).length).toBeLessThan(4); }
  expect(sat).toBeGreaterThan(6); expect(s.log.length).toBeGreaterThan(6); if (SHOW) for (const r of s.log) console.log(r.ok ? 'IGEN' : 'nem ', r.yes, r.no, r.title);
  const share = s.log.filter(r => r.ok).length / s.log.length; expect(share).toBeGreaterThan(.2); expect(share).toBeLessThan(.95);
});
it('puts policies and larger tax changes to a vote, and carries out what is accepted', () => {
  const { g, c, s } = city(); const r = c.toggle('fasitas'); expect(r.why).toBeUndefined(); expect(r.note).toContain('Napirendre került'); expect(g.policies).not.toContain('fasitas'); const m = c.pending({ t: 'policy', id: 'fasitas', on: true })!; expect(m.by).toBe(0);
  expect(c.toggle('fasitas').note).toContain('Levetted'); expect(s.agenda.length).toBe(0); c.toggle('fasitas'); const n = s.agenda[0], res = c.settle(n, s.seats.map(q => ({ id: q.id, v: 1 as const }))); expect(res.ok).toBe(true); expect(g.policies).toContain('fasitas'); expect(s.agenda.length).toBe(0);
  const was = g.tax.R; expect(c.tax('R', was + 1)).toBeNull(); expect(g.tax.R).toBe(was + 1); expect(c.tax('R', was + 2)).toContain('Napirendre'); expect(g.tax.R).toBe(was + 1); c.settle(s.agenda[0], s.seats.map(q => ({ id: q.id, v: -1 as const }))); expect(g.tax.R).toBe(was + 1);
  // the mayor's veto takes a decision back
  s.inf = 50; expect(c.veto(res)).toBeNull(); expect(g.policies).not.toContain('fasitas'); expect(c.veto(res)).not.toBeNull();
  s.alone = true; expect(c.toggle('fasitas')).toEqual({ why: undefined }); expect(g.policies).toContain('fasitas'); expect(c.tax('R', 14)).toBeNull(); expect(g.tax.R).toBe(14);
});
it('lets the mayor win over a councillor who disagrees, at a price', () => {
  const { c, s } = city(); s.inf = 100; c.toggle('filterek'); const m = s.agenda[0], no = s.seats.filter(q => c.stance(q, m) < 0); expect(no.length).toBeGreaterThan(0); const q = no.sort((a, b) => c.stance(b, m) - c.stance(a, m))[0], v = c.stance(q, m); expect(c.lobby(m, q.id)).toBeNull(); expect(c.stance(q, m)).toBeGreaterThan(v + .4); expect(s.inf).toBeLessThan(100); c.lobby(m, q.id); expect(c.lobby(m, q.id)).not.toBeNull(); s.inf = 0; expect(c.lobby(m, s.seats[0].id)).not.toBeNull();
  for (const x of c.debate(m)) { expect(x.text.length).toBeGreaterThan(10); expect(c.stance(x.seat, m) > 0).toBe(x.yes); }
});
it('hands out seats fairly', () => {
  const { c } = city(); for (const n of [5, 7, 9, 17]) { const d = c.divide({ kek: .4, zold: .25, vall: .2, kozos: .11, rend: .04 }, n); expect(PARTY_IDS.reduce((a, p) => a + d[p], 0)).toBe(n); expect(d.rend).toBe(0); expect(d.kek).toBeGreaterThanOrEqual(d.zold); expect(d.zold).toBeGreaterThanOrEqual(d.vall); }
  const s = c.share(); expect(PARTY_IDS.reduce((a, p) => a + s[p], 0)).toBeCloseTo(1); const w = c.weight(); expect(GROUP_IDS.reduce((a, k) => a + w[k], 0)).toBeCloseTo(1);
});
it('holds elections that a content town wins for the mayor and an angry one loses', () => {
  const run = (hap: number, tax: number, active: boolean) => { const { g, c, s } = city(); g.hap = hap; g.tax.R = tax; const t = s.vote; expect(t).toBeGreaterThan(g.clock); while (!c.campaign) pass(g, c, 1); expect(s.talkOn).toBe(true); expect(s.rival.name).not.toBe(''); const a = c.race()[0]; if (active) { s.inf = 60; for (const k of Object.keys(MOVES)) if (k !== 'vita') expect(c.move(k).why).toBeUndefined(); expect(c.move('plakat').why).toBeDefined(); for (const q of c.questions()) c.answer(q.a[0].fx); expect(c.vow('ado')).toBeNull(); expect(c.vow('munka')).toBeNull(); expect(c.vow('zold')).not.toBeNull(); expect(c.race()[0]).toBeGreaterThan(a); } while (!s.last) pass(g, c, 1); expect(s.vote - g.clock).toBeGreaterThan((TERM - 1) * 24); if (SHOW) console.log(hap, tax, active, JSON.stringify(s.last)); return { g, c, s }; };
  const good = run(72, 8, true), bad = run(34, 15, false), mid = run(52, 9, false); expect(good.s.last!.won).toBe(true); expect(good.s.last!.mayor).toBeLessThan(.85); expect(bad.s.last!.won).toBe(false); expect(bad.s.out).toBe(true); expect(Math.abs(mid.s.last!.mayor - mid.c.s!.last!.mayor)).toBe(0); expect(good.s.seats.length).toBe(seatsFor(good.g.pop)); expect(good.s.seats.filter(q => q.party === 'kek').length).toBeGreaterThan(bad.s.seats.filter(q => q.party === 'kek').length);
  // promises are remembered at the next election
  good.g.tax.R = 15; while (good.s.last!.at < good.s.born + 24 * 20) pass(good.g, good.c, 2); expect(good.s.last!.kept + good.s.last!.broken).toBe(2); expect(good.s.last!.broken).toBeGreaterThan(0);
}, 20000);
it('checks every promise against the town and every debate answer against real groups', () => { const { g } = city(); for (const v of Object.values(VOWS)) { const b = v.now(g); expect(Number.isFinite(b)).toBe(true); expect(typeof v.ok(g, b)).toBe('boolean'); } for (const d of DEBATE) { expect(d.a.length).toBe(3); for (const a of d.a) for (const k of Object.keys(a.fx)) expect(GROUP_IDS).toContain(k); } });
it('is saved with the city, and can be left to the deputy', () => {
  const { g, c, s } = city(); c.toggle('csend'); pass(g, c, 30); s.deputy = true; const h = Game.load(g.save()), d = new Council(h); expect(d.s).toEqual(JSON.parse(JSON.stringify(s))); d.tick(); c.news.length = 0; pass(g, c, 24 * 4); expect(c.news.some(n => n.t === 'session')).toBe(false); expect(s.log.length).toBeGreaterThan(2);
  s.alone = true; const n = s.log.length; pass(g, c, 24 * 3); expect(s.log.length).toBe(n); expect(s.vote).toBe(0); s.alone = false; pass(g, c, 1); expect(s.vote).toBeGreaterThan(g.clock);
});
it('keeps the election of the campaign for its own chapter and repeats it until it is won', () => {
  const { g, c, s } = city(h => { h.extra.story = { ch: 2, phase: 'play', flags: [], since: 0 }; }); pass(g, c, 48); expect(s.vote).toBe(0); expect(c.early()).not.toBeNull(); (g.extra.story as { ch: number }).ch = 6; pass(g, c, 1); expect(s.vote).toBeGreaterThan(g.clock); g.hap = 25; while (!s.last) pass(g, c, 1); expect(s.last.won).toBe(false); expect(s.story).toBe(0); expect(s.vote - g.clock).toBeLessThan(24 * 5); g.hap = 80; const t = s.last.at; while (s.last!.at === t) pass(g, c, 1); expect(s.last!.won).toBe(true); expect(s.story).toBe(1); expect(s.vote - g.clock).toBeGreaterThan(24 * 10);
});
it('brings up matters that fit every kind of councillor without repeating itself', () => { const { g, c, s } = city(); g.best = 9000; const seen: Motion['title'][] = []; for (let d = 0; d < 16; d++) { pass(g, c, 24); seen.push(...s.log.slice(0, 3).map(r => r.title)); } const kinds = new Set(seen); if (SHOW) console.log([...kinds].join('\n')); expect(kinds.size).toBeGreaterThan(9); });
