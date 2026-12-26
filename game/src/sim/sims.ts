// The player's character as a person: needs, things to do at home and in town, friends, furniture. Pure rules; the pictures are in render/home.ts and render/avatar.ts.
// Everything lives in game.extra.sim and is saved with the city.
import { DEF } from '../data/buildings';
import { Career, DEEDS, LAST, PROFS, topics } from './career';
import { dayOf, hourOf } from './clock';
import { AXIS } from './council';
import type { Citizen, Item } from './folk';
import type { Bld, Game } from './game';

export type Need = 'ehseg' | 'energia' | 'higienia' | 'kedv' | 'tarsasag';
/** `out` is what an hour awake takes, `low` what is said when it runs out. */
export const NEEDS: Record<Need, { name: string; icon: string; out: number; low: string }> = {
  ehseg: { name: 'Jóllakottság', icon: 'soup', out: 5.2, low: 'Éhes vagy' }, energia: { name: 'Energia', icon: 'zap', out: 4.6, low: 'Alig állsz a lábadon' }, higienia: { name: 'Tisztaság', icon: 'shower-head', out: 3.2, low: 'Rád férne egy zuhany' },
  kedv: { name: 'Kikapcsolódás', icon: 'smile', out: 3.4, low: 'Unatkozol' }, tarsasag: { name: 'Társaság', icon: 'users', out: 2.8, low: 'Rég beszéltél valakivel' },
};
export const NEED_IDS = Object.keys(NEEDS) as Need[];

export type Thing = 'agy' | 'huto' | 'tuzhely' | 'asztal' | 'zuhany' | 'mosdo' | 'kanape' | 'tv' | 'gep' | 'polc' | 'tukor' | 'edzo' | 'noveny';
/** Furniture: what a level costs in thousands and what a better one is good for. The first price is 0 for what everybody starts with. */
export const THINGS: Record<Thing, { name: string; icon: string; price: [number, number, number]; plus: string; levels: [string, string, string] }> = {
  agy: { name: 'Ágy', icon: 'bed-double', price: [0, 60, 180], plus: 'Gyorsabban kipihened magad', levels: ['Heverő', 'Franciaágy', 'Boxspring ágy'] }, huto: { name: 'Hűtő', icon: 'refrigerator', price: [0, 45, 130], plus: 'Laktatóbb falatok', levels: ['Kis hűtő', 'Kombinált hűtő', 'Kétajtós hűtő'] },
  tuzhely: { name: 'Konyha', icon: 'cooking-pot', price: [0, 50, 150], plus: 'Jobb ebéd, gyorsabban', levels: ['Gáztűzhely', 'Üveglapos tűzhely', 'Konyhasziget'] }, asztal: { name: 'Étkező', icon: 'utensils', price: [0, 30, 100], plus: 'Az evés a kedvednek is jót tesz', levels: ['Kisasztal', 'Tölgyfa asztal', 'Nagy étkező'] },
  zuhany: { name: 'Fürdő', icon: 'shower-head', price: [0, 40, 120], plus: 'Gyorsabban végzel', levels: ['Zuhanytálca', 'Üvegkabin', 'Esőztető zuhany'] }, mosdo: { name: 'Mosdó', icon: 'droplet', price: [0, 25, 80], plus: 'Reggelre rendbe szed', levels: ['Mosdókagyló', 'Mosdószekrény', 'Dupla mosdó'] },
  kanape: { name: 'Kanapé', icon: 'sofa', price: [0, 45, 140], plus: 'A pihenés energiát is ad', levels: ['Kétszemélyes', 'Háromszemélyes', 'Sarokkanapé'] }, tv: { name: 'Tévé', icon: 'tv', price: [0, 50, 160], plus: 'Jobban kikapcsol', levels: ['Régi tévé', 'Lapos tévé', 'Házimozi'] },
  gep: { name: 'Számítógép', icon: 'monitor', price: [0, 60, 170], plus: 'Többet tudsz meg a városról', levels: ['Laptop', 'Asztali gép', 'Két képernyő'] }, polc: { name: 'Könyvek', icon: 'book-open', price: [0, 30, 90], plus: 'Gyorsabban tanulsz', levels: ['Kis polc', 'Könyvespolc', 'Könyvtárfal'] },
  tukor: { name: 'Tükör', icon: 'mic', price: [0, 20, 70], plus: 'Gyorsabban fejlődik a szónoklatod', levels: ['Falitükör', 'Állótükör', 'Tükör lámpákkal'] }, edzo: { name: 'Edzősarok', icon: 'dumbbell', price: [25, 70, 160], plus: 'Az edzés után tovább bírod', levels: ['Jógaszőnyeg', 'Súlyzók', 'Futópad'] }, noveny: { name: 'Növények', icon: 'leaf', price: [15, 30, 60], plus: 'Otthon lassabban unatkozol', levels: ['Egy cserép', 'Növénysarok', 'Télikert'] },
};
export const THING_IDS = Object.keys(THINGS) as Thing[];
export const WALLS: [string, string][] = [['#e9e2d4', 'Krém'], ['#f1efe9', 'Fehér'], ['#c9d6cf', 'Zsálya'], ['#c3d0dd', 'Kék'], ['#e3c7b4', 'Barack'], ['#d9b8a4', 'Terrakotta'], ['#8fa39a', 'Mélyzöld'], ['#6f7f92', 'Palakék']];
export const FLOORS: [string, string][] = [['#b98a5c', 'Tölgy'], ['#a39a8d', 'Szürke tölgy'], ['#7d5638', 'Dió, halszálka'], ['#a9a59e', 'Öntött beton'], ['#cfc3b0', 'Kőlap']];
export const PAINT = 12;

