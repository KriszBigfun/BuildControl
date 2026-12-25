// Everything that is spoken outside the campaign scenes: opening narration, chapter titles, advice, radio hosts, news, weather, traffic and adverts.
// The same texts are the subtitles. tools/audio/voices.py turns them (and the campaign lines) into speech.
import { DEBATE } from '../sim/council';
import type { Game } from '../sim/game';
import { shore } from '../sim/map';
import type { Edge } from '../sim/net';
import type { Who } from '../sim/story';

export type Voice = Who | 'mesel' | 'zsofi' | 'bela' | 'volt' | 'hir' | 'reklam' | 'reklam2';
export interface Said { id: string; v: Voice; text: string }
/** What the radio knows about the city when it picks something to say. */
export interface Scene { hour: number; rain: boolean; snow: boolean; season: 'tel' | 'tavasz' | 'nyar' | 'osz'; jam: number }
export interface Item extends Said { on?: string; when?: (g: Game, s: Scene) => boolean; gap?: number }

export const STATIONS = [
  { id: 'rev', name: 'Rév FM', freq: '98,4', host: 'Zsófi', mood: 'Nyugodt ütemek', hue: '#ff8f6b' },
  { id: 'kikoto', name: 'Kikötő Jazz', freq: '102,1', host: 'Béla', mood: 'Zongora, bőgő, vibrafon', hue: '#e9b44c' },
  { id: 'neon', name: 'Neon', freq: '107,3', host: 'DJ Volt', mood: 'Elektronikus lüktetés', hue: '#6fd3ff' },
  { id: 'csend', name: 'Csend', freq: '91,7', host: '', mood: 'Csak zene, beszéd nélkül', hue: '#b9c4d6' },
] as const;
export type Station = (typeof STATIONS)[number]['id'];

/** The opening of a new campaign, shown over the empty valley. */
export const PROLOGUE: Said[] = [
  { id: 'nyito1', v: 'mesel', text: 'Volt egyszer egy város a folyó kanyarjában. Újrévnek hívták, pedig régi volt.' },
  { id: 'nyito2', v: 'mesel', text: 'Egy tavaszi éjszakán a víz átlépte a gátat. Reggelre két ház maradt belőle, és egy autópálya, ami sehová sem vezet.' },
  { id: 'nyito3', v: 'mesel', text: 'Az emberek nem mentek messzire. Várnak valakire, aki kihúzza az első utcát.' },
  { id: 'nyito4', v: 'mesel', text: 'Most ön következik.' },
];
export const FINALE: Said = { id: 'zaro', v: 'mesel', text: 'A folyó ugyanott folyik. A város viszont már nem fél tőle.' };
export const CHAPTER_VOICE: Said[] = [
  'Első fejezet. Az árvíz után.', 'Második fejezet. Fél a város.', 'Harmadik fejezet. A gyár.', 'Negyedik fejezet. Járatok.',
  'Ötödik fejezet. A híd.', 'Hatodik fejezet. Adósság.', 'Hetedik fejezet. Választás.', 'Nyolcadik fejezet. Az új árvíz.',
].map((text, i) => ({ id: `fej${i + 1}`, v: 'mesel', text }));

