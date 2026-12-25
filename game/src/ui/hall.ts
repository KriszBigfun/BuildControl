// The town hall on screen: the council chamber with its votes, the campaign, the debate and election night, and the panel behind them.
import { HALL } from '../audio/script';
import { span, stamp } from '../sim/clock';
import { AXIS, CAMPAIGN, COST, Council, GROUPS, GROUP_IDS, MOVES, OPEN, PARTIES, PARTY_IDS, SHUT, START, VOWS, type Ballot, type Motion, type Party, type Result, type Seat, type State, type Vote } from '../sim/council';
import type { Panel } from './panels';
import { fmt, type Game } from '../sim/game';
import { sprite } from './art';
import { lineChart } from './chart';
import { button, esc, icon, meter, num, pct } from './dom';
import type { UI } from './ui';

/** Order of the lists in the chamber, from left to right. */
const ROW: Party[] = ['kozos', 'kek', 'vall', 'rend', 'zold'];
type Room = { k: 'ules'; m?: Motion; r?: Result; V?: Vote[]; sel: number; done: Result[]; gone?: boolean } | { k: 'urna'; b: Ballot } | { k: 'vita'; i: number; Q: ReturnType<Council['questions']> };
const act = (v: string, html: string, cls = '', attr = '') => button('hall', v, html, cls, attr);
const dot = (p: Party) => `<i class="pdot" style="--c:${PARTIES[p].color}"></i>`;
const mood = (v: number) => v > .45 ? 'szoros szövetséges' : v > .15 ? 'jó viszony' : v > -.15 ? 'semleges' : v > -.45 ? 'hűvös viszony' : 'ellenfél';

/** A small portrait made from the person's number, so that everybody keeps their face. */
export function face(q: { id: number; name: string; party: Party }): string {
  const h = (q.id * 2654435761) >>> 0, skin = ['#f0c9a8', '#e0b08e', '#d6a17a', '#c08a63', '#f3d3b8'][h % 5], hair = ['#2b2320', '#5a3a24', '#8a5a30', '#b9b4aa', '#7a2f1c', '#d8b36a'][(h >>> 4) % 6], fem = /(a|Edit|Irén|Boglárka|Tímea)$/.test(q.name.split(' ')[1] ?? '') && !/(Kocsis|Barta)$/.test(q.name), k = (h >>> 9) % 3, coat = PARTIES[q.party].color;
  const back = fem ? [`<path d="M9 20C7 6 31 6 29 20L30 29H8Z" fill="${hair}"/>`, `<circle cx="19" cy="6.5" r="4" fill="${hair}"/>`, `<path d="M9.5 19C8 7 30 7 28.500 19L28.500 23H9.500Z" fill="${hair}"/>`][k] : '', top = fem ? `<path d="M10.500 17C10 7 28 7 27.500 17C24 12 17 11.500 10.500 17Z" fill="${hair}"/>` : [`<path d="M10.500 16C9 6 29 6 27.500 16C26 12.500 13 12 10.500 16Z" fill="${hair}"/>`, `<path d="M10.500 17C9 6 29 5 27.500 15C22 13 18 10.500 10.500 17Z" fill="${hair}"/>`, `<path d="M10.300 17.500C10 14 11 12 12 11.500L12 16ZM27.700 17.500C28 14 27 12 26 11.500L26 16Z" fill="${hair}"/>`][k];
  const beard = !fem && (h >>> 13) % 3 === 0 ? `<path d="M12 20C12 28 26 28 26 20C23 23 15 23 12 20Z" fill="${hair}"/>` : '', specs = (h >>> 16) % 3 === 0 ? '<path d="M12.500 17.500h5v3h-5zM20.500 17.500h5v3h-5zM17.500 18.500h3" fill="none" stroke="#20262d" stroke-width=".9"/>' : '';
  return `<svg class="face" viewBox="0 0 38 38" aria-hidden="true"><rect width="38" height="38" rx="9" fill="#dfe5ea"/>${back}<path d="M5 38C5 30 12 28 19 28S33 30 33 38Z" fill="${coat}"/><path d="M15 25h8v5l-4 3-4-3z" fill="${skin}"/><ellipse cx="19" cy="18.500" rx="8" ry="9" fill="${skin}"/>${beard}${top}<circle cx="15.500" cy="19" r="1" fill="#20262d"/><circle cx="22.500" cy="19" r="1" fill="#20262d"/><path d="M16.500 23.500q2.500 1.500 5 0" stroke="#8a4a3a" stroke-width="1" fill="none" stroke-linecap="round"/>${specs}</svg>`;
}

