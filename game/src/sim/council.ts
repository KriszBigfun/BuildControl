// The town council: councillors of five invented lists, a daily session with votes, the mayor's influence, campaigns and elections.
// Everything lives in game.extra.council and is saved with the city. It has dice of its own, so the rest of the simulation runs the same with or without it.
import { DEF } from '../data/buildings';
import { POLICY } from '../data/rules';
import { dayOf, hourOf } from './clock';
import { fmt, type Game, type TaxKey } from './game';

export type Party = 'kek' | 'zold' | 'vall' | 'kozos' | 'rend';
/** What people argue about: environment, business, welfare, order and quiet, transport, thrift. */
export type Axis = 'zold' | 'gazd' | 'szoc' | 'rend' | 'kozl' | 'sporol';
export type Lean = Partial<Record<Axis, number>>;
export const PARTIES: Record<Party, { name: string; short: string; color: string; idea: string; lean: Lean; head: string }> = {
  kek: { name: 'Kék Híd', short: 'KH', color: '#3987e5', idea: 'A te listád: épüljön a város, de senkit ne hagyjunk hátra.', lean: { kozl: .8, szoc: .5, zold: .3, gazd: .4 }, head: 'a polgármester listája' },
  zold: { name: 'Zöld Kert', short: 'ZK', color: '#199e70', idea: 'Tiszta levegő, fák, kevesebb autó.', lean: { zold: 2, kozl: .7, szoc: .2, gazd: -.8 }, head: 'környezetvédők' },
  vall: { name: 'Vállalkozó Város', short: 'VV', color: '#c98500', idea: 'Alacsony adó, sok munkahely, takarékos városháza.', lean: { gazd: 1.8, sporol: 1.1, zold: -.6, szoc: -.4 }, head: 'boltosok és gyárosok' },
  kozos: { name: 'Közös Asztal', short: 'KA', color: '#d55181', idea: 'Orvos, iskola és segítség mindenkinek.', lean: { szoc: 2, zold: .2, gazd: -.4, sporol: -.6 }, head: 'szociális lista' },
  rend: { name: 'Nyugodt Utca', short: 'NYU', color: '#9085e9', idea: 'Csendes, biztonságos utcák, óvatos változás.', lean: { rend: 1.9, sporol: .7, kozl: -.4, gazd: .1 }, head: 'a rend pártja' },
};
export const PARTY_IDS = Object.keys(PARTIES) as Party[];
export type Group = 'fiatal' | 'csalad' | 'munkas' | 'vallal' | 'nyugdij';
export const GROUPS: Record<Group, { name: string; care: string }> = {
  fiatal: { name: 'Fiatalok', care: 'busz, bringa, egyetem, tiszta levegő' }, csalad: { name: 'Családok', care: 'óvoda, iskola, park, alacsony adó' }, munkas: { name: 'Munkások', care: 'munkahely, rövid út, rendelő' },
  vallal: { name: 'Vállalkozók', care: 'alacsony iparűzési adó, forgalom, áram' }, nyugdij: { name: 'Nyugdíjasok', care: 'orvos, csend, közbiztonság' },
};
export const GROUP_IDS = Object.keys(GROUPS) as Group[];

export type Act = { t: 'policy'; id: string; on: boolean; d?: number } | { t: 'tax'; k: TaxKey | 'all'; v: number } | { t: 'pay'; sum: number; mood?: number; groups?: Partial<Record<Group, number>>; tour?: number } | { t: 'gift'; id: string; sum: number } | /** another mayor is told to build something */ { t: 'build'; id: string };
export interface Seat { id: number; name: string; party: Party; /** What this person cares about besides the party line. */ own: Axis; /** How well they get on with the mayor, -1 to 1. */ bond: number }
export interface Motion { id: number; title: string; text: string; by: number; /** 0 is the mayor. */ lean: Lean; act: Act; talk: Record<number, number>; urgent?: boolean; /** Weight of the signatures behind it. */ people?: number }
export interface Vote { id: number; v: 1 | 0 | -1 }
export interface Result { title: string; at: number; yes: number; no: number; ok: boolean; /** Brought in by the player. */ mayor: boolean; act: Act }
export interface Promise_ { id: string; at: number; base: number }
export interface Ballot { at: number; mayor: number; rival: string; party: Party; won: boolean; turnout: number; share: Record<Party, number>; seats: Record<Party, number>; kept: number; broken: number; /** While somebody else is mayor: who that was, and who ran against them when the player did not. */ boss?: { name: string; party: Party; share: number }; by?: { name: string; party: Party } }
export interface State {
  born: number; seats: Seat[]; bond: Record<Party, number>; inf: number; agenda: Motion[]; next: number; live: boolean; log: Result[]; /** The mayor decides alone. */ alone: boolean; /** The deputy runs the sessions. */ deputy: boolean;
  vote: number; push: Record<Group, number>; did: Record<string, number>; vows: Promise_[]; polls: { at: number; m: number; r: number }[]; rival: { name: string; party: Party }; last?: Ballot; /** Lost the last election. */ out: boolean; n: number; seed: number; seen: Record<string, number>; story?: number; talkOn?: boolean;
  /** Somebody else is the mayor and the player is a townsman, a party leader or a councillor. */ boss?: { name: string; party: Party; since: number }; /** Day of the player's last motion as a councillor. */ day?: number;
  /** In a career: when the player's term began, how many lived here then, and how far the votes were from what people thought of the town. */ term?: { at: number; pop: number; off: number };
}
/** The player as a politician who is not the mayor (yet). */
export interface Rival { name: string; runs: boolean; appeal(k: Group): number; team(i: number): string | undefined; pay(v: number): boolean; reach(known: number, trust: number): void; skill: number; settled(m: Motion, r: Result, v: 1 | 0 | -1): void; build(id: string, by: string): void }
/** Numbers for those who are not ordinary councillors: the player's own seat and a petition of the people. */
/** How sharply an advantage among a group of voters turns into votes. */
const EDGE = 1.7;
/** By how much a town should grow in a term of the player's career. */
export const GROWTH = .22;
export const ME = -1, PEOPLE = -2, WEEK = 7;
export type News = { t: 'session' } | { t: 'result'; r: Result } | { t: 'campaign' } | { t: 'ballot'; b: Ballot } | { t: 'formed' };

export const START = 300, TERM = 16, FIRST = 6, CAMPAIGN = 3, OPEN = 10, SHUT = 17, POLLS = 20;
export const COST = { talk: 6, extra: 15, veto: 22, early: 35 };
const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const GIVEN = ['Anna', 'Bálint', 'Csilla', 'Dénes', 'Edit', 'Ferenc', 'Gizella', 'Henrik', 'Irén', 'József', 'Klára', 'Levente', 'Magda', 'Norbert', 'Olga', 'Pál', 'Rita', 'Sándor', 'Tímea', 'Vilmos', 'Zita', 'Ákos', 'Boglárka', 'Elemér'], FAMILY = ['Almási', 'Barta', 'Csorba', 'Dudás', 'Erdős', 'Fodor', 'Gulyás', 'Hajdú', 'Illés', 'Jakab', 'Kerekes', 'Lengyel', 'Mohácsi', 'Nádor', 'Ormos', 'Pintér', 'Révész', 'Somogyi', 'Tárnok', 'Ujvári', 'Vadas', 'Zsoldos', 'Bárány', 'Kocsis'];
export const AXIS: Record<Axis, string> = { zold: 'környezet', gazd: 'gazdaság', szoc: 'szociális ügyek', rend: 'nyugalom és rend', kozl: 'közlekedés', sporol: 'takarékosság' };
export const AXES: Axis[] = ['zold', 'gazd', 'szoc', 'rend', 'kozl', 'sporol'];

