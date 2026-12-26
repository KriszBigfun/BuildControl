import { beforeAll, describe, expect, it } from 'vitest';
import { look } from '../src/render/looks';
import { ASKS, Career, DEEDS, FOUND, MOST, PLAIN, dress, newLife, slots, topics, weigh, type MyParty } from '../src/sim/career';
import { dayOf, hourOf } from '../src/sim/clock';
import { DEF } from '../src/data/buildings';
import { Council, jams, ME, PARTIES } from '../src/sim/council';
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
  it('has the mayor build what the council has accepted', () => { const n = [...g.all()].filter(b => b.def === 'kispark').length, money = g.money; g.money = 4000; k.office!.order('kispark', 'Teszt'); hours(30); expect([...g.all()].filter(b => b.def === 'kispark').length).toBeGreaterThan(n); expect(money).toBeGreaterThan(0); }, 20000);
  it('survives a save in the middle of the way', () => { const s = structuredClone(k.s!), seats = k.c.s!.seats.length; resume(g.save()); expect(k.s).toEqual(s); expect(k.party!.name).toBe('Napos Oldal'); expect(k.c.s!.seats.length).toBe(seats); expect(k.c.seated).toBe(true); expect(k.office).toBeTruthy(); hours(3); expect(k.citizen!.name).toBe('Teszt Elek'); });
  it('becomes mayor by winning, and goes back to the opposition by losing', () => {
    const s = k.s!, c = k.c; s.known = 95; s.trust = 95; g.clock = c.s!.vote; c.tick(); k.tick(); expect(s.stage).toBe('polgar'); expect(k.boss).toBe(false); expect(c.s!.boss).toBeUndefined(); const n = g.net.version; hours(12); expect(g.net.version).toBe(n);
    for (const q of Object.keys(c.s!.push)) c.s!.push[q as 'fiatal'] = -80; g.hap = 5; g.clock = c.s!.vote; c.tick(); k.tick(); expect(c.s!.boss).toBeTruthy(); expect(k.boss).toBe(true); expect(['part', 'ellenzek']).toContain(s.stage); hours(3); expect(k.office).toBeTruthy();
  });
  it('starts a term with the votes of the election and expects the town to get on', () => {
    resume(base); const c = k.c, s = k.s!; s.known = 80; s.trust = 80; s.purse = 500; s.members = k.prospects(3).map(q => q.id); k.found(sun); g.clock = c.s!.vote; c.tick(); k.tick(); for (let i = 0; i < 4 && k.boss; i++) { s.known = 97; s.trust = 97; g.clock = c.s!.vote; c.tick(); k.tick(); }
    expect(s.stage).toBe('polgar'); const won = c.s!.last!.mayor; expect(Math.abs(c.race()[0] - won)).toBeLessThan(.12); expect(k.goals().L.some(q => q.text === 'Nőjön a város')).toBe(true);
    const at = g.clock, pop = g.pop; g.clock = at + 15 * 24; const idle = c.race()[0]; g.pop = pop * 1.3; const busy = c.race()[0]; g.pop = pop; g.clock = at; expect(busy).toBeGreaterThan(idle + .1);
  });
  it('leaves other games as they were', () => { dress(new Game('folyo', 1)); expect(PARTIES.kek.name).toBe(PLAIN.name); expect(PARTIES.kek.lean).toEqual(PLAIN.lean); });
  it('gives the mayor of any game a character of their own', () => { resume(base); delete g.extra.career; delete g.extra.office; const q = new Career(g, new Council(g)); q.adopt({ ...me, name: 'Másik Név' }); expect(q.citizen!.name).toBe('Másik Név'); expect(q.boss).toBe(false); });
});