/** Places of n seats in a half circle, sorted from left to right. Percentages of a 2:1 box. */
export function places(n: number): [number, number][] {
  const rows = n < 8 ? 1 : n < 13 ? 2 : 3, R = Array.from({ length: rows }, (_, i) => 1 - i * .3), sum = R.reduce((a, b) => a + b, 0), out: { a: number; r: number }[] = []; let left = n; R.forEach((r, i) => { const k = i === rows - 1 ? left : Math.round(n * r / sum); left -= k; for (let j = 0; j < k; j++) out.push({ a: k === 1 ? .5 : j / (k - 1), r }); });
  return out.sort((p, q) => p.a - q.a || q.r - p.r).map(({ a, r }) => { const t = Math.PI * (1 - (.06 + a * .88)); return [50 + Math.cos(t) * r * 44, 92 - Math.sin(t) * r * 80]; });
}

export class Hall {
  c!: Council; room: Room | null = null; private g!: Game;
  constructor(private ui: UI) {}
  start(g: Game) { this.g = g; this.c = new Council(g); this.room = null; }
  get s(): State | undefined { return this.c?.s; }
  get on() { return !!this.room; }
  private say(id: string, wait = 0) { const L = HALL[id]; if (L) setTimeout(() => { if (this.room) this.ui.snd.say(L, 'jelenet'); }, wait); }

  /** Called every frame: shows what the council has to tell. */
  tick() {
    const c = this.c; while (c.news.length) { const n = c.news.shift()!; if (n.t === 'session') { this.ui.toast(`Kezdődik a testületi ülés, ${c.s!.agenda.length} napirendi ponttal`, 'info', undefined, undefined, 'hall:be'); this.ui.snd.hit('nyit', .7); } else if (n.t === 'ballot') this.night.push(n.b); else if (n.t === 'campaign') this.ui.snd.say(HALL.kampany, 'esemeny'); else if (n.t === 'formed') this.ui.snd.say(HALL.megalakult, 'esemeny'); this.ui.renderTop(); if (this.ui.panel === 'hivatal') this.ui.renderPanel(); }
    const p = c.s; this.ui.w.posters.show(this.g, p && c.campaign ? p.rival.party : null, p?.did.plakat !== undefined);
    if (this.night.length && this.ui.idle) this.show({ k: 'urna', b: this.night.shift()! });
  }
  private night: Ballot[] = [];
  /** The chip in the status strip. */
  chip(): string { const s = this.s; if (!s) return ''; return (s.live ? act('be', `${icon('gavel')}<span>Ülés</span>`, 'alert note', `title="Tart a testületi ülés, ${SHUT} óráig szavazhatsz"`) : '') + (this.c.campaign ? act('kampany', `${icon('vote')}<span>${span(s.vote - this.g.clock)}</span>`, 'alert note', 'title="Tart a kampány, ennyi van a választásig"') : ''); }