/** Places where something can be done in town. */
export type Venue = 'kave' | 'park' | 'bolt' | 'iskola' | 'sport' | 'program' | 'hivatal' | 'orvos' | 'munka' | 'haz';
/** One thing to do. `give` is what the whole of it does for the needs, spread over its time. */
export interface Deed { name: string; now: string; icon: string; pose: string; hours: number; give: Partial<Record<Need, number>>; /** at home, with this piece of furniture */ use?: Thing; /** somewhere in town */ at?: Venue[]; cost?: number; lore?: number; speech?: number; /** one of the evening programmes of the career */ job?: string; /** Piece of furniture whose level makes it quicker or better. */ by?: Thing; /** until rested, until called */ open?: boolean }
export const ACTS: Record<string, Deed> = {
  alszik: { name: 'Alvás', now: 'Alszik', icon: 'bed-double', pose: 'alszik', hours: 9, give: { energia: 118 }, use: 'agy', open: true }, szundit: { name: 'Szundítás', now: 'Szundít egyet', icon: 'moon', pose: 'alszik', hours: 1, give: { energia: 18 }, use: 'agy' },
  falat: { name: 'Bekapok valamit', now: 'Eszik pár falatot', icon: 'refrigerator', pose: 'eszik', hours: .35, give: { ehseg: 42 }, use: 'huto', cost: 1 }, foz: { name: 'Főzök valami jót', now: 'Főz', icon: 'cooking-pot', pose: 'foz', hours: .75, give: { kedv: 5 }, use: 'tuzhely', cost: 2 }, eszik: { name: 'Leülök enni', now: 'Eszik', icon: 'utensils', pose: 'eszik', hours: .6, give: { ehseg: 88, kedv: 6 }, use: 'asztal' },
  zuhany: { name: 'Zuhanyozás', now: 'Zuhanyozik', icon: 'shower-head', pose: 'zuhany', hours: .5, give: { higienia: 90, energia: 3 }, use: 'zuhany' }, mosdo: { name: 'Fogmosás, frissítő', now: 'Mosakszik', icon: 'droplet', pose: 'mosdo', hours: .15, give: { higienia: 22 }, use: 'mosdo' },
  tv: { name: 'Tévézés', now: 'Tévézik', icon: 'tv', pose: 'tv', hours: 1.2, give: { kedv: 34 }, use: 'kanape', by: 'tv' }, heverek: { name: 'Heverészés', now: 'Heverészik', icon: 'sofa', pose: 'tv', hours: 1, give: { kedv: 12, energia: 9 }, use: 'kanape' },
  hirek: { name: 'Városi hírek', now: 'A városi híreket olvassa', icon: 'newspaper', pose: 'gepel', hours: .7, give: { kedv: 6 }, use: 'gep', lore: .12 }, jatek: { name: 'Játék a gépen', now: 'Játszik a gépen', icon: 'monitor', pose: 'gepel', hours: 1.2, give: { kedv: 38, tarsasag: 4 }, use: 'gep' }, level: { name: 'Olvasói levél írása', now: 'Olvasói levelet ír', icon: 'pencil', pose: 'gepel', hours: LAST, give: {}, use: 'gep', job: 'lap' },
  olvas: { name: 'Olvasás', now: 'Olvas', icon: 'book-open', pose: 'olvas', hours: 1.2, give: { kedv: 16 }, use: 'polc', lore: .22 }, beszed: { name: 'Beszéd gyakorlása', now: 'A beszédét gyakorolja', icon: 'mic', pose: 'szonok', hours: .8, give: { kedv: -2 }, use: 'tukor', speech: .2 }, edz: { name: 'Edzés', now: 'Edz', icon: 'dumbbell', pose: 'edz', hours: .8, give: { kedv: 20, energia: -9, higienia: -16 }, use: 'edzo' },
  locsol: { name: 'Növények gondozása', now: 'A növényeit gondozza', icon: 'leaf', pose: 'dolgozik', hours: .3, give: { kedv: 12 }, use: 'noveny' }, pihen: { name: 'Nyugodt este', now: 'Pihen', icon: 'moon', pose: 'tv', hours: LAST, give: { kedv: 20, energia: 14 }, use: 'kanape', job: 'pihen' },
  kave: { name: 'Kávé', now: 'Kávézik', icon: 'coffee', pose: 'iszik', hours: .5, give: { energia: 14, kedv: 12, tarsasag: 7 }, at: ['kave'], cost: 1 }, vacsora: { name: 'Vacsora', now: 'Beült enni', icon: 'utensils', pose: 'eszik', hours: .9, give: { ehseg: 90, kedv: 18, tarsasag: 8 }, at: ['kave'], cost: 5 }, szomszed: { name: 'Beszélgetés a helyiekkel', now: 'A helyiekkel beszélget', icon: 'message-circle', pose: 'beszel', hours: LAST, give: { tarsasag: 42, kedv: 8 }, at: ['kave', 'park'], job: 'szomszed' },
  pad: { name: 'Pihenés a padon', now: 'A padon ül', icon: 'trees', pose: 'ul', hours: .7, give: { kedv: 20, energia: 7 }, at: ['park'] }, fut: { name: 'Futás', now: 'Fut', icon: 'footprints', pose: 'jar', hours: .8, give: { kedv: 24, energia: -12, higienia: -20 }, at: ['park'] }, alairas: { name: 'Aláírásgyűjtés', now: 'Aláírásokat gyűjt', icon: 'pencil', pose: 'beszel', hours: LAST, give: { tarsasag: 22 }, at: ['park', 'bolt'], job: 'alairas' }, forum: { name: 'Utcafórum', now: 'Fórumot tart', icon: 'megaphone', pose: 'szonok', hours: LAST, give: { tarsasag: 26 }, at: ['park', 'hivatal'], job: 'forum' },
  vasarol: { name: 'Vásárlás', now: 'Vásárol', icon: 'store', pose: 'int', hours: .6, give: { kedv: 24 }, at: ['bolt'], cost: 8 }, tanul: { name: 'Esti tanfolyam', now: 'Tanul', icon: 'school', pose: 'olvas', hours: LAST, give: { tarsasag: 14 }, at: ['iskola'], job: 'tanul' }, onkent: { name: 'Önkéntes munka', now: 'Önkénteskedik', icon: 'hand', pose: 'dolgozik', hours: LAST, give: { tarsasag: 30, kedv: 8, energia: -6 }, at: ['iskola', 'orvos', 'park'], job: 'onkentes' },
  meccs: { name: 'Sport a többiekkel', now: 'Sportol', icon: 'trophy', pose: 'edz', hours: 1.1, give: { kedv: 34, tarsasag: 24, energia: -14, higienia: -26 }, at: ['sport'], cost: 2 }, kiallitas: { name: 'Körülnézek', now: 'Szórakozik', icon: 'star', pose: 'int', hours: 1.3, give: { kedv: 42, tarsasag: 8 }, at: ['program'], cost: 5 }, szonok: { name: 'Vitakör', now: 'A vitakörben van', icon: 'mic', pose: 'szonok', hours: LAST, give: { tarsasag: 26 }, at: ['program', 'hivatal', 'kave'], job: 'szonok' },
  ules: { name: 'Beülök a testületi terembe', now: 'A nézőtéren ül', icon: 'landmark', pose: 'ul', hours: 1, give: { kedv: -3 }, at: ['hivatal'], lore: .3 }, tulora: { name: 'Túlóra', now: 'Túlórázik', icon: 'coins', pose: 'gepel', hours: LAST, give: { kedv: -6 }, at: ['munka'], job: 'tulora' },
};
/** Ways of talking to somebody. `p` is the chance that it goes well. */
export interface Talk { name: string; now: string; icon: string; hours: number; rel: number; bad: number; p: number; give: Partial<Record<Need, number>>; from?: number; known?: number; trust?: number; pose: string }
export const TALKS: Record<string, Talk> = {
  koszon: { name: 'Köszönés', now: 'Köszön', icon: 'hand', hours: .06, rel: 2.5, bad: 0, p: 1, give: { tarsasag: 3 }, known: .3, pose: 'int' }, beszel: { name: 'Beszélgetés', now: 'Beszélget', icon: 'message-circle', hours: .4, rel: 6, bad: 1, p: .9, give: { tarsasag: 20, kedv: 5 }, known: .4, trust: .15, pose: 'beszel' }, viccel: { name: 'Viccelődés', now: 'Viccelődik', icon: 'smile', hours: .25, rel: 8, bad: -5, p: .68, give: { tarsasag: 12, kedv: 12 }, pose: 'orul' },
  gondja: { name: 'Mi bántja?', now: 'Meghallgatja a gondjait', icon: 'heart', hours: .35, rel: 5, bad: 2, p: .85, give: { tarsasag: 12 }, trust: .5, pose: 'beszel' }, politika: { name: 'Politika', now: 'Politikáról beszélget', icon: 'landmark', hours: .4, rel: 7, bad: -7, p: .5, give: { tarsasag: 12 }, known: .8, trust: .2, pose: 'szonok' },
  meghiv: { name: 'Meghívom magamhoz', now: 'Meghívja', icon: 'house', hours: .08, rel: 3, bad: 0, p: 1, give: {}, from: 18, pose: 'beszel' }, csatlakozz: { name: 'Csatlakozz hozzám!', now: 'Maga mellé hívja', icon: 'user-plus', hours: .4, rel: 3, bad: -3, p: 1, give: { tarsasag: 8 }, from: 28, pose: 'beszel' },
};
export const bond = (v: number) => v < -20 ? 'nem kedvel' : v < -4 ? 'hűvös viszony' : v < 6 ? 'alig ismer' : v < 28 ? 'ismerős' : v < 55 ? 'haver' : v < 82 ? 'barát' : 'legjobb barát';

