// What should the player do next? Reads the city and names the most useful steps, each with the tool that does it.
import { CAMPAIGN, type State } from './council';
import { DEF, type Zone } from '../data/buildings';
import { MODES, SVC_IDS, ZONES, ZONE_IDS } from '../data/rules';
import type { Bld, Game, Problem } from './game';

/** `go` is the command the interface carries out: road:<type>, zone:<id|R>, build:<building>, line:<mode>, panel:<panel>, view:<view>, raze. */
export interface Step { id: string; icon: string; title: string; why: string; go: string; urgent?: boolean; at?: [number, number] }

const n0 = (v: number) => Math.round(v).toLocaleString('hu-HU'), n1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString('hu-HU');
/** The first building of the list that is unlocked and affordable, else the first unlocked one. */
const pick = (g: Game, ids: string[]) => ids.find(i => g.open(DEF[i].unlock) && g.can(DEF[i].cost)) ?? ids.find(i => g.open(DEF[i].unlock)) ?? ids[ids.length - 1];
export const bestHome = (g: Game): Zone => (['RL', 'RM', 'RH'] as Zone[]).filter(z => g.open(ZONES[z].unlock)).sort((a, b) => g.dem[b] - g.dem[a])[0];

/** Lower case without accents, so that "tuzolto" finds "Tűzoltó". */
export const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** What people type when they look for a kind of building. */
const WORDS: [string, string][] = [
  ['iskola suli oktatas tanulas diak gyerek', 'ovoda altalanos gimnazium szakkepzo egyetem konyvtar kollegium'], ['bolcsode gyerek jatek', 'ovoda jatszoter'], ['orvos doktor egeszseg beteg mento gyogyszertar', 'rendelo korhaz klinika'], ['rendor rendorseg bunozes biztonsag', 'rendorors kapitanysag birosag'], ['tuz tuzolto tuzoltosag', 'tuzorseg tuzoltosag'],
  ['aram energia villany eromu elektromos', 'szelturbina naperomu szeneromu gazeromu biomassza atomeromu'], ['szel napelem zold energia megujulo', 'szelturbina naperomu biomassza'], ['viz ivoviz csap', 'viztorony vizmu'], ['csatorna szennyviz', 'szennyviz'], ['szemet kuka hulladek lerako', 'szemettelep ujrahasznosito hulladekegeto'], ['internet net wifi telefon', 'telekom'],
  ['haz lakas otthon lakohaz', 'csaladi_haz kockahaz ikerhaz sorhaz kis_tarsashaz berhaz panelhaz modern_tarsashaz lakotorony'], ['bolt uzlet vasarlas', 'kisbolt uzletsor szupermarket aruhaz plaza piac'], ['munka munkahely gyar', 'gepgyar autogyar elelmiszer kisuzem muhely logisztika irodahaz'], ['busz megallo jarat', 'buszgarazs buszpalyaudvar'], ['villamos', 'remiz'], ['metro', 'metroallomas'], ['vonat vasut palyaudvar', 'vasutallomas'], ['hajo', 'kikoto'], ['repulo', 'repuloter'], ['auto parkolo', 'parkolohaz taxi'],
  ['fa fak termeszet pihenes zold park', 'kispark varosipark botanikus jatszoter'], ['sport foci edzes', 'sportpalya stadion uszoda'], ['kutya allat', 'kutyafuttato allatkert'], ['turista latvanyossag kultura', 'muzeum opera kilato var allatkert oriaskerek hotel'], ['polgarmester varoshaza', 'varoshaza'], ['sirkert halott', 'temeto'],
];
/** Buildings that match a search, best matches first. */
export function lookup(text: string, cats: Record<string, string> = {}): string[] {
  const q = plain(text.trim()); if (!q) return []; const more = new Set(WORDS.filter(([w]) => w.split(' ').some(k => k.startsWith(q) || (q.length > k.length && k.length > 3 && q.startsWith(k)))).flatMap(w => w[1].split(' ')));
  const rate = (d: (typeof DEF)[string]) => { const n = plain(d.name); return n.startsWith(q) ? 4 : n.includes(q) ? 3 : more.has(d.id) ? 2 : plain(`${d.desc} ${cats[d.cat] ?? ''}`).includes(q) ? 1 : 0; }; return Object.values(DEF).map(d => [d.id, rate(d)] as const).filter(o => o[1]).sort((a, b) => b[1] - a[1]).map(o => o[0]);
}
/** Zoned cells of each kind that still have no building. */
export function vacant(g: Game): Record<Zone, number> {
  const o = Object.fromEntries(ZONE_IDS.map(z => [z, 0])) as Record<Zone, number>; for (let i = 0; i < g.zone.length; i++) if (g.zone[i]) o[ZONE_IDS[g.zone[i] - 1]]++;
  for (const b of g.all()) { const d = DEF[b.def]; if (!b.own && d.zone) o[d.zone] -= d.lot[0] * d.lot[1] * 4; } return o;
}
/** How well a service reaches the residents, and the middle of those it does not reach. */
function reach(g: Game, i: number): { v: number; at?: [number, number] } {
  let s = 0, n = 0, x = 0, z = 0, w = 0; for (const b of g.all()) if (b.pop) { const c = Math.min(1, b.cov[i] ?? 0), m = b.pop * (1 - c); s += b.pop * c; n += b.pop; x += b.x * m; z += b.z * m; w += m; } return { v: n ? s / n : 1, at: w ? [x / w, z / w] : undefined };
}
const UTIL: [string, 'power' | 'water' | 'sewage' | 'garbage', string, string, string, (g: Game) => string[]][] = [
  ['zap', 'power', 'MW', 'Építs erőművet', 'áram', g => g.pop > 2500 ? ['gazeromu', 'szeneromu', 'szelturbina'] : ['szeneromu', 'szelturbina']], ['droplet', 'water', 'm³', 'Építs víztornyot', 'víz', () => ['viztorony']],
  ['droplets', 'sewage', 'm³', 'Építs szennyvíztisztítót', 'szennyvíztisztító', () => ['szennyviz']], ['trash-2', 'garbage', 't', 'Építs szeméttelepet', 'szemétlerakó', g => g.pop > 1200 ? ['ujrahasznosito', 'szemettelep'] : ['szemettelep']],
];
const SVC: [string, string, string, (p: number) => [string, string], number][] = [
  ['alap', 'school', 'gyereknek nincs a közelben iskola vagy óvoda', p => p > 400 ? ['altalanos', 'Építs általános iskolát'] : ['ovoda', 'Építs óvodát'], 60], ['egeszseg', 'heart-pulse', 'lakost nem ér el orvos', p => p > 1800 ? ['korhaz', 'Építs kórházat'] : ['rendelo', 'Építs orvosi rendelőt'], 100],
  ['tuz', 'flame', 'lakost nem véd tűzoltóság', p => p > 2500 ? ['tuzoltosag', 'Építs tűzoltóságot'] : ['tuzorseg', 'Építs tűzőrséget'], 100], ['rend', 'shield', 'lakost nem ér el a rendőrség', p => p > 2800 ? ['kapitanysag', 'Építs rendőrkapitányságot'] : ['rendorors', 'Építs rendőrőrsöt'], 150],
  ['park', 'trees', 'lakosnak nincs a közelében park', p => p > 900 ? ['varosipark', 'Építs városi parkot'] : ['kispark', 'Építs kis parkot'], 120], ['kozep', 'school', 'lakosnak messze van a középiskola', () => ['gimnazium', 'Építs gimnáziumot'], 900],
  ['net', 'wifi', 'lakosnak nincs jó internete', () => ['telekom', 'Építs telekommunikációs központot'], 700], ['felso', 'graduation-cap', 'lakosnak messze van az egyetem', () => ['egyetem', 'Építs egyetemet'], 5200],
];

