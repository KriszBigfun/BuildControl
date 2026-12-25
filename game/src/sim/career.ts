// The player's own life: somebody with a job and a few free hours a day, who gets known, founds a party, sits in opposition and may become mayor.
// Everything lives in game.extra.me, .career and .party and is saved with the city.
import { DEF } from '../data/buildings';
import { POLICY } from '../data/rules';
import type { Look, Sex } from '../render/looks';
import { CALM, dayOf, hourOf, stamp } from './clock';
import { AXES, AXIS, Council, GROWTH, jams, GROUP_IDS, ME, PARTIES, PEOPLE, type Act as Law, type Axis, type Group, type Lean, type Motion } from './council';
import type { Act, Citizen, Item } from './folk';
import { town } from './demo';
import { Game, type Bld } from './game';
import type { MapId } from './map';
import { Office } from './office';

export type Trait = 'szorgalmas' | 'beszedes' | 'megbizhato' | 'eles' | 'faradhatatlan';
export const TRAITS: Record<Trait, { name: string; text: string; icon: string }> = {
  szorgalmas: { name: 'Szorgalmas', text: 'A túlóra másfélszer annyit hoz', icon: 'hammer' }, beszedes: { name: 'Beszédes', text: 'Harmadával gyorsabban ismernek meg', icon: 'message-circle' }, megbizhato: { name: 'Megbízható', text: 'Harmadával gyorsabban nő a bizalom', icon: 'handshake' },
  eles: { name: 'Éles eszű', text: 'Kétszer olyan gyorsan tanul', icon: 'lightbulb' }, faradhatatlan: { name: 'Fáradhatatlan', text: 'Hétköznap eggyel több szabad program', icon: 'zap' },
};
export type Prof = 'bolt' | 'uzem' | 'iroda' | 'tanar' | 'apolo' | 'szerelo';
/** Trades to choose from: which buildings they are found in, and what they pay a day in thousands. */
export const PROFS: Record<Prof, { name: string; at: (id: string, cat: string) => boolean; pay: number; plus: string }> = {
  bolt: { name: 'Bolti eladó', at: (_, c) => c === 'keresk', pay: 22, plus: 'sokan ismerik: +4 ismertség' }, uzem: { name: 'Üzemi munkás', at: (_, c) => c === 'ipar', pay: 28, plus: 'jobb fizetés' }, iroda: { name: 'Irodista', at: (_, c) => c === 'iroda' || c === 'igazgatas', pay: 30, plus: 'a legjobb fizetés' },
  tanar: { name: 'Pedagógus', at: (_, c) => c === 'oktatas', pay: 20, plus: 'megbíznak benne: +6 bizalom' }, apolo: { name: 'Ápoló', at: (_, c) => c === 'egeszseg', pay: 21, plus: 'megbíznak benne: +6 bizalom' }, szerelo: { name: 'Karbantartó', at: (_, c) => c === 'kozmu' || c === 'kozlek', pay: 25, plus: '+1 szakértelem' },
};
export interface Me { id: number; name: string; sex: Sex; age: number; look: Look; trait: Trait; prof: Prof }
export interface MyParty { name: string; short: string; color: string; sym: string; idea: string; lean: Record<Axis, number> }
/** How one spends the working day. */
export type Shift = 'hajt' | 'beszel' | 'figyel';
export const SHIFTS: Record<Shift, { name: string; text: string; icon: string }> = {
  beszel: { name: 'Beszélgetek', text: 'Naponta kicsit többen ismernek', icon: 'message-circle' }, hajt: { name: 'Hajtok', text: 'Harmadával több fizetés', icon: 'coins' }, figyel: { name: 'Tanulok', text: 'Naponta +0,3 szakértelem', icon: 'book-open' },
};
export type Stage = 'dolgozo' | 'part' | 'ellenzek' | 'polgar';
export interface Todo { day: number; i: number; id: string; arg?: number; topic?: string }
export interface Ask { id: string; who: number }
export interface State {
  stage: Stage; /** How many have heard of you and how many trust you, 0 to 100. */ known: number; trust: number; /** Own money in thousands. */ purse: number; lore: number; speech: number; members: number[]; todo: Todo[]; did: Record<string, number>; sign?: { topic: string; n: number; need: number }; won: number; log: [number, string][];
  ask?: Ask; asked: string[]; paid: number; h: number; since: number; seed: number; hall?: boolean; /** How the working day is spent. */ shift?: Shift; /** People in town this morning. */ pop?: number; /** Highest stage so far. */ top?: Stage; /** Programmes done at once instead of being put into the diary: day and number. */ used?: [number, number];
}
export type News = { t: 'did'; text: string; good: boolean } | { t: 'ask' } | { t: 'free' } | { t: 'stage'; stage: Stage; back?: boolean };

const clamp = (v: number, a = 0, b = 100) => v < a ? a : v > b ? b : v;
/** What the groups of voters expect from a programme. */
const TASTE: Record<Group, Lean> = { fiatal: { kozl: 1, zold: 1, szoc: .3, gazd: .1, rend: -.7 }, csalad: { szoc: 1, zold: .4, rend: .4, sporol: .3 }, munkas: { szoc: .7, gazd: .7, kozl: .5, zold: -.2 }, vallal: { gazd: 1.2, sporol: .9, zold: -.4, szoc: -.5 }, nyugdij: { rend: 1, szoc: .9, sporol: .2, kozl: -.2 } };
/** How well a programme suits a group, -1 to 1. */
export const fit = (lean: Lean, k: Group): number => { let v = 0; for (const a of AXES) v += (lean[a] ?? 0) * (TASTE[k][a] ?? 0); return clamp(v / 3.2, -1, 1); };
/** Points of a programme: each subject can be against, indifferent, important or the most important. */
export const FOCUS = ['ellenzi', 'nem fontos', 'fontos', 'szívügye'], LEVEL = [-1, 0, 1, 2], MOST = 7;
export const weigh = (lean: Lean) => AXES.reduce((s, a) => s + Math.abs(lean[a] ?? 0), 0);
export const SYMBOLS = ['flag', 'leaf', 'heart', 'sun', 'house', 'star', 'handshake', 'trees', 'scale', 'lightbulb', 'mountain', 'sparkles'], HUES = ['#3987e5', '#0f9fb5', '#e8632c', '#d8a100', '#7a5cf0', '#c2387f', '#5b8c2a', '#2b3f73', '#b3261e', '#64748b'];
export const PLAIN: MyParty = { name: 'Kék Híd', short: 'KH', color: '#3987e5', sym: 'flag', idea: 'A te listád: épüljön a város, de senkit ne hagyjunk hátra.', lean: { zold: .3, gazd: .4, szoc: .5, rend: 0, kozl: .8, sporol: 0 } };
/** The player's list carries the player's own colours in every game. */
export function dress(g: Game) { const p = (g.extra.party as MyParty | undefined) ?? PLAIN; Object.assign(PARTIES.kek, { name: p.name, short: p.short, color: p.color, idea: p.idea, lean: p.lean, head: 'a te listád' }); }