/** Spoken when the matching step tops the advice list (ids of advisor.ts). */
export const ADVICE: Record<string, Said> = Object.fromEntries(([
  ['road', 'gergo', 'Húzzunk egy utcát az autópálya végétől. Ház csak út mellé kerülhet.'],
  ['home', 'ilona', 'Jelöljön ki lakóövezetet az utca mellett. A házakat az emberek maguk építik fel.'],
  ['power', 'gergo', 'Kevés az áram. Kell egy erőmű, lehetőleg nem a lakóházak mellé.'],
  ['water', 'gergo', 'Kevés a víz. Egy víztorony megoldja, elég, ha út mellett áll.'],
  ['sewage', 'gergo', 'A szennyvíznek is kell valahova mennie. Építsünk tisztítót a város szélére.'],
  ['garbage', 'ilona', 'Gyűlik a szemét az utcákon. Kellene egy telep, ahová elvihetik.'],
  ['money', 'ilona', 'Fogy a pénzünk. Nézzük át az adókat és a kiadásokat, mielőtt baj lesz.'],
  ['cut', 'gergo', 'Van olyan épület, amelyhez nem vezet út. Kössük be, különben kiürül.'],
  ['jobs', 'ilona', 'Sokan keresnek munkát. Jelöljünk ki helyet üzemeknek vagy irodáknak.'],
  ['alap', 'ilona', 'A gyerekeknek messze van az iskola. Építsünk egyet közelebb.'],
  ['egeszseg', 'ilona', 'Vannak környékek, ahová nem ér ki orvos. Oda kellene egy rendelő.'],
  ['tuz', 'gergo', 'Több háztömböt nem véd tűzoltóság. Egy szikra elég, és baj van.'],
  ['rend', 'ilona', 'Panaszkodnak a közbiztonságra. Kellene egy rendőrőrs.'],
  ['park', 'ilona', 'Beton van, zöld alig. Egy park sokat segítene a hangulaton.'],
  ['kozep', 'ilona', 'Felnőnek a gyerekek. Lassan gimnázium is kell nekik.'],
  ['net', 'gergo', 'Akadozik az internet. Telekommunikációs központra lesz szükség.'],
  ['felso', 'gergo', 'Egyetemváros lehetnénk. Megérett rá az idő.'],
  ['ruin', 'ilona', 'Elhagyott házak rontják a környéket. Bontsuk el őket.'],
  ['line', 'gergo', 'Mindenki autóval jár. Indítsunk egy buszjáratot, mielőtt beáll a forgalom.'],
  ['jam', 'gergo', 'Az egyik út megtelt. Szélesítsük ki, vagy vezessünk arra járatot.'],
  ['grow', 'ilona', 'Minden rendben megy. Húzhatunk új utcákat a város szélén.'],
  ['zR', 'ilona', 'Jönnének még lakók, de alig van szabad telek. Jelöljünk ki újat.'],
  ['zC', 'ilona', 'Kevés a bolt. Jelöljünk ki helyet kereskedőknek.'],
  ['zO', 'gergo', 'Irodákat keresnek a cégek. Adjunk nekik helyet.'],
  ['zI', 'gergo', 'Bővülnének az üzemek, de nincs hová.'],
  ['zA', 'feri', 'Jó ez a föld. Termelnénk rajta, ha volna hozzá engedély.'],
] as [string, Voice, string][]).map(([k, v, text]) => [k, { id: `tan-${k}`, v, text }]));

/** Short reactions to events (keys used by the audio director). */
export const EVENTS: Record<string, Said> = Object.fromEntries(([
  ['fire', 'gergo', 'Tűz van! Értesítettem az egységeket.'],
  ['fireok', 'ilona', 'Eloltották. Mindenki jól van.'],
  ['burnt', 'gergo', 'Leégett. Nem értek oda időben.'],
  ['epidemic', 'ilona', 'Terjed az influenza. Most sokat számít, hány orvosunk van.'],
  ['broke', 'ilona', 'Üres a kassza, polgármester. Ezt ma kell megoldanunk.'],
  ['rank', 'ilona', 'Új rangot kaptunk. Ezt megérdemelte a város.'],
  ['fest', 'nora', 'Fesztivál van! Ma este senki sem alszik.'],
  ['line', 'gergo', 'Elindult a járat.'],
  ['bridge', 'gergo', 'Megvan a híd. Szép munka.'],
  ['first', 'ilona', 'Beköltöztek az elsők. Nézze, ég a villany.'],
] as [string, Voice, string][]).map(([k, v, text]) => [k, { id: `esem-${k}`, v, text }]));

