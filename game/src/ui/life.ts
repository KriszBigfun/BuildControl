// The player's own character on screen: the editor, the diary, the party, questions of the townspeople and the big moments of a career.
import { LIFE } from '../audio/script';
import { ACCENTS, BOTTOMS, features, HAIR, GREY, SKIN, TOPS, hex, look, type Look, type Sex } from '../render/looks';
import { ASKS, Career, DEEDS, FOCUS, FOUND, HUES, LEVEL, MOST, PLAIN, PROFS, SHIFTS, SYMBOLS, TRAITS, dress, fit, newLife, slots, stageName, topics, weigh, type Me, type MyParty, type Prof, type Shift, type Stage, type Todo, type Trait } from '../sim/career';
import { dayOf, hourOf, stamp } from '../sim/clock';
import { AXES, AXIS, GROUPS, GROUP_IDS, type Axis, type Lean } from '../sim/council';
import { WEEK } from '../sim/folk';
import type { Game } from '../sim/game';
import { MAPS, type MapId } from '../sim/map';
import { button, clamp, esc, icon, meter, num, pct } from './dom';
import { clockText, doing } from './folk';
import type { Panel } from './panels';
import { daily } from './self';
import type { UI } from './ui';

interface Edit { fresh: boolean; tab: 'kulso' | 'elet' | 'varos'; me: Omit<Me, 'id'>; map: MapId; city: string }
interface Card { title: string; sub?: string; text: string; who?: number; opts?: { t: string; hint: string }[]; ok?: string; end?: () => void }
const CUTS: Record<Sex, [string, string][]> = { f: [['w_jeans', 'Farmer'], ['w_dress', 'Ruha'], ['w_office', 'Kosztüm'], ['w_knit', 'Pulóver'], ['w_coat', 'Kabát'], ['w_sport', 'Sportos'], ['w_old', 'Klasszikus']], n: [['m_tee', 'Póló'], ['m_shirt', 'Ing'], ['m_suit', 'Öltöny'], ['m_hood', 'Kapucnis'], ['m_coat', 'Kabát'], ['m_puffer', 'Dzseki'], ['m_shorts', 'Rövidnadrág'], ['m_old', 'Klasszikus']] };
const HEADS: Record<Sex, [string, string][]> = { f: [['w1', 'Lágy'], ['w2', 'Markáns'], ['w3', 'Kerek'], ['w4', 'Keskeny'], ['wo', 'Érett']], n: [['m1', 'Szögletes'], ['m2', 'Bajuszos'], ['m3', 'Kerek'], ['m4', 'Borostás'], ['m5', 'Szakállas'], ['mo', 'Érett']] };
const DOS: Record<Sex, [string, string][]> = { f: [['hosszu', 'Hosszú'], ['hullam', 'Hullámos'], ['felhosszu', 'Félhosszú'], ['bubi', 'Bubi'], ['lofarok', 'Lófarok'], ['konty', 'Konty'], ['fiusrovid', 'Rövid'], ['dauer', 'Dauer'], ['sapka', 'Sapka']], n: [['rovid', 'Rövid'], ['oldalt', 'Oldalt fésült'], ['nyirt', 'Nyírt'], ['gondor', 'Göndör'], ['kopasz', 'Kopaszodó'], ['baseball', 'Baseballsapka'], ['sapka', 'Kötött sapka']] };
const GLASSES: [string, string][] = [['', 'Nincs'], ['szogletes', 'Szögletes'], ['kerek', 'Kerek']];
const act = (v: string, html: string, cls = '', attr = '') => button('life', v, html, cls, attr);
const css = (c: number) => '#' + [c & 255, c >> 8 & 255, c >> 16 & 255].map(v => v.toString(16).padStart(2, '0')).join('');
const money = (v: number) => `${num(v)} E Ft`;
const row = (k: string, v: string) => `<div class="row"><span>${k}</span><b>${v}</b></div>`;
/** Buttons and sliders that belong to the mayor alone. */
export const MAYOR = new Set(['undo', 'road', 'roadcat', 'roadmode', 'zone', 'build', 'plan', 'jrule', 'jflag', 'jmain', 'jlane', 'ring', 'unring', 'retype', 'flip', 'razeroad', 'designer', 'edit-road', 'saveroad', 'look', 'mod', 'lookreset', 'lookall', 'upgrade', 'power', 'levellock', 'razeone', 'borrow', 'repay', 'newdistrict', 'paintdistrict', 'deldistrict', 'newline', 'linenight', 'regional', 'fleet', 'lineon', 'linedel']), MAYORS = new Set(['bud', 'green', 'price', 'look', 'colour', 'bname', 'lname', 'lcolor', 'veh', 'dname', 'dstyle', 'tax', 'taxall']);