/** Troubles of the town one can talk about, collect signatures for or bring before the council. */
export interface Topic { id: string; name: string; text: string; axis: Axis; /** How much it hurts, 0 to 1. */ bad: number; law?: Law }
const last = (g: Game) => g.hist[g.hist.length - 1];
export const served = (g: Game, i: number) => { let s = 0, n = 0; for (const b of g.all()) if (b.pop) { s += Math.min(1, b.cov[i] ?? 0) * b.pop; n += b.pop; } return n ? s / n : 1; };
export function topics(g: Game): Topic[] {
  const h = last(g), on = (id: string) => g.policies.includes(id), L: Topic[] = [], add = (id: string, name: string, text: string, axis: Axis, bad: number, law?: Law) => { if (bad > .08) L.push({ id, name, text, axis, bad: Math.min(1, bad), law }); }, build = (id: string): Law | undefined => g.open(DEF[id].unlock) ? { t: 'build', id } : undefined, pol = (id: string): Law | undefined => on(id) || !g.open(POLICY[id].unlock) ? undefined : { t: 'policy', id, on: true };
  add('orvos', 'Kevés az orvos', 'Sokan messze laknak a rendelőtől.', 'szoc', (.8 - served(g, 2)) * 1.4, build(g.pop > 6000 ? 'korhaz' : 'rendelo')); add('iskola', 'Kevés az iskola', 'Nem minden gyereknek jut hely a közelben.', 'szoc', (.8 - served(g, 3)) * 1.4, build(g.pop > 400 ? 'altalanos' : 'ovoda')); add('park', 'Nincs elég park', 'Beton van, árnyék nincs.', 'zold', (.75 - served(g, 6)) * 1.2, build(g.pop > 1500 ? 'varosipark' : 'kispark'));
  add('levego', 'Rossz a levegő', 'Az üzemek felől száll a füst.', 'zold', ((h?.pol ?? 0) - 5) / 24, pol('filterek') ?? pol('fasitas')); add('dugo', 'Áll a forgalom', 'Reggelente nem lehet haladni.', 'kozl', (jams(g) - .25) * 1.5, pol('dugodij') ?? pol('berlet')); add('munka', 'Kevés a munka', 'Egyre többen keresnek állást.', 'gazd', (g.unemp - .04) * 5, pol('kisvall') ?? pol('iparpart'));
  add('bunozes', 'Rossz a közbiztonság', 'Sokan félnek este hazamenni.', 'rend', ((h?.crime ?? 0) - 6) / 24, pol('szomszedok') ?? build('rendorors')); add('ado', 'Magas az adó', `A lakossági adó ${g.tax.R}%.`, 'gazd', (g.tax.R - 8) * .2, g.tax.R > 2 ? { t: 'tax', k: 'R', v: g.tax.R - 1 } : undefined); add('zaj', 'Zajos az éjszaka', 'Este sem lehet nyitva az ablak.', 'rend', on('csend') ? 0 : g.pop > 1500 ? .3 : .12, pol('csend'));
  add('busz', 'Ritkán jön a busz', 'Aki nem autózik, az gyalogol.', 'kozl', g.pop > 900 ? (.16 - (g.share?.tomeg ?? 0)) * 4 : 0, pol('berlet') ?? pol('ingyenbkv')); add('bolcsode', 'Nincs bölcsőde', 'A szülők nem tudnak visszamenni dolgozni.', 'szoc', on('bolcsode') ? 0 : .3, pol('bolcsode')); const w = (g.extra.office as { waste?: number } | undefined)?.waste ?? -999; add('pazarlas', 'Pazarol a városháza', 'Olyasmire költenek, amit senki sem kért.', 'sporol', g.clock - w < 48 && g.pop > 2000 ? .7 : .1);
  return L.sort((a, b) => b.bad - a.bad);
}

/** What one can do in a free evening. */
export interface Deed { name: string; text: string; icon: string; /** Own money it takes. */ cost?: number; act: Act; say: string; /** Days before it can be done again. */ gap?: number; from?: Stage; topic?: boolean }
export const DEEDS: Record<string, Deed> = {
  szomszed: { name: 'Beszélgetés az utcában', text: 'Többen megismernek, és kiderül, mi bántja őket', icon: 'message-circle', act: 'kave', say: 'Az utcabeliekkel beszélget' }, onkentes: { name: 'Önkéntes munka', text: 'Sokat ér a bizalomnak', icon: 'hand', act: 'program', say: 'Önkénteskedik' }, tulora: { name: 'Túlóra', text: 'Pénz a kampányra', icon: 'coins', act: 'munka', say: 'Túlórázik' },
  tanul: { name: 'Esti tanfolyam', text: '+1 szakértelem: jobban fogadják a javaslataidat', icon: 'book-open', cost: 8, act: 'iskola', say: 'Tanul' }, szonok: { name: 'Vitakör', text: '+1 szónoklat: fórumon és vitában számít', icon: 'mic', cost: 6, act: 'program', say: 'A vitakörben van' },
  lap: { name: 'Olvasói levél', text: 'Egy ügyről írsz a Révi Hírlapnak', icon: 'newspaper', act: 'otthon', say: 'Olvasói levelet ír', gap: 2, topic: true }, alairas: { name: 'Aláírásgyűjtés', text: 'Ha elegen aláírják, a testület elé kerül', icon: 'pencil', act: 'vasarlas', say: 'Aláírásokat gyűjt', topic: true }, forum: { name: 'Utcafórum', text: 'Nagy közönség, nehéz kérdések', icon: 'megaphone', cost: 18, act: 'seta', say: 'Fórumot tart', gap: 2 },
  tag: { name: 'Tagtoborzás', text: 'Megkeresel valakit, aki hasonlóan gondolkodik', icon: 'user-plus', act: 'vendeg', say: 'Tagokat toboroz' }, pihen: { name: 'Pihenés', text: 'Néha az is kell: a következő program többet ér', icon: 'moon', act: 'otthon', say: 'Pihen' },
};
export const FOUND = { known: 12, trust: 24, members: 3, money: 120 };
/** Hours at which free programmes start. */
export const slots = (day: number, t: Trait) => day % 7 > 4 ? [9.5, 12.5, 15.5, 18.5] : t === 'faradhatatlan' ? [16.8, 18.6, 20.4] : [17, 19.3];
export const LAST = 1.7;
const STAGES: Record<Stage, string> = { dolgozo: 'városlakó', part: 'pártalapító', ellenzek: 'képviselő', polgar: 'polgármester' };
export const stageName = (s: Stage) => STAGES[s];

