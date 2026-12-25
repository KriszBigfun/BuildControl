// The people of the town who have a name: where they live and work, what they do all day, how they grow up, marry, retire and die.
// They are a sample of the population. Everything lives in game.extra.folk; it has dice of its own, so the rest of the simulation runs the same with or without it.
import { DEF } from '../data/buildings';
import { draws, type Look, type Sex, type Who } from '../render/looks';
import { dayOf, hourOf, seasonOf } from './clock';
import type { Axis } from './council';
import type { Bld, Game } from './game';

/** Years a person ages in a day of the calendar. */
export const LIFE = .5;
export const WEEK = ['hétfő', 'kedd', 'szerda', 'csütörtök', 'péntek', 'szombat', 'vasárnap'];
export const weekday = (clock: number) => dayOf(clock) % 7;
export const weekend = (clock: number) => weekday(clock) > 4;
export interface Citizen { id: number; seed: number; sex: Sex; name: string; /** Day of birth; most were born before the town was founded. */ born: number; home: number; job: number; mate?: number; kids?: number[]; /** Came to town on this day. */ since: number; /** What has happened to them. */ log: [number, string][]; star?: boolean; /** Clothes and colours chosen by the player. */ fix?: Look }
export type Act = 'alszik' | 'otthon' | 'munka' | 'iskola' | 'vasarlas' | 'sport' | 'seta' | 'kave' | 'vendeg' | 'program' | 'orvos' | 'kutya';
export interface Item { from: number; act: Act; /** Building; 0 is out in the streets. */ at: number; /** What to call it when it is something special. */ say?: string }
export interface State { L: Citizen[]; n: number; seed: number; hour: number }
export interface Trip { c: Citizen; from: number; to: number; act: Act; t: number; d: number }
export type Life = { c: Citizen; text: string; end?: boolean };
export const ACTS: Record<Act, { now: string; go: string; icon: string }> = {
  alszik: { now: 'Alszik', go: 'Hazafelé tart', icon: 'moon' }, otthon: { now: 'Otthon van', go: 'Hazafelé tart', icon: 'house' }, munka: { now: 'Dolgozik', go: 'Munkába megy', icon: 'briefcase' }, iskola: { now: 'Iskolában van', go: 'Iskolába megy', icon: 'school' }, vasarlas: { now: 'Vásárol', go: 'Vásárolni megy', icon: 'store' }, sport: { now: 'Sportol', go: 'Edzésre megy', icon: 'trophy' },
  seta: { now: 'A parkban sétál', go: 'Sétálni indul', icon: 'trees' }, kave: { now: 'Beül valahova', go: 'Beszélgetni megy', icon: 'message-circle' }, vendeg: { now: 'Vendégségben van', go: 'Vendégségbe megy', icon: 'users' }, program: { now: 'Szórakozik', go: 'Kikapcsolódni megy', icon: 'star' }, orvos: { now: 'Orvosnál van', go: 'Orvoshoz megy', icon: 'heart-pulse' }, kutya: { now: 'Kutyát sétáltat', go: 'Kutyát sétáltat', icon: 'footprints' },
};
const HER = ['Anna', 'Eszter', 'Lilla', 'Réka', 'Zsófi', 'Júlia', 'Hanna', 'Kata', 'Dóra', 'Emma', 'Vera', 'Noémi', 'Luca', 'Nóra', 'Panna', 'Sára', 'Ildikó', 'Judit', 'Mária', 'Erzsébet', 'Gabi', 'Tünde', 'Orsolya', 'Bori', 'Flóra', 'Virág', 'Szonja', 'Viki', 'Ágnes', 'Csenge'], HIS = ['Ádám', 'Bence', 'Máté', 'Dani', 'Imre', 'Ottó', 'Gábor', 'Tibi', 'Marci', 'Peti', 'László', 'István', 'Zoltán', 'Balázs', 'Gergő', 'Áron', 'Zsombor', 'Botond', 'Attila', 'Miklós', 'Laci', 'Kristóf', 'Dominik', 'Benedek', 'Samu', 'Zalán', 'Géza', 'András', 'Márton', 'Vince'];
const FAMILY = ['Kiss', 'Nagy', 'Tóth', 'Szabó', 'Varga', 'Horváth', 'Molnár', 'Balogh', 'Papp', 'Lakatos', 'Farkas', 'Juhász', 'Mészáros', 'Simon', 'Fekete', 'Rácz', 'Szűcs', 'Oláh', 'Bodnár', 'Halmos', 'Takács', 'Kovács', 'Németh', 'Gál', 'Sipos', 'Bakos', 'Vincze', 'Hegedűs', 'Deák', 'Király', 'Katona', 'Boros', 'Orbán', 'Pásztor', 'Kun', 'Szalai', 'Soós', 'Faragó', 'Virág', 'Borbély'];
const HOBBY: [string, Act][] = [['foci', 'sport'], ['futás', 'sport'], ['kertészkedés', 'otthon'], ['olvasás', 'program'], ['horgászat', 'seta'], ['zene', 'program'], ['társasjáték', 'vendeg'], ['fotózás', 'seta'], ['főzés', 'vendeg'], ['úszás', 'sport'], ['sakk', 'kave'], ['tánc', 'program'], ['barkácsolás', 'otthon'], ['mozi', 'program'], ['madárles', 'seta']];
const CARE: Axis[] = ['zold', 'gazd', 'szoc', 'rend', 'kozl', 'sporol'];
/** What somebody does in a building, by its id or else its kind. */
const TITLE: Record<string, string[]> = {
  rendelo: ['orvos', 'ápoló', 'asszisztens'], korhaz: ['orvos', 'ápoló', 'műtős', 'mentős'], klinika: ['orvos', 'laboráns', 'ápoló'], ovoda: ['óvodapedagógus', 'dajka'], altalanos: ['tanár', 'tanító', 'gondnok'], gimnazium: ['tanár', 'könyvtáros'], egyetem: ['oktató', 'kutató'], tuzorseg: ['tűzoltó'], tuzoltosag: ['tűzoltó'], rendorors: ['rendőr'], kapitanysag: ['rendőr', 'nyomozó'], farm: ['gazda', 'traktoros'], uveghaz: ['kertész'], allattarto: ['gazda', 'állatgondozó'], erdeszet: ['erdész', 'favágó'], banya: ['bányász'], pekseg: ['pék', 'eladó'], kavezo: ['barista', 'pincér'], etterem: ['szakács', 'pincér'], hotel: ['recepciós', 'szobalány'], luxushotel: ['recepciós', 'séf'], bank: ['bankár', 'pénztáros'], media: ['újságíró', 'vágó'], labor: ['kutató', 'laboráns'], technopark: ['programozó', 'mérnök'], buszgarazs: ['buszvezető', 'szerelő'], remiz: ['villamosvezető', 'szerelő'], vasutallomas: ['kalauz', 'forgalmista'], allatkert: ['állatgondozó'], varoshaza: ['ügyintéző', 'jegyző'], muzeum: ['teremőr', 'történész'], opera: ['énekes', 'zenész'], epitoipar: ['kőműves'],
  keresk: ['eladó', 'boltvezető', 'árufeltöltő'], iroda: ['könyvelő', 'titkár', 'programozó', 'tervező'], ipar: ['gépkezelő', 'szerelő', 'raktáros', 'művezető'], kozmu: ['technikus', 'karbantartó'], kozlek: ['buszvezető', 'diszpécser'], park: ['kertész'], oktatas: ['tanár'], egeszseg: ['ápoló'], biztonsag: ['őr'], igazgatas: ['ügyintéző'], lako: ['házmester'],
};
const last = (g: Game) => g.hist[g.hist.length - 1];
const usable = (b: Bld | undefined): b is Bld => !!b && b.built >= 1 && !b.dead && !b.off;

