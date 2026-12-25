// The people of the town on screen: the card of a resident and the list of those the player keeps an eye on.
import { DEF } from '../data/buildings';
import { ACTS, WEEK, weekday, type Act, type Citizen, type Item } from '../sim/folk';
import { hourOf, stamp } from '../sim/clock';
import type { Bld } from '../sim/game';
import type { Panel } from './panels';
import { bars } from './chart';
import { button, esc, icon, meter, num } from './dom';
import type { UI } from './ui';

const act = (v: string, html: string, cls = '', attr = '') => button('folk', v, html, cls, attr);
const row = (k: string, v: string) => `<div class="row"><span>${k}</span><b>${v}</b></div>`;
export const clockText = (h: number) => `${Math.floor(h) % 24}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')}`;
export const placeName = (b: Bld | undefined) => b ? b.name ?? DEF[b.def].name : 'a városban';
/** The four things a day is made of, with their colours. */
const KIND: Record<Act, 0 | 1 | 2 | 3> = { alszik: 0, otthon: 0, munka: 1, iskola: 1, vasarlas: 3, orvos: 3, sport: 2, seta: 2, kave: 2, vendeg: 2, program: 2, kutya: 2 }, PART = ['Otthon', 'Munka, iskola', 'Szabadidő', 'Ügyintézés'], TONE = ['#5d6a78', '#257de0', '#00b894', '#f47230'];
/** What somebody is doing, looked up on the street first and then in their plan. */
export function doing(ui: UI, c: Citizen): { icon: string; text: string; at: string } {
  const F = ui.g.folk, q = F.now(c), p = ui.w.traffic.flow.people.L.find(o => o.c === c.id), s = p ? undefined : ui.w.traffic.sitters.L.find(o => o.c === c.id), of = (i: number) => i === c.home ? 'otthon' : placeName(ui.g.blds[i]);
  if (p) { const a = p.act; return a ? { icon: ACTS[a].icon, text: a === 'seta' ? 'Sétál a városban' : a === 'kutya' ? ACTS.kutya.now : ACTS[a].go, at: a === 'kutya' ? '' : of(p.to ?? 0) } : { icon: 'footprints', text: 'Az utcán jár', at: '' }; } if (s) return s.act === 'var' ? { icon: 'bus', text: 'A buszra vár', at: '' } : s.act === 'ul' ? { icon: 'trees', text: 'Pihen egy kicsit', at: '' } : { icon: ACTS[s.act].icon, text: s.act === 'kave' ? 'Ül és beszélget' : 'Pihen egy padon', at: of(q.at) };
  return { icon: ACTS[q.act].icon, text: q.way && q.act !== 'alszik' && q.act !== 'otthon' ? ACTS[q.act].go : ACTS[q.act].now, at: q.act === 'alszik' || q.act === 'otthon' || q.act === 'kutya' ? '' : of(q.at) };
}
const link = (c: Citizen, sub: string, ui: UI) => act(`ki:${c.id}`, `${esc(c.name)}<small>${sub}, ${Math.floor(ui.g.folk.age(c))} éves</small>`, 'kin');
const house = (ui: UI, id: number, none: string) => { const b = ui.g.blds[id]; return b ? act(`haz:${id}`, `${esc(placeName(b))}`, 'lnk', `title="${esc(ui.g.street(b.e))}"`) : `<b>${none}</b>`; };
const strip = (P: Item[], now = -1) => `<div class="day">${P.map((q, i) => { const to = P[i + 1]?.from ?? 24, k = KIND[q.act]; return `<i style="flex:${Math.max(.01, to - q.from).toFixed(2)};background:${TONE[k]}" title="${clockText(q.from)}–${clockText(to)}: ${ACTS[q.act].now}"></i>`; }).join('')}${now >= 0 ? `<b style="left:${(now / 24 * 100).toFixed(1)}%"></b>` : ''}</div>`;