const overWater = (g: Game, e: Edge) => shore(g.map, e.px[e.n >> 1], e.pz[e.n >> 1]) < -4;
const pop = (a: number, b = 1e9) => (g: Game) => g.pop >= a && g.pop < b, has = (id: string) => (g: Game) => [...g.all()].some(b => b.def === id && b.built >= 1), lines = (g: Game) => [...g.tr.allLines()].filter(l => l.ok && l.on).length;
const at = (a: number, b: number) => (_: Game, s: Scene) => a < b ? s.hour >= a && s.hour < b : s.hour >= a || s.hour < b;
const host = (on: string, v: Voice, L: [string, Item['when']?][]): Item[] => L.map(([text, when], i) => ({ id: `${on}${i + 1}`, v, on, text, when }));

export const HOSTS: Item[] = [
  ...host('rev', 'zsofi', [
    ['Rév FM, kilencvennyolc egész négy. Zsófi vagyok, és addig maradok, amíg valaki el nem viszi a széket.'],
    ['Jó reggelt, Újrév! A kávé forró, az utak üresek. Az egyik nem marad így sokáig.', at(5, 9)],
    ['Dél van. Aki most a munkahelyén eszik, annak küldöm ezt a számot.', at(11, 14)],
    ['Lemegy a nap, felkapcsolják a lámpákat. Ez a kedvenc percem az egész napból.', at(17, 21)],
    ['Éjszakai műszak a Rév FM-en. Ha ébren van, nincs egyedül.', at(22, 5)],
    ['Valaki azt írta, hogy a polgármester egész nap térképet néz. Remélem, minket is lát rajta.'],
    ['Ma megszámoltam, hány daru látszik az ablakomból. Aztán inkább feltettem egy lemezt.', pop(300)],
    ['Kaptunk egy levelet kézzel írva. Azt kéri, játsszunk valamit, amire lassan lehet sétálni. Tessék.'],
    ['Esik. Hagyják nyitva az ablakot egy kicsit, jól szól a zene mellé.', (_, s) => s.rain],
    ['Havazik Újréven! Ha hallják, hogy valaki sikít, az én vagyok, örömömben.', (_, s) => s.snow],
    ['Két ház és egy adótorony. Így indult ez a rádió. Hallják, hogy azóta zajosabb lett?', pop(800)],
  ]),
  ...host('kikoto', 'bela', [
    ['Kikötő Jazz, százkettő egész egy. Béla vagyok. Üljenek le, nem sietünk sehová.'],
    ['Reggeli lemez következik. Halkan, mert a szomszéd még alszik.', at(5, 10)],
    ['Este van a kikötőben. Innen a víz pont olyan sötét, mint egy jó kávé.', at(18, 23)],
    ['Éjfél után csak azok hallgatnak minket, akik igazán akarják. Nekik szól a következő.', at(23, 5)],
    ['Ezt a dalt egy hajós írta, aki sosem tanult meg úszni. Hallani rajta.'],
    ['Azt mondják, a jó város olyan, mint a jó bőgő. Nem veszi észre, amíg el nem hallgat.'],
    ['Feri bácsi üzeni, hogy megint fogott valamit a parton. Hogy mit, azt nem írta. Gyanús.'],
    ['Lassú szám jön. Vezetés közben se gyorsítsanak rá.', pop(200)],
    ['Eláll majd az eső. Addig is van egy lemezem pont ekkora felhőhöz.', (_, s) => s.rain],
  ]),
  ...host('neon', 'volt', [
    ['Neon, százhét egész három! DJ Volt a pultnál, a feszültség adott!'],
    ['Reggel van, tessék felébredni! Ha a lift nem jön, a ritmus felviszi!', at(5, 10)],
    ['Péntek este van valahol a világon. Játsszuk azt, hogy itt!', at(18, 23)],
    ['Késő van, a város villog, mi nem állunk le!', at(23, 5)],
    ['Ez a szám pont olyan gyors, mint ahogy az új toronyházak nőnek!', pop(1500)],
    ['Üzenet az erőműnek: köszönjük, nélkületek én csak egy hangos ember lennék!'],
    ['Aki most a buszon ül, bólintson egyet! Láttam ám!', g => lines(g) > 0],
    ['Lakóövezetben kérem halkabban! Mindenki másnak: hangosabban!'],
  ]),
];