/** What each policy means to the councillors. */
const LEAN: Record<string, Lean> = {
  takarekos: { zold: .8, sporol: .3 }, viztakarekos: { zold: .8, sporol: .2 }, szelektiv: { zold: 1, sporol: -.4 }, fustjelzo: { rend: .9, szoc: .4 }, szomszedok: { rend: 1 }, csend: { rend: .9, gazd: -.6 }, fasitas: { zold: 1.1, sporol: -.4 }, filterek: { zold: 1.1, gazd: -.9 }, dugodij: { zold: .8, kozl: .3, gazd: -.8, sporol: .4 },
  ingyenbkv: { szoc: .8, kozl: 1, zold: .4, sporol: -1.1 }, berlet: { kozl: .9, szoc: .5, sporol: -.3 }, kozbringa: { zold: .7, kozl: .7, sporol: -.4 }, oktatas: { szoc: 1, sporol: -.6 }, szures: { szoc: 1, sporol: -.5 }, kampany: { gazd: .8, sporol: -.6 }, kisvall: { gazd: .9, szoc: .2, sporol: -.3 }, iparpart: { gazd: 1.1, zold: -.9, sporol: -.3 }, bolcsode: { szoc: 1.1, sporol: -.6 }, harminc: { rend: .8, zold: .4, kozl: -.5 },
};
const TAXN: Record<TaxKey | 'all', string> = { all: 'minden adó', R: 'lakossági adó', C: 'kereskedelmi adó', I: 'ipari adó', O: 'irodaadó', A: 'mezőgazdasági adó' };
const taxLean = (k: TaxKey | 'all', d: number): Lean => d > 0 ? { sporol: .5, ...(k === 'R' ? { szoc: -.8 } : k === 'all' ? { szoc: -.4, gazd: -.8 } : { gazd: -1, szoc: .4 }) } : { ...(k === 'R' ? { szoc: .8 } : k === 'all' ? { szoc: .4, gazd: .8 } : { gazd: 1.1 }), sporol: -.3 };

/** Things a councillor says for or against, by the subject that decided the matter. */
const WORDS: Record<Axis, [string[], string[]]> = {
  zold: [['A levegőért ma kell fizetni, nem húsz év múlva.', 'Az unokáink ezt fogják megköszönni.', 'Egy fa olcsóbb, mint egy kórházi ágy.'], ['A füstből is élnek itt családok.', 'Szép gondolat, de ettől nem lesz több kenyér.', 'Előbb legyen munka, utána virágágyás.']],
  gazd: [['Ahol nyitva a bolt, ott él az utca.', 'Ebből munkahely lesz, abból meg adó.', 'A vállalkozókra végre mi is odafigyelünk.'], ['Megint a boltosokkal fizettetjük meg.', 'Nem a gyárosoknak építünk várost.', 'Ezt a kisüzemek nem élik túl.']],
  szoc: [['Aki segítségre szorul, annak nincs ideje várni.', 'Egy város annyit ér, amennyire a gyengébbekre figyel.', 'Ezt a családok ma este megérzik.'], ['Mindenkinek adni jó, csak kifizetni nehéz.', 'A segítség nem helyettesíti a munkát.', 'Ezt a családok fogják megfizetni.']],
  rend: [['Szeretnék végre nyitott ablaknál aludni.', 'Az emberek nyugalmat kérnek, és igazuk van.', 'Ettől biztonságosabb lesz hazamenni.'], ['Nem lehet mindent megtiltani.', 'Ez egy város, nem egy olvasóterem.', 'Fölöslegesen ijesztgetjük az embereket.']],
  kozl: [['Aki közlekedik, az él. Ez mindenkinek jó.', 'Minden új utas eggyel kevesebb autó a főutcán.', 'Végre haladunk, szó szerint.'], ['A lassítástól nem lesz kevesebb dugó.', 'Az autósokról megint megfeledkeztünk.', 'Ettől csak később ér haza mindenki.']],
  sporol: [['A kassza nem feneketlen, ez a javaslat ezt érti.', 'Végre valami, ami nem kerül többe, mint amennyit ér.', 'Takarékosan is lehet jól élni.'], ['Ezt a pénzt egyszer már elköltöttük.', 'Szép ötlet, a számlát ki állja?', 'Előbb számoljunk, aztán lelkesedjünk.']],
};

/** Promises a candidate can make, and how to tell whether they were kept. */
export const VOWS: Record<string, { name: string; text: string; group: Group; worth: number; now: (g: Game) => number; ok: (g: Game, base: number) => boolean; hint: string }> = {
  ado: { name: 'Nem emelek lakossági adót', text: 'A lakossági adó nem lesz magasabb a mostaninál.', group: 'csalad', worth: 7, now: g => g.tax.R, ok: (g, b) => g.tax.R <= b, hint: 'Ne emeld a lakossági adót' },
  munka: { name: '10%-kal több munkahely', text: 'Tíz százalékkal több munkahely lesz a ciklus végére.', group: 'munkas', worth: 7, now: g => g.jobs, ok: (g, b) => g.jobs >= b * 1.1, hint: 'Teremts új munkahelyeket' },
  zold: { name: 'Két új park', text: 'Két új park vagy játszótér épül.', group: 'fiatal', worth: 6, now: g => parks(g), ok: (g, b) => parks(g) >= b + 2, hint: 'Építs két parkot' },
  jarat: { name: 'Új járat', text: 'Legalább egy új járat indul.', group: 'fiatal', worth: 6, now: g => lines(g), ok: (g, b) => lines(g) > b, hint: 'Indíts új járatot' },
  orvos: { name: 'Orvos mindenkinek', text: 'A lakosok kilencven százaléka orvos közelében lakik majd.', group: 'nyugdij', worth: 8, now: g => served(g, 2), ok: g => served(g, 2) >= .9, hint: 'Bővítsd az egészségügyi ellátást' },
  iparado: { name: 'Olcsóbb iparűzési adó', text: 'Az ipari adó legfeljebb nyolc százalék lesz.', group: 'vallal', worth: 7, now: g => g.tax.I, ok: g => g.tax.I <= 8, hint: 'Vidd 8% alá az ipari adót' },
};
/** Campaign moves: price, who they reach, and how often they can be made. */
export const MOVES: Record<string, { name: string; text: string; icon: string; money: number; inf: number; gap: number }> = {
  plakat: { name: 'Plakátok', text: 'Minden csoportnál egy kicsit többen ismernek.', icon: 'megaphone', money: .012, inf: 0, gap: 10 },
  kopogtat: { name: 'Kopogtatás', text: 'Ajtóról ajtóra azoknál, akik a legkevésbé bíznak benned.', icon: 'door-open', money: 0, inf: 8, gap: 8 },
  forum: { name: 'Lakossági fórum', text: 'A két legelégedetlenebb csoport kérdez, te válaszolsz.', icon: 'message-circle', money: .004, inf: 4, gap: 12 },
  interju: { name: 'Interjú a Révi Hírlapban', text: 'Ha elégedett a város, sokat ér. Ha nem, visszaüthet.', icon: 'mic', money: 0, inf: 6, gap: 16 },
  vita: { name: 'Polgármesteri vita', text: 'Három kérdés, három válasz, élő adásban.', icon: 'swords', money: 0, inf: 0, gap: 999 },
};
/** Questions of the debate; every answer wins some and loses others. */
export const DEBATE: { q: string; a: { t: string; fx: Partial<Record<Group, number>> }[] }[] = [
  { q: 'Mire költené az első szabad milliót?', a: [{ t: 'Rendelőre. Az egészség nem várhat.', fx: { nyugdij: 5, munkas: 2, vallal: -2 } }, { t: 'Buszokra és kerékpárutakra.', fx: { fiatal: 5, munkas: 1, vallal: -1, nyugdij: -1 } }, { t: 'Adócsökkentésre. Mindenki jobban tudja, mire költi.', fx: { vallal: 5, csalad: 2, nyugdij: -3 } }] },
  { q: 'Füstöl az üzem, de háromszáz embernek ad kenyeret. Mit tesz?', a: [{ t: 'Szűrőt kap, és marad. Mindkettő fontos.', fx: { munkas: 3, csalad: 2, vallal: -1 } }, { t: 'Költözzön a város szélére, a város fizeti.', fx: { csalad: 4, fiatal: 3, vallal: -3 } }, { t: 'Munkahelyhez nem nyúlok.', fx: { munkas: 4, vallal: 4, fiatal: -5 } }] },
  { q: 'Este tíz után zene szól a téren. Jó ez így?', a: [{ t: 'Tízkor csend. Az alvás is közérdek.', fx: { nyugdij: 5, csalad: 2, fiatal: -5 } }, { t: 'Hétvégén éjfélig, hétköznap tízig.', fx: { fiatal: 2, nyugdij: 1, vallal: 1 } }, { t: 'Aki él, az zajos. Maradjon a zene.', fx: { fiatal: 5, vallal: 2, nyugdij: -5 } }] },
  { q: 'Lakótorony vagy kertváros?', a: [{ t: 'Tornyok a megállók mellé, ott jó helyük van.', fx: { fiatal: 4, vallal: 2, nyugdij: -3 } }, { t: 'Kertváros. Ezért költöztünk ide.', fx: { csalad: 4, nyugdij: 2, fiatal: -3 } }, { t: 'Döntsenek az ott lakók, kerületenként.', fx: { csalad: 2, nyugdij: 2, vallal: -1 } }] },
  { q: 'Miért éppen önre szavazzanak?', a: [{ t: 'Mert amit ígértem, annak megnézhetik az eredményét.', fx: { csalad: 2, munkas: 2, nyugdij: 2 } }, { t: 'Mert van tervem a következő tíz évre.', fx: { fiatal: 4, vallal: 3, nyugdij: -1 } }, { t: 'Mert ismerem az utcájukat.', fx: { nyugdij: 4, csalad: 2, vallal: -1 } }] },
];

