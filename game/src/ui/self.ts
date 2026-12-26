// The player's character under direct control: needs and orders, things to click on at home and in town, conversations, friends and furniture.
import type { Ped } from '../render/people';
import type { Sitter } from '../render/sitters';
import { look } from '../render/looks';
import { DO } from '../render/rig';
import { DEF } from '../data/buildings';
import { HOUR, hourOf } from '../sim/clock';
import type { Bld, Game } from '../sim/game';
import { ACTS, FLOORS, NEEDS, NEED_IDS, PAINT, Sim, TALKS, THINGS, THING_IDS, WALLS, bond, type Cmd, type Thing, type Venue } from '../sim/sims';
import { button, clamp, el, esc, icon, num } from './dom';
import { clockText, placeName } from './folk';
import type { Panel } from './panels';
import type { UI } from './ui';

interface Choice { go: string; icon: string; name: string; sub?: string; off?: string | null }
interface Chat { id: string; who: number; ped?: Ped; sit?: Sitter; at: 'seek' | 'go' | 'talk' | 'end'; t: number; /** the picture is dark (2) while they come up */ cut?: number; job?: unknown }
const VENUE: Record<Venue, [string, string]> = { kave: ['coffee', 'Kávézó'], park: ['trees', 'Park'], bolt: ['store', 'Bolt'], sport: ['trophy', 'Sport'], program: ['star', 'Program'], iskola: ['school', 'Iskola'], hivatal: ['landmark', 'Városháza'], orvos: ['heart-pulse', 'Rendelő'], munka: ['briefcase', 'Munkahely'], haz: ['house', 'Ház'] };
const me = (v: string, html: string, cls = '', attr = '') => button('me', v, html, cls, attr);
const span = (h: number) => h < 1 ? `${Math.max(5, Math.round(h * 12) * 5)} perc` : `${num(h, 1)} óra`;
/** Text, when it has been done, and whether it is for indoors. */
const HINTS: [string, (s: Sim) => boolean, boolean][] = [
  ['Éhes vagy. Kattints a hűtőre vagy a tűzhelyre!', s => ['falat', 'foz', 'eszik'].includes(s.s.job?.id ?? ''), true],
  ['Kattints az ajtóra, és menj el valahová a városban!', s => !s.atHome, true],
  ['Kattints egy járókelőre, és szólítsd meg!', s => Object.keys(s.s.rel).length > 0, false],
];

export class Self {
  sim: Sim | null = null; private home = false; private hud: HTMLElement; private pop: HTMLElement; private pin: HTMLElement; private veil: HTMLElement; private coach: HTMLElement; private g!: Game; private chat: Chat | null = null; private xy: [number, number] = [0, 0]; private key = ''; private t = 0; private was = false; private out = 0; private trip: unknown = null; private jog: unknown = null; private pend = 0; private from: { e: number; s: number; id?: number } | null = null; /** the rest of a long way that is skipped once they are under way */ private leap: (() => void) | null = null; private hj: unknown = null; private pose: unknown = null; private tip = 0;
  constructor(private ui: UI) {
    const r = ui.root, q = (s: string) => r.querySelector<HTMLElement>(s)!; this.hud = q('.self'); this.pop = el('<div class="pop hud" hidden></div>'); this.pin = el('<button type="button" class="pin" data-a="me" data-v="self" hidden></button>'); this.veil = el('<div class="veil" aria-hidden="true"></div>'); this.coach = el('<div class="coach hud" hidden></div>'); r.append(this.pin, this.coach, this.pop); r.prepend(this.veil);
  }
  get id() { return this.ui.life.k?.me?.id ?? 0; }
  get on() { return !!this.sim?.ok; }
  private get w() { return this.ui.w; }
  private get hero() { return this.w.traffic.flow.people.hero; }
  /** The camera keeps to the character, at home or outside. */
  private get tied() { return this.w.inside || this.w.follow === -this.id; }

  start(g: Game) {
    this.g = g; this.close(); this.chat = null; this.sim = null; this.w.sim = null; this.w.inside = false; this.key = ''; this.trip = this.jog = this.hj = this.pose = null; this.pend = 0; this.from = null; this.hud.hidden = this.pin.hidden = this.coach.hidden = true; this.ensure(); const s = this.sim as Sim | null; if (s && this.ui.life.guest) { if (s.atHome) this.w.inside = true; else this.w.watch(this.id); }
  }
  /** A character may also be made later, in a city that is already running. */
  private ensure() { const k = this.ui.life.k; if (this.sim || !k?.citizen) return; const s = this.sim = new Sim(this.g, k); this.w.sim = s; s.walk = b => this.walk(b); void this.w.furnish().catch(() => { this.w.inside = false; }); }
  /** Something has come to an end that the player was hurrying to. */
  get halt() { const s = this.sim; if (!s?.ok) return false; if (!this.hj) { this.hj = s.s.job ?? 'nincs'; return false; } return this.hj !== 'nincs' && s.s.job !== this.hj && (!s.s.job || s.s.job.kind === 'koteles') && !s.s.queue.length; }