export class Folk {
  /** Life events of people the player follows. */
  news: Life[] = [];
  /** The day of the player's own character is planned elsewhere. */
  own?: (c: Citizen, day: number, base: Item[]) => Item[] | null;
  /** Where the player's own character is, when they are steered by hand. */
  live?: () => Item & { way: boolean };
  private spots = { at: -1, v: new Map<string, Bld[]>() }; private plans = new Map<number, { day: number; L: Item[] }>();
  constructor(public g: Game) {}
  get s(): State { return (this.g.extra.folk ??= { L: [], n: 0, seed: (this.g.seed * 6151 + 91) >>> 0, hour: -1 } satisfies State) as State; }
  private rnd() { const s = this.s; s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0; return s.seed / 4294967296; }
  private one<T>(L: readonly T[]): T { return L[Math.floor(this.rnd() * L.length)]; }
  get(id: number | undefined) { return id ? this.s.L.find(c => c.id === id) : undefined; }
  age(c: Citizen) { return Math.max(0, (this.g.clock / 24 - c.born) * LIFE); }

  // ---- who they are ---------------------------------------------------------------
  /** Lasting habits, all drawn from the person's number. */
  habit(c: Citizen) { const r = draws(c.seed ^ 0x1f83d9ab), hobby = HOBBY[Math.floor(r() * HOBBY.length)], early = r(), shift = r(), dog = r() < .16, care = CARE[Math.floor(r() * CARE.length)], social = r(), school = r(), cheer = r(); return { hobby: hobby[0], likes: hobby[1], up: 5.6 + early * 1.9, shift: shift < .78 ? 'nappal' as const : shift < .9 ? 'delutan' as const : 'ejszaka' as const, dog, care, social, school, cheer }; }
  title(c: Citizen): string { const a = this.age(c), b = this.g.blds[c.job]; if (a < 3) return 'kisbaba'; if (a < 6) return 'óvodás'; if (a < 18) return 'diák'; if (a >= 65) return 'nyugdíjas'; if (!b) return a < 23 && this.habit(c).school > .55 ? 'egyetemista' : 'munkát keres'; const d = DEF[b.def], T = TITLE[b.def] ?? TITLE[d.cat] ?? ['alkalmazott']; return T[Math.floor(this.habit(c).cheer * 997) % T.length]; }
  /** How they feel, 0 to 100, and what is on their mind. */
  mood(c: Citizen): { v: number; why: string[] } {
    const g = this.g, h = this.habit(c), b = g.blds[c.home], why: string[] = [], a = this.age(c); let v = (b?.hap ?? g.hap) + (h.cheer - .5) * 16; const P = b?.prob ?? []; if (P.includes('zaj')) why.push('Este sem lehet nyitva az ablak, olyan zaj van.'); if (P.includes('szennyezes')) why.push('Rossz a levegő a házunk körül.'); if (P.includes('bunozes')) why.push('Félek sötétedés után hazamenni.'); if (P.includes('szemet')) why.push('Napok óta nem vitték el a szemetet.'); if (P.includes('viz')) why.push('Megint nincs víz.'); if (P.includes('aram')) why.push('Áramszünet volt, elolvadt a hűtő.');
    if (b) { if (a > 55 && (b.cov[2] ?? 0) < .4) why.push('Messze van az orvos.'); if (c.kids?.length && (b.cov[3] ?? 0) < .4) why.push('Nincs a közelben iskola a gyereknek.'); if ((b.cov[6] ?? 0) < .3) why.push('Jó lenne egy park a közelben.'); }
    if (a > 18 && a < 65 && !c.job && !(a < 23 && h.school > .55)) { v -= 14; why.unshift('Hetek óta keresek munkát.'); } if (g.tax.R > 11) why.push('Sok az adó.'); if (g.commute > 28 && c.job) why.push('Fél napom elmegy az utazással.'); if (!why.length) why.push(v > 72 ? 'Szeretek itt élni.' : v > 55 ? 'Megvagyunk, nincs okom panaszra.' : 'Lehetne ez a hely jobb is.'); return { v: Math.max(3, Math.min(98, v)), why: why.slice(0, 2) };
  }
  /** What they look like today. */
  who(c: Citizen, act: Act = this.now(c).act): Who { const b = this.g.blds[c.job], k = b && DEF[b.def]; return { seed: c.seed, sex: c.sex, age: this.age(c), day: dayOf(this.g.clock), fix: c.fix, as: act === 'sport' ? 'sport' : act === 'munka' && k ? k.cat === 'ipar' || k.cat === 'kozmu' ? 'munka' : k.cat === 'iroda' || k.cat === 'igazgatas' ? 'iroda' : 'szabad' : 'szabad' }; }