const TAXES: TaxKey[] = ['R', 'C', 'I', 'O', 'A'];
/** What a policy costs the town in an hour. */
export const hourly = (g: Game, id: string, d?: number) => { const p = POLICY[id]; return (p.perCap ? p.cost * g.pop / 1000 : p.cost) * (d ? .15 : 1); };
const last = (g: Game) => g.hist[g.hist.length - 1];
/** How much of the network is congested, 0 to 1; the history keeps how freely traffic flows. */
export const jams = (g: Game) => { const h = last(g); return h ? Math.max(0, 1 - h.traffic) : 0; };
const parks = (g: Game) => { let n = 0; for (const b of g.all()) if (b.built >= 1 && DEF[b.def].cat === 'park') n++; return n; };
const lines = (g: Game) => [...g.tr.allLines()].filter(l => l.ok && l.on).length;
/** Share of the people a service reaches. */
const served = (g: Game, i: number) => { let s = 0, n = 0; for (const b of g.all()) if (b.pop) { s += Math.min(1, b.cov[i] ?? 0) * b.pop; n += b.pop; } return n ? s / n : 0; };
export const seatsFor = (pop: number) => pop < 800 ? 5 : pop < 2500 ? 7 : pop < 6000 ? 9 : pop < 15000 ? 11 : pop < 30000 ? 15 : 17;

export class Council {
  news: News[] = []; me?: Rival;
  constructor(public g: Game) {}
  get s(): State | undefined { return this.g.extra.council as State | undefined; }
  private rnd(): number { const s = this.s!; s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0; return s.seed / 4294967296; }
  private one<T>(L: readonly T[]): T { return L[Math.floor(this.rnd() * L.length)]; }
  /** Decisions need a vote: there is a council and the mayor has not sent it home. */
  get rules(): boolean { const s = this.s; return !!s && !s.alone; }
  /** The player sits in the council without being the mayor. */
  get seated(): boolean { return !!this.s?.boss && this.s.seats.some(q => q.id === ME); }
  /** Who a motion comes from. */
  from(m: Motion): string { const s = this.s!; return m.by === PEOPLE ? 'a lakók' : m.by ? this.seat(m.by)?.name ?? '' : s.boss?.name ?? ''; }
  seat(id: number) { return this.s?.seats.find(q => q.id === id); }
  get campaign(): boolean { const s = this.s; return !!s && s.vote > 0 && s.vote - this.g.clock <= CAMPAIGN * 24; }

  // ---- time -------------------------------------------------------------------
  private at(days: number, hour: number) { return (dayOf(this.g.clock) + days) * 24 + hour; }
  /** Called after every step of the simulation. */
  tick() {
    const g = this.g, s = this.s; if (g.over) return; if (!s) { if (g.pop >= START) this.form(); return; } const c = g.clock;
    const st = g.extra.story as { ch: number; phase: string } | undefined, due = !st || st.ch >= 6; if (s.alone) { s.live = false; s.next = Math.max(s.next, this.at(1, OPEN)); }
    if (s.live && hourOf(c) >= SHUT) this.run();
    if (c >= s.next) { s.next = this.at(hourOf(c) >= OPEN ? 1 : 0, OPEN); s.inf = clamp(s.inf + (s.boss ? 6 : (s.out ? 5 : 9) + (g.hap - 50) * .08), 0, 100); this.propose(); if (s.agenda.length) { if (s.deputy || (s.boss && !this.seated)) this.run(); else { s.live = true; this.news.push({ t: 'session' }); } } }
    // elections: every season, in the campaign when its chapter comes
    if (!due || (s.alone && st?.ch !== 6)) { s.vote = 0; s.talkOn = false; } else if (!s.vote) { s.vote = this.at(st && st.ch === 6 ? CAMPAIGN + 1 : s.boss ? this.sunday() : TERM, POLLS); if (st?.ch === 6) s.story = 0; }
    if (s.vote && this.campaign && !s.talkOn) { s.talkOn = true; s.did = {}; s.rival = this.challenger(); this.news.push({ t: 'campaign' }); const b = s.boss; g.say('hir', !b ? `Megkezdődött a kampány. ${s.rival.name} (${PARTIES[s.rival.party].name}) indul ellened.` : `Megkezdődött a kampány. ${b.name} újra indul a polgármesteri székért, ellenfele ${this.me?.runs ? `${this.me.name} (${PARTIES.kek.name})` : `${s.rival.name} (${PARTIES[s.rival.party].name})`}.`, { who: 'Révi Hírlap' }); }
    if (s.vote && c >= s.vote) this.elect(); const p = s.polls[s.polls.length - 1]; if (!p || c - p.at >= 6) { const [m, r] = this.race(); s.polls.push({ at: c, m, r }); if (s.polls.length > 70) s.polls.shift(); for (const k of GROUP_IDS) if (!this.campaign) s.push[k] *= .96; }
  }
  /** The first council is made up of volunteers. */
  private form() {
    const g = this.g; g.extra.council = { born: g.clock, seats: [], bond: { kek: .5, zold: .1, vall: .1, kozos: .1, rend: 0 }, inf: 30, agenda: [], next: 0, live: false, log: [], alone: false, deputy: false, vote: 0, push: { fiatal: 0, csalad: 0, munkas: 0, vallal: 0, nyugdij: 0 }, did: {}, vows: [], polls: [], rival: { name: '', party: 'vall' }, out: false, n: 0, seed: (g.seed * 7919 + 17) >>> 0, seen: {} } satisfies State;
    const s = this.s!; if (this.me) { s.boss = { name: this.name(), party: this.one(['vall', 'rend', 'kozos'] as Party[]), since: g.clock }; s.bond = { kek: 0, zold: 0, vall: 0, kozos: 0, rend: 0 }; } this.fill({ kek: this.me ? 0 : 2, zold: 1, vall: 1, kozos: 1, rend: this.me ? 2 : 0 }); if (seatsFor(g.pop) > 5) this.fill(this.divide(this.share(), seatsFor(g.pop))); s.rival = this.challenger(); s.next = this.at(hourOf(g.clock) >= OPEN ? 1 : 0, OPEN); s.vote = g.extra.story ? 0 : this.at(s.boss ? this.sunday() : FIRST, POLLS); this.news.push({ t: 'formed' }); g.say('hir', `Megalakult a képviselő-testület ${s.seats.length} taggal. Mostantól minden nap tízkor ülésezik.`, { who: 'Révi Hírlap' });
  }
  /** Days until the next Sunday that leaves room for a campaign. */
  private sunday() { const d = (WEEK - 1 - dayOf(this.g.clock) % WEEK + WEEK) % WEEK; return d < CAMPAIGN + 1 ? d + WEEK : d; }
  private name(): string { const s = this.s!, used = new Set(s.seats.map(q => q.name)); for (let i = 0; i < 50; i++) { const n = `${this.one(FAMILY)} ${this.one(GIVEN)}`; if (!used.has(n) && n !== s.rival.name && n !== s.boss?.name) return n; } return `${this.one(FAMILY)} ${this.one(GIVEN)}`; }
  /** Seats people on the benches; whoever was there and still has a place stays. */
  private fill(n: Record<Party, number>) { const s = this.s!, out: Seat[] = []; for (const p of PARTY_IDS) { const old = s.seats.filter(q => q.party === p); for (let i = 0; i < n[p]; i++) if (p === 'kek' && s.boss && this.me) out.push(i ? old.find(q => q.id !== ME && q.name === this.me!.team(i - 1)) ?? { id: ++s.n, name: this.me.team(i - 1) ?? this.name(), party: p, own: this.one(AXES), bond: .5 } : { id: ME, name: this.me.name, party: p, own: this.top(), bond: 1 }); else out.push(old.filter(q => q.id !== ME)[i] ?? { id: ++s.n, name: (p === 'kek' && this.me?.team(i)) || this.name(), party: p, own: this.one(AXES), bond: (this.rnd() - .5) * .5 }); } s.seats = out; }