/** Somebody with a name, a trade and clothes that go together. */
export function anybody(seed: number): Omit<Me, 'id'> {
  const sex: Sex = seed % 2 ? 'f' : 'n', names = sex === 'f' ? ['Berta Lili', 'Kelemen Sára', 'Somlai Nóra', 'Vadász Emma', 'Hargitai Júlia', 'Komáromi Réka'] : ['Berta Ádám', 'Kelemen Bence', 'Somlai Máté', 'Vadász Áron', 'Hargitai Gergő', 'Komáromi Dani'], L = look({ seed: seed * 7 + 3, sex, age: 28 }), T = Object.keys(TRAITS) as Trait[], P = Object.keys(PROFS) as Prof[];
  return { name: names[(seed >> 1) % names.length], sex, age: 24 + seed % 9, look: { ...L, k: Math.round(L.k * 100) / 100 }, trait: T[seed % T.length], prof: P[(seed >> 2) % P.length] };
}
const when = (g: Game, q: Todo, t: Trait) => { const d = q.day - dayOf(g.clock); return `${d <= 0 ? 'ma' : d === 1 ? 'holnap' : WEEK[q.day % 7]} ${clockText(slots(q.day, t)[q.i])}`; };
/** Words for what the groups of voters think of a programme. */
const taste = (v: number) => v > .45 ? ['lelkesednek', 'up'] : v > .12 ? ['tetszik nekik', 'up'] : v > -.12 ? ['közömbösek', ''] : v > -.4 ? ['nem az ő pártjuk', 'dn'] : ['ellenzik', 'dn'];

export class Life {
  k!: Career; private ed: Edit | null = null; private plan: MyParty | null = null; private cards: Card[] = []; private card: Card | null = null; private yaw = .35; private g!: Game; topic = ''; private shot0 = '';
  constructor(private ui: UI) {}
  start(g: Game) { this.g = g; dress(g); this.k = new Career(g, this.ui.hall.c); this.cards = []; this.card = null; this.ed = null; this.plan = null; this.topic = ''; this.shot0 = ''; this.ui.root.classList.toggle('guest', this.guest); }
  /** Somebody else is the mayor: no building, no budget. */
  get guest() { return !!this.k?.boss; }
  get on() { return !!this.card || !!this.plan || (!!this.ed && !this.ed.fresh); }
  /** A small portrait of the player's character for the council chamber. */
  face(): string { const me = this.k.me; if (!me) return ''; if (!this.shot0) { const c = document.createElement('canvas'); c.width = c.height = 76; if (!this.ui.w.studio.shoot(me.look, c, 'fej', .3)) return ''; this.shot0 = c.toDataURL(); } return `<img class="face" src="${this.shot0}" alt="">`; }

  // ---- what happens -----------------------------------------------------------------
  /** Called every frame: tells what has come of the plans and shows the big moments. */
  tick() {
    const k = this.k, ui = this.ui; for (const n of k.news.splice(0)) {
      if (n.t === 'did') { ui.toast(n.text, n.good ? 'jo' : 'info', k.me?.name, undefined, 'panel:napom'); ui.snd.hit('uzenet', .5); } else if (n.t === 'ask') { const c = this.g.folk.get(k.s!.ask!.who); ui.toast(`${ASKS[k.s!.ask!.id].who?.[0] || c?.name || 'Valaki'} kérdezne valamit`, 'polgar', undefined, undefined, 'life:ask'); ui.snd.hit('uzenet', .7); }
      else if (n.t === 'free') ui.toast(dayOf(this.g.clock) % 7 < 5 ? 'Vége a munkának, szabad az estéd. Mihez kezdesz?' : 'Szabadnapod van. Mihez kezdesz?', 'info', k.me?.name, undefined, 'panel:napom');
      else this.moment(n.stage, !!n.back); ui.root.classList.toggle('guest', this.guest); ui.renderTop(true); ui.renderDock(); if (ui.panel === 'napom' || ui.panel === 'partom') ui.renderPanel();
    }
    if (this.cards.length && ui.idle && !ui.hall.on && !this.on) { this.card = this.cards.shift()!; this.draw(); }
  }
  private moment(s: Stage, back: boolean) {
    const k = this.k, me = k.me!, p = k.party, say = (id: string) => this.ui.snd.say(LIFE[id], 'esemeny'); if (this.guest === false && s === 'polgar') this.ui.tray = null;
    if (s === 'part' && !back) { this.cards.push({ title: `Megalakult: ${p!.name}`, sub: 'alapító ülés', text: `Mostantól van neved, színed és programod. Vasárnap választás: ha elegen ismernek, bejutsz a testületbe. Kampányolni a Testület oldalon, a Választás fülön tudsz.` }); say('part'); this.ui.snd.hit('siker', .7); }
    else if (s === 'part') this.cards.push({ title: 'Kiestetek a testületből', sub: 'választás után', text: 'Nem jött össze a mandátum. A párt megmaradt, a tagok is. Egy hét múlva újra választás lesz.' });
    else if (s === 'ellenzek' && !back) { this.cards.push({ title: 'Képviselő lettél', sub: 'ellenzékben', text: 'Minden nap tízkor ülés van. Te is szavazol, naponta egy javaslatot adhatsz be, és szavazás előtt meggyőzheted a többieket. Amit elfogadnak, azt a polgármesternek meg kell építenie.' }); say('kepviselo'); }
    else if (s === 'ellenzek') this.cards.push({ title: 'Új polgármester lett', sub: 'választás után', text: 'Elveszítetted a széket, de a testületben maradtál. A várost most más építi. Onnan folytatod, ahonnan egyszer már feljutottál.' });
    else if (s === 'polgar') { this.cards.push({ title: 'Te vagy a polgármester', sub: this.g.city, text: `${me.name}, a kulcsok a tiéd. Mostantól te rajzolod az utakat, te jelölöd ki az övezeteket, és te felelsz a kasszáért. A következő választáson azt nézik, betartottad-e, amit ígértél.`, ok: 'Munkára' }); say('polgar'); this.ui.snd.hit('siker'); }
  }
  /** Cancels whatever dialog is open. */
  close() { const was = this.card; this.card = null; this.plan = null; if (this.ed && !this.ed.fresh) this.ed = null; this.ui.dialog.hidden = true; this.ui.snd.quiet('jelenet'); was?.end?.(); this.ui.renderAll(); this.ui.renderPanel(); }
  /** The chip in the status strip. */
  chip(): string { const s = this.k?.s; return s?.ask ? act('ask', `${icon('message-circle')}<span>Kérdés</span>`, 'alert note', 'title="Egy lakó kérdezne tőled valamit"') : ''; }
  /** The box with the goals of this stage. */
  box(open: boolean): string {
    const G = this.k.goals(), done = G.L.filter(q => q.now >= q.need).length, left = G.L.find(q => q.now < q.need), txt = (q: { now: number; need: number }) => q.need === 1 ? '' : `${num(q.now)} / ${num(q.need)}`;
    return `<button type="button" class="ghead" data-a="goals" aria-expanded="${open}"><small>${G.small}, ${done} / ${G.L.length} kész</small><b>${open ? G.title : left ? `${left.text}${txt(left) ? `: ${txt(left)}` : ''}` : G.title}</b>${icon(open ? 'chevron-up' : 'chevron-down')}<span class="meter ok"><i style="width:${G.L.reduce((a, q) => a + clamp(q.now / q.need), 0) / G.L.length * 100}%"></i></span></button>${open ? `<ul>${G.L.map(q => `<li class="${q.now >= q.need ? 'done' : ''}"><span class="tick">${icon('check')}</span>${button('do', q.go, esc(q.text), 'todo')}<b>${txt(q)}</b><span class="meter ok"><i style="width:${clamp(q.now / q.need) * 100}%"></i></span></li>`).join('')}</ul>` : ''}`;
  }

