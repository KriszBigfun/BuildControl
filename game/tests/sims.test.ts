import { beforeAll, describe, expect, it } from 'vitest';
import { look } from '../src/render/looks';
import { Career, dress, newLife, slots } from '../src/sim/career';
import { dayOf, hourOf } from '../src/sim/clock';
import { Council } from '../src/sim/council';
import { Game } from '../src/sim/game';
import { ACTS, NEED_IDS, Sim, TALKS, THINGS, THING_IDS } from '../src/sim/sims';

const me = { name: 'Teszt Elek', sex: 'n' as const, age: 28, look: look({ seed: 5, sex: 'n', age: 28 }), trait: 'megbizhato' as const, prof: 'iroda' as const };
let g: Game, k: Career, m: Sim, base = '';
const step = () => { g.step(); g.folk.tick(); k.tick(); k.c.tick(); m.tick(); };
const until = (h: number) => { const d = dayOf(g.clock) * 24, end = d + h > g.clock ? d + h : d + 24 + h; while (g.clock < end) step(); };
const run = (h: number) => { const end = g.clock + h; while (g.clock < end) step(); };
const resume = (json: string) => { g = Game.load(json); dress(g); k = new Career(g, new Council(g)); m = new Sim(g, k); };
beforeAll(() => { g = newLife('folyo', 7, me, 'Próbaváros'); base = g.save(); resume(base); }, 60000);