  private top(): Axis { const L = PARTIES.kek.lean; return AXES.reduce((a, k) => (L[k] ?? 0) > (L[a] ?? 0) ? k : a, AXES[0]); }

  // ---- how a councillor decides ---------------------------------------------------
  /** Above zero is yes. */
  stance(q: Seat, m: Motion): number {
    const s = this.s!, P = PARTIES[q.party].lean; let v = 0; for (const k of AXES) { const d = m.lean[k] ?? 0; v += d * ((P[k] ?? 0) * .55 + (q.own === k ? .5 : 0)); }
    if (m.people) v += m.people; if (m.by === PEOPLE) v += s.bond[q.party] * .2; else if (m.by === ME) v += q.party === 'kek' ? .85 : (s.bond[q.party] + q.bond) * .5 - .1 + (this.me?.skill ?? 0) * .04; else if (!m.by && s.boss) v += q.party === s.boss.party ? .75 : q.party === 'kek' ? -.1 : .1; else if (!m.by) v += q.party === 'kek' ? .75 : (s.bond[q.party] + q.bond) * .5 - (s.out ? .25 : 0); else { const o = this.seat(m.by); if (o) v += o.party === q.party ? .7 : (q.party === 'kek' ? -.05 : -.22) + (s.bond[o.party] > .4 ? .1 : 0); }
    const broke = !this.g.free && this.g.money < 300 ? (m.lean.sporol ?? 0) * .5 : 0; return v + broke + (m.talk[q.id] ?? 0);
  }
  /** Expected votes: for, against, undecided. The mayor votes for their own proposal. */
  count(m: Motion): [number, number, number] { let y = 0, n = 0, u = 0; const b = this.boss(m); if (!m.by || b > 0) y++; else if (b < 0) n++; for (const q of this.s!.seats) { const v = q.id === ME ? m.by === ME ? 1 : this.wish(m) : this.stance(q, m); if (Math.abs(v) < .12) u++; else if (v > 0) y++; else n++; } return [y, n, u]; }
  /** One sentence for and one against, from people who think so. */
  debate(m: Motion): { seat: Seat; text: string; yes: boolean }[] {
    const L = this.s!.seats.filter(q => q.id !== ME).map(seat => ({ seat, v: this.stance(seat, m) })).sort((a, b) => b.v - a.v), out: { seat: Seat; text: string; yes: boolean }[] = [];
    for (const [q, yes] of [[L[0], true], [L[L.length - 1], false]] as const) { if (!q || (yes ? q.v <= 0 : q.v >= 0)) continue; const P = PARTIES[q.seat.party].lean; let best: Axis = 'sporol', b = 0; for (const k of AXES) { const w = (m.lean[k] ?? 0) * ((P[k] ?? 0) + (q.seat.own === k ? .9 : 0)) * (yes ? 1 : -1); if (w > b) { b = w; best = k; } } const d = m.lean[best] ?? 0; out.push({ seat: q.seat, yes, text: !b ? yes ? 'Nem az én ügyem, de ártani nem árt.' : 'Nem látom, miért kellene ezt most eldönteni.' : WORDS[best][d > 0 === yes ? 0 : 1][(m.id + (yes ? 0 : 1)) % 3] }); } return out;
  }
  /** A word in the corridor, for or against. Returns the reason when it cannot be had. */
  lobby(m: Motion, id: number, side: 1 | -1 = 1): string | null { const s = this.s!; if ((m.talk[id] ?? 0) * side >= .89) return 'Már beszéltél vele, jobban nem győzhető meg'; if (s.inf < COST.talk) return 'Nincs elég befolyásod'; s.inf -= COST.talk; m.talk[id] = (m.talk[id] ?? 0) + .45 * side; return null; }