export interface Cmd { id: string; /** Building. */ b?: number; /** Resident to talk to; `id` is the way of talking then. */ who?: number }
export interface Job extends Cmd { t0: number; t1: number; kind: 'tesz' | 'beszel' | 'ut' | 'koteles'; say?: string; /** Nobody told the character to do it. */ self?: boolean; /** On foot in front of the camera: ends on arrival. */ foot?: boolean }
export interface SimState {
  needs: Record<Need, number>; /** Building the character is in; 0 is out of doors. */ at: number; job?: Job; queue: Cmd[]; /** Friendship, day of the last talk and number of talks on it. */ rel: Record<number, [number, number, number]>; own: Record<Thing, number>; wall: number; floor: number; h: number; /** Since when there is nothing to do. */ idle: number; auto: boolean; guests: number[]; leave: number; wish?: { id: string; day: number }; wishes: number; /** Day off taken in this week. */ off: number; day: number; warn: number; /** Hints shown so far. */ coach?: number;
}
export type Tale = { text: string; kind: 'jo' | 'info' | 'baj'; go?: string };
const clamp = (v: number, a = 0, b = 100) => v < a ? a : v > b ? b : v;
const WISHES: [string, string][] = [['olvas', 'Olvass egy kicsit'], ['zuhany', 'Vegyél egy jó zuhanyt'], ['eszik', 'Főzz magadnak, és ülj le enni'], ['kave', 'Igyál egy kávét a városban'], ['pad', 'Ülj ki a parkba'], ['beszel', 'Beszélgess valakivel'], ['viccel', 'Nevettess meg valakit'], ['jatek', 'Játssz egyet a gépen'], ['tv', 'Nézz meg egy filmet'], ['beszed', 'Gyakorold a beszédedet a tükör előtt'], ['vacsora', 'Vacsorázz egyszer házon kívül'], ['vasarol', 'Vegyél magadnak valamit'], ['gondja', 'Hallgass meg valakit']];