  // ---- actions --------------------------------------------------------------------------
  act(v: string) {
    const [a, b = ''] = v.split(/:(.*)/s), k = this.k, ui = this.ui, s = k?.s, E = this.ed, P = this.plan, no = (t: string | null | undefined) => { if (t) { ui.toast(t, 'baj'); ui.snd.hit('hiba', .4); } return !!t; };
    if (E) {
      const M = E.me, L = M.look; if (a === 'tab') E.tab = b as Edit['tab']; else if (a === 'sex' && b !== M.sex) { const n = look({ seed: hex(L.top) % 9973 + 11, sex: b as Sex, age: 30 }), of = CUTS[b as Sex][CUTS[M.sex].findIndex(q => q[0] === L.m) % CUTS[b as Sex].length]; M.sex = b as Sex; M.look = { ...L, m: of?.[0] ?? n.m, face: n.face, cut: DOS[b as Sex].some(q => q[0] === n.cut) ? n.cut : DOS[b as Sex][0][0], k: b === 'f' ? .95 : 1 }; }
      else if (a === 'cut') M.look = { ...L, m: b }; else if (a === 'head') M.look = { ...L, face: b }; else if (a === 'do') M.look = { ...L, cut: b }; else if (a === 'specs') M.look = { ...L, specs: b }; else if (a === 'c') { const [f, c] = b.split('='); M.look = { ...L, [f]: f === 'top' ? c : hex(c) }; } else if (a === 'any') { const n = anybody(Math.floor(Math.random() * 99991)); E.me = { ...n, name: M.name && !E.fresh ? M.name : n.name, prof: M.prof, trait: M.trait }; } else if (a === 'trait') M.trait = b as Trait; else if (a === 'prof') M.prof = b as Prof; else if (a === 'map') E.map = b as MapId; else if (a === 'back') { this.ed = null; if (E.fresh) ui.menu(); else this.close(); return; }
      else if (a === 'next') { const T = this.tabs(E), i = T.findIndex(q => q[0] === E.tab); if (E.fresh && i < T.length - 1) E.tab = T[i + 1][0] as Edit['tab']; else if (E.fresh) { this.begin(E); return; } else { k.adopt(E.me); this.shot0 = ''; this.ed = null; this.close(); ui.toast('Megváltozott a karaktered', 'jo'); return; } } this.drawEdit(); return;
    }
    if (P) {
      if (a === 'hue') P.color = b; else if (a === 'sym') P.sym = b; else if (a === 'lean') { const [x, w] = b.split('=') as [Axis, string], n = { ...P.lean, [x]: +w }; if (weigh(n) > MOST) { no('Ennyi ügy már nem fér bele. Máshol vegyél vissza.'); return; } P.lean = n; } else if (a === 'back') { this.close(); return; }
      else if (a === 'next') { const old = k.party; if (no(k.found(P))) return; this.plan = null; ui.dialog.hidden = true; if (old) ui.toast('Megújult a párt', 'jo'); ui.renderAll(); ui.renderPanel(); return; } this.drawParty(); return;
    }
    if (this.card) { const c = this.card; if (a === 'ok') { this.close(); return; } if (a === 'pick' && c.opts) { const t = k.answer(+b); this.card = { title: c.title, sub: c.sub, who: c.who, text: t }; this.draw(); return; } return; }
    if (a === 'ask') { const q = s?.ask; if (!q) return; const w = this.g.folk.get(q.who), A = ASKS[q.id]; if (!w) { s.ask = undefined; ui.renderTop(true); return; } this.card = { title: A.who?.[0] || w.name, sub: A.who?.[1] ?? `${Math.floor(this.g.folk.age(w))} éves ${this.g.folk.title(w)}`, who: A.who?.[0] ? -1 : w.id, text: A.text, opts: A.o }; this.draw(); return; }
    if (a === 'edit') { const me = k.me; this.ed = { fresh: false, tab: 'kulso', me: structuredClone(me ?? { ...anybody(this.g.seed + 1), id: 0 }), map: this.g.map, city: '' }; this.drawEdit(); return; }
    if (a === 'party') { if (s && !k.party && !k.ready) { no('Még nem teljesül minden feltétel'); return; } this.plan = structuredClone(k.party ?? { ...PLAIN, name: '', short: '', idea: '', color: HUES[1], sym: 'sun', lean: Object.fromEntries(AXES.map(x => [x, 0])) as MyParty['lean'] }); this.drawParty(); return; }
    if (a === 'cam') { if (ui.self.on) { if (ui.self.sim!.atHome) ui.self.show(true); else { ui.w.watch(ui.self.id); if (!ui.seen(ui.self.id)) ui.w.distT = 60; } return; } if (k.citizen) ui.w.watch(k.citizen.id); const h = k.citizen && !ui.seen(k.citizen.id) ? this.g.blds[this.g.folk.now(k.citizen).at || k.citizen.home] : undefined; if (h) ui.w.look(h.x, h.z, Math.min(ui.w.distT, 150)); return; }
    if (!s) return; if (a === 'shift') { s.shift = b as Shift; ui.renderPanel(); return; } if (a === 'nap') { const r = k.add(b, { topic: DEEDS[b].topic ? this.topic || topics(this.g)[0]?.id : undefined }); if (!no(r.why)) ui.toast(`${DEEDS[b].name}: ${this.at(r.at!)}`, 'info'); } else if (a === 'tag') { const r = k.add('tag', { arg: +b }); if (!no(r.why)) ui.toast(`Meglátogatod: ${this.at(r.at!)}`, 'info'); } else if (a === 'del') k.drop(+b); ui.renderPanel();
  }
  private at(h: number) { const d = dayOf(h) - dayOf(this.g.clock); return `${d <= 0 ? 'ma' : d === 1 ? 'holnap' : WEEK[dayOf(h) % 7]} ${clockText(h % 24)}`; }
  input(a: string, v: string, final: boolean) {
    const E = this.ed, P = this.plan; if (E) { if (a === 'name') E.me.name = v; else if (a === 'city') E.city = v; else if (a === 'k' || a === 'girth') { E.me.look = { ...E.me.look, [a]: +v }; this.picture(); } else if (a === 'age') { E.me.age = +v; const o = (E.fresh ? this.ui.menuEl : this.ui.dialog).querySelector('output.age'); if (o) o.textContent = `${v} év`; } return; }
    if (P) { if (a === 'pname') { P.name = v; if (!P.short || final) P.short = v.split(/\s+/).map(w => w[0] ?? '').join('').toUpperCase().slice(0, 4); } else if (a === 'idea') P.idea = v; const c = this.ui.dialog.querySelector('.poster'); if (c) c.outerHTML = this.poster(P); return; }
    if (a === 'topic') { this.topic = v; if (final) this.ui.renderPanel(); }
  }