/** Questions of everyday life. Every answer costs something. */
export interface Option { t: string; hint: string; known?: number; trust?: number; purse?: number; lore?: number; push?: Partial<Record<Group, number>>; reply: string }
export const ASKS: Record<string, { text: string; /** Who asks, when it is not just anybody. */ who?: [name: string, role: string]; /** Youngest and oldest age of somebody who may ask this. */ age?: [number, number]; when?: (g: Game, s: State) => boolean; o: Option[] }> = {
  cso: { text: 'Eltört nálunk egy cső, és a szerelő csak holnapra ígérte magát. Át tudnál jönni segíteni?', o: [{ t: 'Persze, hozom a szerszámokat.', hint: 'bizalom', trust: 4, known: 1, reply: 'Este tízre megjavítottátok. Az egész lépcsőház tudja, ki segített.' }, { t: 'Kifizetem a sürgősségi szerelőt.', hint: '15 E Ft, bizalom', trust: 3, purse: -15, reply: 'A szerelő fél óra múlva ott volt. Hálásak érte.' }, { t: 'Ma nem érek rá.', hint: 'nem kerül semmibe', trust: -1, reply: 'Megértette, de látszott rajta, hogy másra számított.' }] },
  fust: { text: 'Megint büdös van az üzem felől. Te mit csinálnál, ha rajtad múlna?', when: g => (last(g)?.pol ?? 0) > 3, o: [{ t: 'Szűrőt tetetnék rájuk, kötelezően.', hint: 'fiatalok +, vállalkozók −', known: 2, push: { fiatal: 3, csalad: 2, vallal: -3 }, reply: 'Bólogattak. Az üzemvezető is hallotta, ő kevésbé.' }, { t: 'Előbb megkérdezném, mibe kerül.', hint: 'vállalkozók +', known: 1, push: { vallal: 3, munkas: 1, fiatal: -1 }, reply: 'Józan válasz, mondta valaki. Más szerint kitérő.' }] },
  adomany: { text: 'Gyűjtünk az óvoda új mászókájára. Beszállsz?', o: [{ t: '30 ezer forinttal.', hint: '30 E Ft, bizalom', purse: -30, trust: 5, known: 2, push: { csalad: 2 }, reply: 'A neved felkerült a kis táblára. Nem ezért adtad, de jólesett.' }, { t: 'Pénzem nincs, de megépítem veletek.', hint: 'bizalom', trust: 3, known: 1, reply: 'Két délután, tizenhat csavar, egy mászóka.' }, { t: 'Ezt a városnak kellene állnia.', hint: 'ismertség, megosztó', known: 3, trust: -1, reply: 'Vita lett belőle. Volt, aki egyetértett.' }] },
  zene: { text: 'A fiam együttese a téren próbálna, de a szomszédok panaszkodnak. Kinek adsz igazat?', age: [38, 58], o: [{ t: 'Nyolcig szóljon a zene.', hint: 'mindenki kap valamit', trust: 2, push: { fiatal: 1, nyugdij: 1 }, reply: 'Nyolckor elhallgattak. Két néni tapsolt is.' }, { t: 'A tér mindenkié, játsszanak.', hint: 'fiatalok +, nyugdíjasok −', known: 2, push: { fiatal: 4, nyugdij: -3 }, reply: 'A fiatalok ezt megjegyezték. A földszint is.' }, { t: 'Keressenek próbatermet.', hint: 'nyugdíjasok +, fiatalok −', known: 1, push: { nyugdij: 4, fiatal: -3 }, reply: 'Csend lett. A fiú azóta nem köszön.' }] },
  interju: { text: 'Szalai Nóra vagyok a Révi Hírlaptól. Sokan emlegetik a nevét. Miért csinálja?', who: ['Szalai Nóra', 'a Révi Hírlap újságírója'], when: (_, s) => s.known > 18, o: [{ t: 'Mert itt lakom, és nem mindegy, milyen.', hint: 'bizalom', trust: 4, known: 3, reply: 'A cikk címe: „Itt lakik, nem mindegy neki.”' }, { t: 'Mert ennél jobban is lehetne csinálni.', hint: 'ismertség, megosztó', known: 6, trust: -1, reply: 'A polgármester másnap válaszolt a lapban. Most már ő is ismer.' }] },
  penz: { text: 'Egy vállalkozó vagyok, tetszik, amit csinál. Támogatnám 200 ezerrel. Persze egyszer majd számítok önre.', who: ['', 'vállalkozó'], age: [35, 64], when: (_, s) => s.stage !== 'dolgozo', o: [{ t: 'Köszönöm, nem. Ezt nem így csináljuk.', hint: 'bizalom', trust: 5, reply: 'Elterjedt, hogy nemet mondtál. Ritka hír erre.' }, { t: 'Elfogadom, nyilvánosan, bizonylattal.', hint: '+120 E Ft, vállalkozók +', purse: 120, trust: -1, push: { vallal: 3 }, reply: 'A lista kikerült az újságba. Nem mindenkinek tetszett.' }, { t: 'Elfogadom, és hallgatunk róla.', hint: '+200 E Ft, nagy kockázat', purse: 200, trust: -9, reply: 'Három napig maradt titok.' }] },
  bicikli: { text: 'Ellopták a biciklimet a bolt elől. A rendőrök szerint nem az első. Mit lehet itt tenni?', when: g => (last(g)?.crime ?? 0) > 5, o: [{ t: 'Szomszédok egymásért kör, kezdjük a mi utcánkban.', hint: 'bizalom, nyugdíjasok +', trust: 3, known: 1, push: { nyugdij: 2 }, reply: 'Tizenketten jelentkeztek. A bicikli nem lett meg, de több nem tűnt el.' }, { t: 'Több rendőr kell. Ezt a testületnek is elmondom.', hint: 'ismertség', known: 3, push: { nyugdij: 1, fiatal: -1 }, reply: 'Megírtad, elolvasták, iktatták.' }] },
  foci: { text: 'Hiányzik egy ember a vasárnapi meccsről. Beállsz?', o: [{ t: 'Beállok, bármelyik posztra.', hint: 'ismertség, bizalom', known: 2, trust: 2, push: { munkas: 2 }, reply: 'Kikaptatok négy egyre. Az egy a tiéd volt.' }, { t: 'Inkább szurkolok és hozok szendvicset.', hint: '5 E Ft, bizalom', purse: -5, trust: 2, reply: 'A szendvics nyert.' }] },
  neni: { text: 'Az unokám külföldön él, én meg nem értem ezt a hivatali papírt. Megnéznéd?', age: [64, 99], o: [{ t: 'Üljünk le, végigmegyünk rajta.', hint: 'bizalom, nyugdíjasok +', trust: 3, push: { nyugdij: 3 }, lore: .4, reply: 'Másfél óra volt és három pogácsa. A papír is meglett.' }, { t: 'Elkísérem a hivatalba.', hint: 'ismertség, bizalom', trust: 2, known: 2, push: { nyugdij: 2 }, reply: 'Az ügyintéző meglepődött. Aztán elintézte.' }] },
  sztrajk: { text: 'Az üzemben túlóráztatnak, de nem fizetik. Mellénk állsz?', who: ['', 'üzemi munkás'], age: [20, 62], when: (g, s) => g.jobs > 300 && s.stage !== 'polgar', o: [{ t: 'Ott leszek a kapuban.', hint: 'munkások +, vállalkozók −', known: 4, trust: 1, push: { munkas: 6, vallal: -5 }, reply: 'Három nap után fizettek. Sokan megjegyezték, ki állt ott.' }, { t: 'Megpróbálok közvetíteni.', hint: 'mindkét oldal egy kicsit', known: 2, trust: 2, push: { munkas: 2, vallal: 2 }, reply: 'A kifizetés felét azonnal, a másikat pénteken. Senki sem örült, de aláírták.' }] },
  ellenfel: { text: 'A polgármester embere vagyok. Van egy szép állás a hivatalban. Persze akkor kevesebbet kellene beszélnie.', who: ['', 'a polgármester munkatársa'], age: [28, 62], when: (_, s) => s.stage === 'part' || s.stage === 'ellenzek', o: [{ t: 'Köszönöm, inkább beszélek.', hint: 'bizalom, ismertség', trust: 4, known: 3, reply: 'Este már a kocsmában is ezt mesélték.' }, { t: 'Gondolkodom rajta.', hint: '+60 E Ft, bizalom −', purse: 60, trust: -6, reply: 'Valaki látott titeket a kávézóban.' }] },
  macska: { text: 'Fent ragadt a macskám a villanyoszlopon. A tűzoltók szerint majd lejön magától. Te mit gondolsz?', o: [{ t: 'Hozok létrát.', hint: 'bizalom', trust: 3, known: 1, reply: 'Lejött. Az utolsó két métert egyedül, sértődötten.' }, { t: 'Kiteszünk alá egy tál halat.', hint: 'szakértelem', lore: .3, trust: 1, reply: 'Negyedóra alatt lent volt. Ezt azóta többen elmesélték.' }] },
  tabor: { text: 'Nincs, aki nyáron vigyázzon a gyerekekre. Szerinted kinek a dolga ez?', age: [26, 48], o: [{ t: 'A városé. Legyen nyári tábor.', hint: 'családok +', known: 2, push: { csalad: 4, vallal: -1 }, reply: 'Hét szülő írta fel a nevét egy papírra. Kezdetnek jó.' }, { t: 'Szervezzük meg mi, felváltva.', hint: 'bizalom, családok +', trust: 3, push: { csalad: 2 }, reply: 'Megvan a beosztás. Neked a szerda jutott.' }] },
  bolt: { text: 'Bezár a sarki bolt, mert kevesen járnak ide. Mit mondjak a vevőknek?', who: ['', 'boltos'], age: [30, 66], o: [{ t: 'Hogy itt vásároljanak. Kiírom a kapunkra is.', hint: 'vállalkozók +, nyugdíjasok +', known: 1, push: { vallal: 3, nyugdij: 2 }, reply: 'Kitartott még egy szezont. Aztán még egyet.' }, { t: 'Hogy az üzlet az üzlet.', hint: 'vállalkozók +, bizalom −', trust: -1, push: { vallal: 4, nyugdij: -2 }, reply: 'Őszinte voltál. A néniknek ez nem tetszett.' }, { t: 'Vegyük meg közösen!', hint: '40 E Ft, bizalom', purse: -40, trust: 6, known: 2, reply: 'Tizenegy tulajdonosa van a boltnak. Az egyik te vagy.' }] },
  kutya: { text: 'A park tele van kutyapiszokkal. Kinek szóljak?', o: [{ t: 'Kiteszek zacskókat a bejárathoz.', hint: '6 E Ft, bizalom', purse: -6, trust: 3, known: 1, reply: 'Két hét alatt elfogyott mind. Ez jó hír.' }, { t: 'Bírságolni kell.', hint: 'nyugdíjasok +, fiatalok −', known: 2, push: { nyugdij: 3, fiatal: -2 }, reply: 'A kutyások egy része azóta átmegy a túloldalra, ha meglát.' }] },
  plakat: { text: 'Valaki bajuszt rajzolt a polgármester plakátjára. Azt mondják, te voltál.', when: (_, s) => s.stage !== 'dolgozo', o: [{ t: 'Nem én voltam, de megkeresem, ki volt.', hint: 'bizalom', trust: 2, reply: 'Egy tizenhárom éves volt. Bocsánatot kért, majd megmutatta a többit is.' }, { t: 'Nem én voltam. De jól áll neki.', hint: 'fiatalok +, ismertség', known: 3, push: { fiatal: 3, nyugdij: -2 }, reply: 'Ezt idézte a lap. A bajusz maradt.' }] },
  arviz: { text: 'Beázott a könyvtár pincéje. Holnap reggelig ki kell hordani a könyveket. Jössz?', o: [{ t: 'Megyek, és hívok másokat is.', hint: 'bizalom, ismertség', trust: 3, known: 3, reply: 'Huszonketten álltatok láncba. Hajnalra minden könyv fent volt.' }, { t: 'Holnap dolgozom, de küldök pénzt szárítóra.', hint: '20 E Ft, bizalom', purse: -20, trust: 2, reply: 'Három ventilátor lett belőle.' }] },
  busz2: { text: 'Az orrom előtt ment el a busz, pedig integettem. Ez így normális?', o: [{ t: 'Menjünk, beszéljünk a sofőrökkel.', hint: 'bizalom, szakértelem', trust: 2, lore: .4, push: { munkas: 2 }, reply: 'Kiderült, hogy két perc alatt kell átérniük a városon. Nem rajtuk múlik.' }, { t: 'Írok a hivatalnak.', hint: 'ismertség', known: 2, reply: 'Választ kaptál. Azt írták, hogy válaszolni fognak.' }] },
  torony: { text: 'Tízemeletes házat terveznek a kertünk mellé. Te melyik oldalon állsz?', age: [34, 90], when: g => g.pop > 1500, o: [{ t: 'Valahol lakniuk kell az embereknek.', hint: 'fiatalok +, vállalkozók +, nyugdíjasok −', known: 2, push: { fiatal: 3, vallal: 2, nyugdij: -4 }, reply: 'Nem ezt akarta hallani. De megköszönte, hogy megmondtad.' }, { t: 'Négy emelet elég lenne.', hint: 'bizalom', trust: 2, push: { csalad: 2, vallal: -1 }, reply: 'Hat lett belőle. Mindenki felháborodott egy kicsit, tehát jó kompromisszum.' }] },
  haver: { text: 'Emlékszel rám? Egy osztályba jártunk. Hallom, viszed valamire. El tudnál intézni nekem valamit?', age: [24, 60], when: (_, s) => s.known > 25, o: [{ t: 'Segítek megírni a kérelmet, a többi a hivatalé.', hint: 'bizalom', trust: 3, reply: 'Két hét múlva megkapta, amit kért. Szabályosan.' }, { t: 'Szólok pár embernek.', hint: 'ismertség, bizalom −', known: 3, trust: -4, reply: 'Elintéződött. Aztán az is, hogy mindenki tudjon róla.' }] },
};

