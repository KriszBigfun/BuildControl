import { beforeAll, describe, expect, it } from 'vitest';
import { look } from '../src/render/looks';
import { Career, DEEDS, FOUND, MOST, PLAIN, dress, newLife, slots, topics, weigh, type MyParty } from '../src/sim/career';
import { dayOf, hourOf } from '../src/sim/clock';
import { Council, ME, PARTIES } from '../src/sim/council';
import { Game } from '../src/sim/game';

const me = { name: 'Teszt Elek', sex: 'n' as const, age: 28, look: look({ seed: 5, sex: 'n', age: 28 }), trait: 'megbizhato' as const, prof: 'iroda' as const };
const sun: MyParty = { name: 'Napos Oldal', short: 'NO', color: '#e8632c', sym: 'sun', idea: 'Süssön mindenkire', lean: { zold: 2, szoc: 2, kozl: 1, gazd: -1, rend: 0, sporol: 0 } };
let g: Game, k: Career, pop0 = 0;
/** Lets hours pass the way the game does. */
const hours = (n: number) => { const end = g.clock + n; while (g.clock < end) { g.step(); g.folk.tick(); k.tick(); k.c.tick(); } };
const resume = (json: string) => { g = Game.load(json); dress(g); k = new Career(g, new Council(g)); };
let base = ''; beforeAll(() => { g = newLife('folyo', 7, me, 'Próbaváros'); base = g.save(); resume(base); pop0 = g.pop; }, 60000);

