// The campaign: eight chapters about Újrév, a town rebuilding after a flood. State lives in game.extra.story and is saved with the city.
import { DEF } from '../data/buildings';
import { CALM } from './clock';
import { fmt, type Game } from './game';
import { shore } from './map';

export type Who = 'ilona' | 'gergo' | 'viktor' | 'nora' | 'feri';
export const PEOPLE: Record<Who, { name: string; role: string; skin: string; hair: string; coat: string; style: 'konty' | 'rovid' | 'hatra' | 'bob' | 'kalap'; glasses?: boolean; beard?: string }> = {
  ilona: { name: 'Vörös Ilona', role: 'alpolgármester', skin: '#e3b596', hair: '#8c3b1f', coat: '#23475c', style: 'konty' },
  gergo: { name: 'Dr. Halász Gergő', role: 'főmérnök', skin: '#d9a983', hair: '#3a3330', coat: '#5b6b46', style: 'rovid', glasses: true },
  viktor: { name: 'Bárdos Viktor', role: 'ingatlanbefektető', skin: '#e0b08e', hair: '#1f1c1b', coat: '#2a2a33', style: 'hatra' },
  nora: { name: 'Szalai Nóra', role: 'újságíró, Révi Hírlap', skin: '#c98f68', hair: '#26201c', coat: '#b5493a', style: 'bob' },
  feri: { name: 'Feri bácsi', role: 'gazda a Gát utcából', skin: '#d6a17a', hair: '#cfcac2', coat: '#7a5a38', style: 'kalap', beard: '#d8d4cc' },
};
export interface Line { who: Who; text: string; /** What the voice says when the text holds numbers. */ say?: string }
export interface Option { label: string; hint: string; flag: string; run?: (g: Game) => void; reply: Line[] }
export interface Goal { text: string; now: number; need: number; money?: boolean; pct?: boolean; /** Advisor command that helps with this goal. */ go?: string }
export interface Chapter { title: string; intro: Line[]; choice?: { ask: Line; options: Option[] }; goals: (g: Game, s: State) => Goal[]; done: Line[]; reward: number }
export interface State { ch: number; phase: 'intro' | 'play' | 'rest' | 'end'; flags: string[]; since: number; /** Clock when the chapter began, and when the next one will. */ from?: number; next?: number; flood?: number; lost?: number; hold?: number; road?: number }
export interface Scene { title: string; lines: Line[]; choice?: Chapter['choice']; end?: boolean; reward?: number }

const has = (g: Game, id: string) => [...g.all()].filter(b => b.def === id && b.built >= 1).length;
const cov = (g: Game, i: number) => { let s = 0, n = 0; for (const b of g.all()) if (b.pop) { s += Math.min(1, b.cov[i]) * b.pop; n += b.pop; } return n ? s / n : 0; };
/** People living across the water from the first houses. */
export function across(g: Game): number { let n = 0; for (const b of g.all()) if (b.pop && b.x > -100) { let wet = false; for (let i = 1; i < 60 && !wet; i++) wet = shore(g.map, -760 + (b.x + 760) * i / 60, b.z) < 0; if (wet) n += b.pop; } return n; }
const roadLen = (g: Game) => { let s = 0; for (const e of g.net.all()) if (!g.nodeExt(e)) s += e.len; return s; };
const met = (q: Goal) => q.now >= q.need;
/** Hours of quiet between two chapters, and from the flood warning to the flood. */
export const REST = 6, WARNING = 48;