  // ---- agenda ----------------------------------------------------------------------
  private motion(title: string, text: string, by: number, lean: Lean, act: Act): Motion { return { id: ++this.s!.n, title, text, by, lean, act, talk: {} }; }
  private policy(id: string, on: boolean, by: number, d?: number): Motion { const p = POLICY[id], L = LEAN[id] ?? {}, lean = on ? L : Object.fromEntries(Object.entries(L).map(([k, v]) => [k, -v])) as Lean, w = d ? this.g.districts.find(q => q.id === d)?.name : ''; return this.motion(`${w ? `${w}: ` : ''}${p.name}${on ? '' : ' eltörlése'}`, on ? `${p.desc}${hourly(this.g, id, d) >= .1 ? ` Óránként ${fmt(Math.round(hourly(this.g, id, d) * 10) / 10)}.` : ''}` : `Megszűnne a rendelet. Eddig: ${p.desc.charAt(0).toLowerCase()}${p.desc.slice(1)}`, by, lean, { t: 'policy', id, on, d }); }
  private taxes(k: TaxKey | 'all', v: number, by: number): Motion { const T = this.g.tax, o = k === 'all' ? Math.round((T.R + T.C + T.I + T.O + T.A) / 5) : T[k]; return this.motion(`${TAXN[k].charAt(0).toUpperCase()}${TAXN[k].slice(1)}: ${o}% helyett ${v}%`, v > o ? 'Többet szed be a város, de kevésbé fognak örülni.' : 'Kevesebb bevétel, elégedettebb adózók.', by, taxLean(k, v - o), { t: 'tax', k, v }); }
  private same(a: Act, b: Act) { return a.t === b.t && ('id' in a && 'id' in b ? a.id === b.id && (a as { d?: number }).d === (b as { d?: number }).d : 'k' in a && 'k' in b ? a.k === b.k : a.t !== 'pay'); }
  /** The mayor puts something on the agenda. Replaces an earlier version of the same matter; asking for what is there already takes it off. */
  submit(act: Act): string {
    const s = this.s!, m = act.t === 'policy' ? this.policy(act.id, act.on, 0, act.d) : act.t === 'tax' ? this.taxes(act.k, act.v, 0) : null; if (!m) return ''; if (s.boss) { const why = this.bar(act); if (why) return why; m.by = ME; s.day = dayOf(this.g.clock); } const old = s.agenda.findIndex(q => q.by === m.by && this.same(q.act, act)); if (old >= 0) { const was = s.agenda[old].act; s.agenda.splice(old, 1); if (JSON.stringify(was) === JSON.stringify(act) || act.t === 'policy') return `Levetted a napirendről: ${m.title}`; }
    s.agenda.unshift(m); const [y, n, u] = this.count(m); return `Napirendre került: ${m.title}. Várható szavazat: ${y} igen, ${n} nem${u ? `, ${u} bizonytalan` : ''}.`;
  }
  /** Why the player cannot bring a matter before the council as an ordinary councillor. */
  bar(act: Act): string | null { const s = this.s!; if (!s.boss) return null; if (!this.seated) return 'Ehhez képviselőnek kell lenned'; if (this.pending(act)) return null; return s.day === dayOf(this.g.clock) ? 'Naponta egy javaslatot adhatsz be' : null; }
  /** Puts a matter on the agenda in the name of the player or of the people. */
  bring(act: Act, note = '', by = PEOPLE): Motion | null {
    const s = this.s!, m = act.t === 'policy' ? this.policy(act.id, act.on, by, act.d) : act.t === 'tax' ? this.taxes(act.k, act.v, by) : act.t === 'build' ? this.works(act.id, by) : null; if (!m || s.agenda.some(q => q.by === by && this.same(q.act, act))) return null; if (note) m.text = `${note} ${m.text}`; s.agenda.unshift(m); return m;
  }
  private works(id: string, by: number): Motion { const g = this.g, d = DEF[id], k = d.stats.svc?.[0], lean: Lean = { ...(k === 'park' ? { zold: .9, szoc: .4 } : k === 'rend' || k === 'tuz' ? { rend: 1.1 } : d.cat === 'kozlek' ? { kozl: 1.1 } : d.cat === 'kozmu' ? { gazd: .6, zold: .3 } : { szoc: 1.1 }), sporol: -clamp(d.cost / Math.max(300, g.money), .1, .9) }; return this.motion(`Épüljön meg: ${d.name}`, `${d.desc ? `${d.desc} ` : ''}Ára ${fmt(d.cost)}.`, by, lean, { t: 'build', id }); }
  pending(act: Act): Motion | undefined { const me = this.s?.boss ? ME : 0; return this.s?.agenda.find(q => q.by === me && this.same(q.act, act)); }
  /** Taxes may move one point a day without asking. Returns a message when the change went to the council instead. */
  tax(k: TaxKey | 'all', v: number): string | null {
    const g = this.g, s = this.s, K = k === 'all' ? TAXES : [k]; if (K.every(q => g.tax[q] === v)) return null; const free = !this.rules || (!s!.boss && !s!.out && K.every(q => Math.abs(v - g.tax[q]) <= 1 && g.clock - (s!.seen[`ado${q}`] ?? -99) >= 12));
    if (!free) return this.submit({ t: 'tax', k, v }); for (const q of K) { if (s && g.tax[q] !== v) s.seen[`ado${q}`] = g.clock; g.tax[q] = v; } return null;
  }
  /** A policy is switched, or goes to the council. */
  toggle(id: string, d?: number): { why?: string; note?: string } { const g = this.g, D = d ? g.districts.find(q => q.id === d) : undefined; if (!g.open(POLICY[id].unlock)) return { why: `${POLICY[id].unlock} lakosnál nyílik meg` }; if (!this.rules) return { why: g.toggle(id, D) ?? undefined }; const act: Act = { t: 'policy', id, on: !(D ? D.policies : g.policies).includes(id), d }, why = this.bar(act); return why ? { why } : { note: this.submit(act) }; }
  /** What the councillors bring up by themselves, from the state of the town. */
  private propose() {
    const g = this.g, s = this.s!, h = last(g), C: [number, () => Motion | null][] = [], by = (p: Party) => { const L = s.seats.filter(q => q.party === p && q.id !== ME); return L.length ? this.one(L).id : 0; }, fresh = (k: string, gap: number) => g.clock - (s.seen[k] ?? -1e6) > gap * 24;
    const bal = g.balance(g.hist.length ? g.last : g.led), poll = h?.pol ?? 0, crime = h?.crime ?? 0, jam = h?.traffic ?? 0, un = g.unemp;
    const pol = (w: number, id: string, p: Party) => { const cost = hourly(g, id); if (!g.free && cost > .3 && cost > bal * .2) return; if (w > 0 && !g.policies.includes(id) && g.open(POLICY[id].unlock) && fresh(id, 5)) C.push([w, () => { const o = by(p); s.seen[id] = g.clock; return o ? this.policy(id, true, o) : null; }]); }, drop = (w: number, id: string, p: Party) => { if (w > 0 && g.policies.includes(id) && fresh(id, 6)) C.push([w, () => { const o = by(p); s.seen[id] = g.clock; return o ? this.policy(id, false, o) : null; }]); };
    const tax = (w: number, k: TaxKey, d: number, p: Party) => { const v = g.tax[k] + d; if (w > 0 && v >= 2 && v <= 20 && fresh(`t${k}`, 3)) C.push([w, () => { const o = by(p); s.seen[`t${k}`] = g.clock; return o ? this.taxes(k, v, o) : null; }]); };
    pol(poll * .12, 'fasitas', 'zold'); pol((poll - 6) * .15, 'filterek', 'zold'); pol(.5, 'szelektiv', 'zold'); pol(.35, 'takarekos', 'zold'); pol(.3, 'viztakarekos', 'zold'); pol(g.riders > 50 ? .6 : 0, 'berlet', 'kozos'); pol(jam * 4, 'dugodij', 'zold'); pol(.4, 'kozbringa', 'zold');
    pol(crime * .05, 'szomszedok', 'rend'); pol(.4, 'fustjelzo', 'rend'); pol(.45, 'csend', 'rend'); pol(.4, 'harminc', 'rend'); pol(un * 6, 'kisvall', 'vall'); pol((un - .05) * 8, 'iparpart', 'vall'); pol(.4, 'kampany', 'vall'); pol(.5, 'bolcsode', 'kozos'); pol((.7 - served(g, 2)) * 1.5, 'szures', 'kozos'); pol(.45, 'oktatas', 'kozos'); pol(g.riders > 200 ? .3 : 0, 'ingyenbkv', 'kozos');
    drop(.5, 'dugodij', 'vall'); drop(.3, 'filterek', 'vall'); drop(.25, 'csend', 'vall'); drop(bal < 0 ? .6 : 0, 'ingyenbkv', 'vall'); drop(poll > 8 ? .7 : .1, 'iparpart', 'zold'); drop(bal < -10 ? .5 : 0, 'oktatas', 'rend');
    tax((g.tax.R - 9) * .25, 'R', -1, 'kozos'); const rich = bal > 40 ? .15 : 0; tax((g.tax.C - 9) * .3 + rich, 'C', -1, 'vall'); tax((g.tax.I - 9) * .3 + rich, 'I', -1, 'vall'); if (!g.free) tax(bal < 0 ? .9 : 0, 'I', 1, 'kozos');
    // one-off matters
    const pay = (key: string, w: number, p: Party, title: string, text: string, sum: number, lean: Lean, x: { mood?: number; groups?: Partial<Record<Group, number>>; tour?: number }) => { sum = Math.round(sum); if (w > 0 && fresh(key, 9) && (g.free || g.money > sum * 2)) C.push([w, () => { const o = by(p); s.seen[key] = g.clock; return o ? this.motion(title, `${text} Ára ${fmt(sum)}.`, o, { sporol: -.6, ...lean }, { t: 'pay', sum, ...x }) : null; }]); }, k = g.pop / 1000;
    pay('falunap', .5, 'kozos', 'Városi vigasság', 'Zene, kürtőskalács és tűzijáték a főtéren.', 20 + k * 14, { szoc: .7, gazd: .3, rend: -.4 }, { mood: .03, groups: { fiatal: 3, csalad: 3 } }); pay('testver', g.open(1000) ? .4 : 0, 'vall', 'Testvérvárosi látogatás', 'Küldöttség jön a testvérvárosból, velük a turisták is.', 30 + k * 10, { gazd: .7 }, { tour: 1.12, groups: { vallal: 3 } }); pay('kutak', .35, 'rend', 'Új padok és lámpák', 'Este is legyen kivilágítva az utca.', 15 + k * 12, { rend: .8, szoc: .2 }, { groups: { nyugdij: 4 } }); pay('tuzifa', this.g.clock / 24 % 64 > 44 ? .8 : 0, 'kozos', 'Téli tüzelő', 'Tűzifa az egyedül élő időseknek.', 12 + k * 16, { szoc: 1 }, { groups: { nyugdij: 5, munkas: 2 } });
    if (fresh('jatszo', 10) && (g.free || g.money > 200)) C.push([.45, () => { const o = by('kozos') || by('kek'); s.seen.jatszo = g.clock; return o ? this.motion('Játszótér pályázatból', `A felét az állam állja. Ha megszavazzuk, ${fmt(22)} önrész után egy játszótér ingyen elhelyezhető.`, o, { szoc: .8, zold: .4, sporol: -.2 }, { t: 'gift', id: 'jatszoter', sum: 22 }) : null; }]);
    const own = s.agenda.length, want = Math.max(0, Math.min(own > 2 ? 0 : own ? 1 : 2, 3 - own)); for (let i = 0; i < want && C.length; i++) { const all = C.reduce((q, c) => q + c[0], 0); let r = this.rnd() * all, j = 0; while (j < C.length - 1 && (r -= C[j][0]) > 0) j++; const m = C.splice(j, 1)[0][1](); if (m && !s.agenda.some(q => this.same(q.act, m.act))) s.agenda.push(m); }
  }