  // ---- places -----------------------------------------------------------------------
  /** Finished buildings by what one can do there; looked up again every hour. */
  private at(kind: string): Bld[] {
    const g = this.g, h = Math.floor(g.clock); if (this.spots.at !== h) { const v = new Map<string, Bld[]>(), put = (k: string, b: Bld) => { const L = v.get(k); if (L) L.push(b); else v.set(k, [b]); }; for (const b of g.all()) { if (!usable(b)) continue; const d = DEF[b.def], s = d.stats, k = s.svc?.[0]; if (b.pop > 1) put('home', b); if ((s.jobs ?? 0) > 0 && b.work >= .5) put('job', b); if (s.shop && !/kave|etterem|klub|mozi/.test(b.def)) put('shop', b); if (/kave|etterem|pekseg|klub/.test(b.def)) put('kave', b); if (/mozi|opera|muzeum|klub|konyvtar|plaza|oriaskerek|allatkert/.test(b.def)) put('program', b); if (/sport|stadion|uszoda/.test(b.def)) put('sport', b); if (k === 'park') put('park', b); if (k === 'alap') put('alap', b); if (k === 'kozep') put('kozep', b); if (k === 'felso') put('felso', b); if (k === 'egeszseg') put('orvos', b); } this.spots = { at: h, v }; }
    return this.spots.v.get(kind) ?? [];
  }
  /** One of the few nearest places of a kind; the same number always picks the same one. */
  private close(kind: string, c: Citizen, u: number): number { const h = this.g.blds[c.home], L = this.at(kind); if (!L.length) return 0; if (!h) return L[Math.floor(u * L.length)].id; const N = L.map(b => ({ b, d: Math.hypot(b.x - h.x, b.z - h.z) })).sort((a, b) => a.d - b.d).slice(0, 4); return N[Math.floor(u * u * N.length)].b.id; }