  /** How many times faster time may run while the character is busy with something long. The way there and the first moments are always shown as they are. */
  get pace(): number {
    const s = this.sim, j = s?.s.job; if (!s?.ok || !j || !(this.ui.life.guest || this.tied) || this.chat || this.opened) { this.busy = null; return 1; } if (this.busy !== j) { this.busy = j; this.since = performance.now(); } const A = j.kind === 'tesz' ? ACTS[j.id] : undefined, there = this.w.within ? !this.w.home!.walking(this.id) : !this.hero, left = (j.t1 - this.g.clock) * HOUR; if (!there || performance.now() - this.since < (j.id === 'alszik' ? 5000 : 7000)) return j.kind === 'koteles' && !this.hero && performance.now() - this.since > 2500 ? 6 : 1;
    const k = j.kind === 'koteles' ? j.id === 'munka' ? 16 : this.ui.hall.c.s?.live ? 2 : 6 : j.id === 'alszik' ? 26 : j.id === 'szundit' ? 10 : j.kind === 'ut' ? this.hero || j.foot ? 1 : 6 : A && A.hours >= .7 && A.use !== 'tuzhely' && !this.jog ? 5 : 1; return Math.min(k, Math.max(1, left / 1.1));
  }
  private busy: unknown = null; private since = 0;

  // ---- walking about town --------------------------------------------------------------------------
  private body() { const c = this.sim!.k.citizen!, who = this.g.folk.who(c); return { look: look(who, this.w.traffic.flow.cold), who }; }
  private place(): { e: number; s: number; id?: number } | null { const h = this.hero, s = this.sim!; if (h) return this.w.traffic.flow.people.where(h); if (this.from && !s.s.at) return this.from; const b = this.g.blds[s.s.at] ?? this.g.blds[s.home]; return b ? { e: b.e, s: b.s, id: b.id } : null; }
  /** Whether the way is walked in front of the camera. */
  private walk(b: number): boolean { const B = this.g.blds[b]; if (!B || this.ui.haste || this.ui.speed > 1 || !this.tied || !this.g.net.edges[B.e]) return false; const p = this.place(); if (!p || !this.g.footway(p, B, 1e5)) return false; this.from = p; this.pend = b; return true; }
  private set(b: number) { const B = this.g.blds[b], p = this.from ?? this.place(); if (!B || !p) return null; const h = this.go(p, B); this.from = null; if (h && this.w.follow === -this.id) this.w.distT = clamp(this.w.distT, 9, 19); return h; }
  /** Sets off on foot. Of a long way one sees the beginning and the end. */
  private go(p: { e: number; s: number; id?: number }, B: { e: number; s: number; id?: number }, stay = false) {
    const { look, who } = this.body(), P = this.w.traffic.flow.people, h = P.send(this.id, look, who, p, B, 0, stay), n = this.g.footway(p, B, 1e5)?.len ?? 0; this.leap = null; if (h && n > 95) { const o = (h.odo ?? 0) + (p.id === undefined ? 10 : 17), F = this.w.traffic.flow, end = () => { this.leap = null; if (this.hero === h) { const a = P.where(h); P.send(this.id, look, who, a, B, 44, stay); } }; this.leap = () => { if (this.hero !== h) { this.leap = null; return; } if ((h.odo ?? 0) < o || h.S[0]?.z || h.S[0]?.door) return; if (this.w.follow === -this.id) { this.leap = null; this.cut(end); } else if (!F.seen(h.X, h.Z, 400)) end(); }; } return h;
  }
  private cut(fn: () => void) { const v = this.veil; v.classList.remove('on'); void v.offsetWidth; v.classList.add('on'); setTimeout(fn, 160); }
  /** Shows the home or the street. */
  show(home: boolean) { this.close(); this.off(); if (!this.on || this.w.inside === home) return; this.cut(() => { if (home) { if (this.ui.tool) this.ui.setTool(null); this.ui.untray(); this.w.inside = true; } else { this.w.watch(this.id); if (!this.hero) this.w.distT = 60; } this.ui.renderDock(); }); }