  // ---- rooms -------------------------------------------------------------------------
  private show(r: Room) { this.ui.setTool(null); this.room = r; this.render(); if (r.k === 'urna') { this.say(r.b.won ? 'nyert' : 'vesztett', 700); this.ui.snd.hit(r.b.won ? 'siker' : 'baj', .8); } if (r.k === 'vita') this.ask(r); }
  private ask(r: Room & { k: 'vita' }) { const i = Object.values(HALL).findIndex(h => h.text === r.Q[r.i].q); if (i >= 0) this.ui.snd.say(Object.values(HALL)[i], 'jelenet'); }
  leave() { if (!this.room) return; this.room = null; this.ui.dialog.hidden = true; this.ui.dialog.classList.remove('mid'); this.ui.snd.quiet('jelenet'); this.ui.renderTop(true); this.ui.renderPanel(); this.ui.renderDock(); }
  private open() { const s = this.s; if (!s?.live || !s.agenda.length) { if (s) s.live = false; this.ui.renderPanel(); return; } this.show({ k: 'ules', m: s.agenda[0], sel: 0, done: [] }); this.say(`nyit${1 + s.n % 3}`); }
  act(v: string) {
    const [k, a = ''] = v.split(':'), c = this.c, s = this.s, r = this.room, ui = this.ui; const no = (t: string | null | undefined) => { if (t) { ui.toast(t, 'baj'); ui.snd.hit('hiba', .4); } return !!t; };
    if (k === 'be') { this.open(); return; } if (k === 'ki') { this.leave(); return; } if (k === 'kampany') { ui.tab.hivatal = 'kampany'; ui.openPanel('hivatal'); return; } if (!s) return;
    if (r?.k === 'ules') {
      if (k === 'seat') { r.sel = r.sel === +a ? 0 : +a; this.render(); return; } if (k === 'lobby' && r.m) { const [id, d] = a.split('/').map(Number); no(c.lobby(r.m, id, d as 1 | -1)); this.render(); return; }
      if (k === 'vote' && r.m) { r.V = c.votes(r.m, +a as 1 | 0 | -1); r.r = c.settle(r.m, r.V); r.done.push(r.r); r.sel = 0; this.render(); const w = 420 + r.V.length * 90; ui.snd.hit('katt', .5); setTimeout(() => { if (this.room === r && r.r) ui.snd.hit(r.r.ok ? 'siker' : 'zar', .6); }, w); this.say(r.r.yes === r.r.no ? 'egyenlo' : `${r.r.ok ? 'igen' : 'nem'}${1 + r.r.yes % 2}`, w); return; }
      if (k === 'drop' && r.m) { s.agenda = s.agenda.filter(m => m !== r.m); this.next(r); return; } if (k === 'veto' && r.r) { if (!no(c.veto(r.r))) ui.toast('Megvétóztad a döntést', 'info'); this.render(); return; }
      if (k === 'next') { this.next(r); return; } if (k === 'rest') { r.done.push(...c.run()); this.next(r); return; }
    }
    if (r?.k === 'vita' && k === 'answer') { c.answer(r.Q[r.i].a[+a].fx); if (++r.i < r.Q.length) { this.render(); this.ask(r); } else { this.leave(); const [m, o] = c.race(); ui.toast(`Vége a vitának. A felmérés szerint ${pct(m)}, a kihívódé ${pct(o)}.`, m > o ? 'jo' : 'info', 'Révi Hírlap'); } return; }
    if (k === 'extra') { if (!no(c.extra())) this.open(); } else if (k === 'early') { if (!no(c.early())) ui.toast('Előrehozott választás lesz, kezdődik a kampány', 'info'); } else if (k === 'deputy') s.deputy = !s.deputy; else if (k === 'alone') s.alone = !s.alone;
    else if (k === 'off') { s.agenda = s.agenda.filter(m => m.id !== +a); } else if (k === 'party') this.party = this.party === a ? '' : a as Party; else if (k === 'move') { if (a === 'vita') { if (c.wait('vita') || !c.campaign) return; this.show({ k: 'vita', i: 0, Q: c.questions() }); return; } const q = c.move(a); if (!no(q.why)) ui.toast(q.text!, 'info'); } else if (k === 'vow') { if (!no(c.vow(a))) ui.toast(`Megígérted: ${VOWS[a].text}`, 'info'); }
    ui.renderPanel(); ui.renderTop(true);
  }
  private next(r: Room & { k: 'ules' }) { const s = this.s!; r.r = r.V = undefined; r.sel = 0; r.m = s.agenda[0]; if (!r.m) { s.live = false; r.gone = true; this.say('zar'); if (!r.done.length) { this.leave(); return; } } this.render(); }