describe('a career from citizen to mayor', () => {
  it('starts as somebody with a home and a job while another person is the mayor', () => {
    const c = k.citizen!; expect(c.name).toBe('Teszt Elek'); expect(g.blds[c.home]).toBeTruthy(); expect(g.blds[c.job]).toBeTruthy(); expect(Math.floor(g.folk.age(c))).toBe(28); expect(k.s!.stage).toBe('dolgozo'); expect(k.boss).toBe(true);
    expect(k.c.s!.boss!.name).toBeTruthy(); expect(k.c.seated).toBe(false); expect(k.c.s!.seats.some(q => q.party === 'kek')).toBe(false); expect(hourOf(g.clock)).toBeGreaterThanOrEqual(6); expect(g.pop).toBeGreaterThan(500);
  });
  it('lets the player do nothing that belongs to the mayor', () => { expect(k.c.extra()).toBeTruthy(); expect(k.propose({ t: 'tax', k: 'R', v: 5 }).why).toBeTruthy(); expect(k.found(sun)).toBeTruthy(); expect(k.party).toBeUndefined(); });
  it('fills the free evenings, takes the money for it and gives it back when cancelled', () => {
    const p = k.s!.purse, r = k.add('tanul'); expect(hourOf(r.at!)).toBeCloseTo(slots(dayOf(g.clock), me.trait)[0]); expect(k.s!.purse).toBe(p - DEEDS.tanul.cost!); k.drop(0); expect(k.s!.purse).toBe(p); expect(k.s!.todo.length).toBe(0);
    let n = 0; while (!k.add('szomszed').why) n++; expect(n).toBeGreaterThanOrEqual(3); expect(new Set(k.s!.todo.map(q => `${q.day}/${q.i}`)).size).toBe(n); expect(k.bar('szomszed')).toContain('tele');
  });
  it('sends the character to work and to what is in the diary, and shows what came of it', () => {
    const c = k.citizen!, S: string[] = [], known = k.s!.known, purse = k.s!.purse, end = g.clock + 24; while (g.clock < end) { hours(1); const q = g.folk.now(c); S.push(q.say ?? q.act); } expect(S).toContain('munka'); expect(S).toContain(DEEDS.szomszed.say); expect(S).toContain('alszik');
    expect(k.s!.known).toBeGreaterThan(known); expect(k.s!.purse).toBeGreaterThan(purse); expect(k.news.some(q => q.t === 'did')).toBe(true); expect(k.s!.log.length).toBeGreaterThan(0);
  });
  it('sees the town grow under the other mayor', () => { hours(20); expect(g.pop).toBeGreaterThan(pop0 * 1.05); expect(g.money).toBeGreaterThan(0); expect(g.over).toBeFalsy(); });
  it('finds only troubles the council could do something about', () => { for (const t of topics(g)) { expect(t.name).toBeTruthy(); expect(t.bad).toBeGreaterThan(0); } expect(new Set(topics(g).map(t => t.id)).size).toBe(topics(g).length); });
  it('founds a party of its own once people, trust, friends and money are there', () => {
    const s = k.s!; s.known = 50; s.trust = 52; s.purse = 500; s.members = k.prospects(3).map(c => c.id); expect(k.ready).toBe(true); expect(weigh(sun.lean)).toBeLessThanOrEqual(MOST); expect(k.found(sun)).toBeNull(); expect(s.purse).toBe(500 - FOUND.money); expect(s.stage).toBe('part'); expect(PARTIES.kek.name).toBe('Napos Oldal'); expect(PARTIES.kek.color).toBe('#e8632c');
    expect(k.appeal('fiatal')).toBeGreaterThan(k.appeal('vallal'));
  });
  it('gets a seat at the election on Sunday and speaks up from the opposition', () => {
    const c = k.c; g.clock = c.s!.vote; c.tick(); k.tick(); expect(c.seated).toBe(true); expect(c.s!.seats.some(q => q.id === ME && q.name === 'Teszt Elek')).toBe(true); expect(k.s!.stage).toBe('ellenzek'); expect(c.s!.boss).toBeTruthy();
    const law = topics(g).find(t => t.law && !c.bar(t.law))!.law!, r = k.propose(law); expect(r.m!.by).toBe(ME); expect(k.propose({ t: 'tax', k: 'I', v: g.tax.I + 1 }).why).toBeTruthy(); const won = k.s!.won; for (const q of c.s!.seats) if (q.id !== ME) { c.s!.inf = 100; for (let i = 0; i < 4; i++) c.lobby(r.m!, q.id, 1); }
    c.run(); expect([won, won + 1]).toContain(k.s!.won); expect(k.s!.log.some(q => /javaslatodat/.test(q[1]))).toBe(true);
  });
  it('has the mayor build what the council has accepted', () => { const n = [...g.all()].filter(b => b.def === 'kispark').length, money = g.money; g.money = 4000; k.office!.order('kispark', 'Teszt'); hours(30); expect([...g.all()].filter(b => b.def === 'kispark').length).toBeGreaterThan(n); expect(money).toBeGreaterThan(0); });
  it('survives a save in the middle of the way', () => { const s = structuredClone(k.s!), seats = k.c.s!.seats.length; resume(g.save()); expect(k.s).toEqual(s); expect(k.party!.name).toBe('Napos Oldal'); expect(k.c.s!.seats.length).toBe(seats); expect(k.c.seated).toBe(true); expect(k.office).toBeTruthy(); hours(3); expect(k.citizen!.name).toBe('Teszt Elek'); });
  it('becomes mayor by winning, and goes back to the opposition by losing', () => {
    const s = k.s!, c = k.c; s.known = 95; s.trust = 95; g.clock = c.s!.vote; c.tick(); k.tick(); expect(s.stage).toBe('polgar'); expect(k.boss).toBe(false); expect(c.s!.boss).toBeUndefined(); const n = g.net.version; hours(12); expect(g.net.version).toBe(n);
    for (const q of Object.keys(c.s!.push)) c.s!.push[q as 'fiatal'] = -80; g.hap = 5; g.clock = c.s!.vote; c.tick(); k.tick(); expect(c.s!.boss).toBeTruthy(); expect(k.boss).toBe(true); expect(['part', 'ellenzek']).toContain(s.stage); hours(3); expect(k.office).toBeTruthy();
  });
  it('leaves other games as they were', () => { dress(new Game('folyo', 1)); expect(PARTIES.kek.name).toBe(PLAIN.name); expect(PARTIES.kek.lean).toEqual(PLAIN.lean); });
  it('gives the mayor of any game a character of their own', () => { resume(base); delete g.extra.career; delete g.extra.office; const q = new Career(g, new Council(g)); q.adopt({ ...me, name: 'Másik Név' }); expect(q.citizen!.name).toBe('Másik Név'); expect(q.boss).toBe(false); });
});