export class Career {
  news: News[] = []; office: Office | null = null; /** What the mood of the character is worth, 1 on an average day. */ mood = () => 1; /** How close somebody is to the character, -60 to 100. */ bond = (_: number) => 0;
  constructor(public g: Game, public c: Council) {
    g.folk.own = (c, day, base) => this.me && c.id === this.me.id ? this.day(c, day, base) : null; if (!this.s) return; if (g.extra.office) this.office = new Office(g); const k = this;
    c.me = { get name() { return k.me!.name; }, get runs() { return !!k.party && k.s!.known >= 8; }, get skill() { return k.s!.speech; }, appeal: q => k.appeal(q), team: i => { const m = g.folk.get(k.s!.members[i]); return m?.name; }, pay: v => { if (k.s!.purse < v) return false; k.s!.purse -= v; return true; }, reach: (a, b) => k.gain(a, b), settled: (m, r, v) => { if (m.by === ME || m.by === PEOPLE) k.decided(r.ok, r.title); else k.voted(m, v); }, build: (id, by) => k.office?.order(id, by) };
  }
  /** The player's own character in a town where the player is the mayor from the start. */
  adopt(me: Omit<Me, 'id'>) { const old = this.me; this.g.extra.me = { ...me, id: old?.id ?? 0 }; this.g.folk.settle(this.me!, this.where(me.prof)); }
  /** Buildings where somebody of this trade can work. */
  private where(p: Prof): Bld[] { const L = [...this.g.all()].filter(b => b.built >= 1 && !b.dead && !b.off && (DEF[b.def].stats.jobs ?? 0) > 0), M = L.filter(b => PROFS[p].at(b.def, DEF[b.def].cat)); return M.length ? M : L; }
  get s(): State | undefined { return this.g.extra.career as State | undefined; }
  get me(): Me | undefined { return this.g.extra.me as Me | undefined; }
  get party(): MyParty | undefined { return this.g.extra.party as MyParty | undefined; }
  get citizen(): Citizen | undefined { return this.g.folk.get(this.me?.id); }
  /** Somebody else runs the town. */
  get boss() { return !!this.s && this.s.stage !== 'polgar'; }
  private rnd() { const s = this.s!; s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0; return s.seed / 4294967296; }
  private one<T>(L: readonly T[]): T { return L[Math.floor(this.rnd() * L.length)]; }