  // ---- voting -------------------------------------------------------------------------
  /** Everyone's vote in the order in which they raise their hands. */
  votes(m: Motion, mine: 1 | 0 | -1): Vote[] { const b = this.s!.boss, L: Vote[] = this.s!.seats.map(q => { if (q.id === ME) return { id: ME, v: mine }; const v = this.stance(q, m) + (this.rnd() - .5) * .2; return { id: q.id, v: v > .04 ? 1 : v < -.04 ? -1 : 0 }; }); return [...L, { id: 0, v: b ? this.boss(m) : mine }]; }
  /** The vote of a mayor who is not the player. */
  private boss(m: Motion): 1 | 0 | -1 { const b = this.s!.boss; return b ? m.by ? this.wish(m, b.party) : 1 : 0; }
  /** Closes one matter: counts the votes, carries it out and lets the lists remember who was on whose side. */
  settle(m: Motion, V: Vote[]): Result {
    const s = this.s!, g = this.g, yes = V.filter(q => q.v > 0).length, no = V.filter(q => q.v < 0).length, mayor = V.find(q => !q.id)?.v ?? 0, mine = s.boss ? V.find(q => q.id === ME)?.v ?? 0 : mayor, own = s.boss ? m.by === ME : !m.by; let ok = yes > no || (yes === no && mayor > 0); if (ok && !this.apply(m.act)) ok = false; const r: Result = { title: m.title, at: g.clock, yes, no, ok, mayor: own, act: m.act };
    s.agenda = s.agenda.filter(q => q !== m); s.log.unshift(r); s.log.length = Math.min(30, s.log.length); if (!own) { const o = m.by > 0 ? this.seat(m.by) : undefined; if (o) { s.bond[o.party] = clamp(s.bond[o.party] + mine * .1, -1, 1); o.bond = clamp(o.bond + mine * .15, -1, 1); } } else if (ok) s.inf = clamp(s.inf + 4, 0, 100); for (const q of V) if (q.id && own && q.v < 0) { const o = this.seat(q.id); if (o) o.bond = clamp(o.bond + .02, -1, 1); }
    if (s.boss) this.me?.settled(m, r, mine as 1 | 0 | -1); this.news.push({ t: 'result', r }); return r;
  }
  /** Stops a decision that has just been taken. */
  veto(r: Result): string | null { const s = this.s!; if (s.boss) return 'Ehhez polgármesternek kell lenned'; if (!r.ok) return 'Ezt nem fogadták el'; if (s.inf < COST.veto) return 'Nincs elég befolyásod'; if (r.act.t !== 'policy' && r.act.t !== 'tax') return 'Ez már megtörtént'; s.inf -= COST.veto; const a = r.act; if (a.t === 'policy') this.apply({ ...a, on: !a.on }); else { const old = /: (\d+)% helyett/.exec(r.title); if (old) for (const q of a.k === 'all' ? TAXES : [a.k]) this.g.tax[q] = +old[1]; } r.ok = false; for (const p of PARTY_IDS) if (p !== 'kek') s.bond[p] = clamp(s.bond[p] - .12, -1, 1); return null; }
  private apply(a: Act): boolean {
    const g = this.g, s = this.s!; if (a.t === 'policy') { const d = a.d ? g.districts.find(q => q.id === a.d) : undefined; if (a.d && !d) return false; if ((d ? d.policies : g.policies).includes(a.id) !== a.on) return !g.toggle(a.id, d); return true; }
    if (a.t === 'tax') { for (const q of a.k === 'all' ? TAXES : [a.k]) { g.tax[q] = a.v; s.seen[`ado${q}`] = g.clock; } return true; } if (a.t === 'build') { this.me?.build(a.id, s.boss?.name ?? ''); return true; } if (!g.pay('egyeb', a.sum)) return false;
    if (a.t === 'gift') { g.gift[a.id] = (g.gift[a.id] ?? 0) + 1; return true; } if (a.mood) g.mood = Math.min(1.2, g.mood + a.mood); if (a.tour) g.tourists *= a.tour; for (const [k, v] of Object.entries(a.groups ?? {})) s.push[k as Group] += v; return true;
  }
  /** The whole session without the mayor: the deputy votes as the list does. */
  run(): Result[] { const s = this.s!, R: Result[] = []; for (const m of [...s.agenda]) R.push(this.settle(m, this.votes(m, m.by === (s.boss ? ME : 0) ? 1 : this.wish(m)))); s.live = false; if (R.length) this.g.say('info', `Testületi ülés: ${R.filter(r => r.ok).length} elfogadva, ${R.filter(r => !r.ok).length} elutasítva.`, { who: 'Vörös Ilona' }); return R; }
  /** What the mayor's own list would like. */
  wish(m: Motion, party: Party = 'kek'): 1 | 0 | -1 { const P = PARTIES[party].lean; let v = 0; for (const k of AXES) v += (m.lean[k] ?? 0) * (P[k] ?? 0); return v > .15 ? 1 : v < -.05 ? -1 : 0; }
  /** Calls the council together at once. */
  extra(): string | null { const s = this.s!; if (s.boss) return 'Ezt csak a polgármester kérheti'; if (s.live) return null; if (!s.agenda.length) return 'Nincs mit megtárgyalni'; if (s.inf < COST.extra) return 'Nincs elég befolyásod'; s.inf -= COST.extra; s.live = true; return null; }