export const CHAPTERS: Chapter[] = [
  { title: 'Az árvíz után', reward: 200,
    intro: [
      { who: 'ilona', text: 'Hát megjött, polgármester. Vörös Ilona vagyok, a helyettese. Három hónapja még ott állt Újrév, ahol most csak iszap van.' },
      { who: 'ilona', text: 'A Rév utcából két ház maradt. A többiek rokonoknál alszanak, és arra várnak, hogy valaki végre azt mondja: jöhettek haza.' },
      { who: 'gergo', text: 'Halász Gergő, főmérnök. Az autópálya csonkja áll, arra ráköthetünk. Út, áram, víz: ebben a sorrendben. Ház csak út mellé kerülhet.' },
      { who: 'feri', text: 'Engem a Gát utcából mosott ki a víz. Hetven évig laktam a parton. Oda mennék vissza, ha szabad kérni.' },
    ],
    choice: { ask: { who: 'gergo', text: 'Dönteni kell. A biztosító fizet, ha a régi parti telkekre építünk. De az a sáv megint el fog ázni, ezt mérnökként le is írom.' }, options: [
      { label: 'A magasabb részen kezdünk', hint: 'Biztonságosabb, de Feri bácsi csalódott lesz', flag: 'magas', reply: [{ who: 'feri', text: 'Értem én. A víz nem kérdez. Majd kijárok a partra horgászni.' }, { who: 'gergo', text: 'Köszönöm. Erre a döntésre egyszer még szükségünk lesz.' }] },
      { label: 'Visszaadjuk a parti telkeket', hint: '+400 M Ft a biztosítótól, nagyobb árvízkockázat', flag: 'part', run: g => g.inc('jutalom', 400), reply: [{ who: 'feri', text: 'Isten áldja meg. Az első barack az öné lesz.' }, { who: 'gergo', text: 'Tudomásul vettem. A véleményemet iktattam.' }] },
    ] },
    goals: (g, s) => [{ text: 'Építs legalább 500 méter utat', now: Math.max(0, roadLen(g) - (s.road ?? 0)), need: 500, go: 'road:lakoutca' }, { text: 'Legyen elég áram', now: g.util.power[0], need: Math.max(1, g.util.power[1]), go: 'build:szeneromu' }, { text: 'Legyen elég víz', now: g.util.water[0], need: Math.max(1, g.util.water[1]), go: 'build:viztorony' }, { text: 'Költözzön haza 100 lakos', now: g.pop, need: 100, go: 'zone:R' }],
    done: [{ who: 'ilona', text: 'Száz ember. Tegnap este számoltam, hány ablakban ég a villany. Harminckettő. Három hónapja egy sem égett.' }] },
  { title: 'Fél a város', reward: 350,
    intro: [
      { who: 'nora', text: 'Szalai Nóra, Révi Hírlap. Egy kérdésem van: ha ma éjjel kigyullad egy ház Újréven, ki oltja el?' },
      { who: 'ilona', text: 'Jogos kérdés, sajnos. A legközelebbi tűzoltó negyven percre van. Az orvos kedden jön, ha jön.' },
      { who: 'nora', text: 'A szülők nem beszélnek róla, de félnek. Holnap ezt írom meg. Azt is megírhatom, hogy ön mit tesz ellene.' },
    ],
    goals: g => [{ text: 'Építs tűzőrséget', now: has(g, 'tuzorseg') + has(g, 'tuzoltosag'), need: 1, go: 'build:tuzorseg' }, { text: 'Építs orvosi rendelőt', now: has(g, 'rendelo') + has(g, 'korhaz'), need: 1, go: 'build:rendelo' }, { text: 'Építs óvodát vagy iskolát', now: has(g, 'ovoda') + has(g, 'altalanos'), need: 1, go: 'build:ovoda' }, { text: 'Érd el a 350 lakost', now: g.pop, need: 350, go: 'zone:R' }],
    done: [{ who: 'nora', text: 'A címlap: „Újréven éjjel is ég a lámpa a rendelőben.” Ritkán írok jó hírt. Furcsa érzés.' }, { who: 'ilona', text: 'Kivágtam. Kitűztem a konyhában.' }] },
  { title: 'A gyár', reward: 500,
    intro: [
      { who: 'viktor', text: 'Bárdos Viktor. Remélem, nem zavarok. Látom, dolgoznak itt. Én is dolgoznék: acélművet hoznék ide. Kulcsrakészen, a saját pénzemből.' },
      { who: 'gergo', text: 'Az acélmű füstje a széllel egyenesen a lakóházakra megy. Ezt jobb most tudni, mint öt év múlva.' },
      { who: 'feri', text: 'Mi meg beszéltünk páran. Összeállnánk szövetkezetbe: gyümölcs, bor, kenyér. Nem lesz belőle palota, de a miénk.' },
    ],
    choice: { ask: { who: 'ilona', text: 'Munka kell, az biztos. De hogy milyen, azt önnek kell kimondania.' }, options: [
      { label: 'Jöjjön az acélmű', hint: 'Ingyen acélmű, sok munkahely, erős szennyezés', flag: 'acel', run: g => { g.gift.acelmu = (g.gift.acelmu ?? 0) + 1; }, reply: [{ who: 'viktor', text: 'Okos döntés. Egyszer majd én is kérek valamit. Apróság lesz.' }, { who: 'gergo', text: 'Akkor legalább messze építsük, és szűrővel. Az épület paneljén rá lehet szerelni.' }] },
      { label: 'Támogatjuk a szövetkezetet', hint: 'Ingyen élelmiszergyár és két szőlőbirtok, tisztább levegő', flag: 'szov', run: g => { g.gift.elelmiszer = (g.gift.elelmiszer ?? 0) + 1; g.gift.szoleszet = (g.gift.szoleszet ?? 0) + 2; }, reply: [{ who: 'feri', text: 'Na, akkor én hozom a tőkéket. Mármint a szőlőt.' }, { who: 'viktor', text: 'Sajnálom, hogy így döntött. Türelmes ember vagyok.' }] },
    ] },
    goals: (g, s) => [s.flags.includes('acel') ? { text: 'Építsd fel az acélművet', now: has(g, 'acelmu'), need: 1, go: 'build:acelmu' } : { text: 'Építsd fel az élelmiszergyárat', now: has(g, 'elelmiszer'), need: 1, go: 'build:elelmiszer' }, { text: 'Teremts 450 munkahelyet', now: g.jobs, need: 450, go: 'zone:I' }, { text: 'Érd el a 900 lakost', now: g.pop, need: 900, go: 'zone:R' }],
    done: [{ who: 'ilona', text: 'Reggel hatkor csoportosan mentek dolgozni. Rég láttam itt embereket sietni.' }] },
  { title: 'Járatok', reward: 700,
    intro: [
      { who: 'gergo', text: 'Megmértem a főutcát. Reggel héttől lépésben megy. Két lehetőségünk van: szélesebb út vagy kevesebb autó.' },
      { who: 'nora', text: 'Az olvasóim szerint a harmadik lehetőség a tülkölés.' },
      { who: 'gergo', text: 'Rajzoljon járatot a Járatok menüben: tegyen le megállókat, kösse össze őket, és adjon hozzá járműveket. A sűrű járat vonzza az utast.' },
    ],
    goals: g => [{ text: 'Indíts két járatot', now: [...g.tr.allLines()].filter(l => l.ok && l.on).length, need: 2, go: 'line:busz' }, { text: 'Legyen napi 250 utas', now: g.riders, need: 250, go: 'panel:jaratok' }, { text: 'Érd el az 1500 lakost', now: g.pop, need: 1500, go: 'zone:R' }],
    done: [{ who: 'feri', text: 'Felültem a buszra. Nem mentem sehova, csak körbe. Az egész várost végignéztem az ablakból.' }] },
  { title: 'A híd', reward: 900,
    intro: [
      { who: 'ilona', text: 'A túlparton is volt élet. Az öregek még emlékeznek a régi hídra, amit nyolcvan éve vitt el a jég.' },
      { who: 'gergo', text: 'Az útépítő magától hidat tervez, ha a víz fölött viszi át az utat. Drága, de áll. Utak, közművek és házak kellenek a másik oldalra is.' },
      { who: 'feri', text: 'Az apám azt mondta, a híd attól híd, hogy valaki vár a túlsó végén.' },
    ],
    goals: g => [{ text: 'Éljen 300 ember a túlparton', now: across(g), need: 300, go: 'road:gyujto' }, { text: 'Érd el a 2500 lakost', now: g.pop, need: 2500, go: 'zone:R' }],
    done: [{ who: 'ilona', text: 'Az avatáson Feri bácsi ment át elsőként. Gyalog, kalapban. A túloldalon megállt, visszanézett, és integetett.' }] },
  { title: 'Adósság', reward: 0,
    intro: [
      { who: 'ilona', text: 'Rossz levél jött. Az állam az árvízi segélyt kölcsönnek tekinti. 1800 millió forint, most.' },
      { who: 'viktor', text: 'Hallottam a bajról. Kifizetném az egészet. Cserébe egy apró engedélyt kérek: saját tornyot a folyóparton, kérdések nélkül.' },
      { who: 'nora', text: 'Önnek mondom, nem az újságnak: érdemes megnézni, hol épített még Bárdos „kérdések nélkül”.' },
    ],
    choice: { ask: { who: 'ilona', text: 'Mit válaszoljunk?' }, options: [
      { label: 'Elfogadjuk Bárdos ajánlatát', hint: 'A tartozás eltűnik, de lekötelezettje leszel', flag: 'adu', reply: [{ who: 'viktor', text: 'Örülök, hogy értjük egymást. A papírokat már elő is készítettem.' }, { who: 'nora', text: 'Kár. Ezt most kénytelen leszek megírni.' }] },
      { label: 'Kifizetjük a saját pénzünkből', hint: '-1800 M Ft, de senkinek nem tartozunk', flag: 'onallo', run: g => g.exp('hitel', 1800), reply: [{ who: 'ilona', text: 'Fájni fog. De legalább a mi fájdalmunk.' }, { who: 'gergo', text: 'A költségvetés paneljén átnézhetjük az adókat és a kiadásokat. Hitelt is ott lehet felvenni.' }] },
    ] },
    goals: g => [{ text: 'Legyen óránként 60 M Ft többlet', now: Math.max(0, g.balance()), need: 60, money: true, go: 'panel:penz/adok' }, { text: 'Legyen 1000 M Ft tartalék', now: Math.max(0, g.money), need: 1000, money: true, go: 'panel:penz/adok' }, { text: 'Érd el a 3500 lakost', now: g.pop, need: 3500, go: 'zone:R' }],
    done: [{ who: 'ilona', text: 'Zöld számok. Kétszer is átszámoltam, mert nem hittem el.' }] },
  { title: 'Választás', reward: 1500,
    intro: [
      { who: 'nora', text: 'Megvannak az iratok. Bárdos árterületre épített lakóparkot a szomszéd megyében. Tudta, hogy el fog ázni. Elázott.' },
      { who: 'viktor', text: 'Polgármester, a választás nehéz időszak. A botrány mindenkinek árt. Önnek is. Van egy jobb ötletem: a kampányát fizetem.' },
    ],
    choice: { ask: { who: 'nora', text: 'Holnap zárjuk a lapot. Mögé áll, vagy sem?' }, options: [
      { label: 'Jelenjen meg a cikk', hint: 'Bárdos kivonul: -700 M Ft, de a lakosok bíznak benned', flag: 'igaz', run: g => { g.exp('egyeb', 700); g.mood = Math.min(1.25, g.mood + .12); }, reply: [{ who: 'nora', text: 'Köszönöm. A többi már a dolgom.' }, { who: 'viktor', text: 'Ezt meg fogja bánni. Nem fenyegetés. Tapasztalat.' }] },
      { label: 'Maradjon csendben', hint: '+1500 M Ft Bárdostól, de a hír egyszer kiderül', flag: 'csend', run: g => { g.inc('jutalom', 1500); g.mood = Math.max(.75, g.mood - .06); }, reply: [{ who: 'viktor', text: 'Kellemes önnel dolgozni.' }, { who: 'nora', text: 'Azt hittem, ön más.' }] },
    ] },
    goals: g => [{ text: 'Nyerd meg a választást', now: (g.extra.council as { story?: number } | undefined)?.story ? 1 : 0, need: 1, go: 'panel:hivatal/kampany' }, { text: 'Legyen legalább 60% az elégedettség', now: g.hap / 100, need: .6, pct: true }, { text: 'A munkanélküliség legyen 12% alatt', now: g.unemp <= .12 ? 1 : 0, need: 1, go: 'zone:I' }, { text: 'Érd el az 5000 lakost', now: g.pop, need: 5000, go: 'zone:R' }],
    done: [{ who: 'ilona', text: 'Megszámoltuk. Kétszer. Maradunk, polgármester.' }] },
  { title: 'Az új árvíz', reward: 2500,
    intro: [
      { who: 'gergo', text: 'Az északi vízmércék hatvan centivel a rekord fölött vannak. Két napunk van, talán kevesebb. A víz visszajön.' },
      { who: 'ilona', text: 'Kórház, tűzoltók, tartalék. Ezúttal nem futunk el előle.' },
      { who: 'feri', text: 'Hozok homokzsákot. Tudom, hol gyenge a gát. Hetven évig rajta ültem.' },
    ],
    choice: { ask: { who: 'gergo', text: 'Megerősíthetjük a gátat. 2500 millió. Vagy a pénzt a mentésre tartogatjuk.' }, options: [
      { label: 'Megépítjük a gátat', hint: '-2500 M Ft, a legtöbb parti ház megmenekül', flag: 'gat', run: g => g.exp('epitkezes', 2500), reply: [{ who: 'gergo', text: 'Holnap reggel indulnak a gépek.' }] },
      { label: 'A mentésre készülünk', hint: 'A pénz marad, de a parti sáv elveszhet', flag: 'mentes', reply: [{ who: 'ilona', text: 'Akkor kopogtatok minden ajtón a parton. Egyenként.' }] },
    ] },
    goals: (g, s) => [{ text: 'Építs kórházat', now: has(g, 'korhaz') + has(g, 'klinika'), need: 1, go: 'build:korhaz' }, { text: 'Érje el a tűzvédelem a lakosok 55%-át', now: cov(g, 0), need: .55, pct: true, go: 'build:tuzoltosag' }, { text: 'Legyen 800 M Ft tartalék', now: Math.max(0, g.money), need: 800, money: true, go: 'panel:penz/adok' }, { text: 'Készülj, amíg meg nem jön a víz (óra)', now: Math.min(WARNING, g.clock - (s.from ?? g.clock)), need: WARNING }],
    done: [] },
];