export class Sim {
  news: Tale[] = []; /** The camera shows the street and the character can walk there: starts the walk, or says that it cannot. */ walk?: (b: number) => boolean; private spots = { h: -1, v: new Map<Venue, Bld[]>() };
  constructor(public g: Game, public k: Career) {
    const c = k.citizen; if (!c) return; g.extra.sim ??= Sim.fresh(g, c); const s = this.s; if (s.h > g.clock || g.clock - s.h > 2) s.h = g.clock; if (s.job && !(s.job.t1 >= g.clock)) s.job = undefined; if (s.job?.foot) { s.job.foot = undefined; s.job.t1 = Math.min(s.job.t1, g.clock + .3); }
    if (s.at && !g.blds[s.at]) s.at = c.home; k.mood = () => .7 + .45 * this.mood / 100; k.bond = i => s.rel[i]?.[0] ?? 0; g.folk.live = () => this.item();
  }
  static fresh(g: Game, c: Citizen): SimState { const own = Object.fromEntries(THING_IDS.map(t => [t, THINGS[t].price[0] ? 0 : 1])) as Record<Thing, number>; return { needs: { ehseg: 64, energia: 86, higienia: 70, kedv: 62, tarsasag: 46 }, at: c.home, queue: [], rel: {}, own, wall: 0, floor: 0, h: g.clock, idle: g.clock, auto: true, guests: [], leave: 0, wishes: 0, off: -1, day: dayOf(g.clock), warn: -1 }; }
  get s(): SimState { return this.g.extra.sim as SimState; }
  get ok() { return !!this.g.extra.sim && !!this.k.citizen; }
  get home() { return this.k.citizen!.home; }
  get atHome() { return this.s.at === this.home; }
  get purse() { return this.k.s?.purse ?? 1e6; }
  private pay(v: number) { if (this.k.s) this.k.s.purse -= v; }
  /** 0 to 100; the worst need counts more than the rest. */
  get mood() { const N = NEED_IDS.map(n => this.s.needs[n]); return clamp(N.reduce((a, b) => a + b, 0) / N.length * .62 + Math.min(...N) * .38 + this.comfort * .5); }
  get feels(): string { const m = this.mood, low = NEED_IDS.filter(n => this.s.needs[n] < 22).sort((a, b) => this.s.needs[a] - this.s.needs[b])[0]; return low ? NEEDS[low].low : m > 80 ? 'Ragyogó kedvedben vagy' : m > 62 ? 'Jól érzed magad' : m > 42 ? 'Megvagy' : 'Rossz napod van'; }
  /** How well furnished the home is. */
  get comfort() { let n = 0; for (const t of THING_IDS) n += Math.max(0, this.s.own[t] - (THINGS[t].price[0] ? 0 : 1)); return n; }

  // ---- places ------------------------------------------------------------------------
  kinds(b: Bld): Venue[] { const d = DEF[b.def], v = d.stats.svc?.[0], L: Venue[] = [], me = this.k.citizen; if (b.built < 1 || b.dead || b.off) return L; if (/kave|etterem|pekseg|klub/.test(b.def)) L.push('kave'); if (v === 'park') L.push('park'); if (d.stats.shop && !/kave|etterem|klub|mozi/.test(b.def)) L.push('bolt'); if (v === 'alap' || v === 'kozep' || v === 'felso') L.push('iskola'); if (/sport|stadion|uszoda/.test(b.def)) L.push('sport'); if (/mozi|opera|muzeum|klub|konyvtar|plaza|oriaskerek|allatkert/.test(b.def)) L.push('program'); if (/varoshaza|hivatal/.test(b.def)) L.push('hivatal'); if (v === 'egeszseg') L.push('orvos'); if (me && b.id === me.job) L.push('munka'); if (b.pop > .5) L.push('haz'); return L; }
  /** Buildings of a kind, the nearest first. */
  near(v: Venue): Bld[] { const h = Math.floor(this.g.clock); if (this.spots.h !== h) { const m = new Map<Venue, Bld[]>(); for (const b of this.g.all()) for (const k of this.kinds(b)) { const L = m.get(k); if (L) L.push(b); else m.set(k, [b]); } this.spots = { h, v: m }; } const o = this.g.blds[this.s.at] ?? this.g.blds[this.home]; return [...this.spots.v.get(v) ?? []].filter(b => !b.dead).sort((a, b) => o ? Math.hypot(a.x - o.x, a.z - o.z) - Math.hypot(b.x - o.x, b.z - o.z) : 0); }
  /** What can be done in a building. */
  offers(b: Bld): string[] { if (b.id === this.home) return []; const K = this.kinds(b); return Object.keys(ACTS).filter(a => ACTS[a].at?.some(v => K.includes(v)) && (!ACTS[a].job || this.k.boss) && !(a === 'vacsora' && b.def === 'pekseg')); }
  /** Residents who are in a building now, apart from the character. */
  inside(b: number): Citizen[] { const F = this.g.folk, me = this.k.me!.id; return b === this.home ? this.s.guests.map(i => F.get(i)).filter((c): c is Citizen => !!c) : F.s.L.filter(c => c.id !== me && F.age(c) >= 14 && F.now(c).at === b && !F.now(c).way && F.now(c).act !== 'alszik'); }
  /** What can be done at a piece of furniture. */
  uses(t: Thing): string[] { return Object.keys(ACTS).filter(a => ACTS[a].use === t && a !== 'eszik' && (!ACTS[a].job || this.k.boss)); }