  private street(dt: number) {
    const s = this.sim!, S = s.s, w = this.w, P = w.traffic.flow.people, j = S.job;
    if (w.inside) { if (j?.kind === 'ut') { this.out += dt; if (this.out > 1.2 && (!w.home?.here(this.id) || this.out > 9)) { this.out = 0; if (!this.ui.haste) { if (!this.pend) this.trip = null; this.show(false); } } } else this.out = 0; if (this.out && !this.ui.haste) return; }
    if (j?.kind === 'ut' && this.trip !== j && !w.inside) { this.trip = j; const h = this.set(j.b!); if (!h && j.foot) s.arrive(); this.pend = 0; }
    this.leap?.(); if (j?.foot && this.trip === j && !this.hero && !w.inside) { if (w.follow !== -this.id) j.foot = undefined; s.arrive(); }
    if (!j || j.kind !== 'ut') this.pend = 0; if (this.was !== s.atHome) { this.was = !this.was; if (this.was) { P.drop(); if (w.follow === -this.id) this.show(true); } else if (w.follow === -this.id && !this.hero) w.distT = Math.max(w.distT, 55); }
    // out on the pavement for a while: speeches, signatures, a run
    const A = j?.kind === 'tesz' ? ACTS[j.id] : undefined, outside = A && !!A.at && ['forum', 'alairas', 'szomszed', 'fut', 'onkent'].includes(j!.id); if (outside && this.jog !== j && this.hero === null) { this.jog = j; const b = this.g.blds[S.at]; if (b) { const q = this.body(), h = j!.id === 'fut' ? P.jog(this.id, q.look, q.who, b) : this.go(b, { e: b.e, s: b.s + (b.s > 9 ? -5 : 5) }, true); if (h && j!.id !== 'fut') h.say = DO[A!.pose as keyof typeof DO]; } } else if (this.jog && this.jog !== j) { this.jog = null; const b = this.g.blds[S.at]; if (this.hero && !this.chat && j?.kind !== 'ut') { this.hero.say = undefined; if (!b || !this.go(P.where(this.hero), b)) P.drop(); } }
    if (outside && j!.id === 'fut' && !this.hero) this.jog = null;
  }
  /** Goes up to somebody and talks to them. */
  private talk(id: string, who: number) {
    const s = this.sim!, c = this.g.folk.get(who), why = s.bar({ id, who }), no = (t: string) => { this.ui.toast(t, 'baj'); this.ui.snd.hit('hiba', .4); }; if (why || !c) { no(why ?? 'Nincs itt'); return; } if (s.s.job?.kind === 'koteles' && !s.inside(s.s.at).some(q => q.id === who)) { no(s.s.job.id === 'munka' ? 'Dolgozol. Munka után ráérsz.' : 'Most programod van'); return; }
    if (s.s.guests.includes(who) || (s.s.at && s.inside(s.s.at).some(q => q.id === who) && !this.ui.seen(who)) || id === 'meghiv' && !this.ui.seen(who)) { this.say(s.order({ id, who })); return; }
    const f = this.ui.seen(who) as (Ped & Sitter) | undefined, C = this.chat; if (!f) { const q = this.g.folk.now(c); if (q.way || !q.at || q.act === 'alszik') { no(q.act === 'alszik' ? `${c.name} most alszik` : `${c.name} úton van, most nem éred el`); return; } if (this.say(s.order({ id: 'megy', b: q.at }))) this.say(s.order({ id, who })); return; }
    if (C && C.who === who && (C.at === 'end' || C.at === 'talk')) { if (C.at === 'end') this.begin(C, id); return; } this.free(); const here = !!f.act && s.s.at && this.g.folk.now(c).at === s.s.at; if (!here) { this.from = this.place(); s.leave(); } this.chat = { id, who, ped: 'S' in f ? f : undefined, sit: 'S' in f ? undefined : f, at: 'seek', t: 0 }; if (f.S) { f.hero = f.hero; } this.w.follow = -who;
  }
  private begin(C: Chat, id: string) { const s = this.sim!; C.id = id; C.at = 'talk'; C.t = 0; const why = s.order({ id, who: C.who }, true); if (why) { this.ui.toast(why, 'info'); C.at = 'end'; } C.job = s.s.job; }
  private free() { const C = this.chat; this.chat = null; if (!C) return; if (C.ped) { C.ped.halt = false; C.ped.mate = undefined; C.ped.say = undefined; } if (C.sit) { C.sit.hold = undefined; C.sit.pose = 2; const g = this.w.traffic.guest; this.w.traffic.guest = null; if (g) { const { look, who } = this.body(); this.w.traffic.flow.people.rise(this.id, look, who, g); return; } } const h = this.hero; if (h) { h.mate = undefined; h.halt = true; h.say = undefined; } }
  private talking(dt: number) {
    const C = this.chat, s = this.sim!, T = this.w.traffic, P = T.flow.people; if (!C) return; C.t += dt; const p = C.ped, q = C.sit; if ((p && (p.dead || !P.L.includes(p))) || (q && !T.sitters.L.includes(q))) { this.free(); return; } const { look, who } = this.body();
    if (C.at === 'seek') { if (!C.cut) { C.cut = 1; this.cut(() => { C.cut = 2; }); return; } if (C.cut === 1) return; if (p) { const h = P.meet(this.id, look, who, p); if (h) { C.at = 'go'; C.t = 0; this.w.follow = -this.id; this.w.distT = clamp(this.w.distT, 6, 13); } else if (C.t > 25) { this.ui.toast('Elment, mielőtt odaértél volna', 'info'); this.free(); } } else if (q) { q.hold = true; P.drop(); T.guest = { key: 0, x: q.x + q.dx * 1.12, y: q.g, z: q.z + q.dz * 1.12, dx: -q.dx, dz: -q.dz, look, who, ph: 1, pose: 0, amp: 0, take: 1, c: this.id, act: 'seta', g: q.g }; this.w.follow = -this.id; this.w.distT = clamp(this.w.distT, 6, 12); this.begin(C, C.id); } return; }
    if (C.at === 'go') { const h = this.hero; if (!h) { this.free(); return; } if ((Math.hypot(h.X - p!.X, h.Z - p!.Z) < 1.2 && h.v < .15) || C.t > 14) this.begin(C, C.id); return; }
    const mine = Math.floor(C.t / 2.6) % 2 === 0, on = C.at === 'talk', K = TALKS[C.id], a = !on ? 0 : mine ? DO[K.pose as keyof typeof DO] : 0, b = !on ? 0 : mine ? C.id === 'viccel' && C.t > 1.5 ? DO.orul : 0 : DO.beszel; if (this.hero) this.hero.say = a || undefined; if (p) p.say = b || undefined; if (T.guest) T.guest.pose = a; if (q) q.pose = b === DO.beszel ? DO.ulbeszel : 2;
    if (on && s.s.job !== C.job) { C.at = 'end'; C.t = 0; if (!this.pop.hidden) return; if (!s.s.queue.length && !s.s.job && this.tied) this.person(C.who, true); } else if (C.at === 'end' && C.t > (this.pop.hidden ? 2.5 : 14)) { this.close(); this.free(); }
  }