  // ---- the day ------------------------------------------------------------------------
  /** Everything somebody does on a day, in order. It is worked out in the morning and then holds. */
  plan(c: Citizen, day = dayOf(this.g.clock)): Item[] {
    const old = this.plans.get(c.id); if (old?.day === day) return old.L; const base = this.make(c, day), L = this.own?.(c, day, base) ?? base; if (day === dayOf(this.g.clock)) this.plans.set(c.id, { day, L }); return L;
  }
  /** The seven days of this week. */
  week(c: Citizen): Item[][] { const d = dayOf(this.g.clock), m = d - d % 7; return Array.from({ length: 7 }, (_, i) => this.plan(c, m + i)); }
  private make(c: Citizen, day: number): Item[] {
    const h = this.habit(c), r = draws(c.seed + day * 7919), a = this.age(c), wd = day % 7, free = wd > 4, L: Item[] = [], cold = seasonOf(day * 24) === 3, add = (from: number, act: Act, at: number) => { from = Math.max(from, (L[L.length - 1]?.from ?? 0) + (L.length ? .05 : 0)); if (act !== 'alszik' && act !== 'otthon' && act !== 'kutya' && !at) { act = 'otthon'; at = c.home; } L.push({ from, act, at }); }, home = (t: number) => add(t, 'otthon', c.home);
    const leisure = (t: number): number => { const u = r(), v = r(); if (u < .3) { const k = h.likes, at = k === 'otthon' ? c.home : k === 'vendeg' ? this.friend(c, v) : this.close(k === 'seta' ? 'park' : k, c, v); add(t, k, at); } else if (u < .48) add(t, 'seta', this.close('park', c, v)); else if (u < .48 + h.social * .3) add(t, 'kave', this.close('kave', c, v)); else if (u < .86) add(t, 'vendeg', this.friend(c, v)); else add(t, 'program', this.close('program', c, v)); return t + 1.4 + r() * 1.4; };
    const up = h.up + (free ? 1.6 + r() : (r() - .5) * .3) + (a > 65 ? -.2 : 0); add(0, 'alszik', c.home); home(up);
    if (h.dog && a > 11) { add(up + .4, 'kutya', 0); home(up + 1.1); }
    if (a < 3) { if (r() < .6 && !cold) { add(10, 'seta', this.close('park', c, r())); home(12); } }
    else if (a < 18) {
      const s = !free && this.close(a < 14 ? 'alap' : 'kozep', c, 0); if (s) { add(7.4 + r() * .4, 'iskola', s); let t = 13.6 + r() * 1.6; if (a > 7 && r() < .65) { t = leisure(t); } home(t); } else { const t = leisure(10 + r()); home(t); if (r() < .6) home(leisure(15 + r())); }
    } else if (a < 65 && c.job && (!free || (h.shift !== 'nappal' && wd === 5))) {
      if (h.shift === 'ejszaka') { L.length = 0; add(0, 'munka', c.job); add(6 + r() * .4, 'alszik', c.home); home(13.5); if (r() < .7) home(leisure(15 + r())); add(21.4 + r() * .4, 'munka', c.job); return L; }
      if (h.shift === 'delutan') { if (r() < .6) { add(10, 'vasarlas', this.close('shop', c, r())); home(11.2); } add(13.3 + r() * .4, 'munka', c.job); home(21.6 + r() * .6); }
      else { add(up + 1.2 + (h.dog ? .4 : 0) + r() * .3, 'munka', c.job); let t = 16 + r() * 1.3; const u = r(); if (u < .38) { add(t, 'vasarlas', this.close('shop', c, r())); t += .9; } else if (u < .74) t = leisure(t); home(t); }
    } else {
      // free days, the retired and those without work
      let t = 9 + r() * 1.2; if (a > 64 && r() < .22) { add(t, 'orvos', this.close('orvos', c, 0)); t += 1.3; } if (r() < .62) { add(t, 'vasarlas', this.close('shop', c, r())); t += 1.1; } home(t); if (r() < .85) t = leisure(Math.max(t + 1, 13.5 + r() * 2)); home(t); if (a < 60 && free && r() < .55) home(leisure(18 + r()));
    }
    if (h.dog && a > 11) { const e = Math.max(18.5 + r() * 1.5, L[L.length - 1].from + .5); add(e, 'kutya', 0); home(e + .8); } add(Math.max(21.3 + (free ? 1 : 0) + r() * 1.3 - (a < 14 ? 1.2 : 0), L[L.length - 1].from + .6), 'alszik', c.home); return L;
  }
  private friend(c: Citizen, u: number): number { const L = this.s.L; for (let i = 0; i < 6; i++) { const f = L[(Math.floor(u * L.length) + i * 7) % L.length]; if (f && f.home !== c.home) return f.home; } return 0; }
  /** What they are doing, since when and what comes next. `way` says that they have only just set out. */
  now(c: Citizen): Item & { prev?: Item; next?: Item; way: boolean } { if (this.live && this.me(c)) return this.live(); const L = this.plan(c), h = hourOf(this.g.clock); let i = 0; while (i < L.length - 1 && L[i + 1].from <= h) i++; const q = L[i], p = L[i - 1]; return { ...q, prev: p, next: L[i + 1], way: !!p && p.at !== q.at && h - q.from < .7 }; }
  /** Half of those in a park walk about, the others sit down. */
  private walks(c: Citizen) { return (c.id + dayOf(this.g.clock)) % 2 === 0; }
  /** People who are out of doors now: on their way somewhere, walking the dog or strolling. The same `from` and `to` is a walk round the place; `t` is when they set out. */
  out(x: number, z: number, r: number): Trip[] {
    const o: Trip[] = [], g = this.g; for (const c of this.s.L) { if (this.age(c) < 6 || (this.live && this.me(c))) continue; const q = this.now(c), round = q.act === 'kutya' || (!q.way && q.act === 'seta' && this.walks(c)); if (!q.way && !round) continue; const b = q.act === 'kutya' ? c.home : q.at, a = round ? b : q.prev?.at || c.home, A = g.blds[a], B = g.blds[b]; if (!A || !B || (a === b && !round)) continue; const d = Math.min(Math.hypot(A.x - x, A.z - z), Math.hypot(B.x - x, B.z - z)); if (d < r || c.star) o.push({ c, from: a, to: b, act: q.act, t: q.from, d }); } return o.sort((p, q) => (q.c.star ? 1 : 0) - (p.c.star ? 1 : 0) || p.d - q.d);
  }
  /** People who sit in a park, at a café or in front of some sight. */
  sitting(x: number, z: number, r: number): { c: Citizen; at: number; act: Act }[] {
    const o: { c: Citizen; at: number; act: Act }[] = []; for (const c of this.s.L) { if (this.age(c) < 10) continue; const q = this.now(c); if (q.way || !q.at || (q.act !== 'seta' && q.act !== 'kave' && q.act !== 'program') || (q.act === 'seta' && this.walks(c))) continue; const b = this.g.blds[q.at]; if (b && Math.hypot(b.x - x, b.z - z) < r + 40) o.push({ c, at: q.at, act: q.act }); } return o;
  }
  /** Named people of a building: who live there and who work there. */
  of(id: number) { return { home: this.s.L.filter(c => c.home === id), job: this.s.L.filter(c => c.job === id) }; }