  // ---- duties ---------------------------------------------------------------------------
  /** Work, sittings and what is in the diary: today's, from now on. */
  duties(): { id: string; b: number; from: number; to: number; say: string }[] { const c = this.k.citizen!, g = this.g, d = dayOf(g.clock) * 24, P = g.folk.plan(c); return P.map((q, i) => ({ id: q.act === 'munka' && !q.say ? 'munka' : 'program', b: q.at, from: d + q.from, to: d + (P[i + 1]?.from ?? 24), say: q.say ?? 'Dolgozik', act: q.act })).filter(q => (q.act === 'munka' || q.say !== 'Dolgozik') && q.to > g.clock + .05 && !(this.s.off === dayOf(g.clock) && q.id === 'munka')); }
  private walkTime(b: number) { const A = this.g.blds[this.s.at] ?? this.g.blds[this.home], B = this.g.blds[b]; return A && B && A !== B ? Math.min(.6, .2 + Math.hypot(A.x - B.x, A.z - B.z) / 2600) : .2; }
  /** Stays away from work today: once a week, and it is not paid. */
  dayOff(): string | null { const s = this.s, d = dayOf(this.g.clock), q = this.duties().find(q => q.id === 'munka'); if (!q) return 'Ma már nem kell dolgoznod'; if (s.off >= d - d % 7) return 'Ezen a héten már voltál szabadságon'; s.off = d; const p = this.k.s && this.k.me ? PROFS[this.k.me.prof].pay : 0; if (p) this.k.s!.purse = Math.max(0, this.k.s!.purse - p); if (s.job?.kind === 'koteles') this.end(true); return null; }