  // ---- every frame -------------------------------------------------------------------------------------
  tick(dt: number, film: boolean) {
    this.ensure(); const s = this.sim, w = this.w; if (!s?.ok || film) { this.hud.hidden = this.pin.hidden = this.coach.hidden = true; if (!film) this.w.inside = false; return; } if (!this.ui.haste) this.hj = null;
    for (const n of s.news.splice(0)) { this.ui.toast(n.text, n.kind, undefined, undefined, n.go); this.ui.snd.hit(n.kind === 'baj' ? 'hiba' : 'uzenet', .4); if (this.ui.panel === 'baratok') this.ui.renderPanel(); }
    if (w.within !== this.home) { this.home = w.within; this.off(); this.close(); } if (this.ui.speed || this.ui.haste) this.street(dt); this.talking(dt); this.mark(); if ((this.t += dt) > .25) { this.t = 0; this.draw(); }
  }
  /** The sign over the character's head. */
  private mark() {
    const w = this.w, s = this.sim!, p = this.pin, D = s.doing; let x = 0, y = 0, on = false; if (w.within) { const v = w.home!.where(this.id); if (v) { v.y += s.s.job?.id === 'alszik' ? .3 : .95; const q = w.home!.screen(v); x = q.x; y = q.y; on = !!s.s.job && s.s.job.kind !== 'ut'; } }
    else { const h = this.hero ?? null, g = w.traffic.guest, b = this.g.blds[s.s.at] ?? (s.s.job?.kind === 'ut' ? this.g.blds[s.home] : undefined); const q = h ? w.screen(h.X, h.Y + 2.1, h.Z) : g ? w.screen(g.x, g.y + 2.1, g.z) : b ? w.screen(b.x, b.y + 9, b.z) : null; if (q) { [x, y] = q; on = q[2]; } }
    on &&= x > -20 && y > 30 && x < innerWidth + 20 && y < innerHeight + 20 && !w.metro.on; p.hidden = !on; if (!on) return; const k = `${w.within}${D.icon}`; if (p.dataset.k !== k) { p.dataset.k = k; p.innerHTML = w.within ? icon(D.icon) : `${this.ui.life.face()}${icon(D.icon)}`; p.classList.toggle('in', w.within); p.setAttribute('aria-label', `A karaktered: ${D.text}`); } p.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
  }
  private draw() {
    const s = this.sim!, S = s.s, D = s.doing, H = this.hud, name = (q: Cmd) => q.who ? `${TALKS[q.id].name}: ${this.g.folk.get(q.who)?.name ?? ''}` : q.id === 'megy' ? placeName(this.g.blds[q.b!]) : ACTS[q.id]?.name ?? '', pic = (q: Cmd) => q.who ? TALKS[q.id].icon : q.id === 'megy' ? 'footprints' : ACTS[q.id].icon, stop = !!S.job && S.job.kind !== 'koteles' && !(S.job.kind === 'ut' && S.job.self), text = this.chat && (this.chat.at === 'seek' || this.chat.at === 'go') ? 'Odamész hozzá' : D.text, key = `${text}${D.icon}${stop}${S.queue.map(q => q.id + (q.b ?? '') + (q.who ?? '')).join()}${this.w.inside}${this.id}`;
    const next = S.queue.map((q, i) => [q, i] as const).filter(([q]) => !(q.id === 'megy' && S.job?.kind === 'ut' && S.job.b === q.b)); // the way one is on is no news
    H.hidden = !this.ui.root.classList.contains('on'); H.classList.toggle('slim', !this.ui.life.guest && !this.w.inside); if (this.key !== key) { this.key = key; H.innerHTML = `${me('view', this.ui.life.face(), 'mug', `title="${this.w.inside ? 'Az utcára nézek' : 'Hazanézek'}" aria-label="${this.w.inside ? 'Utca nézet' : 'Otthon nézet'}"`)}<div class="st"><b>${icon(D.icon)}<span>${esc(text)}</span></b><small data-k="f"></small><span class="meter"><i data-k="p"></i></span></div>${stop ? me('stop', icon('x'), 'sq', 'title="Abbahagyom" aria-label="Abbahagyom"') : ''}<ul class="needs">${NEED_IDS.map(n => `<li data-n="${n}">${icon(NEEDS[n].icon)}<span class="meter"><i></i></span></li>`).join('')}</ul>${next.length ? `<div class="queue"><small>Utána</small>${next.map(([q, i]) => me(`undo:${i}`, icon(pic(q)), 'sq', `title="${esc(name(q))}. Kattints, ha mégsem." aria-label="Törlés: ${esc(name(q))}"`)).join('')}</div>` : ''}`; this.ui.fit(); }
    const f = H.querySelector<HTMLElement>('[data-k=f]')!, p = H.querySelector<HTMLElement>('[data-k=p]')!, u = s.duties().find(q => q.id === 'munka' && q.from > this.g.clock), n = D.left > .05 ? `még ${span(D.left)}` : u && u.from - this.g.clock < 3 && !S.job ? `Munkába indulsz: ${clockText(hourOf(u.from) - .4)}` : s.feels; if (f.textContent !== n) f.textContent = n; p.style.width = `${Math.round(D.part * 100)}%`; p.parentElement!.style.visibility = D.part ? '' : 'hidden';
    for (const li of H.querySelectorAll<HTMLElement>('[data-n]')) { const k = li.dataset.n as keyof typeof NEEDS, v = S.needs[k], i = li.querySelector<HTMLElement>('i')!; i.style.width = `${v}%`; const c = v < 22 ? 'bad' : v < 45 ? 'warn' : ''; if (li.dataset.c !== c) { li.dataset.c = c; li.querySelector('.meter')!.className = `meter ${c}`; li.className = c; } li.title = `${NEEDS[k].name}: ${Math.round(v)}%`; }
    const C = S.coach ?? 0; HINTS.forEach((q, i) => { if (!(C >> i & 1) && q[1](s)) { S.coach = (S.coach ?? 0) | 1 << i; this.ui.snd.hit('siker', .3); } }); const h = HINTS.findIndex((q, i) => !(S.coach! >> i & 1) && q[2] === this.w.within), q = this.ui.life.guest ? HINTS[h] : undefined, busy = S.job?.kind === 'koteles' || !this.pop.hidden || !!this.ui.panel; this.coach.hidden = !q || busy; if (q && !busy && !this.ui.haste && (this.tip += .25) > 45) { S.coach = (S.coach ?? 0) | 1 << h; this.tip = 0; } if (q && this.coach.dataset.h !== `${h}`) { this.tip = 0; this.coach.dataset.h = `${h}`; this.coach.innerHTML = `${icon('lightbulb')}<span>${q[0]}</span>${me('coach', icon('x'), 'sq', 'title="Nem kérek tippeket" aria-label="Nem kérek tippeket"')}`; }
  }