export function person(ui: UI): Panel {
  const g = ui.g, F = g.folk, c = F.get(ui.person); if (!c) return { title: 'Lakó', html: '<p>Ez a lakó már nem él a városban.</p>' }; const t = ui.tab.lako ?? 'nap', m = F.mood(c), h = F.habit(c), live = (k: string, fn: () => string) => { ui.live[k] = fn; return `<span data-l="${k}">${fn()}</span>`; };
  let b = ''; if (t === 'nap') { const P = F.plan(c), n = hourOf(g.clock); b = `<ul class="sched">${P.map((q, i) => { const on = q.from <= n && (P[i + 1]?.from ?? 24) > n; return `<li class="${on ? 'on' : (P[i + 1]?.from ?? 24) <= n ? 'old' : ''}"><time>${clockText(q.from)}</time>${icon(ACTS[q.act].icon)}<span>${ACTS[q.act].now}${q.at && q.at !== c.home ? `<small>${esc(placeName(g.blds[q.at]))}</small>` : ''}</span></li>`; }).join('')}</ul>`; }
  if (t === 'het') { const W = F.week(c), d = weekday(g.clock); b = `<div class="week">${W.map((P, i) => `<span class="${i === d ? 'on' : ''}">${WEEK[i]}</span>${strip(P, i === d ? hourOf(g.clock) : -1)}`).join('')}<span></span><div class="hrs"><small>0</small><small>6</small><small>12</small><small>18</small><small>24</small></div></div><ul class="lists">${PART.map((n, i) => `<li><i class="pdot" style="--c:${TONE[i]}"></i>${n}</li>`).join('')}</ul>`; }
  if (t === 'elet') { const mate = F.get(c.mate), kids = (c.kids ?? []).map(i => F.get(i)).filter((q): q is Citizen => !!q), up = F.s.L.filter(q => q.kids?.includes(c.id)); b = `${mate || kids.length || up.length ? `<h3>Család</h3><div class="kins">${mate ? link(mate, 'társa', ui) : ''}${up.map(q => link(q, 'szülője', ui)).join('')}${kids.map(q => link(q, 'gyermeke', ui)).join('')}</div>` : ''}<h3>Ami vele történt</h3>${c.log.length ? `<ul class="news">${c.log.map(([at, s]) => `<li><small>${stamp(at)}</small><p>${esc(s)}</p></li>`).join('')}</ul>` : '<p>Régóta itt él, csendes hétköznapokkal.</p>'}`; }
  return { title: c.name, html: `<div class="pcard"><canvas class="shot" width="200" height="240" role="img" aria-label="${esc(c.name)} portréja"></canvas><div><b>${Math.floor(F.age(c))} éves ${F.title(c)}</b><small>Szereti: ${h.hobby}${h.dog && F.age(c) > 11 ? ', kutyás' : ''}</small><p>„${m.why[0]}”</p></div></div>
    <div class="act-now">${live('mit', () => { const q = doing(ui, c); return `${icon(q.icon)}<span>${q.text}${q.at ? `<small>${esc(q.at)}</small>` : ''}</span>`; })}</div>
    ${row('Kedve', `${meter(m.v / 100, { invert: true, label: 'Kedve' })} ${num(m.v)}%`)}<div class="row"><span>Lakása</span>${house(ui, c.home, 'nincs')}</div><div class="row"><span>${F.age(c) < 18 ? 'Iskolája' : 'Munkahelye'}</span>${F.age(c) < 18 ? house(ui, F.plan(c).find(q => q.act === 'iskola')?.at ?? 0, 'ma nincs iskola') : house(ui, c.job, F.age(c) >= 65 ? 'nyugdíjas' : 'nincs')}</div>
    <div class="tabs" role="tablist">${([['nap', 'Mai nap'], ['het', 'Hét'], ['elet', 'Élete']]).map(([k, n]) => `<button type="button" role="tab" aria-selected="${k === t}" data-a="tab:lako" data-v="${k}">${n}</button>`).join('')}</div>${b}
    <div class="acts foot">${act('kamera', `${icon('video')} Kamera vele`)}${act('csillag', `${icon('star', c.star ? 'full' : '')} ${c.star ? 'Figyelem' : 'Figyelni szeretném'}`, '', `aria-pressed="${!!c.star}" title="Értesítést kapsz, ha történik vele valami"`)}</div>`, after: r => { const v = r.querySelector<HTMLCanvasElement>('.shot'); if (v) ui.shot(F.who(c, ui.seen(c.id)?.act as Act | undefined ?? F.now(c).act), v, 'fel'); } };
}