  // ---- voters ---------------------------------------------------------------------------
  /** Share of each group in the electorate. */
  weight(): Record<Group, number> { const g = this.g, a = g.age, biz = clamp(.06 + g.jobs / Math.max(1, g.pop) * .12, .06, .16), f = a[1] * .9, n = a[3] * 1.35, c = .3, m = Math.max(.1, 1 - f - n - c - biz), t = f + n + c + m + biz; return { fiatal: f / t, csalad: c / t, munkas: m / t, vallal: biz / t, nyugdij: n / t }; }
  /** How many of a group would vote for the mayor, 0 to 1. */
  trust(): Record<Group, number> {
    const g = this.g, s = this.s!, h = last(g), base = 51 + (g.hap - 55) * .62, pol = h?.pol ?? 0, cr = h?.crime ?? 0, jam = jams(g), lim = (v: number, a: number) => clamp(v, -a, a), park = served(g, 6), sch = served(g, 3), doc = served(g, 2), tr = g.share?.tomeg ?? 0;
    const o: Record<Group, number> = { fiatal: lim(tr * 40, 8) + lim((g.edu - .8) * 8, 5) - lim(pol * .7, 9) - lim(g.unemp * 50, 9), csalad: lim((sch - .55) * 14, 7) + lim((park - .5) * 10, 5) - lim((g.tax.R - 9) * 2.2, 12), munkas: 5 - lim(g.unemp * 90, 16) - lim((g.commute - 18) * .5, 6) + lim((doc - .5) * 6, 3), vallal: -lim((Math.max(g.tax.C, g.tax.I, g.tax.O) - 9) * 2.4, 12) - lim(jam * 25, 7) + (g.util.power[0] < g.util.power[1] ? -8 : 2) + (g.policies.includes('kisvall') ? 3 : 0), nyugdij: lim((doc - .55) * 16, 8) - lim(cr * .35, 9) + (g.policies.includes('csend') ? 3 : 0) + 1 };
    const x = this.expect(); return Object.fromEntries(GROUP_IDS.map(k => [k, clamp((base + o[k] + s.push[k] + x) / 100, .08, .88)])) as Record<Group, number>;
  }
  /** What a mayor who has made their way up is measured by: the votes they came in with, and a town that gets on. */
  private expect(): number { const s = this.s!, q = s.term; if (!q || !this.me || s.boss) return 0; const d = (this.g.clock - q.at) / 24, t = clamp(d / TERM, 0, 1), lag = clamp(1 - (this.g.pop / q.pop - 1) / (GROWTH * Math.max(.1, t)), 0, 1); return q.off * clamp(1 - d / 9, 0, 1) - lag * t * 24; }
  private oath(share?: number) { const s = this.s!, g = this.g; s.term = { at: g.clock, pop: Math.max(1, g.pop), off: 0 }; if (share !== undefined) s.term.off = clamp((share - this.race()[0]) * 100, -45, 10); }
  /** Shares of the mayor and the challenger if people voted now. */
  race(): [number, number] {
    const w = this.weight(), t = this.trust(); let m = 0; for (const k of GROUP_IDS) m += w[k] * t[k]; if (!this.s!.boss) return [m, (1 - m) * .92];
    // each group is won or lost by itself, so a programme that suits somebody well beats one that offends nobody
    let a = 0; if (this.me?.runs) for (const k of GROUP_IDS) { const p = (this.me.appeal(k) * (this.seated ? 1 : .75)) ** EDGE, q = Math.max(.05, t[k] - this.worn()) ** EDGE; a += w[k] * p / (p + q); } return [a * .95, (1 - a) * .95];
  }
  /** People tire of a mayor who has been in office for long. */
  private worn() { const b = this.s!.boss; return b ? clamp((this.g.clock - b.since) / 24 / WEEK * .025, 0, .12) : 0; }
  /** Share of the lists. The mayor's list lives off trust; the others off what goes wrong in their field. */
  share(): Record<Party, number> {
    const g = this.g, h = last(g), [m] = this.race(), f: Record<Party, number> = { kek: 0, zold: 1 + clamp((h?.pol ?? 0) / 12, 0, 1.6) + jams(g) * 2, vall: 1 + clamp((Math.max(g.tax.C, g.tax.I) - 8) * .16, 0, 1.4) + g.unemp * 4, kozos: 1 + clamp((g.tax.R - 8) * .14, 0, 1.2) + (1 - served(g, 2)) * .9, rend: .8 + clamp((h?.crime ?? 0) / 25, 0, 1.5) }, b = this.s!.boss; if (b) f[b.party] *= 1.35; const all = f.zold + f.vall + f.kozos + f.rend, kek = b ? m * .85 : clamp(.08 + m * .62, .1, .6); for (const p of PARTY_IDS) f[p] = p === 'kek' ? kek : f[p] / all * (1 - kek); return f;
  }
  /** Seats after d'Hondt. */
  divide(share: Record<Party, number>, n: number): Record<Party, number> { const o = Object.fromEntries(PARTY_IDS.map(p => [p, 0])) as Record<Party, number>; for (let i = 0; i < n; i++) { let b: Party = 'kek', v = -1; for (const p of PARTY_IDS) { if (share[p] < .05) continue; const q = share[p] / (o[p] + 1); if (q > v) { v = q; b = p; } } o[b]++; } return o; }
  private challenger(): { name: string; party: Party } { const f = this.share(); const b = this.s!.boss; if (b && this.me?.runs) return { name: b.name, party: b.party }; const p = PARTY_IDS.filter(q => q !== 'kek' && q !== b?.party).reduce((a, q) => f[q] > f[a] ? q : a, b?.party === 'vall' ? 'kozos' : 'vall' as Party); const L = this.s!.seats.filter(q => q.party === p); return { name: L.length ? this.one(L).name : this.name(), party: p }; }