const hall = (g: Game) => g.extra.council as { live: boolean; vote: number; out: boolean; last?: { won: boolean; at: number } } | undefined;
export const NEWS: Item[] = ([
  ['Hírek. Délelőtt tíz óta ülésezik a képviselő-testület. A karzaton ma is telt ház van.', g => !!hall(g)?.live],
  ['Hírek. Tart a kampány. A plakátok gyorsabban szaporodnak, mint a galambok.', g => { const h = hall(g); return !!h?.vote && h.vote - g.clock < 72; }],
  ['Hírek. A polgármester megnyerte a választást. A gratulációk után rögtön jöttek a kérések.', g => { const l = hall(g)?.last; return !!l?.won && g.clock - l.at < 30; }],
  ['Hírek. A választók ezúttal mást kértek a városházától. A testület holnap már új összetételben ül össze.', g => { const l = hall(g)?.last; return !!l && !l.won && g.clock - l.at < 30; }],
  ['Hírek. Újréven megkezdődött az újjáépítés. A városháza szerint az első utcák nyomvonala már készül.', pop(0, 1)],
  ['Hírek. Beköltöztek az első családok Újrévbe. A postás szerint végre van kinek kézbesíteni.', pop(1, 120)],
  ['Hírek. Száznál is többen élnek már Újréven. A pék bejelentette, hogy marad.', pop(100, 400)],
  ['Hírek. Átlépte az ötszáz főt a lakosság. A szomszéd falu hivatalosan is irigy.', pop(500, 1000)],
  ['Hírek. Ezren felül jár Újrév lélekszáma. Az anyakönyvvezető második tollat kért.', pop(1000, 2000)],
  ['Hírek. Kétezer-ötszáznál is többen élnek itt. Újrév lassan kinövi a régi térképeket.', pop(2500, 5000)],
  ['Hírek. Ötezer lakos fölött jár a város. A nagyvárosok lapjai már vezércikkben írnak rólunk.', pop(5000, 10000)],
  ['Hírek. Tízezer ember otthona Újrév. Három éve két ház állt itt.', pop(10000)],
  ['Áramszünetek nehezítik az életet a városban. A főmérnök új erőművet sürget.', g => g.pop > 30 && g.util.power[1] > g.util.power[0]],
  ['Csökkent a víznyomás a felsőbb emeleteken. A lakók vödörrel várják a megoldást.', g => g.pop > 30 && g.util.water[1] > g.util.water[0]],
  ['Betelt a szeméttelep. A lakók kérik, hogy a városháza ne várja meg a nyarat.', g => g.pop > 200 && g.util.garbage[1] > g.util.garbage[0]],
  ['Elfogyott a pénz a városi kasszából. A polgármester szerint van terv, a részletekről később.', g => g.money < 0 && !g.free],
  ['Tele a városi kassza. Egyes képviselők szobrot javasolnak, mások inkább óvodát.', g => g.money > 6000 && g.pop > 400 && !g.free],
  ['Emelkedett az adó, és a panaszok száma is. Az összefüggést vizsgálják.', g => Object.values(g.tax as Record<string, number>).some(v => v > 14)],
  ['Sokan keresnek munkát. A munkaügyi hivatalban elfogyott a sorszám.', g => g.unemp > .14 && g.pop > 100],
  ['Munkaerőhiány van. Egy üzem már a főkönyvelőt is a futószalaghoz állította.', g => g.unemp < .03 && g.pop > 400],
  ['Elégedettek az újréviek. A megkérdezettek többsége nem is tudott mit panaszkodni.', g => g.hap > 72 && g.pop > 100],
  ['Romlik a hangulat a városban. A lakók zöldebb utcákat és rövidebb sorokat kérnek.', g => g.hap < 48 && g.pop > 100],
  ['Dugó bénítja a főbb utakat. Egy autós két fejezetet elolvasott a pirosnál.', (g, s) => s.jam > 1 && g.pop > 200],
  ['Járnak a városi járatok. Az első utasok szerint a kilátás felér egy mozijeggyel.', g => lines(g) > 0],
  ['Elkészült a híd, összeér a két part. A révész nyugdíjba vonult, és elégedett.', g => [...g.net.all()].some(e => overWater(g, e) && !g.nodeExt(e))],
  ['Megnyílt a kórház. Az első újszülött háromezer-négyszáz gramm, és máris hangos.', has('korhaz')],
  ['Diákok lepték el az egyetem környékét. A kávéfogyasztás megduplázódott.', has('egyetem')],
  ['Megnyílt a stadion. Meccsnapokon jobb a busz, mint az autó, a himnusz viszont mindenkinek hangos.', has('stadion')],
  ['Új kiállítás nyílt a múzeumban az árvíz emlékeiről. A belépés szombaton ingyenes.', has('muzeum')],
  ['Kigyulladt a reptér futófénye. Az első járatról egy eltévedt turista szállt le, és itt maradt.', has('repuloter')],
  ['Rosszabb a levegő a gyárak körül. Az orvosok fásítást és szűrőket javasolnak.', g => g.pop > 300 && [...g.all()].some(b => b.prob.includes('szennyezes'))],
  ['Influenza terjed. A rendelők kérik, hogy aki teheti, maradjon otthon egy forró teával.', g => g.epidemic > 0],
] as [string, Item['when']][]).map(([text, when], i) => ({ id: `hir${i + 1}`, v: 'hir', text, when, gap: 90 }));