  // ---- the character editor ---------------------------------------------------------------------
  menu() { this.ed = { fresh: true, tab: 'kulso', me: anybody(Date.now() % 9973), map: 'folyo', city: 'Újrév' }; this.drawEdit(); }
  private tabs(E: Edit): [string, string][] { return E.fresh ? [['kulso', 'Külső'], ['elet', 'Élete'], ['varos', 'Város']] : [['kulso', 'Külső'], ['elet', 'Élete']]; }
  private drawEdit() {
    const E = this.ed!, M = E.me, L = M.look, T = this.tabs(E), career = E.fresh || !!this.k?.s, sw = (f: string, C: string[], now: string, name: string) => `<div class="sw"><span>${name}</span><div>${C.map(c => act(`c:${f}=${c}`, '', 's', `style="--c:${c}" aria-pressed="${c === now}" aria-label="${name}: ${c}"`)).join('')}</div></div>`;
    const ft = features(L), pick = (f: string, name: string, O: [string, string][], now: string) => `<div class="sw"><span>${name}</span><div class="cuts">${O.map(([k, n]) => act(`${f}:${k}`, n, '', `aria-pressed="${now === k}"`)).join('')}</div></div>`;
    let b = ''; if (E.tab === 'kulso') b = `<label class="field"><span>Neve</span><input data-i="life:name" maxlength="24" value="${esc(M.name)}" autocomplete="off"></label><div class="field"><span>Alkata</span><div class="seg" role="group">${([['f', 'Nő'], ['n', 'Férfi']] as const).map(([k, n]) => act(`sex:${k}`, n, '', `aria-pressed="${M.sex === k}"`)).join('')}</div></div><label class="slide"><span>Magassága</span><input type="range" data-i="life:k" min="${M.sex === 'f' ? .88 : .92}" max="${M.sex === 'f' ? 1.02 : 1.08}" step=".01" value="${L.k}"><output></output></label><label class="slide"><span>Testalkata</span><input type="range" data-i="life:girth" min=".92" max="1.18" step=".01" value="${ft.girth}"><output></output></label>${pick('head', 'Arca', HEADS[M.sex], ft.face)}${pick('do', 'Frizurája', DOS[M.sex], ft.cut)}${pick('specs', 'Szemüvege', GLASSES, ft.specs)}
      <div class="sw"><span>Ruhája</span><div class="cuts">${CUTS[M.sex].map(([k, n]) => act(`cut:${k}`, n, '', `aria-pressed="${L.m === k}"`)).join('')}</div></div>${sw('skin', SKIN, css(L.skin), 'Bőre')}${sw('hair', [...HAIR, ...GREY.slice(0, 3)], css(L.hair), 'Haja')}${sw('top', TOPS, L.top, 'Felsője')}${sw('bottom', BOTTOMS, css(L.bottom), 'Nadrágja, szoknyája')}${sw('accent', ACCENTS, css(L.accent), 'Kiegészítője')}`;
    else if (E.tab === 'elet') b = `${E.fresh ? `<label class="slide"><span>Életkora</span><input type="range" data-i="life:age" min="20" max="55" step="1" value="${M.age}"><output class="age">${M.age} év</output></label>` : ''}<h3>Foglalkozása</h3><div class="picks">${(Object.keys(PROFS) as Prof[]).map(p => act(`prof:${p}`, `<b>${PROFS[p].name}</b><small>${career ? `${PROFS[p].pay} E Ft naponta, ${PROFS[p].plus}` : 'itt dolgozott, mielőtt megválasztották'}</small>`, '', `aria-pressed="${M.prof === p}"`)).join('')}</div><h3>Természete</h3><div class="picks">${(Object.keys(TRAITS) as Trait[]).map(p => act(`trait:${p}`, `<b>${TRAITS[p].name}</b><small>${TRAITS[p].text}</small>`, '', `aria-pressed="${M.trait === p}"`)).join('')}</div>`;
    else b = `<label class="field"><span>A város neve</span><input data-i="life:city" maxlength="20" value="${esc(E.city)}" autocomplete="off"></label><div class="picks one">${(Object.keys(MAPS) as MapId[]).map(m => act(`map:${m}`, `<b>${MAPS[m].name}</b><small>${MAPS[m].desc}</small>`, '', `aria-pressed="${m === E.map}"`)).join('')}</div><p>Egy kész kisvárosba érkezel. A polgármester nélküled is építi tovább, amíg te el nem foglalod a helyét.</p>`;
    const h = `<div class="maker hud" ${E.fresh ? '' : 'role="dialog" aria-modal="true" aria-label="Karakter"'}><div class="stage3d"><canvas width="300" height="450" role="img" aria-label="A karaktered. Húzd el, és megfordul."></canvas>${act('any', `${icon('shuffle')} Véletlen`)}</div><div class="set"><header><h2>${E.fresh ? 'Életút' : 'A karaktered'}</h2><div class="tabs" role="tablist">${T.map(([k, n]) => `<button type="button" role="tab" aria-selected="${k === E.tab}" data-a="life" data-v="tab:${k}">${n}</button>`).join('')}</div></header><div class="body">${b}</div><div class="acts foot">${act('back', E.fresh ? 'Vissza' : 'Mégse')}<span class="grow"></span>${act('next', E.fresh ? E.tab === 'varos' ? 'Kezdődhet' : 'Tovább' : 'Kész', 'main')}</div></div></div>`, H = E.fresh ? this.ui.menuEl : this.ui.dialog, y = H.querySelector('.maker .body')?.scrollTop ?? 0, same = H.dataset.t === E.tab; H.dataset.t = E.tab; H.hidden = false; H.innerHTML = h; if (same) H.querySelector('.maker .body')!.scrollTop = y;
    const c = H.querySelector('canvas')!; let x = 0, on = false; c.onpointerdown = e => { on = true; x = e.clientX; c.setPointerCapture(e.pointerId); }; c.onpointermove = e => { if (on) { this.yaw += (e.clientX - x) * .012; x = e.clientX; this.picture(); } }; c.onpointerup = () => { on = false; }; this.picture();
  }
  private picture() { const E = this.ed; if (!E) return; const c = (E.fresh ? this.ui.menuEl : this.ui.dialog).querySelector<HTMLCanvasElement>('.maker canvas'); if (c) this.ui.w.studio.shoot(E.me.look, c, 'egesz', this.yaw); }
  /** Builds a small town in the background, lets it wake up, and moves the character in. */
  private begin(E: Edit) {
    if (!E.me.name.trim()) { this.ui.toast('Adj nevet a karakterednek', 'baj'); E.tab = 'kulso'; this.drawEdit(); return; } this.ed = null; const ui = this.ui; ui.menuEl.innerHTML = `<div class="card0"><h1>${esc(E.city.trim() || 'Újrév')}</h1><p>Felkel a nap, nyitnak a boltok. Egy pillanat, és te is megérkezel.</p></div>`;
    setTimeout(() => {
      const g = newLife(E.map, Date.now() % 9973, E.me, E.city.trim() || 'Újrév'), k0 = g.extra.me as Me; ui.start(g, false, true); const h = g.blds[g.folk.get(k0.id)?.home ?? 0], w = ui.w; if (h) { w.look(h.x, h.z, 300); w.dist = 300; w.p.copy(w.pT); } w.hour = hourOf(g.clock); ui.snd.scene('fotema');
      ui.play([LIFE.nyit1, LIFE.nyit2, LIFE.nyit3], () => { ui.snd.scene(null); if (h) w.look(h.x, h.z, 150); ui.renderAll(); ui.self.show(true); });
    }, 60);
  }