  // ---- what a click offers ----------------------------------------------------------------------------------
  close() { if (!this.pop) return; this.pop.hidden = true; this.w.home?.hover(''); }
  get opened() { return !this.pop.hidden; }
  private open(title: string, sub: string, L: Choice[], foot = '') {
    const p = this.pop; p.innerHTML = `<header><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}${me('x', icon('x'), 'sq', 'aria-label="Bezárás"')}</header><div class="opts">${L.map(q => me(q.go, `${icon(q.icon)}<span>${esc(q.name)}${q.off || q.sub ? `<small>${esc(q.off || q.sub!)}</small>` : ''}</span>`, '', q.off ? 'disabled' : '')).join('')}</div>${foot}`; p.hidden = false; p.style.left = p.style.top = '0'; const r = p.getBoundingClientRect(), [x, y] = this.xy, top = 44, low = innerHeight - 66, edge = this.ui.beside(r.width + 12); p.style.left = `${clamp(x + 14, 6, edge - r.width - 6)}px`; p.style.top = `${clamp(y - r.height * .35, top, Math.max(top, low - r.height))}px`; this.ui.snd.hit('nyit', .35);
  }
  /** A click while the home is on screen. */
  tap(x: number, y: number) { const q = this.w.home!.pick(x, y); this.xy = [x, y]; if (!q) { this.close(); return; } if (q.who) { if (q.who === this.id) this.own(); else this.person(q.who); } else if (q.thing === 'ajto') this.door(); else this.thing(q.thing!); }
  private lit = false;
  /** The mouse has left the furniture. */
  off() { if (!this.lit) return; this.lit = false; this.w.home?.hover(''); this.ui.canvas.style.cursor = ''; this.ui.tip(''); }
  over(x: number, y: number) { this.lit = true; const h = this.w.home!, q = x < 0 ? null : h.pick(x, y), t = q?.thing ?? ''; h.hover(this.opened ? '' : t); this.ui.canvas.style.cursor = q ? 'pointer' : ''; this.ui.tip(q && !this.opened ? q.who ? this.g.folk.get(q.who)?.name ?? '' : t === 'ajto' ? 'Kijárat' : THINGS[t as Thing].levels[this.sim!.s.own[t as Thing] - 1] ?? '' : ''); }
  private deed(id: string, b?: number): Choice { const A = ACTS[id]; return { go: `do:${id}:${b ?? ''}`, icon: A.icon, name: A.name, sub: `${A.open ? 'amíg kipihened magad' : span(A.hours)}${A.cost ? `, ${A.cost} E Ft` : ''}`, off: this.sim!.bar({ id, b }) }; }
  private thing(t: Thing) { const s = this.sim!, n = s.s.own[t], T = THINGS[t], L = s.uses(t).map(a => this.deed(a)); if (n < 3) L.push({ go: `buy:${t}`, icon: 'sparkles', name: `Csere: ${T.levels[n].toLowerCase()}`, sub: `${T.price[n]} E Ft. ${T.plus}.`, off: s.purse < T.price[n] ? `${T.price[n]} E Ft kell hozzá` : null }); this.open(T.levels[n - 1] ?? T.name, '', L); }
  private door() { const s = this.sim!, L: Choice[] = []; for (const v of ['kave', 'park', 'bolt', 'program', 'sport', 'iskola', 'hivatal'] as Venue[]) { const b = s.near(v)[0]; if (b && !L.some(q => q.go === `bld:${b.id}`)) L.push({ go: `bld:${b.id}`, icon: VENUE[v][0], name: VENUE[v][1], sub: placeName(b) }); } this.open('Hová mész?', '', L, `<footer>${me('view', `${icon('eye')} Kinézek az utcára`)}</footer>`); }
  /** A building of the town. */
  building(b: Bld, x?: number, y?: number) {
    const s = this.sim!; if (x !== undefined) this.xy = [x, y!]; const here = s.s.at === b.id, L: Choice[] = []; if (b.id === s.home) { if (!here) L.push({ go: `go:${b.id}`, icon: 'house', name: 'Hazamegyek' }); L.push({ go: 'view', icon: 'eye', name: 'Benézek' }); } else { for (const a of s.offers(b)) L.push(this.deed(a, b.id)); if (!here && b.built >= 1) L.push({ go: `go:${b.id}`, icon: 'footprints', name: 'Odamegyek' }); if (here) L.push({ go: `go:${s.home}`, icon: 'house', name: 'Hazamegyek' }); }
    const In = s.inside(b.id).slice(0, 4); if (b.id !== s.home) for (const c of In) L.push({ go: `who:${c.id}`, icon: 'user', name: c.name, sub: bond(s.s.rel[c.id]?.[0] ?? 0) }); this.open(placeName(b), here ? 'most itt vagy' : b.name ? DEF[b.def].name : this.g.street(b.e), L, `<footer>${me(`card:${b.id}`, `${icon('info')} ${this.ui.life.guest ? 'Kik vannak itt?' : 'Az épület adatai'}`)}</footer>`);
  }
  /** Somebody to talk to. */
  person(id: number, again = false, x?: number, y?: number) {
    const s = this.sim!, c = this.g.folk.get(id); if (!c) return; if (x !== undefined) this.xy = [x, y!]; if (again) { const p = this.chat?.ped, q = this.chat?.sit, v = p ? this.w.screen(p.X, p.Y + 1.6, p.Z) : q ? this.w.screen(q.x, q.y + 1.2, q.z) : null; if (v) this.xy = [v[0] + 90, v[1]]; } const L: Choice[] = []; for (const [k, T] of Object.entries(TALKS)) { const off = s.bar({ id: k, who: id }); if (off && k !== 'csatlakozz' && k !== 'meghiv') continue; if (k === 'koszon' && (again || s.s.guests.includes(id)) || k === 'meghiv' && s.s.guests.includes(id)) continue; if (k === 'csatlakozz' && !s.k.s) continue; L.push({ go: `talk:${k}:${id}`, icon: T.icon, name: T.name, off }); }
    this.open(c.name, `${Math.floor(this.g.folk.age(c))} éves ${this.g.folk.title(c)}, ${bond(s.s.rel[id]?.[0] ?? 0)}`, L, `<footer>${me(`info:${id}`, `${icon('info')} Az élete`)}</footer>`);
  }
  private own() { const s = this.sim!; this.open(s.k.me!.name, s.feels, [{ go: 'party', icon: 'gift', name: 'Áthívom a barátaimat', sub: '15 E Ft', off: null }, ...(s.atHome ? [] : [{ go: `go:${s.home}`, icon: 'house', name: 'Hazamegyek' }]), { go: 'off', icon: 'calendar', name: 'Szabadnapot veszek ki', sub: 'hetente egyszer, fizetés nélkül' }, { go: 'auto', icon: s.s.auto ? 'check' : 'circle-off', name: s.s.auto ? 'Magától is gondoskodik magáról' : 'Csak arra figyel, amit kérsz', sub: 'Kattints a váltáshoz' }]); }
  /** A stretch of pavement to walk to. */
  way(e: number, at: number, x: number, y: number) { this.xy = [x, y]; const T = this.g.net.type(this.g.net.edges[e]!); this.open(this.g.street(e), '', T.walk ? [{ go: `walk:${e}:${at.toFixed(1)}`, icon: 'footprints', name: 'Idesétálok' }] : [], this.ui.life.guest ? '' : `<footer>${me(`road:${e}`, `${icon('info')} Az út adatai`)}</footer>`); }