  /** A new life in a living town. */
  static begin(g: Game, me: Omit<Me, 'id'>, office: Office): Career {
    g.extra.me = { ...me, id: 0 }; g.extra.career = { stage: 'dolgozo', known: me.prof === 'bolt' ? 6 : 2, trust: me.prof === 'tanar' || me.prof === 'apolo' ? 24 : 18, purse: 60, lore: me.prof === 'szerelo' ? 1 : 0, speech: 0, members: [], todo: [], did: {}, won: 0, log: [], asked: [], paid: dayOf(g.clock), h: Math.floor(g.clock), since: g.clock, seed: (g.seed * 977 + me.name.length * 7919 + 5) >>> 0 } satisfies State;
    const k = new Career(g, new Council(g)); k.office = office; g.folk.settle(k.me!, k.where(me.prof)); k.c.tick(); k.c.news.length = 0; return k;
  }

  // ---- time -------------------------------------------------------------------------------
  /** Called after every step of the simulation. */
  tick() {
    const g = this.g, s = this.s; if (!s || g.over) return; if (this.boss) { this.office ??= new Office(g); this.office.step(); } const h = Math.floor(g.clock); if (h === s.h) return; s.h = h; const day = dayOf(g.clock), me = this.me!;
    for (const q of s.todo.filter(q => q.day * 24 + slots(q.day, me.trait)[q.i] + LAST <= g.clock)) { s.todo = s.todo.filter(o => o !== q); this.settle(q); } if (!this.citizen) g.folk.settle(me, this.where(me.prof)); else if (!this.citizen.job && this.where(me.prof).length) { g.folk.settle(me, this.where(me.prof)); this.note('Új munkahelyed lett'); }
    if (h % 24 === 5 && s.paid < day) { s.paid = day; if (day % 7 < 5 && this.boss && this.citizen?.job) s.purse += PROFS[me.prof].pay; s.purse += s.members.length * 2; s.members = s.members.filter(i => g.folk.get(i)); // newcomers have not heard of you yet, and your members spread the word
      s.known *= .994 * (1 - .55 * Math.max(0, 1 - (s.pop ?? g.pop) / Math.max(1, g.pop))); s.pop = g.pop; this.gain(Math.min(1.4, s.members.length * .12), 0); if (s.known > 9 && s.members.length < this.limit() && s.members.length < 12 && this.rnd() < (s.known + s.trust) / 230) this.volunteer(); }
    if (h % 24 === 12 && day % 7 < 5 && this.boss && this.citizen?.job) this.lunch();
    if (h % 24 === (day % 7 > 4 ? [8, 13] : [15, 14, 16, 15, 14])[(day * 3 + g.seed) % (day % 7 > 4 ? 2 : 5)] && !s.ask && this.boss) this.wonder(); this.rise();
    // the working day is over, or the weekend has begun, and nothing is planned for it
    if (h % 24 === (day % 7 < 5 ? 16 : 8) && this.boss && !s.todo.some(q => q.day === day)) this.news.push({ t: 'free' });
  }
  /** Half of the working day is over: what it has brought. */
  private lunch() {
    const s = this.s!, me = this.me!, k = s.shift ?? 'beszel', T = this.one(topics(this.g).slice(0, 4)), say = (text: string) => { this.note(text); this.news.push({ t: 'did', text, good: true }); };
    if (k === 'hajt') { const v = Math.round(PROFS[me.prof].pay / 3); s.purse += v; say(`Ma ráhajtottál a munkára, ${v} E Ft a prémium.`); } else if (k === 'figyel') { s.lore = Math.min(10, s.lore + (me.trait === 'eles' ? .6 : .3)); say(this.one(['Ebéd közben átrágtad a város költségvetését.', 'A szünetben elolvastad a tegnapi ülés jegyzőkönyvét.', 'Egy kollégád elmagyarázta, hogyan készül egy rendelet.'])); }
    else { this.gain(1.2, .4); say(T ? this.one([`Ebédnél erről beszélt mindenki: ${T.name.toLowerCase()}.`, `Egy kollégád szerint valakinek végre szólnia kellene: ${T.name.toLowerCase()}.`, `A büfénél megkérdezték, mit gondolsz: ${T.name.toLowerCase()}.`]) : 'Ebédnél jót beszélgettetek.'); }
  }
  /** The stage follows from what has been reached. */
  private rise() { const s = this.s!, q = this.c.s, now: Stage = !this.party ? 'dolgozo' : !q ? 'part' : !q.boss ? 'polgar' : this.c.seated ? 'ellenzek' : 'part'; if (now === s.stage) return; const order: Stage[] = ['dolgozo', 'part', 'ellenzek', 'polgar'], back = order.indexOf(now) < order.indexOf(s.stage); s.stage = now; if (now === 'polgar') { s.todo = []; const o = g0(this.g); if (o) o.jobs = []; } if (!back && order.indexOf(now) > order.indexOf(s.top ?? 'dolgozo')) s.top = now; this.g.folk.forget(this.me!.id); this.news.push({ t: 'stage', stage: now, back }); }
  private wonder() { const g = this.g, s = this.s!, L = Object.keys(ASKS).filter(k => !s.asked.includes(k) && (ASKS[k].when?.(g, s) ?? true)); if (!L.length) { s.asked = s.asked.slice(-3); return; } const id = this.one(L), [lo, hi] = ASKS[id].age ?? [24, 99], P = g.folk.s.L.filter(c => c.id !== this.me!.id && g.folk.age(c) >= lo && g.folk.age(c) <= hi); if (!P.length) return; s.ask = { id, who: this.one(P).id }; s.asked.push(id); this.news.push({ t: 'ask' }); }
  answer(i: number): string { const s = this.s!, a = s.ask && ASKS[s.ask.id].o[i]; if (!a) return ''; s.ask = undefined; this.gain(a.known ?? 0, a.trust ?? 0); s.purse = Math.max(0, s.purse + (a.purse ?? 0)); s.lore = Math.min(10, s.lore + (a.lore ?? 0)); this.push(a.push); return a.reply; }
  private push(p?: Partial<Record<Group, number>>) { const q = this.c.s; if (q && p) for (const [k, v] of Object.entries(p)) q.push[k as Group] += v; }
  /** Being known grows slower the more people know you already. */
  gain(known: number, trust: number) { const s = this.s!, t = this.me?.trait; s.known = clamp(s.known + (known > 0 ? known * (t === 'beszedes' ? 1.34 : 1) * (1 - s.known / 104) : known)); s.trust = clamp(s.trust + (trust > 0 ? trust * (t === 'megbizhato' ? 1.34 : 1) * (1 - s.trust / 104) : trust)); }
  note(text: string) { const s = this.s!; s.log.unshift([Math.floor(this.g.clock), text]); s.log.length = Math.min(14, s.log.length); }