export function folks(ui: UI): Panel {
  const g = ui.g, F = g.folk, L = F.s.L, S = L.filter(c => c.star), item = (c: Citizen) => { const q = doing(ui, c); return `<li>${act(`ki:${c.id}`, `<span>${esc(c.name)}<small>${Math.floor(F.age(c))} éves ${F.title(c)}</small></span><em>${icon(q.icon)}${q.text}</em>`, 'per')}</li>`; };
  if (!L.length) return { title: 'Lakók', html: '<p>Még senki sem költözött ide. Az első házak után itt ismerheted meg a lakókat.</p>' };
  const feed = L.flatMap(c => c.log.map(([at, s]) => ({ c, at, s }))).filter(q => q.at > g.clock - 24 * 4 && !/^Munkába állt|^Új otthona/.test(q.s)).sort((a, b) => b.at - a.at).slice(0, 12), A = L.map(c => F.age(c)), n = L.length, pick = L.filter(c => !c.star && F.age(c) > 6).sort((a, b) => (a.id * 7919 + Math.floor(g.clock / 6) * 31) % 997 - (b.id * 7919 + Math.floor(g.clock / 6) * 31) % 997).slice(0, S.length ? 4 : 7);
  return { title: 'Lakók', html: `<p>Kattints bárkire az utcán, és megismerheted. ${num(n)} lakosnak végigkövethető az élete.</p><div class="acts">${act('barki', `${icon('shuffle')} Véletlen lakó`)}</div>${S.length ? `<h3>Akikre figyelsz</h3><ul class="pers">${S.map(item).join('')}</ul>` : ''}<h3>Kik élnek itt?</h3><ul class="pers">${pick.map(item).join('')}</ul>${feed.length ? `<h3>Mostanában történt</h3><ul class="news">${feed.map(q => `<li><small>${stamp(q.at)}</small><p>${F.get(q.c.id) ? act(`ki:${q.c.id}`, esc(q.c.name), 'lnk') : esc(q.c.name)}: ${esc(q.s)}</p></li>`).join('')}</ul>` : ''}<h3>Életkor</h3>${bars(([['Gyerek', 0, 18], ['Fiatal felnőtt', 18, 35], ['Középkorú', 35, 65], ['Nyugdíjas', 65, 200]] as [string, number, number][]).map(([t, a, b]) => [t, A.filter(v => v >= a && v < b).length / n]), v => `${Math.round(v * 100)}%`)}` };
}
/** Named people of a building, for its own panel. */
export function dwellers(ui: UI, b: Bld): string { const { home, job } = ui.g.folk.of(b.id), one = (t: string, L: Citizen[]) => L.length ? `<h3>${t}</h3><div class="kins">${L.slice(0, 6).map(c => act(`ki:${c.id}`, `${esc(c.name)}<small>${Math.floor(ui.g.folk.age(c))} éves ${ui.g.folk.title(c)}</small>`, 'kin')).join('')}</div>` : ''; return one('Itt laknak', home) + one('Itt dolgoznak', job); }

export function folkAct(ui: UI, v: string) {
  const g = ui.g, F = g.folk, [k, a] = v.split(':'), c = F.get(ui.person);
  if (k === 'ki') { ui.meet(+a); } else if (k === 'barki') { const L = F.s.L.filter(q => F.age(q) > 5); if (L.length) ui.meet(L[Math.floor(Math.random() * L.length)].id, true); }
  else if (k === 'haz') { const b = g.blds[+a]; if (b) { ui.sel = b.id; ui.w.city.selected = b.id; ui.w.look(b.x, b.z, Math.min(ui.w.distT, 170)); ui.openPanel('epulet'); } }
  else if (k === 'csillag' && c) { c.star = !c.star || undefined; ui.renderPanel(); } else if (k === 'kamera' && c) ui.w.watch(c.id);
}