  // ---- orders ------------------------------------------------------------------------------
  /** Why something cannot be done now, or null. */
  bar(q: Cmd): string | null {
    const s = this.s, g = this.g; if (q.who) { const T = TALKS[q.id], c = g.folk.get(q.who); if (!T || !c) return 'Nincs itt'; if (g.folk.age(c) < 14 && q.id !== 'koszon') return 'Még gyerek, elég egy köszönés'; if ((s.rel[q.who]?.[0] ?? 0) < (T.from ?? -999)) return 'Ehhez jobban meg kell ismerni'; if (q.id === 'csatlakozz') { if (!this.k.s) return 'Már te vagy a polgármester'; if (this.k.s.members.includes(q.who)) return 'Már veled van'; if (this.k.s.members.length >= this.k.limit()) return 'Előbb ismerjenek meg többen'; if (dayOf(g.clock) - (this.k.s.did[`n${q.who}`] ?? -9) <= 3) return 'Nemrég mondott nemet'; } if (q.id === 'meghiv' && (s.guests.length > 2 || hourOf(g.clock) > 21.5)) return 'Most nem alkalmas'; return null; }
    const A = ACTS[q.id]; if (!A) return q.id === 'megy' ? null : 'Ilyet nem lehet'; if (A.use && !s.own[A.use]) return `Ehhez kell: ${THINGS[A.use].name.toLowerCase()}`; if (A.cost && this.purse < A.cost) return `${A.cost} E Ft kell hozzá`; if (A.job) { const w = this.k.busy(A.job); if (w) return w; const n = this.duties().find(d => d.from > g.clock); if (n && g.clock + this.walkTime(q.b ?? this.home) + A.hours > n.from - .1) return n.id === 'munka' ? 'Nem érnél be a munkába' : 'Közben másik programod van'; }
    if (s.needs.energia < 8 && A.pose !== 'alszik' && !A.give.ehseg && A.use !== 'kanape') return 'Túl fáradt vagy ehhez'; return null;
  }
  /** Tells the character to do something: at once if there is nothing else, after the rest otherwise. */
  order(q: Cmd, now = false): string | null {
    const s = this.s, why = this.bar(q); if (why) return why; if (s.job?.kind === 'koteles') return s.job.id === 'munka' ? 'Dolgozol. Munka után ráérsz.' : 'Most programod van'; if (q.id === 'foz') { if (s.queue.length > 4) return 'Ennyi mindent nem jegyzel meg'; }
    if (s.queue.length > 4) return 'Ennyi mindent nem jegyzel meg'; if (now || s.job?.self) { this.end(true); s.queue.length = 0; } s.queue.push({ ...q }); if (q.id === 'foz') s.queue.push({ id: 'eszik' }); if (!s.job) this.next(); return null;
  }
  /** Stops what is being done; i leaves out a later order. */
  stop(i = -1) { const s = this.s; if (i >= 0) { s.queue.splice(i, 1); return; } if (s.job && s.job.kind !== 'koteles') { this.end(true); this.next(); } }
  /** The way to somewhere has been walked in front of the camera. */
  arrive() { const j = this.s.job; if (j?.kind === 'ut') { this.s.at = j.b!; this.s.job = undefined; this.next(); } }
  /** Out into the street, or stopped on the way. */
  leave() { this.end(true); this.s.queue.length = 0; this.s.at = 0; }
  private next(): void {
    const s = this.s, g = this.g, q = s.queue[0]; s.idle = g.clock; if (!q || s.job) return; if (q.who) { s.queue.shift(); const T = TALKS[q.id], p = this.bar(q); if (p) { this.tell(p, 'info'); return this.next(); } s.job = { ...q, kind: 'beszel', t0: g.clock, t1: g.clock + T.hours }; return; }
    const A = ACTS[q.id], b = q.b ?? this.home; if (!g.blds[b] || !(b === s.at || this.go(b))) { s.queue.shift(); return this.next(); } if (b !== s.at) return; s.queue.shift(); if (!A) return this.next(); const why = this.bar(q); if (why) { this.tell(why, 'info'); return this.next(); }
    if (A.cost) this.pay(A.cost); if (A.job) this.k.begin(A.job); const f = this.better(q.id); s.job = { ...q, kind: 'tesz', t0: g.clock, t1: g.clock + A.hours / (A.use === 'tuzhely' || A.use === 'zuhany' ? f : 1), say: A.now };
  }
  /** Sets out for a building. */
  private go(b: number): boolean { const s = this.s, g = this.g; if (!g.blds[b]) return false; const t = this.walkTime(b), foot = !!this.walk?.(b); s.job = { id: 'ut', b, kind: 'ut', t0: g.clock, t1: g.clock + (foot ? 4 : t), foot: foot || undefined, say: b === this.home ? 'Hazafelé tart' : 'Úton van' }; if (s.at === this.home) this.part(); return true; }
  /** The effect of better furniture, 1 to 1.6. */
  better(id: string): number { const A = ACTS[id], t = A?.by ?? A?.use; return t ? 1 + .3 * Math.max(0, this.s.own[t] - 1) : 1; }
  buy(t: Thing): string | null { const s = this.s, n = s.own[t]; if (n > 2) return 'Ennél jobb nincs'; const p = THINGS[t].price[n]; if (this.purse < p) return `${p} E Ft kell hozzá`; this.pay(p); s.own[t]++; s.needs.kedv = clamp(s.needs.kedv + 14); this.k.note?.(`Új otthon: ${THINGS[t].levels[n].toLowerCase()}`); return null; }
  repaint(what: 'wall' | 'floor', i: number): string | null { if (this.s[what] === i) return null; if (this.purse < PAINT) return `${PAINT} E Ft kell hozzá`; this.pay(PAINT); this.s[what] = i; return null; }
  /** A get-together at home with those who like the character best. */
  party(): string | null { const s = this.s, F = this.g.folk, L = this.friends(28).slice(0, 4); if (!this.atHome) return 'Ehhez otthon kell lenned'; if (L.length < 2) return 'Legalább két haver kell hozzá'; if (this.purse < 15) return '15 E Ft kell hozzá'; const h = hourOf(this.g.clock); if (h < 12 || h > 21) return 'Délután vagy este érdemes'; if (s.job?.kind === 'koteles') return 'Most programod van'; this.pay(15); s.guests = L.map(c => c.id); s.leave = this.g.clock + 3; for (const c of L) { this.bind(c.id, 6); F.mark(c, `Vendégségben volt nála: ${this.k.me!.name}`); } this.k.s && this.k.gain(1.5, .8); this.tell(`Megjöttek a vendégek: ${L.map(c => c.name).join(', ')}.`, 'jo'); return null; }
  friends(from = 6): Citizen[] { const s = this.s, F = this.g.folk; return Object.entries(s.rel).filter(([, v]) => v[0] >= from).sort((a, b) => b[1][0] - a[1][0]).map(([i]) => F.get(+i)).filter((c): c is Citizen => !!c); }
  phone(id: number): string | null { const s = this.s, r = s.rel[id], d = dayOf(this.g.clock); if (!r) return 'Nincs meg a száma'; if (s.job?.kind === 'koteles') return 'Most nem telefonálhatsz'; if (r[1] === d && r[2] > 2) return 'Ma már eleget beszéltetek'; this.bind(id, 2.5); s.needs.tarsasag = clamp(s.needs.tarsasag + 9); return null; }
  private bind(id: number, v: number) { const s = this.s, d = dayOf(this.g.clock), r = s.rel[id] ??= [0, d, 0]; if (r[1] !== d) { r[1] = d; r[2] = 0; } const k = v > 0 ? 1 / (1 + r[2] * .45) * (1 - Math.max(0, r[0]) / 130) : 1; r[2]++; r[0] = clamp(r[0] + v * k, -60, 100); return v * k; }
  private part() { const s = this.s; if (s.guests.length) { s.guests = []; s.leave = 0; } }
  private tell(text: string, kind: Tale['kind'] = 'jo', go?: string) { this.news.push({ text, kind, go }); }