export const WEATHER: Item[] = ([
  ['Az időjárás. Eső várható, estig el sem áll. Az esernyőjüket ne hagyják a buszon.', (_, s) => s.rain],
  ['Az időjárás. Havazik, az utak csúsznak. A hókotrók kint vannak, a szánkók is.', (_, s) => s.snow],
  ['Az időjárás. Tavaszi napsütés, gyenge szél a folyó felől.', (_, s) => s.season === 'tavasz' && !s.rain],
  ['Az időjárás. Meleg, száraz nyári idő. Igyanak sok vizet, és locsolják meg a szomszéd virágát is.', (_, s) => s.season === 'nyar' && !s.rain],
  ['Az időjárás. Hullanak a levelek, reggel ködfoltok a folyó mentén.', (_, s) => s.season === 'osz' && !s.rain],
  ['Az időjárás. Hideg, tiszta idő. Ma a napelemek is kesztyűt húznának.', (_, s) => s.season === 'tel' && !s.rain && !s.snow],
] as [string, Item['when']][]).map(([text, when], i) => ({ id: `ido${i + 1}`, v: 'hir', text, when }));

export const ADVERTS: Item[] = ([
  ['reklam', 'Bárdos Ingatlan. Mi ott is építünk, ahol más már nem kérdez.'],
  ['reklam2', 'Révi Hírlap. Holnap is lesz belőle.'],
  ['reklam', 'Feri bácsi barackja. Három hétig van. Aztán jövőre.'],
  ['reklam2', 'Kovács Zár és Kulcs. Bejutunk. Csak a saját lakásába, természetesen.'],
  ['reklam', 'Unatkozik? Vegyen kerékpárt! Lejtőn ingyen megy.'],
  ['reklam2', 'Kanyar Presszó. Az utolsó asztal az ablaknál mindig foglalt. Jöjjön korábban!'],
  ['reklam', 'Halász és Társa mérnökiroda. A hídjaink állnak. A mérnökeink is, egész nap.'],
  ['reklam2', 'Pihe Matracok. Aludjon úgy, mint akinek nem a toronydaru alatt van a lakása.'],
  ['reklam', 'Városi Közlekedés. Ön ül, mi állunk a dugóban. Mármint, nem állunk, mert van buszsáv.'],
] as [Voice, string][]).map(([v, text], i) => ({ id: `rek${i + 1}`, v, text, when: pop(i < 3 ? 40 : 250) }));