describe('the pace of a career', () => {
  beforeAll(() => resume(base));
  it('begins on a Monday, so that there is a week before the first election', () => { expect(dayOf(g.clock) % 7).toBe(0); expect(k.c.s!.vote - g.clock).toBeGreaterThan(6 * 24); });
  it('calls traffic a trouble only where it is jammed', () => {
    const h = g.hist[g.hist.length - 1], was = h.traffic; h.traffic = 1; expect(topics(g).some(t => t.id === 'dugo')).toBe(false); expect(jams(g)).toBe(0); const calm = k.c.trust().vallal; h.traffic = .4; expect(topics(g).find(t => t.id === 'dugo')!.bad).toBeGreaterThan(.4); expect(k.c.trust().vallal).toBeLessThan(calm); h.traffic = was;
  });
  it('stops complaining once there is a law about it', () => { const n = g.policies.length; expect(topics(g).some(t => t.id === 'bolcsode')).toBe(true); g.policies.push('bolcsode', 'csend'); expect(topics(g).some(t => t.id === 'bolcsode' || t.id === 'zaj')).toBe(false); g.policies.length = n; });
  it('makes something of the working day and says when the evening is free', () => {
    const s = k.s!, seen: string[] = []; s.todo = []; const run = (end: number) => { while (g.clock < end) { hours(.5); for (const n of k.news.splice(0)) seen.push(n.t); } }, d = dayOf(g.clock) * 24, p = s.purse; s.shift = 'hajt'; run(d + 13); expect(s.purse).toBeGreaterThan(p); expect(seen).toContain('did'); expect(seen).not.toContain('free'); run(d + 17); expect(seen).toContain('free'); expect(seen).toContain('ask');
    s.ask = undefined; s.shift = 'figyel'; const l = s.lore; run(d + 37); expect(s.lore).toBeGreaterThan(l); s.shift = 'beszel'; seen.length = 0; k.add('szomszed'); run(d + 41); expect(seen).not.toContain('free');
  });
  it('is less known in a town full of newcomers, and is joined by people who have heard good things', () => {
    const s = k.s!, night = () => { g.clock = dayOf(g.clock) * 24 + 28.99; s.h = Math.floor(g.clock); s.paid = dayOf(g.clock) - 1; g.clock += .02; k.tick(); }; s.members = []; s.known = 60; s.trust = 5; s.pop = g.pop; night(); const same = s.known; s.members = []; s.known = 60; s.pop = g.pop / 2; night(); expect(s.known).toBeLessThan(same - 8);
    s.known = 90; s.trust = 90; s.members = []; s.pop = g.pop; for (let i = 0; i < 6; i++) night(); expect(s.members.length).toBeGreaterThan(1);
  });
  it('lets the town grow at a believable pace', () => { resume(base); let day = dayOf(g.clock), was = g.pop; const first = was; for (let i = 0; i < 9; i++) { hours(24); expect(g.pop / was).toBeLessThan(1.6); was = g.pop; day++; } expect(was / first).toBeGreaterThan(1.3); expect(was / first).toBeLessThan(4.2); expect(day).toBeGreaterThan(0); }, 60000);
  it('does not drown the player in news: fires are rare and nobody repeats themselves within days', () => {
    resume(base); const said: Record<string, number[]> = {}, old = g.say.bind(g); let fires = 0, n = 0; g.say = (kind, text, o) => { const m = g.msgs[0]; old(kind, text, o); if (g.msgs[0] === m) return; n++; if (text.startsWith('Tűz ütött ki')) fires++; else if (kind === 'polgar') (said[text] ??= []).push(g.clock); };
    for (let i = 0; i < 6 * 24 * g.pace; i++) g.step(); expect(n / 6).toBeLessThan(14); expect(fires).toBeLessThan(18); for (const L of Object.values(said)) for (let i = 1; i < L.length; i++) expect(L[i] - L[i - 1]).toBeGreaterThan(100);
    expect(Object.keys(said).length).toBeGreaterThan(3);
  }, 60000);
  it('holds meetings out in the town, also where there is no park yet', () => {
    resume(base); const me = k.citizen!; for (const b of [...g.all()]) if (DEF[b.def].cat === 'park') g.remove(b.id); k.s!.purse = 100; k.s!.known = 10; expect(k.add('forum').why).toBeUndefined(); const q = k.day(me, k.s!.todo[k.s!.todo.length - 1].day, []).find(i => i.say === 'Fórumot tart')!; expect(q.at).toBeGreaterThan(0); expect(q.at).not.toBe(me.home);
  }, 30000);
  it('has a question for every kind of day, each with a cost or a gain', () => { expect(Object.keys(ASKS).length).toBeGreaterThan(18); for (const a of Object.values(ASKS)) { expect(a.o.length).toBeGreaterThan(1); for (const o of a.o) { expect(o.reply.length).toBeGreaterThan(8); expect(o.hint.length).toBeGreaterThan(3); } } });
});