  // ---- time -----------------------------------------------------------------------------------
  private last = 1;
  /** Called after every step of the simulation. */
  tick() {
    if (!this.ok) return; const g = this.g, s = this.s, now = g.clock, dt = Math.min(1, now - s.h); if (dt <= 0) return; s.h = now; const d = dayOf(now), h = hourOf(now), j = s.job; if (d !== s.day) { s.day = d; this.dawn(); }
    this.live(j, dt);
    // duties call
    const u = this.duties()[0]; if (u && j?.kind !== 'koteles') { const lead = s.at === u.b ? 0 : this.walkTime(u.b); if (now >= u.from - lead - .02) { if (!(j?.kind === 'ut' && j.b === u.b)) { this.end(true); s.queue.length = 0; if (s.at !== u.b) { this.part(); s.job = { id: 'ut', b: u.b, kind: 'ut', t0: now, t1: Math.max(now + .1, u.from), say: u.id === 'munka' ? 'Munkába megy' : 'Programra megy' }; } } if (s.at === u.b) s.job = { id: u.id, b: u.b, kind: 'koteles', t0: now, t1: u.to, say: u.say }; } else if (u.id === 'munka' && now > u.from - lead - .6 && s.warn !== d && !this.k.s?.shift) s.warn = d; }
    if (s.guests.length && now > s.leave) { this.tell(s.guests.length > 1 ? 'Hazamentek a vendégek.' : `${g.folk.get(s.guests[0])?.name ?? 'A vendéged'} hazament.`, 'info'); this.part(); }
    if (s.job && now >= s.job.t1) this.end(false); if (!s.job) { if (s.queue.length) this.next(); else this.idle(h); } const J = s.job as Job | undefined, bed = J?.id === 'alszik' || (J?.kind === 'ut' && J.b === this.home && s.queue[0]?.id === 'alszik'); if (s.needs.energia <= 1 && J?.kind !== 'koteles' && !bed) { this.end(true); s.queue = [{ id: 'alszik' }]; this.tell(this.atHome ? 'Kidőltél a fáradtságtól. Pihenj többet!' : 'Alig állsz a lábadon, hazaindultál aludni. Pihenj többet!', 'baj'); this.next(); }
  }
  /** What the current activity does to the needs in dt hours. */
  private live(j: Job | undefined, dt: number) {
    const s = this.s, N = s.needs, sleep = j?.id === 'alszik' || j?.id === 'szundit', work = j?.kind === 'koteles'; for (const n of NEED_IDS) N[n] -= NEEDS[n].out * dt * (sleep ? n === 'energia' ? 0 : .38 : n === 'kedv' && this.atHome ? 1 - s.own.noveny * .1 : 1);
    if (work) { N.kedv -= .8 * dt; N.tarsasag += (this.k.s?.shift === 'beszel' || !this.k.s?.shift ? 4.6 : 2.4) * dt; const h = hourOf(this.g.clock); if (h >= 12 && h < 13) N.ehseg += 48 * dt; if (j!.id !== 'munka') { N.tarsasag += 9 * dt; } }
    if (s.guests.length && this.atHome) { N.tarsasag += 11 * dt; N.kedv += 4 * dt; }
    const A = j && j.kind === 'tesz' ? ACTS[j.id] : j?.kind === 'beszel' ? TALKS[j.id] : undefined; if (A) { const T = Math.max(.01, j!.t1 - j!.t0), f = j!.kind === 'tesz' ? this.better(j!.id) : 1; for (const [n, v] of Object.entries(A.give)) N[n as Need] += (v > 0 ? v * (j!.kind === 'tesz' && (A as Deed).use !== 'tuzhely' ? f : 1) : v) * dt / T; if (j!.id === 'eszik') N.kedv += (s.own.asztal - 1) * 5 * dt / T; if (j!.id === 'heverek' || j!.id === 'tv') N.energia += (s.own.kanape - 1) * 4 * dt; if (j!.id === 'edz') N.energia += (s.own.edzo - 1) * 3 * dt / T; }
    for (const n of NEED_IDS) N[n] = clamp(N[n]); if (j?.id === 'alszik' && this.rested()) j.t1 = this.g.clock;
  }
  private rested(): boolean { const u = this.duties().find(q => q.from > this.g.clock), h = hourOf(this.g.clock); if (u && u.from - this.g.clock < 1.25 + this.walkTime(u.b) - .2 && this.s.needs.energia > 25) return true; return this.s.needs.energia > 98 && h > 5.5 && h < 21; }
  /** Finishes or breaks off what is being done. */
  private end(cut: boolean) {
    const s = this.s, j = s.job; if (!j) return; s.job = undefined; s.idle = this.g.clock; if (j.kind === 'ut') { if (!cut) s.at = j.b!; return; } const done = (this.g.clock - j.t0) / Math.max(.01, j.t1 - j.t0);
    if (j.kind === 'tesz') { const A = ACTS[j.id], f = this.better(j.id) * Math.min(1, done), S = this.k.s; if (A.job) { if (cut && done < .95) { this.k.giveUp(A.job); this.tell(`${A.name}: abbahagytad.`, 'info'); } else this.k.finish(A.job); } if (S && !cut) { if (A.lore) S.lore = Math.min(10, S.lore + A.lore * f); if (A.speech) S.speech = Math.min(10, S.speech + A.speech * f); } if (!cut) this.wished(j.id); }
    else if (j.kind === 'beszel' && !cut) this.talked(j); else if (j.kind === 'koteles' && !cut && !s.queue.length) this.go2(this.home);
  }
  private go2(b: number) { const s = this.s; if (s.at !== b) s.job = { id: 'ut', b, kind: 'ut', t0: this.g.clock, t1: this.g.clock + this.walkTime(b), say: 'Hazafelé tart', self: true }; }
  private wished(id: string) { const s = this.s; if (s.wish?.id !== id) return; s.wish = undefined; s.wishes++; s.needs.kedv = clamp(s.needs.kedv + 18); if (this.k.s) this.k.gain(.5, .5); this.tell('Teljesült, amire vágytál. Jobb kedved lett.', 'jo'); }
  get wish(): string { const w = this.s.wish; return w ? WISHES.find(q => q[0] === w.id)?.[1] ?? '' : ''; }
  private talked(j: Job) {
    const s = this.s, g = this.g, F = g.folk, c = F.get(j.who); if (!c) return; const T = TALKS[j.id], S = this.k.s, first = !s.rel[c.id], care = F.habit(c).care, lean = this.k.party?.lean[care] ?? .4, p = j.id === 'politika' ? clamp(50 + lean * 22, 12, 92) / 100 : T.p + (F.habit(c).cheer - .5) * .2 + (s.rel[c.id]?.[0] ?? 0) * .002 + (S?.speech ?? 0) * .01, ok = this.dice() < p, v = this.bind(c.id, ok ? T.rel : T.bad), k = 1 / Math.max(1, s.rel[c.id][2] * .8); if (S) this.k.gain((T.known ?? 0) * k + (first ? .5 : 0), ok ? (T.trust ?? 0) * k : 0);
    this.wished(j.id); if (j.id === 'meghiv') { if (!s.guests.includes(c.id)) s.guests.push(c.id); s.leave = Math.min(Math.floor(g.clock / 24) * 24 + 22.7, g.clock + 2.6); this.tell(`${c.name} szívesen átugrik hozzád.`, 'jo'); if (!this.atHome) { s.queue.unshift({ id: 'megy', b: this.home }); } return; }
    if (j.id === 'csatlakozz') { const r = this.k.invite(c); this.tell(r.text, r.ok ? 'jo' : 'info'); return; }
    const say = j.id === 'gondja' ? `${c.name}: „${F.mood(c).why[0]}”` : j.id === 'politika' ? ok ? `${c.name} egyetért veled. Fontos neki: ${AXIS[care]}.` : `${c.name} mást gondol. Fontos neki: ${AXIS[care]}.` : j.id === 'viccel' ? ok ? `${c.name} jót nevetett.` : `${c.name} nem értette a viccet.` : j.id === 'koszon' ? '' : this.one([`Jót beszélgettél vele: ${c.name}.`, `${c.name} elmesélte, hogy szereti: ${F.habit(c).hobby}.`, topics(g)[0] ? `${c.name} szerint a legnagyobb baj: ${topics(g)[0].name.toLowerCase()}.` : `${c.name} örült neked.`]); if (say) this.tell(say, v >= 0 ? 'jo' : 'info', `folk:ki:${c.id}`);
  }
  private n = 0; private dice() { this.n = (Math.imul(this.n ^ Math.floor(this.g.clock * 971) ^ this.s.wishes * 7919, 1664525) + 1013904223) >>> 0; return this.n / 4294967296; }
  private one<T>(L: readonly T[]): T { return L[Math.floor(this.dice() * L.length)]; }
  private dawn() { const s = this.s, L = Object.entries(s.rel); for (const [i, r] of L) { if (!this.g.folk.get(+i)) delete s.rel[+i]; else if (s.day - r[1] > 2) r[0] -= Math.sign(r[0]) * Math.min(Math.abs(r[0]), .7); } if (!s.wish || s.day - s.wish.day > 1) { const W = WISHES.filter(([i]) => !(ACTS[i]?.at && !ACTS[i].at!.some(v => this.near(v).length))); s.wish = { id: this.one(W)[0], day: s.day }; } }