  // ---- the party --------------------------------------------------------------------------------------
  poster(p: MyParty) { return `<div class="poster" style="--c:${p.color}"><span>${icon(p.sym)}</span><b>${esc(p.name || 'A párt neve')}</b><small>${esc(p.idea || 'jelmondat')}</small></div>`; }
  private drawParty() {
    const P = this.plan!, k = this.k, left = MOST - weigh(P.lean), old = !!k.party, IC = ['thumbs-down', 'minus', 'check', 'heart'], f = document.activeElement as HTMLInputElement | null, fid = f?.dataset.i, D = this.ui.dialog, y = D.querySelector('.hall')?.scrollTop ?? 0; D.hidden = false;
    D.innerHTML = `<div class="hall hud founding" role="dialog" aria-modal="true" aria-label="Párt"><header>${icon('flag')}<h2>${old ? 'A párt arculata és programja' : 'Pártalapítás'}</h2><span class="grow"></span>${act('back', icon('x'), 'sq', 'aria-label="Bezárás"')}</header><div class="two"><div>${this.poster(P)}<label class="field"><span>Neve</span><input data-i="life:pname" maxlength="22" value="${esc(P.name)}" placeholder="Pl. Napos Oldal" autocomplete="off"></label><label class="field"><span>Jelmondat</span><input data-i="life:idea" maxlength="60" value="${esc(P.idea)}" placeholder="Egy mondat a plakátra" autocomplete="off"></label><div class="sw"><span>Színe</span><div>${HUES.map(c => act(`hue:${c}`, '', 's', `style="--c:${c}" aria-pressed="${c === P.color}" aria-label="Szín ${c}"`)).join('')}</div></div><div class="sw"><span>Jele</span><div class="syms">${SYMBOLS.map(c => act(`sym:${c}`, icon(c), 'sq', `aria-pressed="${c === P.sym}" aria-label="${c}"`)).join('')}</div></div></div>
      <div><h3>Program</h3><p>Válaszd ki, mi mellett és mi ellen álltok ki. ${left ? `Még ${left} pontod van.` : 'Minden pontod elfogyott.'}</p>${AXES.map(a => `<div class="axis"><span>${AXIS[a]}</span><div class="seg" role="group" aria-label="${AXIS[a]}">${LEVEL.map((v, i) => act(`lean:${a}=${v}`, icon(IC[i]), '', `aria-pressed="${(P.lean[a] ?? 0) === v || (v === 1 && P.lean[a] > 0 && P.lean[a] < 1.5) || (v === 2 && P.lean[a] >= 1.5)}" title="${FOCUS[i]}"`)).join('')}</div></div>`).join('')}<h3>Kiknek tetszik?</h3>${GROUP_IDS.map(q => { const [t, c] = taste(fit(P.lean, q)); return `<div class="row"><span>${GROUPS[q].name}</span><b class="${c}">${t}</b></div>`; }).join('')}</div></div><div class="acts foot">${k.s && !old ? `<small>Bejegyzés: ${money(FOUND.money)}</small>` : k.s ? '<small>A program megváltoztatása bizalomba kerül</small>' : ''}<span class="grow"></span>${act('next', old ? 'Mentés' : 'Megalapítom', 'main', P.name.trim() && weigh(P.lean) >= 2 ? '' : 'disabled title="Név és legalább két pontnyi program kell"')}</div></div>`;
    D.querySelector('.hall')!.scrollTop = y; if (fid) D.querySelector<HTMLInputElement>(`[data-i="${fid}"]`)?.focus({ preventScroll: true }); const go = D.querySelector<HTMLButtonElement>('.foot .main')!; D.querySelector<HTMLInputElement>('[data-i="life:pname"]')!.oninput = e => { go.disabled = !(e.target as HTMLInputElement).value.trim() || weigh(P.lean) < 2; };
  }