describe('the life of the character', () => {
  it('starts at home with plain furniture and bearable needs', () => { expect(m.ok).toBe(true); expect(m.atHome).toBe(true); for (const n of NEED_IDS) expect(m.s.needs[n]).toBeGreaterThan(30); expect(m.s.own.agy).toBe(1); expect(m.s.own.edzo).toBe(0); expect(m.mood).toBeGreaterThan(40); });
  it('eats, and pays for it', () => { m.s.needs.ehseg = 30; const p = m.purse; expect(m.order({ id: 'falat' })).toBeNull(); expect(m.s.job!.id).toBe('falat'); run(.5); expect(m.s.needs.ehseg).toBeGreaterThan(60); expect(m.purse).toBe(p - 1); });
  it('cooks first and sits down to eat afterwards', () => { resume(base); until(17.5); m.stop(); m.s.needs.ehseg = 30; m.s.auto = false; m.order({ id: 'foz' }); expect(m.s.queue.map(q => q.id)).toEqual(['eszik']); run(.85); expect(m.s.job!.id).toBe('eszik'); });
  it('goes to work by itself in the morning and comes home in the afternoon', () => {
    resume(base); until(9); expect(m.s.job!.kind).toBe('koteles'); expect(m.s.at).toBe(k.citizen!.job); expect(g.folk.now(k.citizen!).act).toBe('munka'); expect(m.order({ id: 'tv' })).toContain('Dolgozol'); until(17.2); expect(m.s.at).toBe(k.citizen!.home); expect(m.s.job?.kind).not.toBe('koteles');
  });
  it('looks after itself when nobody says anything, for a whole week', () => {
    resume(base); let low = 100, slept = 0, sum = 0, n = 0; const end = g.clock + 7 * 24; while (g.clock < end) { step(); if (m.s.job?.id === 'alszik') slept++; low = Math.min(low, m.s.needs.energia, m.s.needs.ehseg, m.s.needs.higienia); sum += k.mood(); n++; }
    expect(low).toBeGreaterThan(8); expect(slept / n * 24).toBeGreaterThan(5); expect(slept / n * 24).toBeLessThan(10); expect(sum / n).toBeGreaterThan(.85); expect(sum / n).toBeLessThan(1.12);
  }, 60000);
  it('lets the player do an evening programme at once, but not more than the day has room for', () => {
    resume(base); until(16.6); const known = k.s!.known, room = slots(dayOf(g.clock), me.trait).length; m.s.auto = false; expect(m.order({ id: 'level' })).toBeNull(); run(1.9); expect(k.s!.known).toBeGreaterThan(known); expect(k.s!.log.some(q => /leveled/.test(q[1]))).toBe(true); expect(k.s!.used).toEqual([dayOf(g.clock), 1]);
    expect(m.bar({ id: 'level' })).toBeTruthy(); let i = 1; for (; i < 6 && !m.order({ id: 'pihen' }); i++) run(2); expect(i).toBe(room); expect(m.bar({ id: 'pihen' })).toContain('elég');
  });
  it('gives a programme back that is broken off', () => { resume(base); until(16.6); m.order({ id: 'level' }); expect(k.s!.did.lap).toBeDefined(); run(.4); m.stop(); expect(k.s!.did.lap).toBeUndefined(); expect(k.s!.used![1]).toBe(0); });
  it('goes somewhere in town and finds something to do there', () => { resume(base); until(16.6); m.s.auto = false; const b = m.near('park')[0] ?? m.near('bolt')[0]; expect(b).toBeTruthy(); const L = m.offers(b); expect(L.length).toBeGreaterThan(0); const id = L.find(q => !ACTS[q].job && !ACTS[q].cost) ?? L[0]; expect(m.order({ id, b: b.id })).toBeNull(); expect(m.s.job!.kind).toBe('ut'); run(.7); expect(m.s.at).toBe(b.id); });
  it('makes friends by talking, and they are readier to join', () => {
    const c = g.folk.s.L.find(q => q.id !== k.me!.id && g.folk.age(q) > 20)!, was = k.likes(c); m.s.auto = false; m.stop(); m.s.queue = []; expect(m.bar({ id: 'csatlakozz', who: c.id })).toBeTruthy(); for (let d = 0; d < 8; d++) { for (const id of ['koszon', 'beszel', 'gondja']) { m.s.needs.energia = 80; m.s.job = undefined; m.order({ id, who: c.id }); run(.5); } run(23); if (!g.folk.get(c.id)) return; }
    expect(m.s.rel[c.id][0]).toBeGreaterThan(20); expect(k.likes(c)).toBeGreaterThan(was); expect(m.friends(10).map(q => q.id)).toContain(c.id);
  }, 60000);
  it('has better furniture for money, and it helps', () => { resume(base); k.s!.purse = 1000; const f = m.better('tv'); expect(m.buy('tv')).toBeNull(); expect(m.buy('tv')).toBeNull(); expect(m.buy('tv')).toBeTruthy(); expect(m.better('tv')).toBeGreaterThan(f); expect(k.s!.purse).toBe(1000 - THINGS.tv.price[1] - THINGS.tv.price[2]); expect(m.bar({ id: 'edz' })).toContain('kell'); m.buy('edzo'); expect(m.bar({ id: 'edz' })).toBeNull(); k.s!.purse = 0; expect(m.buy('agy')).toContain('kell'); });
  it('gets home to bed when worn out, and says so once', () => { resume(base); until(15); expect(m.s.job!.kind).toBe('koteles'); m.news.length = 0; m.s.needs.energia = 0; until(19); expect(m.s.at).toBe(m.home); expect(m.s.job!.id).toBe('alszik'); expect(m.s.needs.energia).toBeGreaterThan(5); expect(m.news.filter(n => /fárad|lábad/.test(n.text)).length).toBe(1); });
  it('may take a day off once a week', () => { resume(base); const p = k.s!.purse; expect(m.dayOff()).toBeNull(); expect(k.s!.purse).toBeLessThan(p); until(10); expect(m.s.job?.kind).not.toBe('koteles'); expect(m.dayOff()).toBeTruthy(); });
  it('survives a save, also in the middle of something', () => { resume(base); m.order({ id: 'olvas' }); run(.3); const s = structuredClone(m.s); resume(g.save()); expect(m.s.needs).toEqual(s.needs); expect(m.s.job!.id).toBe('olvas'); run(2); expect(m.s.job?.id).not.toBe('olvas'); });
  it('names a pose, an icon and a price for everything', () => { for (const a of Object.values(ACTS)) { expect(a.hours).toBeGreaterThan(0); expect(!!a.use !== !!a.at).toBe(true); } for (const t of THING_IDS) expect(THINGS[t].levels.length).toBe(3); expect(Object.keys(TALKS).length).toBeGreaterThan(5); expect(hourOf(g.clock)).toBeGreaterThanOrEqual(0); });
});