/** Everything worth doing now, most important first. */
export function needs(g: Game): Step[] {
  const L: Step[] = [], own = [...g.net.all()].reduce((s, e) => { const T = g.net.type(e); return s + (T.rail || T.cat === 'palya' || g.nodeExt(e) ? 0 : e.len); }, 0) > 130 /* the stub at the end of the motorway is 90 m */, all = [...g.all()], count = (p: Problem) => all.filter(b => b.prob.includes(p)), at = (b: Bld): [number, number] => [b.x, b.z], homes = all.some(b => b.pop || DEF[b.def].zone?.startsWith('R')), free = vacant(g), zoned = homes || free.RL + free.RM + free.RH > 0;
  if (!own) return [{ id: 'road', icon: 'route', title: 'Építs utat', why: 'Az autópálya végétől indulj. Ház csak út mellé kerülhet.', go: 'road:lakoutca' }];
  if (!zoned) L.push({ id: 'home', icon: 'house', title: 'Jelölj ki lakóövezetet', why: 'Az utak mentén kijelölt területen maguktól épülnek fel a házak.', go: 'zone:RL' });
  for (const [icon, k, unit, title, what, ids] of UTIL) {
    const [s, d] = g.util[k], id = pick(g, ids(g)), name = title.includes('víztornyot') || k === 'sewage' ? title : id === 'szelturbina' ? 'Építs szélturbinát' : id === 'ujrahasznosito' ? 'Építs újrahasznosítót' : title;
    if (k === 'garbage' && g.pop < 60) continue; if (s < .01) L.push({ id: k, icon, title: name, why: `Még nincs ${what} a városban.`, go: `build:${id}`, urgent: g.pop > 0 && k !== 'garbage' }); else if (d > s) L.push({ id: k, icon, title: name, why: `Kevés: ${n1(s)} ${unit} van, ${n1(d)} ${unit} kellene.`, go: `build:${id}`, urgent: true }); else if (d > s * .88) L.push({ id: k, icon, title: name, why: `Hamarosan kevés lesz, ${Math.round(d / s * 100)}% már foglalt.`, go: `build:${id}` });
  }
  if (g.money < 0 && !g.free) L.push({ id: 'money', icon: 'wallet', title: 'Tedd rendbe a kasszát', why: 'Elfogyott a pénz. Emelj kicsit az adón, vagy vegyél fel hitelt.', go: 'panel:penz/adok', urgent: true }); else if (!g.free && g.hist.length > 2 && g.balance() < 0 && g.money < -g.balance() * 6) L.push({ id: 'money', icon: 'wallet', title: 'Nézd meg a bevételeket', why: 'Óránként többet költesz, mint amennyi befolyik.', go: 'panel:penz/adok', urgent: true });
  const cut = count('ut'); if (cut.length) L.push({ id: 'cut', icon: 'route', title: 'Vezess utat az épülethez', why: `${cut.length} épület nem ér el utat.`, go: 'road:lakoutca', at: at(cut[0]), urgent: true });
  if (g.unemp > .12 && g.pop > 80) { const z: Zone = g.open(ZONES.O.unlock) && g.dem.O > g.dem.I ? 'O' : g.dem.A > g.dem.I ? 'A' : 'I'; if (free[z] < 72) L.push({ id: 'jobs', icon: 'briefcase', title: 'Teremts munkahelyet', why: `A munkanélküliség ${Math.round(g.unemp * 100)}%. Jelölj ki üzemeknek vagy irodáknak helyet.`, go: `zone:${z}`, urgent: g.unemp > .2 }); }
  if (g.pop > 60) SVC.forEach(([k, icon, text, choose, from]) => { if (g.pop < from) return; const r = reach(g, SVC_IDS.indexOf(k as never)); if (r.v > .55) return; const [want, title] = choose(g.pop); if (!g.open(DEF[want].unlock)) return; L.push({ id: k, icon, title, why: `${n0((1 - r.v) * g.pop)} ${text}.`, go: `build:${want}`, at: r.at }); });
  const ruin = count('elhagyott'); if (ruin.length > 2) L.push({ id: 'ruin', icon: 'trash-2', title: 'Bontsd el a romokat', why: `${ruin.length} elhagyott épület rontja a környéket.`, go: 'raze', at: at(ruin[0]) });
  const lines = [...g.tr.allLines()].filter(l => l.ok && l.on).length; if (g.pop > 700 && !lines && g.open(MODES.busz.unlock)) L.push({ id: 'line', icon: 'bus', title: 'Indíts buszjáratot', why: 'Még nincs tömegközlekedés, mindenki autóval jár.', go: 'line:busz' });
  const H = g.extra.council as State | undefined; if (H?.live && !H.deputy && !H.alone) L.push({ id: 'ules', icon: 'gavel', title: 'Menj be a testületi ülésre', why: `${H.agenda.length} napirendi pont vár szavazásra.`, go: 'panel:hivatal/ules' }); if (H?.vote && H.vote - g.clock < CAMPAIGN * 24 && (H.polls[H.polls.length - 1]?.m ?? 1) < .56) L.push({ id: 'valasztas', icon: 'vote', title: 'Kampányolj a választásra', why: 'Szoros a verseny. Nézd meg, ki nem bízik benned.', go: 'panel:hivatal/kampany' });
  let jam = 0, je = null as null | [number, number]; for (const e of g.net.all()) { const t = g.net.type(e), r = Math.max(t.fwd ? e.vol[0] / (t.cap * t.fwd) : 0, t.back ? e.vol[1] / (t.cap * t.back) : 0); if (r > jam) { jam = r; je = [e.cx, e.cz]; } } if (jam > 1 && je) L.push({ id: 'jam', icon: 'car', title: 'Oldd meg a dugót', why: 'Egy út megtelt. Építsd át szélesebbre, alakíts ki körforgalmat, vagy indíts arra járatot.', go: 'view:forgalom', at: je });
  if (homes || g.pop) { const wants = ZONE_IDS.filter(z => g.open(ZONES[z].unlock) && g.dem[z] > .3 && free[z] < 72).sort((a, b) => g.dem[b] - g.dem[a]).slice(0, 2); for (const z of wants) L.push({ id: `z${z}`, icon: z[0] === 'R' ? 'house' : z[0] === 'C' ? 'store' : z === 'O' ? 'briefcase' : z === 'A' ? 'wheat' : 'factory', title: z[0] === 'R' ? 'Jelölj ki új lakóövezetet' : z[0] === 'C' ? 'Jelölj ki helyet boltoknak' : z === 'O' ? 'Jelölj ki helyet irodáknak' : z === 'A' ? 'Jelölj ki termőföldet' : 'Jelölj ki helyet üzemeknek', why: `Nagy az igény (${Math.round(Math.min(1, g.dem[z]) * 100)}%), és alig maradt szabad telek.`, go: `zone:${z}` }); }
  return L.sort((a, b) => +!!b.urgent - +!!a.urgent);
}
/** At most `max` steps for the "what next" list; there is always at least one. */
export function advise(g: Game, story: { text: string; go?: string }[] = [], max = 3): Step[] {
  const L = needs(g), S: Step[] = story.filter(s => s.go).map((s, i) => ({ id: `goal${i}`, icon: 'star', title: s.text, why: 'Ez a fejezet egyik célja.', go: s.go! })), key = (s: Step) => s.go.startsWith('zone:R') ? 'zone:R' : s.go, seen = new Set<string>(), out: Step[] = [];
  for (const s of [...L.filter(q => q.urgent), ...(L[0]?.id === 'road' ? L : []), ...S, ...L]) { if (seen.has(key(s))) continue; seen.add(key(s)); out.push(s); }
  if (!out.length) { out.push({ id: 'grow', icon: 'trending-up', title: 'Minden rendben, terjeszkedhetsz', why: 'Húzz új utcákat a város szélén, és jelölj ki melléjük övezetet.', go: 'road:lakoutca' }); if (g.pop > 300 && g.hap < 70) out.push({ id: 'nice', icon: 'trees', title: 'Tedd szebbé a várost', why: 'Parkok és fasorok javítják az elégedettséget.', go: 'build:kispark' }); }
  return out.slice(0, max);
}
/** Buildings worth offering now: presents, answers to shortages, then what the latest rank unlocked. */
export function suggest(g: Game): { id: string; why: string }[] {
  const out: { id: string; why: string }[] = [], add = (id: string, why: string) => { if (!out.some(q => q.id === id)) out.push({ id, why }); };
  for (const [id, k] of Object.entries(g.gift)) if (k > 0) add(id, 'Ajándék'); for (const s of needs(g)) if (s.go.startsWith('build:')) add(s.go.slice(6), s.urgent ? 'Sürgős' : 'Kell a városnak');
  const zoned = new Set(['lako', 'keresk', 'iroda', 'ipar']), fresh = Object.values(DEF).filter(d => !zoned.has(d.cat) && g.open(d.unlock) && d.unlock > 0).sort((a, b) => b.unlock - a.unlock); for (const d of fresh) { if (out.length >= 7) break; if (![...g.all()].some(b => b.def === d.id)) add(d.id, 'Új lehetőség'); }
  for (const id of ['kispark', 'szelturbina', 'viztorony', 'ovoda', 'jatszoter']) if (out.length < 6 && g.open(DEF[id].unlock)) add(id, 'Mindig jól jön'); return out.slice(0, 9);
}
/** Load of the busiest road, 1 is full. */
export const worstJam = (g: Game) => { let j = 0; for (const e of g.net.all()) { const t = g.net.type(e); j = Math.max(j, t.fwd ? e.vol[0] / (t.cap * t.fwd) : 0, t.back ? e.vol[1] / (t.cap * t.back) : 0); } return j; };