  // ---- questions and big moments -------------------------------------------------------------------------
  private draw() {
    const c = this.card!, D = this.ui.dialog, w = c.who! > 0 ? this.g.folk.get(c.who) : undefined; D.hidden = false;
    D.innerHTML = `<div class="scene hud mine" role="dialog" aria-modal="true" aria-label="${esc(c.title)}"><canvas class="shot" width="280" height="300" aria-hidden="true"></canvas><header><h2>${esc(c.title)}</h2>${c.sub ? `<small>${esc(c.sub)}</small>` : ''}</header><p>${esc(c.text)}</p>${c.opts ? `<div class="choices">${c.opts.map((o, i) => act(`pick:${i}`, `<b>${esc(o.t)}</b><small>${esc(o.hint)}</small>`)).join('')}</div>` : `<div class="acts">${act('ok', c.ok ?? 'Rendben', 'main')}</div>`}</div>`;
    const s = D.querySelector('canvas')!; if (w) this.ui.shot(this.g.folk.who(w), s, 'fel', .3); else if (c.who) this.ui.w.studio.shoot({ ...look({ seed: 40, sex: 'f', age: 34 }), m: 'w_office' }, s, 'fel', .3); else if (this.k.me) this.ui.w.studio.shoot(this.k.me.look, s, 'fel', .3); D.querySelector<HTMLElement>('.main, .choices button')?.focus({ preventScroll: true });
  }
}