  // ---- free time -----------------------------------------------------------------------------
  /** The next free evening hour: day and number of the slot. */
  free(): { day: number; i: number } | null { const g = this.g, s = this.s!, d0 = dayOf(g.clock); for (let d = d0; d < d0 + 2; d++) { const S = slots(d, this.me!.trait); if (this.done(d) >= S.length) continue; for (let i = 0; i < S.length; i++) if (d * 24 + S[i] + .4 > g.clock && !s.todo.some(q => q.day === d && q.i === i)) return { day: d, i }; } return null; }
  /** Free programmes of a day that are planned or over. */
  private done(d: number) { const s = this.s!; return s.todo.filter(q => q.day === d).length + (s.used?.[0] === d ? s.used[1] : 0); }
  /** Why a programme cannot be started this minute, or null. */
  busy(id: string): string | null { const s = this.s, d = dayOf(this.g.clock); if (!s) return 'Ez már nem a te dolgod'; if (this.done(d) >= slots(d, this.me!.trait).length) return 'Mára ennyi program elég volt'; const w = this.bar(id, true); return w; }
  /** Starts a programme at once; `finish` tells what came of it, `giveUp` takes it back. */
  begin(id: string) { const s = this.s!, D = DEEDS[id], d = dayOf(this.g.clock); s.purse -= D.cost ?? 0; if (D.gap) s.did[id] = d; s.used = [d, (s.used?.[0] === d ? s.used[1] : 0) + 1]; }
  finish(id: string, x: { arg?: number; topic?: string } = {}) { this.settle({ day: dayOf(this.g.clock), i: 0, id, ...x }); }
  giveUp(id: string) { const s = this.s!; if (DEEDS[id].gap) delete s.did[id]; if (s.used?.[0] === dayOf(this.g.clock)) s.used[1]--; }
  /** Asks a friend to join; the answer comes at once. */
  invite(c: Citizen): { ok: boolean; text: string } { const s = this.s!, F = this.g.folk; if (this.rnd() < this.likes(c) + .1) { s.members.push(c.id); this.gain(1, .5); F.mark(c, this.party ? `Belépett a pártba: ${this.party.name}` : `Segít neki: ${this.me!.name}`); const text = `${c.name} melléd állt. Fontos neki: ${AXIS[F.habit(c).care]}.`; this.note(text); return { ok: true, text }; } s.did[`n${c.id}`] = dayOf(this.g.clock); return { ok: false, text: `${c.name} meghallgatott, de most nemet mondott.` }; }
  /** Why something cannot be done now, or null. */
  bar(id: string, now = false): string | null { const s = this.s!, D = DEEDS[id]; if (D.cost && s.purse < D.cost) return `${D.cost} E Ft kell hozzá`; const t = s.did[id]; if (D.gap && t !== undefined && dayOf(this.g.clock) - t < D.gap) return 'Holnap vagy holnapután újra'; if (id === 'tag' && s.members.length >= this.limit()) return 'Előbb ismerjenek meg többen'; if (id === 'tulora' && !this.citizen?.job) return 'Most nincs munkahelyed'; if (!now && !this.free()) return 'A következő két napod már tele van'; return null; }
  limit() { return 3 + Math.floor(this.s!.known / 4); }
  /** Puts something into the diary. Returns when it is going to happen, or why not. */
  add(id: string, x: { arg?: number; topic?: string } = {}): { why?: string; at?: number } { const s = this.s!, D = DEEDS[id], why = this.bar(id); if (why) return { why }; const f = this.free()!; s.purse -= D.cost ?? 0; if (D.gap) s.did[id] = f.day; s.todo.push({ ...f, id, ...x }); s.todo.sort((a, b) => a.day - b.day || a.i - b.i); this.g.folk.forget(this.me!.id); return { at: f.day * 24 + slots(f.day, this.me!.trait)[f.i] }; }
  drop(i: number) { const s = this.s!, q = s.todo[i]; if (!q) return; const D = DEEDS[q.id]; s.purse += D.cost ?? 0; if (D.gap) delete s.did[q.id]; s.todo.splice(i, 1); this.g.folk.forget(this.me!.id); }
  private topic(id?: string) { const L = topics(this.g); return L.find(q => q.id === id) ?? L[0]; }
  /** What came of it. */
  private settle(q: Todo) {
    const s = this.s!, g = this.g, F = g.folk, D = DEEDS[q.id], rest = (s.did.pihen === 1 ? 1.5 : 1) * this.mood(), r = this.rnd(), T = this.topic(q.topic), say = (text: string, good = true) => { this.note(text); this.news.push({ t: 'did', text, good }); }; if (q.id !== 'pihen') delete s.did.pihen;
    if (q.id === 'szomszed') { const P = F.s.L.filter(c => c.id !== this.me!.id && F.age(c) > 20), p = P.length ? this.one(P) : null; this.gain(3.4 * rest, (1.2 + s.speech * .12) * rest); say(p ? `${p.name} szerint a legnagyobb baj: ${T ? T.name.toLowerCase() : 'semmi különös'}.` : 'Jót beszélgettetek a kapuban.'); }
    else if (q.id === 'onkentes') { this.gain(1.4 * rest, 3.6 * rest); say(this.one(['Lefestettétek az óvoda kerítését.', 'Negyven adag ételt osztottatok ki.', 'Összeszedtetek hat zsák szemetet a parkban.', 'Fát ültettetek az iskola udvarán.', 'Segítettél a rendelő költöztetésében.'])); }
    else if (q.id === 'tulora') { const v = Math.round(PROFS[this.me!.prof].pay * .9 * rest * (this.me!.trait === 'szorgalmas' ? 1.5 : 1)); s.purse += v; say(`Túlóráztál, ${v} E Ft a jutalma.`); }
    else if (q.id === 'tanul') { s.lore = Math.min(10, s.lore + (this.me!.trait === 'eles' ? 2 : 1) * rest); say('Megint tudsz valamit, amit tegnap még nem. +1 szakértelem.'); }
    else if (q.id === 'szonok') { s.speech = Math.min(10, s.speech + (this.me!.trait === 'eles' ? 2 : 1) * rest); say('Ma sikerült végigmondani lap nélkül. +1 szónoklat.'); }
    else if (q.id === 'pihen') { s.did.pihen = 1; say('Kialudtad magad. A következő programod másfélszer annyit ér.'); }
    else if (q.id === 'lap') { const hot = T ? T.bad : .1; this.gain((3 + hot * 5) * rest, (hot > .3 ? 1.6 : -.6) * rest); if (T && hot > .3) for (const k of GROUP_IDS) this.push({ [k]: Math.max(0, TASTE[k][T.axis] ?? 0) * 1.6 }); say(hot > .3 ? `Megjelent a leveled: ${T!.name}. Sokan egyetértettek.` : 'Megjelent a leveled, de kevesen értették, mi a baj.', hot > .3); }
    else if (q.id === 'forum') { const ok = r < .42 + s.speech * .06 + s.trust * .003; this.gain((ok ? 7 : 4) * rest, (ok ? 3 : -1.5) * rest); say(ok ? `Tele volt a tér. Szó volt erről is: ${T?.name.toLowerCase() ?? 'a jövő'}.` : 'Nehéz kérdéseket kaptál, és nem mindre volt válaszod.', ok); }
    else if (q.id === 'alairas') { const need = Math.max(30, Math.min(600, Math.round(g.pop * .035))); if (!s.sign || (q.topic && s.sign.topic !== q.topic)) s.sign = { topic: T?.id ?? 'orvos', n: 0, need }; const t = this.topic(s.sign.topic), got = Math.round(need * (.16 + s.known * .004 + s.trust * .003 + (t?.bad ?? .1) * .25 + s.members.length * .02) * rest * (.8 + r * .4)); s.sign.n += got; this.gain(2 * rest, 1 * rest); if (s.sign.n >= s.sign.need) this.gain(3, 3); if (s.sign.n >= s.sign.need) { const m = t && this.petition(t); s.sign = undefined; say(m ? `Összegyűlt az aláírás. A testület a következő ülésen tárgyalja: ${m.title}.` : 'Összegyűlt az aláírás, a hivatal átvette az ívet.'); } else say(`${got} új aláírás, összesen ${s.sign.n} a ${s.sign.need}-ból.`); }
    else if (q.id === 'tag') this.recruit(q.arg, rest); void D;
  }
  /** How much somebody would like to join, 0 to 1. */
  likes(c: Citizen): number { const s = this.s!, h = this.g.folk.habit(c), L = this.party?.lean, a = L ? L[h.care] ?? 0 : .6; return clamp((.3 + s.trust * .005 + s.known * .002 + a * .2 + (h.social - .5) * .25 + this.bond(c.id) * .004) * 100, 3, 95) / 100; }
  /** People worth asking, the most promising first. */
  prospects(n = 5): Citizen[] { const s = this.s!, F = this.g.folk, d = dayOf(this.g.clock); return F.s.L.filter(c => c.id !== this.me!.id && F.age(c) >= 18 && !s.members.includes(c.id) && d - (s.did[`n${c.id}`] ?? -9) > 3 && !s.todo.some(q => q.arg === c.id)).sort((a, b) => this.likes(b) - this.likes(a)).slice(0, n); }
  /** Somebody who has heard good things turns up on their own. */
  private volunteer() { const s = this.s!, c = this.prospects(4)[1]; if (!c) return; s.members.push(c.id); this.g.folk.mark(c, this.party ? `Belépett a pártba: ${this.party.name}` : `Segít neki: ${this.me!.name}`); const text = `${c.name} magától keresett meg, és melléd állt.`; this.note(text); this.news.push({ t: 'did', text, good: true }); }
  private recruit(id: number | undefined, rest: number) { const s = this.s!, F = this.g.folk, c = F.get(id) ?? this.prospects(1)[0], say = (text: string, good: boolean) => { this.note(text); this.news.push({ t: 'did', text, good }); }; if (!c) { say('Senkit sem találtál otthon.', false); return; } if (this.rnd() < this.likes(c) * rest + .12) { s.members.push(c.id); this.gain(1.2, .6); F.mark(c, this.party ? `Belépett a pártba: ${this.party.name}` : `Segít neki: ${this.me!.name}`); say(`${c.name} melléd állt. Fontos neki: ${AXIS[F.habit(c).care]}.`, true); } else { s.did[`n${c.id}`] = dayOf(this.g.clock); say(`${c.name} meghallgatott, de most nemet mondott.`, false); } }