  // ---- lives ------------------------------------------------------------------------------
  get want() { const p = this.g.pop; return p < 4 ? 0 : Math.min(240, Math.round(Math.min(p, Math.sqrt(p) * 4))); }
  private note(c: Citizen, text: string, end = false) { c.log.unshift([Math.floor(this.g.clock), text]); c.log.length = Math.min(8, c.log.length); if (c.star) this.news.push({ c, text, end }); }
  private born(age: number, home: number, family: string, sex: Sex = this.rnd() < .5 ? 'f' : 'n'): Citizen { const s = this.s, c: Citizen = { id: ++s.n, seed: Math.floor(this.rnd() * 2 ** 31), sex, name: `${family} ${this.one(sex === 'f' ? HER : HIS)}`, born: Math.round((this.g.clock / 24 - age / LIFE) * 10) / 10, home, job: 0, since: dayOf(this.g.clock), log: [] }; s.L.push(c); return c; }
  /** A home picked by how many live there. */
  private lodging(not = 0): number { const L = this.at('home').filter(b => b.id !== not); let n = 0; for (const b of L) n += b.pop; if (!L.length) return 0; let r = this.rnd() * n; for (const b of L) if ((r -= b.pop) <= 0) return b.id; return L[L.length - 1].id; }
  /** A household moves in: a couple with children, a single person or an older pair. */
  private arrive(): boolean {
    const home = this.lodging(); if (!home) return false; const u = this.rnd(), fam = this.one(FAMILY), L: Citizen[] = [], a = u < .24 ? 19 + this.rnd() * 16 : u < .8 ? 24 + this.rnd() * 26 : 64 + this.rnd() * 14; const p = this.born(a, home, fam); L.push(p); if (u >= .24 && this.rnd() < .86) { const q = this.born(Math.max(19, a + (this.rnd() - .5) * 8), home, this.rnd() < .55 ? fam : this.one(FAMILY), p.sex === 'f' ? 'n' : 'f'); p.mate = q.id; q.mate = p.id; L.push(q); }
    if (u >= .24 && u < .8) for (let i = 0, n = [0, 1, 1, 2, 2, 3][Math.floor(this.rnd() * 6)]; i < n; i++) { const k = this.born(Math.max(0, Math.min(17, a - 22 - this.rnd() * 8)), home, fam); for (const q of L.slice(0, 2)) (q.kids ??= []).push(k.id); } for (const c of L) if (dayOf(this.g.clock) > 1) this.note(c, 'Ideköltözött'); return true;
  }
  /** Turns a passer-by into somebody with a name, so that they can be met again. */
  meet(w: Who): Citizen { const home = this.lodging(), c = this.born(w.age, home, this.one(FAMILY), w.sex); c.seed = w.seed; this.employ(c, true); return c; }
  /** Gives the player's character a home and a job among the given places, or takes over changes made to them. */
  settle(me: { id: number; name: string; sex: Sex; age: number; look: Look }, jobs: Bld[]) {
    let c = this.get(me.id); if (!c) { const h = this.lodging(); c = this.born((me.age + .25), h, '', me.sex); me.id = c.id; } c.name = me.name; c.sex = me.sex; c.fix = me.look; c.star = true; if (!this.g.blds[c.home]) c.home = this.lodging(); const H = this.g.blds[c.home], J = jobs.filter(b => b.work >= .5 || jobs.length < 3); if (!usable(this.g.blds[c.job]) || !jobs.some(b => b.id === c!.job)) c.job = (J.length ? J : jobs).sort((a, b) => H ? Math.hypot(a.x - H.x, a.z - H.z) - Math.hypot(b.x - H.x, b.z - H.z) : 0)[0]?.id ?? 0; this.plans.delete(c.id);
  }
  /** Plans the day of somebody again. */
  forget(id: number) { this.plans.delete(id); }
  /** A place of some kind near somebody's home. */
  place(kind: string, c: Citizen): number { return this.close(kind, c, .1 + (dayOf(this.g.clock) * .37 + c.id * .13) % .6); }
  /** Writes something into somebody's life. */
  mark(c: Citizen, text: string) { this.note(c, text); }
  private me(c: Citizen) { return c.id === (this.g.extra.me as { id: number } | undefined)?.id; }
  private leave(c: Citizen, text: string) { this.note(c, text, true); const s = this.s; s.L = s.L.filter(q => q !== c); for (const q of s.L) { if (q.mate === c.id) q.mate = undefined; if (q.kids?.includes(c.id)) q.kids = q.kids.filter(i => i !== c.id); } this.plans.delete(c.id); }
  private employ(c: Citizen, quiet = false) {
    const a = this.age(c); if (this.me(c)) return; if (a < 18 || a >= 65) { c.job = 0; return; } const J = this.at('job'); if (!J.length) return; const h = this.habit(c), H = this.g.blds[c.home]; let best = 0, bs = -1; for (let i = 0; i < 7; i++) { const b = this.one(J), e = DEF[b.def].stats.edu ?? .5, d = H ? Math.hypot(b.x - H.x, b.z - H.z) : 500, s = (1.6 - Math.abs(e - h.school * 2.4)) * (.4 + this.rnd()) + 300 / (300 + d) + Math.min(.5, b.work / 80); if (s > bs) { bs = s; best = b.id; } } if (best) { c.job = best; if (!quiet) this.note(c, `Munkába állt: ${DEF[this.g.blds[best]!.def].name}`); }
  }
  /** Called after every step; does its work once an hour, and lives go on at dawn. */
  tick() {
    const g = this.g, s = this.s, h = Math.floor(g.clock); if (s.hour === h) return; s.hour = h; for (const c of [...s.L]) { if (c.job && !usable(g.blds[c.job])) { c.job = 0; this.note(c, 'Megszűnt a munkahelye'); } const b = g.blds[c.home]; if (!b || b.dead || (b.pop < .5 && b.built >= 1)) { const n = this.lodging(c.home); if (n) { c.home = n; this.plans.delete(c.id); this.note(c, `Új otthona: ${g.street(g.blds[n]!.e)}`); } else if (!this.me(c)) this.leave(c, 'Elköltözött a városból'); } }
    let tries = 0; while (s.L.length < this.want && tries++ < 12) if (!this.arrive()) break; if (s.L.length && h % 24 === 4) this.dawn(); this.jobs();
  }
  /** Keeps the share of people without work near that of the town. */
  private jobs() { const A = this.s.L.filter(c => { const a = this.age(c); return a >= 18 && a < 65 && !this.me(c) && !(a < 23 && this.habit(c).school > .55); }), idle = A.filter(c => !c.job), want = Math.round(A.length * this.g.unemp); for (const c of idle.slice(0, Math.max(0, idle.length - want))) this.employ(c, dayOf(this.g.clock) - c.since < 1); }
  private dawn() {
    const s = this.s, room = s.L.length < this.want * 1.12 + 2; for (const c of [...s.L]) {
      if (this.me(c)) continue; const a = this.age(c), y = LIFE, was = a - y; if (was < 6 && a >= 6) this.note(c, 'Iskolába ment'); if (was < 18 && a >= 18) this.note(c, 'Nagykorú lett'); if (a >= 65 && c.job) { c.job = 0; this.note(c, 'Nyugdíjba ment'); }
      if (a > 68 && this.rnd() < y * Math.exp((a - 98) / 9.5)) { const m = this.get(c.mate); this.leave(c, `${Math.floor(a)} évesen elhunyt`); if (m) this.note(m, `Elveszítette a társát: ${c.name}`); for (const k of c.kids ?? []) { const q = this.get(k); if (q) this.note(q, `Meghalt a szülője: ${c.name}`); } continue; }
      if (!c.mate && a > 20 && a < 58 && this.rnd() < .035) { const m = s.L.find(q => q !== c && !this.me(q) && !q.mate && q.home !== c.home && Math.abs(this.age(q) - a) < 8 && this.age(q) > 19 && (q.sex !== c.sex || this.rnd() < .06)); if (m) { c.mate = m.id; m.mate = c.id; m.home = c.home; this.plans.delete(m.id); this.note(c, `Összeköltözött vele: ${m.name}`); this.note(m, `Összeköltözött vele: ${c.name}`); } }
      if (c.sex === 'f' && c.mate && a > 20 && a < 43 && room && (c.kids?.length ?? 0) < 4 && this.rnd() < .04) { const m = this.get(c.mate); if (m && m.home === c.home) { const k = this.born(0, c.home, (m.sex === 'n' ? m : c).name.split(' ')[0]); for (const q of [c, m]) { (q.kids ??= []).push(k.id); this.note(q, `Gyermeke született: ${k.name}`); } } }
      if (a > 19 && a < 30 && !c.mate && this.rnd() < .06 && s.L.some(q => q.kids?.includes(c.id) && q.home === c.home)) { const n = this.lodging(c.home); if (n) { c.home = n; this.plans.delete(c.id); this.note(c, 'Elköltözött a szüleitől'); } }
    }
    while (s.L.length > this.want * 1.25 + 6) { const c = [...s.L].reverse().find(q => !q.star && !this.me(q) && !q.kids?.length && this.age(q) > 18); if (!c) break; this.leave(c, 'Elköltözött a városból'); }
  }
}
/** Buildings get new numbers when a city is saved. */
export const packFolk = (s: State, bid: Map<number, number>): State => ({ ...s, L: s.L.map(c => ({ ...c, home: bid.get(c.home) ?? 0, job: bid.get(c.job) ?? 0 })) });
export const voters = (g: Game) => last(g)?.pop ?? g.pop;