  // ---- campaign ----------------------------------------------------------------------------
  /** Price of a campaign move in money. */
  price(id: string) { if (this.s!.boss) return { plakat: 60, forum: 25 }[id] ?? 0; return Math.round(MOVES[id].money * Math.max(1000, this.g.pop) * 1.5); }
  /** Hours until a move can be made again; 0 when it can be made now. */
  wait(id: string) { const s = this.s!, t = s.did[id]; return t === undefined ? 0 : Math.max(0, t + MOVES[id].gap - this.g.clock); }
  /** Groups from the most distrustful up. */
  private weak(): Group[] { const t = this.s!.boss && this.me ? Object.fromEntries(GROUP_IDS.map(k => [k, this.me!.appeal(k)])) as Record<Group, number> : this.trust(); return [...GROUP_IDS].sort((a, b) => t[a] - t[b]); }
  move(id: string): { why?: string; text?: string } {
    const s = this.s!, g = this.g, M = MOVES[id]; if (!this.campaign) return { why: 'Most nincs kampány' }; if (s.boss && !this.me?.runs) return { why: 'Előbb alapíts pártot' }; if (this.wait(id) > 0) return { why: 'Ezt nemrég már megtetted' }; if (s.inf < M.inf) return { why: 'Nincs elég befolyásod' }; const p = this.price(id); if (p && !(s.boss ? this.me!.pay(p) : g.pay('egyeb', p))) return { why: 'Nincs elég pénz' }; if (s.boss) this.me!.reach(id === 'plakat' ? 5 : id === 'interju' ? 3 : 1.5, id === 'kopogtat' ? 2 : .5); s.inf -= M.inf; s.did[id] = g.clock; const W = this.weak(), n = (k: Group) => GROUPS[k].name.toLowerCase();
    if (id === 'plakat') { for (const k of GROUP_IDS) s.push[k] += 1.6; return { text: 'Kikerültek a plakátok. Az egyikre valaki bajuszt rajzolt, de jól áll.' }; }
    if (id === 'kopogtat') { s.push[W[0]] += 5; return { text: `Hetven ajtó, negyven kávé. A ${n(W[0])} közt többen bíznak benned.` }; }
    if (id === 'forum') { const good = s.boss ? this.me!.skill + this.rnd() * 3 > 2 : g.hap > 48; s.push[W[0]] += good ? 3.5 : 1; s.push[W[1]] += good ? 3 : .5; return { text: good ? `Kemény kérdések voltak, egyenes válaszok. A ${n(W[0])} és a ${n(W[1])} értékelték.` : 'Sokan panaszkodtak, joggal. Legalább meghallgattad őket.' }; }
    if (id === 'interju') { const v = s.boss ? clamp((62 - g.hap) * .12 + this.me!.skill * .35, -1, 4.5) : clamp((g.hap - 50) * .22, -3, 4.5); for (const k of GROUP_IDS) s.push[k] += v; return { text: s.boss ? v > .8 ? 'Szalai Nóra keményen kérdezett, de volt válaszod.' : 'Szalai Nóra keményen kérdezett. Látszott, hogy ez új neked.' : v > 0 ? 'Szalai Nóra keményen kérdezett, de a város magáért beszélt.' : 'Szalai Nóra felsorolta, mi nem működik. Hosszú lista volt.' }; } return {};
  }
  /** Questions of the debate, picked once per campaign. */
  questions() { const s = this.s!, a = s.n % DEBATE.length; return [0, 2, 3].map(i => DEBATE[(a + i) % DEBATE.length]); }
  answer(fx: Partial<Record<Group, number>>) { const s = this.s!; s.did.vita = this.g.clock; for (const [k, v] of Object.entries(fx)) s.push[k as Group] += v; }
  vow(id: string): string | null { const s = this.s!; if (!this.campaign) return 'Most nincs kampány'; if (s.boss && !this.me?.runs) return 'Előbb alapíts pártot'; if (s.vows.some(v => v.id === id && v.at > s.vote - (CAMPAIGN + 1) * 24)) return 'Ezt már megígérted'; if (s.vows.filter(v => v.at > s.vote - (CAMPAIGN + 1) * 24).length >= 2) return 'Kettőnél több ígéretet senki sem hisz el'; const v = VOWS[id]; s.vows.push({ id, at: this.g.clock, base: v.now(this.g) }); s.push[v.group] += v.worth; for (const k of GROUP_IDS) if (k !== v.group) s.push[k] += v.worth * .12; return null; }
  /** Election earlier than planned. */
  early(): string | null { const s = this.s!; if (s.boss) return 'Ezt csak a polgármester kérheti'; if (this.campaign) return 'Már tart a kampány'; if (this.g.extra.story && !s.vote) return 'A választás ideje még nem jött el'; if (s.inf < COST.early) return 'Nincs elég befolyásod'; s.inf -= COST.early; s.vote = this.at(CAMPAIGN, POLLS); s.talkOn = false; return null; }
  /** Election day while somebody else is the mayor: the seat of the mayor and the places on the benches. */
  private contest() {
    const g = this.g, s = this.s!, b = s.boss!, run = !!this.me?.runs, noise = (this.rnd() - .5) * .03; let [a, r] = this.race(); if (!run) { r = clamp(.5 + (g.hap - 52) * .011, .3, .72); a = .97 - r; } a = clamp(a + noise, .01, .96); r = clamp(r - noise, .01, .96); const won = a >= r, share = this.share(), seats = this.divide(share, seatsFor(g.pop)), by = run ? undefined : { ...s.rival };
    if (run && won && !seats.kek) seats.kek = 1; const B: Ballot = { at: g.clock, mayor: run ? a : 0, rival: b.name, party: b.party, won: run && won, turnout: clamp(.5 + Math.abs(.5 - Math.abs(a - r)) * .3 + this.rnd() * .06, .4, .85), share, seats, kept: 0, broken: 0, boss: { name: b.name, party: b.party, share: r }, by: by && { name: by.name, party: by.party } };
    if (run && won) { this.fill(seats); s.seats = s.seats.filter(q => q.id !== ME); s.boss = undefined; s.out = false; s.inf = clamp(s.inf + 25, 0, 100); s.bond.kek = .5; this.oath(a); } else { if (won) s.boss = { name: by!.name, party: by!.party, since: g.clock }; this.fill(seats); s.vows = []; }
    s.last = B; s.talkOn = false; s.did = {}; for (const k of GROUP_IDS) s.push[k] *= .35; s.vote = this.at(s.boss ? WEEK : TERM, POLLS); s.agenda = s.agenda.filter(q => q.by === PEOPLE || (q.by > 0 && this.seat(q.by)) || (q.by === ME && this.seated)); s.rival = this.challenger(); this.news.push({ t: 'ballot', b: B });
    g.say(run && won ? 'jo' : 'hir', run && won ? `${this.me!.name} a város új polgármestere, ${Math.round(a * 100)} százalékkal.` : won ? `Váltás a városházán: ${by!.name} (${PARTIES[by!.party].name}) az új polgármester.` : `${b.name} marad a polgármester${run ? `, te ${Math.round(a * 100)} százalékot kaptál` : ''}.`, { who: 'Révi Hírlap' });
  }
  private elect() {
    if (this.s!.boss) { this.contest(); return; } const g = this.g, s = this.s!; let kept = 0, broken = 0; const from = s.vote - (CAMPAIGN + 1) * 24, old = s.vows.filter(v => v.at <= from); for (const v of old) { const V = VOWS[v.id], ok = V.ok(g, v.base); if (ok) kept++; else broken++; s.push[V.group] += ok ? 4 : -9; for (const k of GROUP_IDS) s.push[k] += ok ? .8 : -1.6; } s.vows = s.vows.filter(v => v.at > from);
    const [m, r] = this.race(), noise = (this.rnd() - .5) * .03, a = clamp(m + noise, .05, .95), b = clamp(r - noise, .04, .94), won = a >= b, share = this.share(), seats = this.divide(share, seatsFor(g.pop)); this.fill(seats); const B: Ballot = { at: g.clock, mayor: a, rival: s.rival.name, party: s.rival.party, won, turnout: clamp(.52 + Math.abs(.5 - Math.abs(a - b)) * .3 + this.rnd() * .06, .4, .85), share, seats, kept, broken };
    s.last = B; s.out = !won && !this.me; if (!won && this.me) { s.boss = { name: s.rival.name, party: s.rival.party, since: g.clock }; s.vows = []; this.fill(seats); } if (won) { if (this.me) this.oath(); s.inf = clamp(s.inf + 25, 0, 100); if (s.story === 0) s.story = 1; } s.talkOn = false; s.did = {}; for (const k of GROUP_IDS) s.push[k] *= .35; const again = g.extra.story && s.story === 0; s.vote = this.at(again ? CAMPAIGN + 1 : s.boss ? this.sunday() : TERM, POLLS); s.agenda = s.agenda.filter(q => !q.by || this.seat(q.by)); s.rival = this.challenger();
    this.news.push({ t: 'ballot', b: B }); g.say(won ? 'jo' : 'baj', won ? `Megnyerted a választást ${Math.round(a * 100)} százalékkal.` : `${B.rival} nyerte a választást. ${again ? 'Az eredmény szoros, megismétlik.' : 'A következőig ellenzékből dolgozol.'}`, { who: 'Révi Hírlap' });
  }
}