  // ---- the party -------------------------------------------------------------------------------
  /** What is still missing before a party can be founded. */
  needs(): { text: string; now: number; need: number; go: string }[] { const s = this.s!; return [{ text: 'Ismerjenek meg', now: Math.floor(s.known), need: FOUND.known, go: 'panel:napom' }, { text: 'Bízzanak benned', now: Math.floor(s.trust), need: FOUND.trust, go: 'panel:napom' }, { text: 'Szerezz társakat', now: s.members.length, need: FOUND.members, go: 'panel:partom' }, { text: 'Gyűjts pénzt a bejegyzésre', now: Math.floor(s.purse), need: FOUND.money, go: 'panel:napom' }]; }
  get ready() { return this.needs().every(q => q.now >= q.need); }
  /** Founds the party, or changes it later on for less. */
  found(p: MyParty): string | null { const g = this.g, s = this.s; if (!p.name.trim()) return 'Adj nevet a pártnak'; if (s && !this.party) { if (!this.ready) return 'Még nem teljesül minden feltétel'; s.purse -= FOUND.money; this.gain(4, 1); this.note(`Megalakult a párt: ${p.name}`); g.say('hir', `Új párt alakult: ${p.name}. Vezetője ${this.me!.name}.`, { who: 'Révi Hírlap' }); } else if (s && this.party && weigh(diff(p.lean, this.party.lean)) > 0) { this.gain(0, -2 * weigh(diff(p.lean, this.party.lean))); this.note('Megváltozott a párt programja. Nem mindenki értette, miért.'); } g.extra.party = { ...p, lean: { ...p.lean } }; dress(g); if (s) this.rise(); return null; }