  /** With nothing to do, the character looks after themselves. */
  private idle(h: number) {
    const s = this.s, g = this.g, t = g.clock - s.idle; if (!s.auto) return; const N = s.needs, night = h >= 22.4 || h < 5.4, self = (id: string) => { if (this.bar({ id })) return false; s.queue = [{ id }]; if (id === 'foz') s.queue.push({ id: 'eszik' }); this.next(); if (s.job) s.job.self = true; return true; };
    if (night && t > .15 && N.energia < 92) { self('alszik'); return; } if (t < (this.atHome ? .3 : 1.2)) return; if (!this.atHome) { this.go2(this.home); return; }
    const u = this.duties().find(q => q.from > g.clock), room = u ? u.from - g.clock - this.walkTime(u.b) : 9, by = NEED_IDS.filter(n => n !== 'tarsasag').sort((a, b) => N[a] - N[b]); for (const n of by) { if (N[n] > (n === 'energia' ? 26 : 66)) continue; const id = n === 'ehseg' ? room > 1.6 && N.ehseg < 50 && h > 9 ? 'foz' : 'falat' : n === 'higienia' ? 'zuhany' : n === 'kedv' ? room > 1.3 ? ['tv', 'olvas', 'jatek'][dayOf(g.clock) % 3] : '' : 'szundit'; if (id && self(id)) return; } if (t > 1 && room > 1.3) self('heverek');
  }
  /** Where the character is, the way other residents are described. */
  item(): Item & { way: boolean } { const s = this.s, j = s.job, w = j?.kind === 'ut'; return { from: 0, act: j?.id === 'alszik' ? 'alszik' : j?.id === 'munka' ? 'munka' : this.atHome ? 'otthon' : j?.id === 'meccs' ? 'sport' : j?.id === 'kave' || j?.id === 'vacsora' ? 'kave' : j?.id === 'pad' ? 'seta' : 'program', at: s.at, say: j ? j.kind === 'beszel' ? TALKS[j.id].now : j.say : this.atHome ? 'Otthon van' : 'A városban jár', way: w }; }
  /** What the character is doing, for the status line. */
  get doing(): { text: string; icon: string; part: number; left: number } { const s = this.s, j = s.job, now = this.g.clock; if (!j) return { text: this.atHome ? 'Ráérsz' : s.at ? 'Itt vagy, ráérsz' : 'Az utcán vagy', icon: 'sparkles', part: 0, left: 0 }; const D = DEEDS as Record<string, { say: string; icon: string }>, i = j.kind === 'beszel' ? TALKS[j.id].icon : j.kind === 'ut' ? 'footprints' : j.kind === 'koteles' ? j.id === 'munka' ? 'briefcase' : Object.values(D).find(q => q.say === j.say)?.icon ?? 'landmark' : ACTS[j.id].icon; return { text: j.kind === 'beszel' ? TALKS[j.id].now : j.say ?? '', icon: i, part: j.foot ? 0 : clamp((now - j.t0) / Math.max(.01, j.t1 - j.t0), 0, 1), left: j.foot || ACTS[j.id]?.open ? 0 : j.t1 - now }; }
}