  // ---- drawing ------------------------------------------------------------------------------
  /** The chamber; `mark` tells what to show on a seat. */
  private chamber(mark: (q: Seat, i: number) => [string, string, string], sel = 0, mid = ''): string {
    const S = [...this.s!.seats].sort((a, b) => ROW.indexOf(a.party) - ROW.indexOf(b.party) || a.id - b.id), P = places(S.length); return `<div class="chamber">${S.map((q, i) => { const [ic, cls, label] = mark(q, i); return act(`seat:${q.id}`, ic ? icon(ic) : '', `seat ${cls}`, `style="left:${P[i][0].toFixed(1)}%;top:${P[i][1].toFixed(1)}%;--c:${PARTIES[q.party].color};--i:${i}" aria-pressed="${q.id === sel}" aria-label="${esc(q.name)}, ${PARTIES[q.party].name}${label ? `, ${label}` : ''}" title="${esc(q.name)}, ${PARTIES[q.party].name}"`); }).join('')}<div class="mid">${mid}</div></div>`;
  }
  private legend(n: Record<Party, number>) { return `<ul class="lists">${ROW.filter(p => n[p]).map(p => `<li>${dot(p)}${PARTIES[p].name} <b>${n[p]}</b></li>`).join('')}</ul>`; }
  private seats() { const n = Object.fromEntries(PARTY_IDS.map(p => [p, 0])) as Record<Party, number>; for (const q of this.s!.seats) n[q.party]++; return n; }
  render() {
    const r = this.room; if (!r) return; const d = this.ui.dialog; d.hidden = false; d.innerHTML = r.k === 'ules' ? this.session(r) : r.k === 'urna' ? this.count(r.b) : this.debate(r);
    d.querySelector<HTMLElement>('.main, .choices button')?.focus({ preventScroll: true });
  }
  private session(r: Room & { k: 'ules' }): string {
    const c = this.c, s = this.s!, m = r.m, head = (t: string, x = '') => `<header>${icon('gavel')}<h2>${t}</h2>${x}<span class="inf" title="Befolyás: ebből győzöl meg képviselőket">${icon('handshake')}${Math.floor(s.inf)}</span>${act('ki', icon('x'), 'sq', `aria-label="Kimegyek az ülésről" title="Kimegyek, ${SHUT} óráig visszajöhetek"`)}</header>`, box = (h: string) => `<div class="hall hud" role="dialog" aria-modal="true" aria-label="Testületi ülés">${h}</div>`;
    if (!m) return box(`${head('Az ülés véget ért')}<ul class="acta">${r.done.map(q => `<li>${icon(q.ok ? 'check' : 'x', q.ok ? 'up' : 'dn')}<span>${esc(q.title)}</span><b>${q.yes} : ${q.no}</b></li>`).join('')}</ul><div class="acts">${act('ki', 'Rendben', 'main')}</div>`);
    const by = m.by ? c.seat(m.by) : null, V = r.V && new Map(r.V.map(v => [v.id, v.v])), [y, n, u] = c.count(m), q = r.sel ? c.seat(r.sel) : null, fair = (v: number) => v > .12 ? ['check', 'yes soon', 'várhatóan igen'] : v < -.12 ? ['x', 'no soon', 'várhatóan nem'] : ['minus', 'soon', 'bizonytalan'];
    const chamber = this.chamber(k => V ? V.get(k.id)! > 0 ? ['check', 'yes cast', 'igen'] : V.get(k.id)! < 0 ? ['x', 'no cast', 'nem'] : ['minus', 'cast', 'tartózkodott'] : fair(c.stance(k, m)) as [string, string, string], r.sel, V ? `<b class="res ${r.r!.ok ? 'up' : 'dn'}" style="--i:${s.seats.length}">${r.r!.ok ? 'Elfogadva' : 'Elutasítva'}</b><small>${r.r!.yes} igen, ${r.r!.no} nem</small>` : `<b>${y} : ${n}</b><small>várható${u ? `, ${u} bizonytalan` : ''}</small>`);
    const talk = q ? `<div class="talker">${face(q)}<div><b>${esc(q.name)}</b><small>${dot(q.party)}${PARTIES[q.party].name}, szívügye: ${AXIS[q.own]}, ${mood((s.bond[q.party] + q.bond) / 2)}</small>${V ? '' : `<div class="acts">${act(`lobby:${q.id}/1`, `${icon('thumbs-up')} Kérem, támogassa`, '', s.inf < COST.talk ? 'disabled' : '')}${act(`lobby:${q.id}/-1`, `${icon('thumbs-down')} Kérem, ellenezze`, '', s.inf < COST.talk ? 'disabled' : '')}<small>${COST.talk} befolyás</small></div>`}</div></div>` : c.debate(m).map(t => `<div class="talker">${face(t.seat)}<div><p>${esc(t.text)}</p><small>${dot(t.seat.party)}${esc(t.seat.name)}, ${t.yes ? 'mellette' : 'ellene'}</small></div></div>`).join('');
    const foot = V ? `${r.r!.ok && m.by && (m.act.t === 'policy' || m.act.t === 'tax') ? act('veto', `Vétó <small>${COST.veto} befolyás</small>`, 'danger', s.inf < COST.veto ? 'disabled' : '') : ''}<span class="grow"></span>${act('next', s.agenda.length ? 'Következő pont' : 'Ülés vége', 'main')}` : m.by ? `${act('rest', 'Rábízom az alpolgármesterre', 'link')}<span class="grow"></span>${act('vote:-1', `${icon('x')} Nem`)}${act('vote:0', 'Tartózkodom')}${act('vote:1', `${icon('check')} Igen`, 'main')}` : `${act('drop', 'Visszavonom', 'link')}<span class="grow"></span>${act('vote:1', 'Szavazzunk', 'main')}`;
    return box(`${head('Testületi ülés', `<small>${r.done.length + (V ? 0 : 1)}. pont, még ${s.agenda.length - (V ? 0 : 1)} van hátra</small>`)}<div class="two"><div>${chamber}${this.legend(this.seats())}</div><div><small>${by ? `${esc(by.name)} javaslata` : 'A te javaslatod'}</small><h3>${esc(m.title)}</h3><p>${esc(m.text)}</p>${talk}</div></div><div class="acts foot">${foot}</div>`);
  }
  private count(b: Ballot): string {
    const s = this.s!, P = PARTIES[b.party], again = !!this.g.extra.story && s.story === 0 && !b.won, all = Math.max(b.mayor + (1 - b.mayor), 1), bar = (name: string, v: number, c: string, k: string) => `<div class="race"><span>${k}${esc(name)}</span><b>${pct(v / all)}</b><i><u style="width:${v * 100}%;background:${c}"></u></i></div>`;
    return `<div class="hall hud" role="dialog" aria-modal="true" aria-label="Választási eredmény"><header>${icon('vote')}<h2>${b.won ? 'Megnyerted a választást' : `${esc(b.rival)} győzött`}</h2><small>részvétel ${pct(b.turnout)}</small></header><div class="two"><div>${this.chamber(() => ['', 'cast', ''], 0, `<b>${s.seats.length}</b><small>képviselő</small>`)}${this.legend(b.seats)}</div><div>${bar('Te', b.mayor, PARTIES.kek.color, dot('kek'))}${bar(b.rival, 1 - b.mayor, P.color, dot(b.party))}${b.kept + b.broken ? `<p>${b.kept ? `Betartott ígéretek: ${b.kept}. ` : ''}${b.broken ? `Megszegett ígéretek: ${b.broken}, ezt a szavazók megjegyezték.` : 'Ezt a szavazók díjazták.'}</p>` : ''}<p>${b.won ? 'Friss bizalommal indul a ciklus: +25 befolyás. A testület összetétele a szavazatok szerint alakult át.' : again ? 'Az eredményt vitatják, négy nap múlva megismétlik a választást. Javíts azon, amire a leginkább elégedetlen csoportok panaszkodnak.' : 'A városházán maradsz, de ellenzékből: lassabban gyűlik a befolyásod, és minden adóváltozásról a testület dönt.'}</p></div></div><div class="acts foot"><span class="grow"></span>${act('ki', b.won ? 'Folytassuk a munkát' : 'Rendben', 'main')}</div></div>`;
  }
  private debate(r: Room & { k: 'vita' }): string { const q = r.Q[r.i], o = this.s!.rival; return `<div class="scene hud" role="dialog" aria-modal="true" aria-label="Polgármesteri vita">${sprite('arcok', 'nora')}<header><h2>Szalai Nóra</h2><small>polgármesteri vita, ${r.i + 1}. kérdés a ${r.Q.length} közül, ellenfeled ${esc(o.name)}</small></header><p>${esc(q.q)}</p><div class="choices">${q.a.map((a, i) => act(`answer:${i}`, `<b>${esc(a.t)}</b><small>${Object.entries(a.fx).filter(e => Math.abs(e[1]!) > 1).map(([k, v]) => `${GROUPS[k as 'fiatal'].name} ${v! > 0 ? '+' : '−'}`).join(', ')}</small>`)).join('')}</div></div>`; }