  // ---- in the council ----------------------------------------------------------------------------
  /** A motion brought in by enough signatures. */
  private petition(t: Topic): Motion | null { const c = this.c, s = this.s!; if (!t.law || !c.s) return null; const m = c.bring(t.law, 'Aláírásokkal érkezett.'); if (m) m.people = .35 + s.lore * .03 + s.trust * .003; return m; }
  /** The player's own motion as a councillor; what one has learnt helps to put it well. */
  propose(law: Law): { why?: string; m?: Motion } { const c = this.c, why = c.bar(law); if (why) return { why }; const m = c.bring(law, '', ME); if (!m) return { why: 'Ez már napirenden van' }; m.people = this.s!.lore * .035; c.s!.day = dayOf(this.g.clock); return { m }; }
  /** A councillor's own vote shows whether they mean what the party says. */
  voted(m: Motion, v: 1 | 0 | -1) { const s = this.s; if (!s || !m.by || !v || !this.party) return; const w = this.c.wish(m); if (w) this.gain(.4, w === v ? .7 : -2.4); }
  /** The council has decided on something the player brought in. */
  decided(ok: boolean, title: string) { const s = this.s; if (!s) return; if (ok) { const q = 1 / (1 + s.won++ * .2); this.gain(3.5 * q, 3.5 * q); this.note(`Elfogadták a javaslatodat: ${title}`); } else { this.gain(1.5, .5); this.note(`Leszavazták a javaslatodat: ${title}`); } }
  /** How many of a group would vote for the player, 0 to 1. */
  appeal(k: Group): number { const s = this.s!, q = this.c.s, p = this.party; if (!p) return 0; const K = s.known / 100; return clamp(K ** .75 * (.22 + .62 * s.trust / 100 + .2 * fit(p.lean, k) + .04 * s.speech / 10) + (q?.push[k] ?? 0) / 100 * (.35 + K), .005, .9); }

  // ---- goals ---------------------------------------------------------------------------------------
  goals(): { small: string; title: string; L: { text: string; now: number; need: number; go: string }[] } {
    const s = this.s!, q = this.c.s, [a, b] = q ? this.c.race() : [0, 0]; if (s.stage === 'dolgozo') return { small: '1. Városlakó', title: 'Alapíts pártot', L: this.needs() };
    if (s.stage === 'part') return { small: '2. Pártalapító', title: 'Juss be a testületbe', L: [{ text: 'Ismerjenek meg többen', now: Math.floor(s.known), need: 30, go: 'panel:napom' }, { text: 'Nőjön a párt', now: s.members.length, need: 6, go: 'panel:partom' }, { text: 'Szerezz mandátumot vasárnap', now: 0, need: 1, go: 'panel:hivatal/kampany' }] };
    if (s.stage === 'ellenzek') return { small: '3. Ellenzéki képviselő', title: 'Legyél polgármester', L: [{ text: 'Fogadják el két javaslatodat', now: s.won, need: 2, go: 'panel:hivatal' }, { text: 'Ismerjenek meg a városban', now: Math.floor(s.known), need: 65, go: 'panel:napom' }, { text: 'Bízzanak benned', now: Math.floor(s.trust), need: 70, go: 'panel:napom' }, { text: 'Előzd meg a polgármestert', now: Math.round(a * 100), need: Math.max(2, Math.round(b * 100)), go: 'panel:hivatal/kampany' }] };
    return { small: '4. Polgármester', title: 'Vezesd a várost', L: [{ text: 'Maradj népszerű', now: Math.round(this.c.race()[0] * 100), need: 50, go: 'panel:hivatal/kampany' }, ...(q?.term ? [{ text: 'Nőjön a város', now: Math.round(this.g.pop), need: Math.round(q.term.pop * (1 + GROWTH)), go: 'tray:ovezet' }] : []), { text: 'Teljesítsd, amit ígértél', now: q ? q.vows.length ? 0 : 1 : 1, need: 1, go: 'panel:hivatal/kampany' }] };
  }
  /** What the character does on a day: work, what is in the diary, and home in between. */
  day(c: Citizen, day: number, base: Item[]): Item[] {
    const s = this.s, me = this.me!, S = slots(day, me.trait), L: Item[] = base.filter(q => q.act === 'alszik' && q.from < 5).slice(0, 1), wd = day % 7 < 5, put = (from: number, act: Act, at: number, say?: string) => L.push({ from: Math.max(from, (L[L.length - 1]?.from ?? 0) + .05), act: at || act === 'alszik' || act === 'otthon' ? act : 'otthon', at: at || c.home, say }); if (!L.length) put(0, 'alszik', c.home); put(6.4, 'otthon', c.home);
    if (!s || s.stage === 'polgar') { const h = this.find(id => id === 'varoshaza') || c.job; if (wd || c.job) put(8.2, 'munka', h); put(wd ? 17.2 : 13, 'otthon', c.home); } else if (wd && c.job) { put(7.6, 'munka', c.job); put(16.1, 'otthon', c.home); }
    if (s?.stage === 'ellenzek' && wd && this.c.seated) { const h = this.find(id => id === 'varoshaza'); if (h && L.some(q => q.act === 'munka')) { L.length = 2; put(9.6, 'program', h, 'A testületi ülésen van'); put(12.4, 'munka', c.job); put(16.1, 'otthon', c.home); } }
    for (const q of s?.todo.filter(q => q.day === day) ?? []) { const D = DEEDS[q.id], at = q.id === 'tulora' ? c.job : q.id === 'tag' ? this.g.folk.get(q.arg)?.home ?? c.home : this.g.folk.place({ kave: 'kave', program: 'alap', iskola: 'kozep', seta: 'park', vasarlas: 'shop' }[D.act as string] ?? 'home', c); put(S[q.i], D.act, at || (D.act === 'otthon' ? c.home : ['park', 'shop', 'kave'].map(k => this.g.folk.place(k, c)).find(Boolean) ?? (this.find(id => id === 'varoshaza') || c.job)), D.say); put(S[q.i] + LAST, 'otthon', c.home); } put(22.4, 'alszik', c.home); return L;
  }
  private find(f: (id: string) => boolean): number { for (const b of this.g.all()) if (b.built >= 1 && f(b.def)) return b.id; return 0; }
}
/** A new career in a living small town, early in the morning. */
export function newLife(map: MapId, seed: number, me: Omit<Me, 'id'>, city: string): Game {
  const g = new Game(map, seed); g.city = city; g.clock += 6 * 24; const o = Office.after(g, town(g, 14), true); g.pace = CALM; g.epidemic = g.boom = 0; for (let i = 0; i < 900 && (hourOf(g.clock) < 6 || hourOf(g.clock) >= 7); i++) { o.step(); g.step(); } Career.begin(g, me, o); g.ev.length = 0; return g;
}
const g0 = (g: Game) => g.extra.office as { jobs: unknown[] } | undefined;
const diff = (a: Lean, b: Lean): Lean => Object.fromEntries(AXES.map(k => [k, (a[k] ?? 0) - (b[k] ?? 0)])) as Lean;
export const inHours = (g: Game, h: number) => (hourOf(g.clock) < h ? 0 : 1) * 24 + h - hourOf(g.clock);