  private say(why: string | null): boolean { if (why) { this.ui.toast(why, 'baj'); this.ui.snd.hit('hiba', .4); } return !why; }
  act(v: string) {
    const [a, b = '', c = ''] = v.split(':'), s = this.sim, ui = this.ui; if (a === 'x') { this.close(); return; } if (!s?.ok) return; if (a === 'who') { this.person(+b); return; } if (a === 'bld') { const q = this.g.blds[+b]; if (q) this.building(q); return; } if (a === 'self') { this.xy = [ui.mouse[0], ui.mouse[1]]; this.own(); return; } this.close();
    if (a === 'do' || a === 'go') { const q: Cmd = a === 'go' ? { id: 'megy', b: +b } : { id: b, b: +c || undefined }; if (this.chat && this.say(s.bar(q))) this.free(); this.say(s.order(q)); } else if (a === 'talk') this.talk(b, +c); else if (a === 'view') this.show(!this.w.inside); else if (a === 'stop') { this.free(); s.stop(); } else if (a === 'undo') s.stop(+b); else if (a === 'coach') s.s.coach = 7; else if (a === 'auto') { s.s.auto = !s.s.auto; ui.toast(s.s.auto ? 'Magától is eszik, tisztálkodik és alszik' : 'Csak azt csinálja, amit kérsz', 'info'); }
    else if (a === 'buy') { if (this.say(s.buy(b as Thing))) { ui.toast(`Megérkezett: ${THINGS[b as Thing].levels[s.s.own[b as Thing] - 1].toLowerCase()}`, 'jo'); ui.snd.hit('siker', .5); } } else if (a === 'wall' || a === 'floor') { if (this.say(s.repaint(a, +b))) ui.snd.hit('uzenet', .4); } else if (a === 'party') this.say(s.party()); else if (a === 'off') { if (this.say(s.dayOff())) ui.toast('Ma szabadnapod van', 'jo'); }
    else if (a === 'phone') { if (this.say(s.phone(+b))) ui.toast(`Felhívtad: ${this.g.folk.get(+b)?.name ?? ''}`, 'jo'); } else if (a === 'invite') this.say(s.order({ id: 'meghiv', who: +b })); else if (a === 'card') { ui.sel = +b; this.w.inside = false; this.w.city.selected = +b; ui.openPanel('epulet'); } else if (a === 'info') ui.meet(+b); else if (a === 'road') { ui.edge = +b; ui.openPanel('ut'); }
    else if (a === 'walk') { if (s.s.job?.kind === 'koteles') { this.say(s.s.job.id === 'munka' ? 'Dolgozol. Munka után ráérsz.' : 'Most programod van'); return; } this.free(); const from = this.place(), q = this.body(); if (!from) return; s.leave(); void q; const h = this.go(from, { e: +b, s: +c }, true); if (!h) { this.from = from; this.say('Oda gyalog nem lehet eljutni'); } else { this.w.watch(this.id); this.w.distT = Math.max(this.w.distT, 16); } }
    this.key = ''; this.draw(); if (ui.panel === 'baratok' || ui.panel === 'berendez' || ui.panel === 'napom') ui.renderPanel(); ui.renderTop();
  }
}