// ---- panels ---------------------------------------------------------------------------------------------------
const portrait = (ui: UI, sub: string) => { const me = ui.life.k.me!; return `<div class="pcard"><canvas class="shot" width="200" height="240" role="img" aria-label="${esc(me.name)}"></canvas><div><b>${esc(me.name)}</b><small>${sub}</small><div class="acts">${act('cam', icon('video'), 'sq', 'title="Kamera rajtam" aria-label="Kamera rajtam"')}${act('edit', icon('pencil'), 'sq', 'title="A karakter szerkesztése" aria-label="A karakter szerkesztése"')}</div></div></div>`; };
const shoot = (ui: UI) => (r: HTMLElement) => { const v = r.querySelector<HTMLCanvasElement>('.pcard .shot'), c = ui.life.k.citizen; if (v && c) ui.shot(ui.g.folk.who(c), v, 'fel'); else if (v) ui.w.studio.shoot(ui.life.k.me!.look, v, 'fel'); };
/** The player's own day: who they are, what they plan and what has come of it. */
export function mine(ui: UI): Panel {
  const L = ui.life, k = L.k, s = k.s, me = k.me, g = ui.g, c = k.citizen; if (!me) return { title: 'Én', html: `<p>Lehet saját karaktered: itt lakik a városban, munkába jár, sétál, és ő ül a polgármesteri székben.</p><div class="acts">${act('edit', `${icon('user-plus')} Karakter készítése`, 'main')}</div>` };
  const age = c ? Math.floor(g.folk.age(c)) : me.age, now = () => { if (!c) return ''; const q = g.folk.now(c), d = doing(ui, c); return `${icon(d.icon)}<span>${esc(q.say && !q.way ? q.say : d.text)}${d.at ? `<small>${esc(d.at)}</small>` : ''}</span>`; }; ui.live.mit = now; const head = portrait(ui, `${age} éves ${s ? stageName(s.stage) : 'polgármester'}`) + `<div class="act-now"><span data-l="mit">${now()}</span></div>`;
  if (!s || s.stage === 'polgar') return { title: 'Én', html: `${head}<div class="acts">${button('panel', 'partom', `${icon('flag')} ${k.party ? esc(k.party.name) : 'A pártom'}`)}</div>${s ? history(s.log) : ''}`, after: shoot(ui) };
  const T = topics(g), f = k.free(), pick = T.find(q => q.id === L.topic) ?? T[0], list = (I: string[]) => `<div class="deeds">${I.map(id => { const D = DEEDS[id], why = k.bar(id); return act(`nap:${id}`, `${icon(D.icon)}<span><b>${D.name}</b><small>${why ?? (D.cost ? money(D.cost) : D.text)}</small></span>`, '', `${why ? 'disabled' : ''} title="${D.text}${D.cost ? `. ${money(D.cost)}` : ''}"`); }).join('')}</div>`;
  return { title: 'Napom', html: `${head}<div class="mstats">${([['Ismertség', s.known / 100, pct(s.known / 100)], ['Bizalom', s.trust / 100, pct(s.trust / 100)], ['Szakértelem', s.lore / 10, num(Math.floor(s.lore))], ['Szónoklat', s.speech / 10, num(Math.floor(s.speech))]] as [string, number, string][]).map(([n, v, t]) => `<div><small>${n}</small><b>${t}</b>${meter(v, { invert: true, label: n })}</div>`).join('')}</div>${row('Zsebpénz', money(s.purse))}${daily(ui)}${c?.job ? `<h3>Munka közben</h3><div class="seg wide" role="group" aria-label="Munka közben">${(Object.keys(SHIFTS) as Shift[]).map(q => act(`shift:${q}`, SHIFTS[q].name, '', `aria-pressed="${(s.shift ?? 'beszel') === q}" title="${SHIFTS[q].text}"`)).join('')}</div><p>${SHIFTS[s.shift ?? 'beszel'].text}.</p>` : ''}
    <h3>Naptár</h3>${s.todo.length ? s.todo.map((q, i) => `<div class="item">${icon(DEEDS[q.id].icon)}<div><b>${DEEDS[q.id].name}${q.arg ? `: ${esc(g.folk.get(q.arg)?.name ?? '')}` : ''}</b><small>${when(g, q, me.trait)}</small></div>${act(`del:${i}`, icon('x'), 'sq', 'aria-label="Törlés a naptárból" title="Mégsem"')}</div>`).join('') : '<p>Üres. A munka után tiéd az este, válassz valamit!</p>'}
    <h3>Mit csinálsz ${f ? `${L['at'](f.day * 24 + slots(f.day, me.trait)[f.i])}-kor` : 'legközelebb'}?</h3>${list(['szomszed', 'onkentes', 'tulora', 'tanul', 'szonok', 'forum', 'tag', 'pihen'])}<h3>Egy ügyért</h3><label class="field"><span>Az ügyed</span><select data-i="life:topic">${T.map(q => `<option value="${q.id}"${q === pick ? ' selected' : ''}>${q.name}</option>`).join('')}</select></label>${pick ? `<p>${pick.text}${s.sign ? ` Aláírásod van: ${num(s.sign.n)} / ${num(s.sign.need)}.` : ''}</p>` : ''}${list(['alairas', 'lap'])}${history(s.log)}`, after: shoot(ui) };
}
const history = (L: [number, string][]) => L.length ? `<h3>Eddig történt</h3><ul class="news">${L.map(([at, t]) => `<li><small>${stamp(at)}</small><p>${esc(t)}</p></li>`).join('')}</ul>` : '';
/** The party: what is still missing for it, its face and programme, and its members. */
export function club(ui: UI): Panel {
  const k = ui.life.k, s = k.s, p = k.party, g = ui.g, F = g.folk; if (!s) return { title: 'A pártom', html: `${ui.life.poster(p ?? PLAIN)}${programme((p ?? PLAIN).lean)}<div class="acts">${act('party', `${icon('pencil')} ${p ? 'Szerkesztés' : 'Saját pártot tervezek'}`, 'main')}</div>` };
  const top = p ? `${ui.life.poster(p)}${programme(p.lean)}<h3>Kik szavaznának rád</h3>${GROUP_IDS.map(q => { const v = s.stage === 'polgar' ? ui.hall.c.trust()[q] : k.appeal(q); return `<div class="group"><b>${GROUPS[q].name}</b><span>${pct(v)}</span>${meter(v, { invert: true, label: GROUPS[q].name })}</div>`; }).join('')}<div class="acts">${act('party', `${icon('pencil')} Arculat és program`)}</div>` : `<p>Egy párthoz ismertség, bizalom, társak és egy kis pénz kell.</p>${k.needs().map(q => `<div class="group"><b>${q.text}</b><span>${num(q.now)} / ${num(q.need)}</span>${meter(q.now / q.need, { invert: true, label: q.text })}</div>`).join('')}<div class="acts">${act('party', `${icon('flag')} Pártot alapítok`, 'main', k.ready ? '' : 'disabled')}</div>`;
  const M = s.members.map(i => F.get(i)).filter(c => !!c), who = (c: (typeof M)[number], x: string) => `<div class="item"><div><b>${button('folk', `ki:${c!.id}`, esc(c!.name), 'lnk')}</b><small>${Math.floor(F.age(c!))} éves ${F.title(c!)}, szívügye: ${AXIS[F.habit(c!).care]}</small></div>${x}</div>`;
  return { title: p ? p.name : 'Pártom', html: `${top}<h3>${p ? 'Tagok' : 'Akik melletted állnak'} (${M.length} / ${k.limit()})</h3>${M.map(c => who(c, '')).join('') || '<p>Még senki. Kezdd azokkal, akik hasonlóan gondolkodnak.</p>'}${s.stage !== 'polgar' ? `<h3>Kit keress meg?</h3>${k.prospects(5).map(c => who(c, `<small title="Ennyi az esélye, hogy igent mond">${pct(k.likes(c))}</small>${act(`tag:${c.id}`, 'Felkeresem')}`)).join('')}` : ''}` };
}
const programme = (L: Lean) => { const A = AXES.filter(a => L[a]).sort((a, b) => (L[b] ?? 0) - (L[a] ?? 0)); return A.length ? `<ul class="tags">${A.map(a => `<li class="${L[a]! < 0 ? 'dn' : ''}">${icon(L[a]! >= 1.5 ? 'heart' : L[a]! > 0 ? 'check' : 'thumbs-down')}${AXIS[a]}</li>`).join('')}</ul>` : ''; };
export type { Look };