export const JINGLES: Item[] = STATIONS.filter(s => s.host).map((s, i) => ({ id: `szig-${s.id}`, v: (['zsofi', 'bela', 'volt'] as Voice[])[i], on: s.id, text: ['Rév FM. A városod hangja.', 'Kikötő Jazz. Csak lassan.', 'Neon! Töltsd fel magad!'][i] }));

/** Lines of the town hall: sessions, the campaign and election night. */
export const HALL: Record<string, Said> = Object.fromEntries(([
  ['megalakult', 'ilona', 'Elegen vagyunk ahhoz, hogy testületünk legyen. Mostantól közösen döntünk.'], ['nyit1', 'ilona', 'Köszöntöm a testületet. Határozatképesek vagyunk, kezdhetjük.'], ['nyit2', 'ilona', 'Jó napot mindenkinek. A napirend az asztalon van.'], ['nyit3', 'ilona', 'Kérem, üljenek le. Megnyitom az ülést.'],
  ['igen1', 'ilona', 'Elfogadva.'], ['igen2', 'ilona', 'A testület a javaslatot elfogadta.'], ['nem1', 'ilona', 'Elutasítva.'], ['nem2', 'ilona', 'Ez most nem ment át.'], ['egyenlo', 'ilona', 'Szavazategyenlőség. A polgármester szavazata dönt.'], ['zar', 'ilona', 'Köszönöm. Az ülést bezárom.'],
  ['kampany', 'nora', 'Megkezdődött a kampány. Mostantól minden szavát leírjuk.'], ['nyert', 'nora', 'Megvan az eredmény. A város önt választotta.'], ['vesztett', 'nora', 'Megvan az eredmény. A város most mást választott.'],
  ...DEBATE.map((d, i) => [`vita${i}`, 'nora', d.q]),
] as [string, Voice, string][]).map(([id, v, text]) => [id, { id: `hiv-${id}`, v, text }]));
/** The career of the player's own character. */
export const LIFE: Record<string, Said> = Object.fromEntries(([
  ['nyit1', 'mesel', 'Hajnalodik. A város már ébren van, és ma eggyel többen lakják, mint tegnap.'], ['nyit2', 'mesel', 'Van munkád, van egy kulcsod, és néhány szabad estéd. Innen indul mindenki.'], ['nyit3', 'mesel', 'A városházán valaki más ül. Egyelőre.'],
  ['part', 'nora', 'Új párt alakult a városban. Megkérdeztük, kik ők. Azt mondták, majd vasárnap megtudjuk.'], ['kepviselo', 'ilona', 'Üdvözlöm a testületben. A helye balról van, a kávé jobbról.'], ['polgar', 'mesel', 'Volt idő, amikor csak munkába járt ezen az utcán. Ma ő dönti el, merre megy tovább.'],
] as [string, Voice, string][]).map(([id, v, text]) => [id, { id: `elet-${id}`, v, text }]));
export const SPOKEN = { nyito: [...PROLOGUE, FINALE, ...CHAPTER_VOICE], tanacs: [...Object.values(ADVICE), ...Object.values(EVENTS), ...Object.values(HALL), ...Object.values(LIFE)], radio: [...JINGLES, ...HOSTS, ...NEWS, ...WEATHER, ...ADVERTS] as Said[] };
/** Campaign lines are found by speaker and text, so the story file stays free of ids. */
export const lineKey = (who: string, text: string) => { let h = 5381; for (const c of who + text) h = (Math.imul(h, 33) ^ c.codePointAt(0)!) >>> 0; return 's' + h.toString(36); };