// ---- panels ---------------------------------------------------------------------------------------------------
/** Friends and acquaintances, and who is around. */
export function friends(ui: UI): Panel {
  const s = ui.self.sim; if (!s?.ok) return { title: 'Barátok', html: '<p>Ehhez saját karakter kell.</p>' }; const F = ui.g.folk, L = s.friends(-101).slice(0, 24), one = (id: number, name: string, v: number) => `<div class="item pal"><button type="button" class="link" data-a="folk" data-v="ki:${id}"><b>${esc(name)}</b><small>${bond(v)}</small></button><span class="meter" role="img" aria-label="Barátság: ${Math.round(v)}"><i style="width:${clamp(v)}%"></i></span>${me(`phone:${id}`, icon('message-circle'), 'sq', 'title="Felhívom" aria-label="Felhívom"')}${me(`invite:${id}`, icon('house'), 'sq', `title="${s.bar({ id: 'meghiv', who: id }) ?? 'Meghívom magamhoz'}" aria-label="Meghívom" ${s.bar({ id: 'meghiv', who: id }) ? 'disabled' : ''}`)}</div>`, near = s.s.at && !s.atHome ? s.inside(s.s.at).filter(c => !s.s.rel[c.id]).slice(0, 6) : [];
  return { title: 'Barátok', html: `${L.length ? L.map(c => one(c.id, c.name, s.s.rel[c.id][0])).join('') : '<p>Még nem ismersz senkit. Kattints egy járókelőre, vagy menj be egy kávézóba, és szólíts meg valakit.</p>'}${near.length ? `<h3>Itt vannak</h3>${near.map(c => `<div class="item"><div><b>${esc(c.name)}</b><small>${Math.floor(F.age(c))} éves ${F.title(c)}</small></div>${me(`who:${c.id}`, 'Megszólítom')}</div>`).join('')}` : ''}<div class="acts foot">${me('party', `${icon('gift')} Vendégség, 15 E Ft`, '', s.friends(28).length < 2 ? 'disabled title="Legalább két haver kell hozzá"' : '')}</div>` };
}
/** The home: better furniture and new colours. */
export function furnish(ui: UI): Panel {
  const s = ui.self.sim; if (!s?.ok) return { title: 'Berendezés', html: '<p>Ehhez saját karakter kell.</p>' }; const S = s.s, sw = (k: 'wall' | 'floor', L: [string, string][]) => `<div class="sw"><div>${L.map(([c, n], i) => me(`${k}:${i}`, '', 's', `style="--c:${c}" aria-pressed="${S[k] === i}" title="${n}, ${PAINT} E Ft" aria-label="${n}"`)).join('')}</div></div>`;
  return { title: 'Berendezés', html: `<div class="row"><span>Zsebpénz</span><b>${s.k.s ? `${num(s.purse)} E Ft` : 'korlátlan'}</b></div><div class="row"><span>Otthonosság</span><b>${s.comfort} / ${THING_IDS.length * 2 + 2}</b></div>${THING_IDS.map(t => { const n = S.own[t], T = THINGS[t], p = T.price[n]; return `<div class="item fur">${icon(T.icon)}<div><b>${n ? T.levels[n - 1] : T.name}</b><small>${n < 3 ? `${T.levels[n]}: ${T.plus.toLowerCase()}` : 'Ennél jobb nincs'}</small></div>${n < 3 ? me(`buy:${t}`, `${num(p)} E Ft`, '', s.purse < p ? 'disabled title="Erre még gyűjteni kell"' : '') : icon('check')}</div>`; }).join('')}<h3>Fal</h3>${sw('wall', WALLS)}<h3>Padló</h3>${sw('floor', FLOORS)}` };
}
/** The lines about daily life on the character's own page. */
export function daily(ui: UI): string { const s = ui.self.sim; if (!s?.ok) return ''; return `${s.wish ? `<div class="row"><span>Mai vágya</span><b>${s.wish}</b></div>` : ''}${s.duties().some(q => q.id === 'munka') && s.k.s ? `<div class="acts">${me('off', `${icon('calendar')} Szabadnapot veszek ki`)}</div>` : ''}`; }