  // ---- the panel -----------------------------------------------------------------------------------
  private party: Party | '' = '';
  /** Expected result of the mayor's own proposal, for lists of policies. */
  hint(id: string, d = 0): string { if (!this.c?.rules) return ''; const m = this.c.pending({ t: 'policy', id, on: true, d: d || undefined }); if (!m) return ''; const [y, n] = this.c.count(m); return ` <b class="due">${icon('gavel')}Napirenden, várhatóan ${y} : ${n}</b>`; }
  panel(tabs: (act: string, now: string, L: [string, string][]) => string, rules: () => string): Panel {
    const s = this.s, c = this.c, g = this.g, ui = this.ui, t = ui.tab.hivatal ?? 'ules', head = tabs('tab:hivatal', t, [['ules', 'Ülés'], ['rendelet', 'Rendeletek'], ['testulet', 'Testület'], ['kampany', 'Választás']]), sw = (k: string, name: string, text: string, on: boolean) => `<div class="item"><div><b>${name}</b><small>${text}</small></div><button type="button" class="switch" role="switch" aria-checked="${on}" aria-label="${name}" data-a="hall" data-v="${k}"><i></i></button></div>`;
    if (t === 'rendelet') return { title: 'Önkormányzat', html: `${head}<p>${c.rules ? 'Amit bekapcsolsz, a következő ülésen szavazásra kerül.' : 'Az egész városra érvényesek.'} Egy-egy városrésznek a Kerületek oldalon hozhatsz sajátot.</p>${rules()}` };
    if (!s) return { title: 'Önkormányzat', html: `${head}<p>${num(START)} lakosnál megalakul a képviselő-testület. Addig egyedül döntesz.</p>${meter(g.pop / START, { invert: true, label: 'Lakosok' })}` };
    if (t === 'testulet') {
      const n = this.seats(); return { title: 'Önkormányzat', html: `${head}${this.chamber(() => ['', '', ''], 0, `<b>${s.seats.length}</b><small>képviselő</small>`)}${ROW.map(p => { const P = PARTIES[p], on = this.party === p; return `<div class="line">${act(`party:${p}`, `${dot(p)}<span>${P.name}</span><b>${n[p]}</b>`, 'head', `aria-expanded="${on}"`)}${on ? `<div class="body"><p>${P.idea}</p>${p === 'kek' ? '' : `<div class="row"><span>Kapcsolatod velük</span><b>${mood(s.bond[p])}</b></div>`}${s.seats.filter(q => q.party === p).map(q => `<div class="talker">${face(q)}<div><b>${esc(q.name)}</b><small>szívügye: ${AXIS[q.own]}</small></div></div>`).join('')}</div>` : ''}</div>`; }).join('')}` };
    }
    if (t === 'kampany') {
      const w = c.weight(), T = c.trust(), [m, o] = c.race(), P = PARTIES[s.rival.party], story = (g.extra.story as { ch: number } | undefined)?.ch ?? 9, on = c.campaign, vows = s.vows.filter(v => !on || v.at > s.vote - (CAMPAIGN + 1) * 24);
      const poll = `<div class="race"><span>${dot('kek')}Te</span><b>${pct(m)}</b><i><u style="width:${m * 100}%;background:${PARTIES.kek.color}"></u></i></div>${s.vote ? `<div class="race"><span>${dot(s.rival.party)}${esc(s.rival.name)}</span><b>${pct(o)}</b><i><u style="width:${o * 100}%;background:${P.color}"></u></i></div>` : ''}`;
      return { title: 'Önkormányzat', html: `${head}<p>${s.alone && !s.vote ? 'Testület nélkül nincs választás.' : !s.vote ? story < 6 ? 'A választás a 7. fejezetben jön el. Addig is látod, ki mennyire bízik benned.' : 'Hamarosan kiírják a választást.' : on ? `Tart a kampány, a választásig ${span(s.vote - g.clock)} van hátra.` : `A következő választás ${span(s.vote - g.clock)} múlva lesz.`}</p>${poll}<h3>Ki bízik benned</h3>${[...GROUP_IDS].sort((a, b) => T[a] - T[b]).map(k => `<div class="group" title="A szavazók ${pct(w[k])}-a"><b>${GROUPS[k].name}</b><span>${pct(T[k])}</span>${meter(T[k], { invert: true, label: GROUPS[k].name })}<small>${GROUPS[k].care}</small></div>`).join('')}
        ${on ? `<h3>Kampány</h3>${Object.entries(MOVES).map(([k, M]) => { const h = c.wait(k), p = c.price(k), cost = `${p ? fmt(p) : ''}${M.inf ? `${icon('handshake')}${M.inf}` : ''}`; return `<div class="item">${icon(M.icon)}<div><b>${M.name}</b><small>${M.text}</small></div>${h > 0 ? `<small>${k === 'vita' ? 'megvolt' : span(h)}</small>` : act(`move:${k}`, cost || 'Mehet', '', `${s.inf < M.inf ? 'disabled' : ''} title="${M.inf ? `${M.inf} befolyásba kerül` : ''}"`)}</div>`; }).join('')}<h3>Ígéretek</h3><p>Legfeljebb kettő. A következő választáson számonkérik.</p>${Object.entries(VOWS).map(([k, v]) => `<div class="item"><div><b>${v.name}</b><small>${GROUPS[v.group].name} várják</small></div>${vows.some(q => q.id === k) ? icon('check') : act(`vow:${k}`, 'Megígérem', '', vows.length > 1 ? 'disabled' : '')}</div>`).join('')}` : `${vows.length ? `<h3>Amit megígértél</h3>${vows.map(v => { const V = VOWS[v.id], ok = V.ok(g, v.base); return `<div class="row"><span>${V.name}</span><b class="${ok ? 'up' : 'dn'}">${ok ? 'teljesül' : 'még nem'}</b></div>`; }).join('')}` : ''}${s.vote ? `<div class="acts">${act('early', `Előrehozott választás <small>${COST.early} befolyás</small>`, '', s.inf < COST.early ? 'disabled' : '')}</div>` : ''}`}<div class="polls"></div>`,
        after: root => { const D = s.polls; if (D.length > 3) root.querySelector('.polls')?.append(lineChart({ title: 'Támogatottságod a felmérésekben', data: D.map(q => q.m * 100), fmt: v => `${Math.round(v)}%`, min: 20, max: 80 }, i => stamp(D[i].at))); } };
    }
    const next = s.agenda.length, soon = s.live ? `Tart az ülés, ${SHUT} óráig szavazhatsz.` : s.alone ? 'Testület nélkül döntesz.' : `A következő ülés ${Math.floor(s.next / 24) === Math.floor(g.clock / 24) ? 'ma' : 'holnap'} ${OPEN} órakor lesz.`;
    return { title: 'Önkormányzat', html: `${head}<p>${soon}${s.deputy && !s.live ? ' Az alpolgármester vezeti.' : ''}</p><div class="row"><span>Befolyásod</span><b>${Math.floor(s.inf)} / 100 ${meter(s.inf / 100, { invert: true, label: 'Befolyás' })}</b></div>
      ${s.live ? `<div class="acts">${act('be', `${icon('gavel')} Bemegyek az ülésre`, 'main')}</div>` : ''}<h3>Napirend</h3>${next ? s.agenda.map(m => { const [y, n, u] = c.count(m), by = m.by ? c.seat(m.by) : null; return `<div class="item"><div><b>${esc(m.title)}</b><small>${by ? `${esc(by.name)}, ${PARTIES[by.party].name}` : 'A te javaslatod'}. Várható: ${y} igen, ${n} nem${u ? `, ${u} bizonytalan` : ''}</small></div>${m.by ? '' : act(`off:${m.id}`, icon('x'), 'sq', 'aria-label="Leveszem a napirendről" title="Leveszem a napirendről"')}</div>`; }).join('') : '<p>Még üres. A képviselők az ülés reggelén adják be a javaslataikat.</p>'}
      <div class="acts">${button('tab:hivatal', 'rendelet', `${icon('plus')} Rendeletet javaslok`)}${next && !s.live && !s.alone ? act('extra', `Rendkívüli ülés <small>${COST.extra} befolyás</small>`, '', s.inf < COST.extra ? 'disabled' : '') : ''}</div>
      ${s.log.length ? `<h3>Legutóbbi döntések</h3><ul class="acta">${s.log.slice(0, 5).map(r => `<li title="${stamp(r.at)}">${icon(r.ok ? 'check' : 'x', r.ok ? 'up' : 'dn')}<span>${esc(r.title)}</span><b>${r.yes} : ${r.no}</b></li>`).join('')}</ul>` : ''}
      ${sw('deputy', 'Vezesse az alpolgármester', 'Naponta magától lezajlik az ülés, a listád szerint szavaz.', s.deputy)}${sw('alone', 'Testület nélkül döntök', 'Nincs szavazás és nincs választás, minden azonnal érvényes.', s.alone)}` };
  }
}