export class Story {
  queue: Scene[] = [];
  constructor(public g: Game) { if (!g.extra.story) g.extra.story = { ch: 0, phase: 'intro', flags: [], since: g.day, from: g.clock, road: roadLen(g) } satisfies State; g.pace = CALM; this.s.from ??= g.clock; if (this.s.phase === 'intro') this.open(); }
  get s(): State { return this.g.extra.story as State; }
  get chapter(): Chapter | undefined { return CHAPTERS[this.s.ch]; }
  goals(): Goal[] { return this.s.phase === 'play' && this.chapter ? this.chapter.goals(this.g, this.s) : []; }
  private open() { const c = this.chapter; if (c) this.queue.push({ title: `${this.s.ch + 1}. fejezet: ${c.title}`, lines: c.intro, choice: c.choice }); }
  /** The player closed the opening scene of a chapter, possibly after a decision. */
  begin() { if (this.s.phase === 'intro') { this.s.phase = 'play'; this.s.since = this.g.day; this.s.from = this.g.clock; } }
  choose(o: Option) { if (this.s.flags.includes(o.flag)) return; this.s.flags.push(o.flag); o.run?.(this.g); }
  /** Looks at the goals after every step. */
  tick() {
    const s = this.s, c = this.chapter; if (s.phase === 'rest' && this.g.clock >= (s.next ?? 0) && !this.queue.length) { s.phase = 'intro'; this.open(); return; } if (s.phase !== 'play' || !c || this.g.over) return; const G = this.goals(); if (!G.every(met)) { s.hold = 0; if (s.ch === 7 && this.g.clock - s.from! > WARNING * 2) this.flood(); return; }
    s.hold = (s.hold ?? 0) + 1; if (s.hold < CALM / 2) return; s.hold = 0; if (s.ch === 7) { this.flood(); return; } if (c.reward) this.g.inc('jutalom', c.reward); this.queue.push({ title: `Teljesítve: ${c.title}`, lines: this.after(s.ch), reward: c.reward }); s.ch++; s.phase = 'rest'; s.next = this.g.clock + REST;
  }
  private after(ch: number): Line[] {
    const L = [...CHAPTERS[ch].done], f = this.s.flags; if (ch === 2) L.push(f.includes('acel') ? { who: 'gergo', text: 'A levegőmérő viszont pirosat mutat. Fásítsunk, vagy szereljünk szűrőt.' } : { who: 'feri', text: 'A kenyérnek pedig illata van. Kifogtunk a füstön.' });
    if (ch === 5 && f.includes('adu')) L.push({ who: 'nora', text: 'Bárdos tornyának alapja tegnap megrepedt. Csak szólok.' }); if (ch === 6) L.push(f.includes('igaz') ? { who: 'nora', text: 'Az első kérdésemre a választ ma már tudom: ha baj van, önök oltják el.' } : { who: 'nora', text: 'Gratulálok. Az iratok nálam vannak. Mindig lesz egy holnapi lap.' }); return L;
  }
  /** The river rises: riverside houses are lost unless earlier decisions protect them. */
  private flood() {
    const g = this.g, s = this.s, f = s.flags, reach = f.includes('gat') ? 16 : f.includes('magas') ? 34 : 52, risk = f.includes('gat') ? .2 : .75; let lost = 0; const wet = [...g.all()].filter(b => shore(g.map, b.x, b.z) < reach + 14 && !DEF[b.def].stats.needsWater && DEF[b.def].cat !== 'park' && g.rand() < risk);
    for (const b of wet) { g.remove(b.id); lost++; } if (f.includes('adu') && !f.includes('igaz')) { g.exp('egyeb', 900); } const save = Math.round(cov(g, 0) * 100); s.lost = lost; s.phase = 'end'; s.flood = g.day; g.inc('jutalom', CHAPTERS[7].reward); g.say('hir', lost ? `Levonult az árvíz. ${lost} épület elveszett, senki sem halt meg.` : 'Levonult az árvíz. Egyetlen ház sem veszett el.', { who: 'Révi Hírlap' });
    const L: Line[] = [{ who: 'gergo', text: 'Hajnali négykor tetőzött. Tizenegy méter hatvan. Soha nem mértünk ennyit.' }, lost ? { who: 'ilona', text: `${lost} épületet elvitt a víz. Embert egyet sem. A tűzoltók a lakosok ${save} százalékához időben odaértek.`, say: 'Házakat elvitt a víz. Embert egyet sem. A tűzoltók időben odaértek.' } : { who: 'ilona', text: 'Egyetlen ház sem ment el. Egy sem, polgármester.' }];
    if (f.includes('part')) L.push(lost ? { who: 'feri', text: 'A Gát utca megint odalett. Tudtam, mit kérek. Most a magasabb részen kérek egy kis házat, erkéllyel a folyóra.' } : { who: 'feri', text: 'A Gát utca áll. A barackfa is. Az első szem az öné, megígértem.' }); else L.push({ who: 'feri', text: 'A magasabb részről néztük végig. Igaza volt. Ezt ritkán mondom.' });
    if (f.includes('igaz')) L.push({ who: 'nora', text: 'A holnapi címlap két szó: „Itthon maradtunk.” Az ön nevét is leírom alá.' }); else if (f.includes('csend')) L.push({ who: 'viktor', text: 'A tornyom megdőlt, a szerződéseink nyilvánosak lettek. Úgy tűnik, mindketten rosszul számoltunk.' }, { who: 'nora', text: 'Megírtam mindent. A jót is. A várost ön építette fel, a döntéseit is önnek kell cipelnie.' });
    L.push({ who: 'ilona', text: 'Három éve két ház állt itt. Nézzen ki az ablakon. Most pedig… építsünk tovább.' }); this.queue.push({ title: 'Az új árvíz', lines: L, end: true, reward: CHAPTERS[7].reward });
  }
}
export const goalText = (q: Goal) => q.pct ? `${Math.round(q.now * 100)} / ${Math.round(q.need * 100)}%` : q.money ? `${fmt(q.now)} / ${fmt(q.need)}` : `${Math.floor(q.now).toLocaleString('hu-HU')} / ${Math.ceil(q.need).toLocaleString('hu-HU')}`;
