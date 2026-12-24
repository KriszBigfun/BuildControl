// The interface: top plate, tool tray, side panel, dialogs, pointer and keyboard input.
import { CATS, DEF, DEFS, type Cat, type Mode, type Params, type Zone } from '../data/buildings';
import { addCustomRoad, makeRoad, ROAD, ROAD_CATS, ROADS, STRIPS, type RoadCat, type RoadType, type StripKind, type Surface } from '../data/roads';
import { MILESTONES, MODES, SVCS, SVC_IDS, ZONES, ZONE_IDS, type Style } from '../data/rules';
import { fmt, Game, type Bld, type BudKey, type Event, type TaxKey } from '../sim/game';
import { MAPS, type MapId } from '../sim/map';
import { goalText, PEOPLE, type Option, type Scene, Story } from '../sim/story';
import { pack, saves, unpack } from '../save';
import type { Quality, World } from '../render/world';
import { portrait, section } from './art';
import { button, clamp, el, esc, icon, num, pct } from './dom';
import { date, PANELS, type PanelId } from './panels';
import { BuildTool, DistrictTool, LineTool, RazeTool, RoadTool, ZoneTool, type Pt, type Tool } from './tools';

type Tray = 'utak' | 'ovezet' | 'epulet' | 'nezet' | 'bontas' | null;
interface Design { name: string; strips: { k: StripKind; w: number; dir: -1 | 0 | 1 }[]; surface: Surface; speed: number; wires: boolean }
type Kind = 'info' | 'jo' | 'baj' | 'hir' | 'polgar';
const BLUE = ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'], RUST = ['#fde4d6', '#f9c3a5', '#f39c70', '#e5733d', '#c4541f', '#963b11', '#672709'];
const VIEWS: { id: string; name: string; icon: string; lo: string; hi: string; ramp: string[] }[] = [
  { id: 'forgalom', name: 'Forgalom', icon: 'car', lo: 'szabad', hi: 'dugó', ramp: ['#2e9b57', '#e6b300', '#e8711a', '#c2262b'] }, { id: 'land', name: 'Telekérték', icon: 'coins', lo: 'alacsony', hi: 'magas', ramp: BLUE }, { id: 'dens', name: 'Népsűrűség', icon: 'users', lo: 'ritka', hi: 'sűrű', ramp: BLUE },
  { id: 'soil', name: 'Szennyezés', icon: 'factory', lo: 'tiszta', hi: 'szennyezett', ramp: RUST }, { id: 'noise', name: 'Zaj', icon: 'volume-2', lo: 'csendes', hi: 'zajos', ramp: RUST }, { id: 'crime', name: 'Bűnözés', icon: 'siren', lo: 'biztonságos', hi: 'veszélyes', ramp: RUST },
  ...SVC_IDS.map(k => ({ id: `s:${k}`, name: SVCS[k].name, icon: ({ tuz: 'flame', rend: 'shield', egeszseg: 'heart-pulse', alap: 'school', kozep: 'school', felso: 'graduation-cap', park: 'trees', temeto: 'cross', szemet: 'recycle', net: 'wifi' } as Record<string, string>)[k], lo: 'ellátatlan', hi: 'jól ellátott', ramp: BLUE })),
];
const rgb = (h: string): [number, number, number] => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
const ramp = (R: string[], t: number): [number, number, number] => { const v = clamp(t) * (R.length - 1), i = Math.min(R.length - 2, Math.floor(v)), a = rgb(R[i]), b = rgb(R[i + 1]), f = v - i; return [0, 1, 2].map(k => a[k] + (b[k] - a[k]) * f) as [number, number, number]; };
const hex = (c: number[]) => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
const RATE = [0, .8, 2.4, 7];
const HEADER = { utak: 'Utak', ovezet: 'Övezetek', epulet: 'Épületek', nezet: 'Nézetek' };

export class UI {
  g!: Game; story: Story | null = null; tool: Tool | null = null; panel: PanelId | null = null; tray: Tray = null; live: Record<string, () => string> = {}; tab: Record<string, string> = {};
  sel = 0; edge = -1; lineId = -1; districtId = 0; speed = 1; weather = 'auto'; snapAngles = true; strip = 0; canDownload = window.top === window; playing = false;
  design: Design = { name: 'Saját út', strips: [{ k: 's', w: 3, dir: 0 }, { k: 't', w: 1.75, dir: 0 }, { k: 'c', w: 1.75, dir: -1 }, { k: 'd', w: 3.25, dir: -1 }, { k: 'd', w: 3.25, dir: 1 }, { k: 'c', w: 1.75, dir: 1 }, { k: 't', w: 1.75, dir: 0 }, { k: 's', w: 3, dir: 0 }], surface: 'aszfalt', speed: 50, wires: false };
  private undo: { name: string; fn: () => boolean }[] = []; private roadCat: RoadCat | 'sajat' = 'utca'; private cat: Cat = 'lako'; private road = ROAD.lakoutca; private roadMode: RoadTool['mode'] = 'egyenes'; private zone: Zone | null = 'RL'; private zoneMode: 'ecset' | 'utca' = 'ecset'; private brush = 24;
  private view: string | null = null; private thumbs: Record<string, string> = {}; private queue: string[] = []; private scene: { s: Scene; i: number } | null = null; private dialog: HTMLElement; private acc = 0; private t = { top: 0, live: 0, view: 0 }; private cellsDirty = false; private keys = new Set<string>(); private dl: { save(o: { filename: string; data: string }): Promise<unknown> } | null = null; private resume = 1;
  private top: HTMLElement; private nav: HTMLElement; private dock: HTMLElement; private side: HTMLElement; private goals: HTMLElement; private toasts: HTMLElement; private tipEl: HTMLElement; private menuEl: HTMLElement;

  constructor(public w: World, public root: HTMLElement, public canvas: HTMLCanvasElement) {
    root.innerHTML = `<header class="top plate"></header><nav class="nav plate" aria-label="Városvezetés"></nav><section class="goals plate" hidden></section><div class="toasts" role="status"></div><aside class="side plate" hidden></aside><div class="dock"></div><div class="tip" hidden></div><div class="dialog" hidden></div><div class="menu"></div>`;
    const q = (s: string) => root.querySelector<HTMLElement>(s)!; this.top = q('.top'); this.nav = q('.nav'); this.dock = q('.dock'); this.side = q('.side'); this.goals = q('.goals'); this.toasts = q('.toasts'); this.tipEl = q('.tip'); this.dialog = q('.dialog'); this.menuEl = q('.menu');
    root.addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]'); if (b && !(b as HTMLButtonElement).disabled) this.act(b.dataset.a!, b.dataset.v ?? '', b); });
    const input = (e: globalThis.Event, final: boolean) => { const n = e.target as HTMLInputElement; if (n.dataset?.i) this.input(n.dataset.i, n.value, n, final); }; root.addEventListener('input', e => input(e, false)); root.addEventListener('change', e => input(e, true));
    this.pointers(); this.keyboard(); w.onQuality = () => { if (this.panel === 'beall') this.renderPanel(); };
    const c = (window as unknown as { claude?: { use?: (n: string) => Promise<unknown> } }).claude; void c?.use?.('downloads').then(d => { if (d) { this.dl = d as typeof this.dl; this.canDownload = true; } }).catch(() => { });
  }

  // ---- starting and leaving a city -----------------------------------------------------
  start(g: Game, story: boolean) {
    this.g = g; this.setTool(null); this.closePanel(); this.setView(null); this.undo = []; this.sel = 0; this.lineId = -1; this.scene = null; this.dialog.hidden = true; this.story = story || g.extra.story ? new Story(g) : null; g.onDay = () => this.story?.tick(); this.w.setGame(g); this.w.city.selected = 0; this.playing = true; this.menuEl.hidden = true; this.root.classList.add('on'); this.speed = 1; this.tray = null; this.goalsOpen = true; this.renderAll(); this.nextScene();
  }
  private goalsOpen = true;
  renderAll() { this.renderTop(true); this.renderNav(); this.renderDock(); this.renderGoals(); }

  /** Called every frame before drawing. */
  tick(dt: number) {
    if (!this.playing) return; const busy = !this.dialog.hidden, run = busy ? 0 : this.speed; this.w.speed = run;
    if (run && !this.g.over) { this.acc += dt * RATE[run]; let n = 0; while (this.acc >= 1 && n++ < 8) { this.acc -= 1; this.g.step(); if (this.story?.queue.length) { this.acc = 0; break; } } if (this.acc > 1) this.acc = 0; }
    this.w.drain(e => this.event(e)); if (this.story?.queue.length && !this.scene) this.nextScene(); if (this.g.over && this.dialog.hidden) this.gameOver();
    if (this.cellsDirty && this.w.terrain.cells.visible) { this.w.terrain.showCells(this.g, true); } this.cellsDirty = false;
    const k = this.keys, v = dt * Math.max(30, this.w.distT) * 1.1, s = Math.sin(this.w.yawT), c = Math.cos(this.w.yawT), mx = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0), my = (k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0); if (mx || my) { this.w.follow = 0; this.w.pT.x += (mx * c + my * s) * v; this.w.pT.z += (-mx * s + my * c) * v; } if (k.has('q')) this.w.yawT -= dt * 1.4; if (k.has('e')) this.w.yawT += dt * 1.4;
    this.t.top += dt; this.t.live += dt; this.t.view += dt; if (this.t.top > .25) { this.t.top = 0; this.renderTop(); this.updateGoals(); } if (this.t.live > .5) { this.t.live = 0; this.refresh(); } if (this.t.view > 2.5 && this.view) { this.t.view = 0; this.setView(this.view); }
    if (this.queue.length) { const id = this.queue.shift()!; Object.assign(this.thumbs, this.w.thumbs([id], 160)); const i = this.dock.querySelector<HTMLImageElement>(`img[data-t="${id}"]`); if (i) { i.src = this.thumbs[id]; i.hidden = false; } }
  }
  private event(e: Event) {
    if (e.t === 'msg') { if (e.m.kind !== 'info') this.toast(e.m.text, e.m.kind, e.m.who, e.m.x !== undefined ? [e.m.x, e.m.z!] : undefined); }
    else if (e.t === 'zone' || e.t === 'net') this.cellsDirty = true; else if (e.t === 'month') { if (this.panel && ['penz', 'stat', 'rangok'].includes(this.panel) && !this.side.contains(document.activeElement)) this.renderPanel(); void this.autosave(); this.renderDock(); }
    else if (e.t === 'mile') this.renderNav(); else if (e.t === 'bld-' && e.id === this.sel && this.panel === 'epulet') this.closePanel(); else if (e.t === 'line' && this.tool instanceof LineTool === false && this.panel === 'jaratok') this.w.showRoutes(true, this.lineId);
  }

  // ---- top plate ----------------------------------------------------------------------------
  private renderTop(full = false) {
    const g = this.g; if (full) this.top.innerHTML = `<button type="button" class="city" data-a="panel" data-v="rangok"><b data-k="city"></b><small data-k="pop"></small></button><button type="button" class="stat" data-a="panel" data-v="penz"><b data-k="money"></b><small data-k="bal"></small></button><button type="button" class="stat" data-a="panel" data-v="stat"><b data-k="hap"></b><small>elégedett</small></button><div class="alerts" data-k="alerts"></div><div class="clock"><span data-k="date"></span><div role="group" aria-label="Sebesség">${['pause', 'play', 'fast-forward', 'chevrons-right'].map((n, i) => button('speed', i, icon(n), 'sq', `aria-label="${['Szünet', 'Normál sebesség', 'Gyors', 'Nagyon gyors'][i]}" aria-pressed="false"`)).join('')}</div></div>`;
    const set = (k: string, v: string, html = false) => { const n = this.top.querySelector<HTMLElement>(`[data-k="${k}"]`)!; if (n.dataset.c !== v) { n.dataset.c = v; if (html) n.innerHTML = v; else n.textContent = v; } }; const bal = Math.round(g.balance(g.hist.length ? g.last : g.led));
    set('city', g.city); set('pop', `${MILESTONES[g.mile].name}, ${num(g.pop)} lakos`); set('money', g.free ? 'Korlátlan' : fmt(Math.floor(g.money))); this.top.querySelector('[data-k="money"]')!.classList.toggle('neg', g.money < 0 && !g.free); set('bal', `${bal >= 0 ? '+' : ''}${fmt(bal)} havonta`); set('hap', `${num(g.hap)}%`); set('date', date(g.day));
    const u = g.util, A: [boolean, string, string][] = [[u.power[1] > u.power[0], 'zap', `Áramhiány: ${num(u.power[0], 1)} / ${num(u.power[1], 1)} MW`], [u.water[1] > u.water[0], 'droplet', `Vízhiány: ${num(u.water[0], 1)} / ${num(u.water[1], 1)} m³`], [u.sewage[1] > u.sewage[0], 'droplets', `Kevés a szennyvíztisztító: ${num(u.sewage[0], 1)} / ${num(u.sewage[1], 1)} m³`], [u.garbage[1] > u.garbage[0] && g.pop > 60, 'trash-2', `Gyűlik a szemét: ${num(u.garbage[0])} / ${num(u.garbage[1])} t`], [g.unemp > .14 && g.pop > 100, 'briefcase', `Munkanélküliség: ${pct(g.unemp)}`]];
    set('alerts', A.filter(a => a[0]).map(a => button('alert', a[1], `${icon(a[1])}<span>${a[2]}</span>`, 'alert', `title="${a[2]}"`)).join(''), true);
    this.top.querySelectorAll<HTMLElement>('[data-a="speed"]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.v! === this.speed)));
  }
  private renderNav() { const L: [PanelId, string, string][] = [['penz', 'wallet', 'Pénzügyek'], ['stat', 'chart-line', 'Statisztika'], ['jaratok', 'bus', 'Járatok'], ['kerulet', 'map', 'Kerületek'], ['rendelet', 'scroll-text', 'Rendeletek'], ['hirek', 'newspaper', 'Hírek'], ['beall', 'settings', 'Beállítások']]; this.nav.innerHTML = L.map(([p, i, n]) => button('panel', p, `${icon(i)}<span>${n}</span>`, '', `aria-pressed="${this.panel === p}" title="${n}"`)).join(''); }

  // ---- tool tray -------------------------------------------------------------------------------
  refreshTray() { this.renderDock(); }
  private renderDock() {
    const y = this.dock.querySelector('.cards')?.scrollLeft ?? 0, key = this.dock.dataset.k, now = `${this.tray}${this.tray === 'utak' ? this.roadCat : this.cat}`, B: [Exclude<Tray, null> | 'undo', string, string][] = [['utak', 'route', 'Utak'], ['ovezet', 'grid-3x3', 'Övezetek'], ['epulet', 'building-2', 'Épületek'], ['nezet', 'layers', 'Nézetek'], ['bontas', 'trash-2', 'Bontás']];
    this.dock.innerHTML = `${this.trayHtml()}<div class="bar plate">${B.map(([k, i, n]) => button('tray', k, `${icon(i)}<span>${n}</span>`, '', `aria-pressed="${this.tray === k}"`)).join('')}${button('undo', '', `${icon('undo-2')}<span>Vissza</span>`, '', this.undo.length ? `title="Visszavonás: ${esc(this.undo[this.undo.length - 1].name)}"` : 'disabled')}</div>`;
    this.dock.dataset.k = now; const c = this.dock.querySelector('.cards'); if (c && key === now) c.scrollLeft = y;
    if (this.tray === 'epulet') this.queue = DEFS.filter(d => d.cat === this.cat && !this.thumbs[d.id]).map(d => d.id); else this.queue = [];
  }
  private trayHtml(): string {
    const g = this.g, t = this.tray, tabs = (act: string, now: string, L: [string, string][]) => `<div class="tabs" role="tablist">${L.map(([k, n]) => `<button type="button" role="tab" aria-selected="${k === now}" data-a="${act}" data-v="${k}">${n}</button>`).join('')}</div>`, seg = (act: string, now: string, L: [string, string, string][]) => `<div class="seg" role="group">${L.map(([k, i, n]) => button(act, k, `${icon(i)}<span>${n}</span>`, '', `aria-pressed="${k === now}"`)).join('')}</div>`;
    if (this.tool instanceof LineTool) { const l = this.tool; return `<div class="tray plate slim"><b>${MODES[l.mode].name}: ${l.stops.length} megálló</b><span>${l.stops.length < 2 ? 'Kattints sorban a megállókra.' : 'Az első megállóra kattintva körjárat lesz.'}</span>${button('linedone', '', `${icon('check')} Kész`, 'main', l.stops.length < 2 ? 'disabled' : '')}${button('linestep', '', `${icon('undo-2')} Utolsó törlése`, '', l.stops.length ? '' : 'disabled')}${button('drop', '', 'Mégse')}</div>`; }
    if (this.tool instanceof DistrictTool) { const d = this.tool; return `<div class="tray plate slim"><b>${esc(g.districts.find(q => q.id === d.district)?.name ?? 'Radír')}</b><span>Húzd az egeret a térképen.</span>${this.sizes(d.r, [[35, 'Kicsi'], [60, 'Közepes'], [120, 'Nagy']])}${button('drop', '', `${icon('check')} Kész`, 'main')}</div>`; }
    if (!t) return ''; if (t === 'bontas') return `<div class="tray plate slim"><b>Bontás</b><span>Kattints épületre, útra vagy megállóra. Saját épület árának 30%-a visszajár.</span>${button('drop', '', 'Kész')}</div>`;
    const head = `<div class="thead"><h2>${HEADER[t]}</h2>`, shut = button('tray', t, icon('x'), 'sq', 'aria-label="Bezárás"');
    if (t === 'utak') {
      const own = ROADS.filter(r => r.custom), L = this.roadCat === 'sajat' ? own : ROADS.filter(r => r.cat === this.roadCat && !r.custom), lv = this.tool instanceof RoadTool ? this.tool.level : 0;
      return `<div class="tray plate">${head}${seg('roadmode', this.roadMode, [['egyenes', 'slash', 'Egyenes'], ['ives', 'spline', 'Íves'], ['folyamatos', 'route', 'Folyamatos'], ['racs', 'grid-2x2', 'Utcarács'], ['atepit', 'refresh-cw', 'Átépítés'], ['fordit', 'arrow-left-right', 'Irány']])}<div class="lvl">${button('level', -1, icon('chevron-down'), 'sq', 'aria-label="Lejjebb"')}<span>${lv ? `${lv * 8} m` : 'Földszint'}</span>${button('level', 1, icon('chevron-up'), 'sq', 'aria-label="Feljebb"')}</div>${button('angles', '', `${icon('ruler')}<span>Szögek</span>`, 'tog', `aria-pressed="${this.snapAngles}" title="Igazítás 15 fokonként"`)}${shut}</div>${tabs('roadcat', this.roadCat, [...(Object.entries(ROAD_CATS) as [string, string][]), ['sajat', `Saját (${own.length})`]])}
        <div class="cards">${L.map(r => { const o = r.custom || g.open(r.unlock); return button('road', r.id, `<span class="pic">${section(r, { h: 64, pad: 0, crop: 2.2 })}</span><b>${esc(r.name)}</b><small>${o ? `${fmt(Math.round(r.cost * 1000) / 10)} / 100 m` : `${icon('lock')} ${num(r.unlock)} lakos`}</small>`, 'card', `aria-pressed="${r === this.road && this.tool instanceof RoadTool}" ${o ? '' : 'disabled'}`); }).join('')}${button('designer', '', `<span class="pic">${icon('pencil')}</span><b>Úttervező</b><small>saját keresztmetszet</small>`, 'card make')}</div></div>`;
    }
    if (t === 'ovezet') return `<div class="tray plate">${head}${seg('zonemode', this.zoneMode, [['ecset', 'brush', 'Ecset'], ['utca', 'rows-3', 'Utca mentén']])}${this.zoneMode === 'ecset' ? this.sizes(this.brush, [[12, 'Kicsi'], [24, 'Közepes'], [48, 'Nagy']]) : ''}${shut}</div><div class="cards">${ZONE_IDS.map(z => { const o = g.open(ZONES[z].unlock), d = clamp(g.dem[z]); return button('zone', z, `<span class="pic zone" style="--c:${ZONES[z].color}"></span><b>${ZONES[z].short}</b><small>${o ? `<span class="meter ok" role="img" aria-label="Kereslet ${pct(d)}"><i style="width:${d * 100}%"></i></span> kereslet` : `${icon('lock')} ${num(ZONES[z].unlock)} lakos`}</small>`, 'card', `aria-pressed="${this.zone === z}" title="${ZONES[z].name}" ${o ? '' : 'disabled'}`); }).join('')}${button('zone', '', `<span class="pic">${icon('eraser')}</span><b>Törlés</b><small>övezet nélkül</small>`, 'card', `aria-pressed="${this.zone === null}"`)}</div></div>`;
    if (t === 'epulet') return `<div class="tray plate">${head}${this.tool instanceof BuildTool ? button('plan', '', `${icon('palette')}<span>Testreszabás</span>`, 'tog narrow') : ''}${shut}</div>${tabs('cat', this.cat, Object.entries(CATS) as [string, string][])}<div class="cards">${DEFS.filter(d => d.cat === this.cat).map(d => { const gift = (g.gift[d.id] ?? 0) > 0, o = gift || g.open(d.unlock); return button('build', d.id, `<span class="pic"><img data-t="${d.id}" alt="" ${this.thumbs[d.id] ? `src="${this.thumbs[d.id]}"` : 'hidden'}></span><b>${d.name}</b><small>${gift ? 'Ajándék' : o ? fmt(d.cost) : `${icon('lock')} ${num(d.unlock)} lakos`}</small>`, 'card', `aria-pressed="${this.tool instanceof BuildTool && this.tool.def === d}" title="${esc(d.desc)}" ${o ? '' : 'disabled'}`); }).join('')}</div></div>`;
    const v = VIEWS.find(q => q.id === this.view); return `<div class="tray plate">${head}${v ? `<div class="legend"><span>${v.lo}</span><i style="background:linear-gradient(90deg,${v.ramp.join(',')})"></i><span>${v.hi}</span></div>` : '<span class="hint">Válaszd ki, mit mutasson a térkép.</span>'}${shut}</div><div class="views">${VIEWS.map(q => button('view', q.id, `${icon(q.icon)}<span>${q.name}</span>`, '', `aria-pressed="${q.id === this.view}"`)).join('')}</div></div>`;
  }
  private sizes(now: number, L: [number, string][]) { return `<div class="seg" role="group" aria-label="Ecsetméret">${L.map(([r, n]) => button('brush', r, n, '', `aria-pressed="${r === now}"`)).join('')}</div>`; }
  setTool(t: Tool | null) { if (this.tool === t) return; this.tool?.close(); this.tool = t; this.tip(''); this.canvas.style.cursor = t ? 'crosshair' : ''; if (this.playing) { this.renderDock(); if (this.panel === 'terv' && !(t instanceof BuildTool)) this.closePanel(); } }
  pushUndo(name: string, fn: () => boolean) { this.undo.push({ name, fn }); if (this.undo.length > 24) this.undo.shift(); this.renderDock(); }
  private back() { const u = this.undo.pop(); if (!u) return; this.toast(u.fn() ? `Visszavonva: ${u.name}` : `Ez már nem vonható vissza: ${u.name}`, 'info'); this.renderDock(); }

  // ---- map views ----------------------------------------------------------------------------------
  setOverlay(id: string | null) { this.setView(id); }
  private setView(id: string | null) {
    const was = this.view; this.view = id; const g = this.g, T = this.w.terrain; if (!id) { if (was || T) { T.overlay(null); this.w.paintRoads(null); this.w.fade(false); } return; } const v = VIEWS.find(q => q.id === id)!; this.w.fade(true);
    if (id === 'forgalom') { T.overlay(null); this.w.paintRoads(e => { const t = g.net.type(e), r = Math.max(t.fwd ? e.vol[0] / (t.cap * t.fwd) : 0, t.back ? e.vol[1] / (t.cap * t.back) : 0); return t.fwd + t.back ? v.ramp[r < .45 ? 0 : r < .75 ? 1 : r < 1 ? 2 : 3] : null; }); return; }
    if (id.startsWith('s:')) { const C = g.cov[SVC_IDS.indexOf(id.slice(2) as never)]; T.overlay(null); this.w.paintRoads(e => g.net.type(e).walk ? hex(ramp(v.ramp, C[e.id] ?? 0)) : null); return; }
    this.w.paintRoads(null); const F = g[id as 'soil'], top = { land: 90, dens: 90, soil: 60, noise: 60, crime: 50 }[id] ?? 100; T.overlay(i => { const q = F[i] / top; return [...ramp(v.ramp, q), id === 'land' ? 190 : clamp(q * 5) * 205] as [number, number, number, number]; });
  }
  showDistricts() { const g = this.g, C = new Map(g.districts.map(d => [d.id, rgb(d.color)])); this.view = null; this.w.paintRoads(null); this.w.fade(true); this.w.terrain.overlay(i => { const c = C.get(g.dist[i]); return c ? [...c, 190] as [number, number, number, number] : [0, 0, 0, 0]; }); }

  // ---- side panel --------------------------------------------------------------------------------------
  openPanel(p: PanelId) { if (this.panel && this.panel !== p) this.leave(this.panel); this.panel = p; this.side.scrollTop = 0; this.renderPanel(); this.renderNav(); this.w.showRoutes(p === 'jaratok', this.lineId); if (p === 'kerulet') this.showDistricts(); }
  closePanel() { if (!this.panel) return; const p = this.panel; this.panel = null; this.side.hidden = true; this.side.replaceChildren(); this.side.dataset.p = ''; this.root.classList.remove('has-side'); this.w.city.selected = 0; if (this.playing) this.renderNav(); this.leave(p); }
  private leave(p: PanelId) { if (p === 'jaratok' && !(this.tool instanceof LineTool)) this.w.showRoutes(false); if (p === 'kerulet' && !(this.tool instanceof DistrictTool)) this.setView(null); }
  renderPanel() {
    if (!this.panel) return; this.live = {}; const p = PANELS[this.panel](this), y = this.side.querySelector('.scrolly')?.scrollTop ?? 0, same = this.side.dataset.p === this.panel, f = document.activeElement as HTMLElement | null, fid = f && this.side.contains(f) ? f.id ? `#${CSS.escape(f.id)}` : f.dataset.a ? `[data-a="${f.dataset.a}"][data-v="${CSS.escape(f.dataset.v ?? '')}"]` : '' : '';
    this.side.hidden = false; this.root.classList.add('has-side'); this.side.dataset.p = this.panel; this.side.innerHTML = `<div class="shead"><h2>${esc(p.title)}</h2>${button('close', '', icon('x'), 'sq', 'aria-label="Bezárás"')}</div><div class="scrolly">${p.html}</div>`; p.after?.(this.side); if (same) this.side.querySelector('.scrolly')!.scrollTop = y; if (fid) this.side.querySelector<HTMLElement>(fid)?.focus({ preventScroll: true });
  }
  private refresh() { if (!this.panel) return; this.side.querySelectorAll<HTMLElement>('[data-l]').forEach(n => { const v = this.live[n.dataset.l!]?.(); if (v !== undefined && n.dataset.c !== v) { n.dataset.c = v; n.innerHTML = v; } }); }

  // ---- messages ----------------------------------------------------------------------------------------------
  toast(text: string, kind: Kind = 'info', who?: string, at?: [number, number]) {
    if ([...this.toasts.children].some(c => (c as HTMLElement).dataset.m === text)) return; const n = el(`<div class="toast ${kind}" data-m="${esc(text)}">${icon(kind === 'baj' ? 'triangle-alert' : kind === 'jo' ? 'check' : kind === 'hir' ? 'newspaper' : kind === 'polgar' ? 'users' : 'info')}<span>${who ? `<small>${esc(who)}</small>` : ''}${esc(text)}</span>${at ? button('go', at.join(), 'Megnézem', 'link') : ''}</div>`);
    this.toasts.append(n); while (this.toasts.children.length > 3) this.toasts.firstElementChild!.remove(); setTimeout(() => n.remove(), kind === 'info' ? 3200 : 7000);
  }
  private mouse: [number, number] = [0, 0];
  tip(text: string, bad = false) { const t = this.tipEl; t.hidden = !text; if (!text) return; t.textContent = text; t.classList.toggle('bad', bad); this.placeTip(); }
  private placeTip() { const [x, y] = this.mouse, w = this.tipEl.offsetWidth; this.tipEl.style.transform = `translate(${Math.min(innerWidth - w - 8, x + 18)}px, ${Math.max(8, y - 38)}px)`; }

  // ---- story --------------------------------------------------------------------------------------------------------
  private renderGoals() {
    const s = this.story, c = s?.chapter; this.goals.hidden = !s || !c || s.s.phase !== 'play'; if (this.goals.hidden) return;
    this.goals.innerHTML = `<button type="button" class="ghead" data-a="goals" aria-expanded="${this.goalsOpen}"><small>${s!.s.ch + 1}. fejezet</small><b>${c!.title}</b>${icon(this.goalsOpen ? 'chevron-up' : 'chevron-down')}</button>${this.goalsOpen ? `<ul>${s!.goals().map((q, i) => `<li data-g="${i}"><span class="tick">${icon('check')}</span><span>${q.text}</span><b></b><span class="meter ok"><i></i></span></li>`).join('')}</ul>` : ''}`; this.updateGoals();
  }
  private updateGoals() { const s = this.story; if (!s || this.goals.hidden !== (s.s.phase !== 'play')) { if (s) this.renderGoals(); return; } if (this.goals.hidden || !this.goalsOpen) return; s.goals().forEach((q, i) => { const n = this.goals.querySelector(`[data-g="${i}"]`); if (!n) return; n.classList.toggle('done', q.now >= q.need); n.querySelector('b')!.textContent = q.need === 1 ? '' : goalText(q); (n.querySelector('.meter i') as HTMLElement).style.width = `${clamp(q.now / q.need) * 100}%`; }); }
  private nextScene() { const s = this.story?.queue.shift(); if (!s) { this.scene = null; return; } this.setTool(null); this.scene = { s, i: 0 }; this.renderScene(); }
  private renderScene() {
    const { s, i } = this.scene!, n = s.lines.length, ask = i === n && s.choice, L = ask ? s.choice!.ask : s.lines[Math.min(i, n - 1)], P = PEOPLE[L.who], last = i >= n - 1 && !s.choice; this.dialog.hidden = false;
    this.dialog.innerHTML = `<div class="scene plate" role="dialog" aria-modal="true" aria-label="${esc(s.title)}">${portrait(L.who)}<div class="say"><small>${esc(s.title)}</small><h2>${P.name}<span>${P.role}</span></h2><p>${esc(L.text)}</p>${ask ? `<div class="choices">${s.choice!.options.map((o, k) => button('choose', k, `<b>${esc(o.label)}</b><small>${esc(o.hint)}</small>`)).join('')}</div>` : `<div class="acts">${last && s.reward ? `<b class="reward">${icon('coins')} +${fmt(s.reward)}</b>` : ''}${button('next', '', last ? s.end ? 'Építünk tovább' : 'Rendben' : 'Tovább', 'main')}</div>`}</div></div>`;
    this.dialog.querySelector<HTMLElement>(ask ? '.choices button' : '.main')?.focus();
  }
  private advance() { const c = this.scene; if (!c) return; if (c.i < c.s.lines.length - 1 || (c.i === c.s.lines.length - 1 && c.s.choice)) { c.i++; this.renderScene(); return; } this.dialog.hidden = true; this.scene = null; if (!this.story!.queue.length) this.story!.begin(); this.renderGoals(); this.renderDock(); this.nextScene(); }
  private choose(o: Option) { const c = this.scene!; this.story!.choose(o); this.scene = { s: { title: c.s.title, lines: o.reply }, i: 0 }; this.renderScene(); }
  private gameOver() { this.dialog.hidden = false; this.dialog.innerHTML = `<div class="scene plate" role="alertdialog" aria-label="Csőd">${portrait('ilona')}<div class="say"><h2>Csődbe ment a város</h2><p>${esc(this.g.city)} adóssága túl nagyra nőtt, a kormánybiztos átvette az irányítást. Tölts be egy korábbi mentést, vagy kezdj új várost.</p><div class="acts">${button('bailout', '', 'Kapok még egy esélyt (+5 Mrd Ft)')}${button('menu', '', 'Főmenü', 'main')}</div></div></div>`; }

  // ---- main menu ----------------------------------------------------------------------------------------------------------
  private map: MapId = 'folyo'; private sandbox = false; demo: (() => Game) | null = null;
  menu(sub = '') {
    this.playing = false; this.root.classList.remove('on'); this.setTool(null); this.closePanel(); this.dialog.hidden = true; this.menuEl.hidden = false; this.toasts.replaceChildren(); this.w.hideGhost();
    if (sub === 'new') this.menuEl.innerHTML = `<div class="card0 plate"><h1>Szabad játék</h1><div class="maps">${(Object.keys(MAPS) as MapId[]).map(m => button('map', m, `<b>${MAPS[m].name}</b><small>${MAPS[m].desc}</small>`, '', `aria-pressed="${m === this.map}"`)).join('')}</div><label class="field col"><span>A város neve</span><input id="i-cityname" maxlength="20" value="Újrév"></label><div class="item"><div><b>Korlátlan pénz</b><small>Minden épület és út azonnal elérhető.</small></div><button type="button" class="switch" role="switch" aria-checked="${this.sandbox}" aria-label="Korlátlan pénz" data-a="sandbox" data-v=""><i></i></button></div><div class="acts">${button('menu', '', 'Vissza')}${button('newgame', '', 'Kezdhetjük', 'main')}</div></div>`;
    else if (sub === 'load') { this.menuEl.innerHTML = '<div class="card0 plate"><h1>Mentett városok</h1><div class="saves"><p>Betöltés…</p></div><div class="acts">' + button('menu', '', 'Vissza') + '</div></div>'; void this.listSaves().then(L => { const s = this.menuEl.querySelector('.saves'); if (s) s.innerHTML = L.length ? L.map(q => `<div class="item"><div><b>${esc(q.name)}</b><small>${q.id === 'auto' ? 'Automatikus mentés, ' : ''}${MAPS[q.map]?.name ?? ''}, ${num(q.pop)} lakos, ${date(q.day)}</small></div>${button('load', q.id, 'Betöltés')}</div>`).join('') : '<p>Még nincs mentés ebben a böngészőben.</p>'; }); }
    else { this.menuEl.innerHTML = `<div class="card0 plate"><h1>BuildControl</h1><p>Egy árvíz után két ház maradt Újrévből. A többit te építed fel.</p><div class="big">${button('campaign', '', `${icon('book-open')}<span><b>Kampány</b><small>Nyolc fejezet, öt döntés, egy folyó</small></span>`, 'main')}${button('sub', 'new', `${icon('map')}<span><b>Szabad játék</b><small>Négy térkép, saját szabályok</small></span>`)}${button('sample', '', `${icon('building-2')}<span><b>Mintaváros</b><small>Működő város, azonnal átépíthető</small></span>`)}${button('sub', 'load', `${icon('folder-open')}<span><b>Betöltés</b><small class="lastsave">Mentett városok</small></span>`)}</div></div>`; void this.listSaves().then(L => { const n = this.menuEl.querySelector('.lastsave'); if (n && L[0]) n.textContent = `Legutóbb: ${L[0].name}, ${num(L[0].pop)} lakos`; }); }
  }

  // ---- saving -------------------------------------------------------------------------------------------------------------------
  listSaves() { return saves.list(); }
  private slot(id: string) { const g = this.g; return { id, name: g.city, map: g.map, pop: g.pop, day: g.day, at: Date.now(), json: g.save() }; }
  private async autosave() { await saves.put(this.slot('auto')); }
  private async load(id: string) { const s = await saves.get(id); if (!s) { this.toast('Ez a mentés nem található', 'baj'); return; } this.loadJson(s.json); }
  loadJson(json: string) { try { const g = Game.load(json); this.start(g, false); this.centre(); } catch (e) { console.error(e); this.toast('Ezt a mentést nem sikerült betölteni', 'baj'); } }
  /** Points the camera at the middle of the town. */
  centre() { let x = 0, z = 0, n = 0; for (const b of this.g.all()) { x += b.x; z += b.z; n++; } if (n) this.w.look(x / n, z / n, 520); else this.w.look(-660, 30, 380); }

  // ---- actions --------------------------------------------------------------------------------------------------------------------------
  private roadTool() { this.setTool(new RoadTool(this, this.road, this.roadMode)); this.renderDock(); }
  private zoneTool() { this.setTool(new ZoneTool(this, this.zone, this.zoneMode, this.brush)); this.renderDock(); }
  private bld(): Bld | undefined { return this.g.blds[this.sel]; }
  private fail(why: string | null) { if (why) this.toast(why, 'baj'); return !why; }
  private look(c: Partial<Params>) { if (this.tool instanceof BuildTool && this.panel === 'terv') { Object.assign(this.tool.custom, c); this.tool.redraw(); } else { const b = this.bld(); if (b) this.fail(this.g.setCustom(b, c)); } this.renderPanel(); }
  designed(): RoadType | string {
    const D = this.design, w = D.strips.reduce((s, q) => s + q.w, 0); if (!D.strips.length) return 'Adj hozzá legalább egy sávot'; if (w > 46) return `Túl széles: ${num(w, 1)} m, legfeljebb 46 m lehet`; if (w < 4) return 'Legalább 4 méter széles legyen'; if (!D.strips.some(s => 'dbcrqksw'.includes(s.k))) return 'Kell rajta legalább egy sáv, pálya vagy járda';
    return makeRoad('terv', D.name || 'Saját út', 'utca', D.strips.map(s => `${s.dir < 0 ? '<' : s.dir > 0 ? '>' : ''}${s.k}${s.w}`).join(' '), { speed: D.speed, surface: D.surface, wires: D.wires, custom: true });
  }
  act(a: string, v: string, b: HTMLElement) {
    const g = this.g, w = this.w; if (a.startsWith('tab:')) { this.tab[a.slice(4)] = v; this.renderPanel(); this.side.querySelector('.scrolly')!.scrollTop = 0; return; }
    const A: Record<string, () => void> = {
      // shell
      speed: () => { this.speed = +v; this.renderTop(); }, panel: () => { if (this.panel === v) this.closePanel(); else { if (this.tool && v !== 'terv') this.setTool(null); this.openPanel(v as PanelId); } }, close: () => { if (this.panel === 'terv') this.setTool(null); this.closePanel(); }, go: () => { const [x, z] = v.split(',').map(Number); w.look(x, z, Math.min(w.distT, 230)); }, goals: () => { this.goalsOpen = !this.goalsOpen; this.renderGoals(); }, undo: () => this.back(), drop: () => { this.setTool(null); this.tray = null; this.renderDock(); if (this.panel === 'jaratok') w.showRoutes(true, this.lineId); if (this.panel === 'kerulet') this.showDistricts(); },
      alert: () => { this.tray = 'epulet'; this.cat = v === 'briefcase' ? 'ipar' : 'kozmu'; this.setTool(null); this.renderDock(); },
      tray: () => { const t = v as Exclude<Tray, null>, open = this.tray !== t; this.setTool(null); if (this.view && t !== 'nezet') this.setView(null); this.tray = open ? t : null; if (open && t === 'utak') this.roadTool(); else if (open && t === 'ovezet') this.zoneTool(); else if (open && t === 'bontas') this.setTool(new RazeTool(this)); if (!open && t === 'nezet') this.setView(null); this.renderDock(); },
      // roads
      roadcat: () => { this.roadCat = v as RoadCat; this.renderDock(); }, road: () => { this.road = ROAD[v]; if (this.tool instanceof RoadTool) { this.tool.type = this.road; this.renderDock(); } else this.roadTool(); }, roadmode: () => { this.roadMode = v as RoadTool['mode']; const l = this.tool instanceof RoadTool ? this.tool.level : 0; this.roadTool(); (this.tool as RoadTool).level = v === 'racs' ? 0 : l; this.renderDock(); }, level: () => { if (this.tool instanceof RoadTool) this.tool.key(+v > 0 ? 'PageUp' : 'PageDown'); }, angles: () => { this.snapAngles = !this.snapAngles; this.renderDock(); },
      retype: () => { this.tray = 'utak'; this.roadMode = 'atepit'; this.roadTool(); }, flip: () => { const e = g.net.edges[+v]; if (e) g.flip(e); this.renderPanel(); }, razeroad: () => { if (g.razeRoad(+v)) this.closePanel(); else this.toast('Az országos hálózat nem bontható', 'baj'); }, designer: () => { this.setTool(null); this.tray = null; this.renderDock(); this.openPanel('tervezo'); }, 'edit-road': () => { const r = ROAD[v]; this.design = { name: r.custom ? r.name : `${r.name}, egyedi`, strips: r.strips.map(s => ({ k: s.k, w: s.w, dir: s.dir })), surface: r.surface, speed: Math.min(90, r.speed), wires: r.wires }; this.strip = 0; this.setTool(null); this.tray = null; this.renderDock(); this.openPanel('tervezo'); },
      strip: () => { this.strip = +v; this.renderPanel(); }, stripadd: () => { const k = v as StripKind, S = this.design.strips; S.splice(this.strip + 1, 0, { k, w: STRIPS[k].w[1], dir: STRIPS[k].dir ? 1 : 0 }); this.strip = Math.min(S.length - 1, this.strip + 1); this.renderPanel(); }, stripdel: () => { this.design.strips.splice(this.strip, 1); this.strip = Math.max(0, this.strip - 1); this.renderPanel(); }, stripdup: () => { const S = this.design.strips; S.splice(this.strip + 1, 0, { ...S[this.strip] }); this.strip++; this.renderPanel(); }, stripdir: () => { const s = this.design.strips[this.strip]; s.dir = s.dir === 1 ? -1 : 1; this.renderPanel(); }, stripmove: () => { const S = this.design.strips, i = this.strip, j = i + +v; [S[i], S[j]] = [S[j], S[i]]; this.strip = j; this.renderPanel(); }, symm: () => { const S = this.design.strips; S.push(...S.slice().reverse().map(s => ({ ...s, dir: -s.dir as -1 | 0 | 1 }))); this.renderPanel(); }, rwires: () => { this.design.wires = !this.design.wires; this.renderPanel(); },
      saveroad: () => { const r = this.designed(); if (typeof r === 'string') return; let n = 1; while (ROAD[`sajat${n}`]) n++; const D = this.design; this.road = addCustomRoad(`sajat${n}`, D.name || 'Saját út', r.spec, { speed: D.speed, surface: D.surface, wires: D.wires }); this.roadCat = 'sajat'; this.tray = 'utak'; this.roadMode = 'egyenes'; this.closePanel(); this.roadTool(); this.toast(`Elkészült: ${this.road.name}. Rajzold meg a térképen!`, 'jo'); },
      // zones, buildings, views
      zone: () => { this.zone = (v || null) as Zone | null; this.zoneTool(); }, zonemode: () => { this.zoneMode = v as 'ecset'; this.zoneTool(); }, brush: () => { if (this.tool instanceof DistrictTool) this.tool.r = +v; else { this.brush = +v; if (this.tool instanceof ZoneTool) this.tool.r = +v; } this.renderDock(); }, cat: () => { this.cat = v as Cat; this.renderDock(); }, build: () => { this.setTool(new BuildTool(this, DEF[v])); if (innerWidth > 1020) this.openPanel('terv'); this.renderDock(); }, plan: () => { if (this.tool instanceof BuildTool) this.openPanel('terv'); }, view: () => { this.setView(this.view === v ? null : v); this.renderDock(); },
      // a building
      look: () => { const [k, q] = v.split('='); this.look({ [k]: q }); }, mod: () => { if (this.tool instanceof BuildTool && this.panel === 'terv') { const m = this.tool.custom.mods ?? []; this.look({ mods: m.includes(v) ? m.filter(q => q !== v) : [...m, v] }); } else { const q = this.bld(); if (q) this.fail(g.addMod(q, v)); this.renderPanel(); } }, lookreset: () => { if (this.tool instanceof BuildTool && this.panel === 'terv') { this.tool.custom = {}; this.tool.redraw(); } else { const q = this.bld(); if (q) { q.custom = { ...(q.custom.mods ? { mods: q.custom.mods } : {}), ...(q.custom.floors !== undefined ? { floors: q.custom.floors } : {}) }; g.emit({ t: 'bld~', id: q.id }); } } this.renderPanel(); }, lookall: () => { const q = this.bld(); if (!q) return; const L = g.looks(q), c = Object.fromEntries((['wall', 'roof', 'trim', 'frame', 'accent', 'balcony'] as const).filter(k => L[k] !== undefined).map(k => [k, L[k]])); let n = 0; for (const o of g.all()) if (o.def === q.def && o !== q) { o.custom = { ...o.custom, ...c }; g.emit({ t: 'bld~', id: o.id }); n++; } this.toast(`${n + 1} épület kapott egyforma külsőt`, 'jo'); },
      upgrade: () => { const q = this.bld(); if (q) this.fail(g.upgrade(q)); this.renderPanel(); }, power: () => { const q = this.bld(); if (q) q.off = !q.off; this.renderPanel(); }, levellock: () => { const q = this.bld(); if (q) q.lock = !q.lock; this.renderPanel(); }, razeone: () => { if (this.sel) g.raze(this.sel); this.closePanel(); },
      // money, rules, districts
      borrow: () => { if (!g.borrow(+v)) this.toast('Ez a hitel most nem elérhető', 'baj'); this.renderPanel(); }, repay: () => { if (!g.repay(+v)) this.toast('Nincs elég pénz a visszafizetéshez', 'baj'); this.renderPanel(); }, policy: () => { const [id, d] = v.split(':'); this.fail(g.toggle(id, g.districts.find(q => q.id === +d))); this.renderPanel(); }, newdistrict: () => { const d = g.addDistrict(); this.districtId = d.id; this.tray = null; this.setTool(new DistrictTool(this, d.id)); this.renderPanel(); }, district: () => { this.districtId = this.districtId === +v ? 0 : +v; this.renderPanel(); }, paintdistrict: () => { this.tray = null; this.setTool(new DistrictTool(this, +v)); this.renderDock(); }, deldistrict: () => { const id = +v; for (let i = 0; i < g.dist.length; i++) if (g.dist[i] === id) g.dist[i] = 0; g.districts = g.districts.filter(d => d.id !== id); for (const q of g.all()) if (!q.own) g.emit({ t: 'bld~', id: q.id }); this.showDistricts(); this.renderPanel(); },
      // lines
      newline: () => { this.tray = null; this.setTool(new LineTool(this, v as Mode)); this.renderDock(); }, line: () => { this.lineId = this.lineId === +v ? -1 : +v; w.showRoutes(true, this.lineId); this.renderPanel(); }, linedone: () => (this.tool as LineTool).finish(), linestep: () => { this.tool?.cancel(); }, fleet: () => { const [id, d] = v.split(':').map(Number), l = g.tr.lines[id]; if (l) this.fail(g.setFleet(l, l.n + d)); this.renderPanel(); }, lineon: () => { const l = g.tr.lines[+v]; if (l) { l.on = !l.on; g.emit({ t: 'line' }); } this.renderPanel(); }, linedel: () => { const l = g.tr.lines[+v]; if (l) g.dropLine(l); this.lineId = -1; this.renderPanel(); },
      // story, menu, saves
      next: () => this.advance(), choose: () => this.choose(this.scene!.s.choice!.options[+v]), bailout: () => { g.over = false; g.inc('jutalom', 5000); this.dialog.hidden = true; }, menu: () => { if (this.playing) void this.autosave(); this.menu(); }, sub: () => this.menu(v), map: () => { const n = this.menuEl.querySelector<HTMLInputElement>('#i-cityname')!.value; this.map = v as MapId; this.menu('new'); this.menuEl.querySelector<HTMLInputElement>('#i-cityname')!.value = n; }, sandbox: () => { this.sandbox = !this.sandbox; b.setAttribute('aria-checked', String(this.sandbox)); },
      campaign: () => { const n = new Game('folyo', 11), s = n.start(); this.start(n, true); w.yawT = .5; w.tiltT = .62; w.look(s.x + 60, s.z, 420); }, newgame: () => { const n = new Game(this.map, Date.now() % 9973), s = n.start(); n.city = this.menuEl.querySelector<HTMLInputElement>('#i-cityname')!.value.trim() || 'Újrév'; if (this.sandbox) { n.free = true; } this.start(n, false); w.look(s.x + 60, s.z, 420); this.toast('Kezdd egy úttal az autópálya végénél, aztán jöhet az övezet, az áram és a víz.', 'info'); }, sample: () => { const n = this.demo!(); this.start(n, false); this.centre(); },
      save: () => { void saves.put(this.slot(`m${Date.now()}`)).then(ok => { this.toast(ok ? 'Elmentve' : 'A böngésző nem enged menteni, ez a mentés csak az oldal bezárásáig él', ok ? 'jo' : 'baj'); this.renderPanel(); }); }, load: () => { void this.load(v); }, delsave: () => { void saves.drop(v).then(() => this.renderPanel()); }, export: () => { void this.exportFile(); }, copysave: () => { void pack(g.save()).then(t => navigator.clipboard.writeText(t)).then(() => this.toast('A mentés a vágólapon van', 'jo')).catch(() => this.toast('A böngésző nem engedte a másolást', 'baj')); }, pasteload: () => { const t = this.side.querySelector<HTMLTextAreaElement>('#i-paste')!.value; if (t.trim()) void unpack(t).then(j => this.loadJson(j)).catch(() => this.toast('Ez nem érvényes mentés', 'baj')); },
      autotime: () => { w.autoTime = !w.autoTime; this.renderPanel(); }, icons: () => { w.city.showIcons = !w.city.showIcons; this.renderPanel(); },
    };
    A[a]?.();
  }
  private async exportFile() { const data = await pack(this.g.save()), filename = `${this.g.city}-${this.g.day}.json`; try { if (this.dl) await this.dl.save({ filename, data }); else { const u = URL.createObjectURL(new Blob([data])), a = document.createElement('a'); a.href = u; a.download = filename; a.click(); URL.revokeObjectURL(u); } } catch { this.toast('A letöltés nem történt meg', 'baj'); } }
  private input(i: string, v: string, n: HTMLInputElement, final: boolean) {
    const g = this.g, w = this.w, [k, a, b2] = i.split(':'), out = n.parentElement?.querySelector('output'), say = (t: string) => { if (out) out.textContent = t; }, line = g?.tr.lines[+a], dist = g?.districts.find(d => d.id === +a);
    if (k === 'tax') { g.tax[a as TaxKey] = +v; say(`${v}%`); } else if (k === 'bud') { g.bud[a as BudKey] = +v; say(`${v}%`); } else if (k === 'hour') { w.autoTime = false; w.hour = +v; say(`${Math.floor(+v)} óra`); this.side.querySelector('[data-a="autotime"]')?.setAttribute('aria-checked', 'false'); }
    else if (k === 'price' && line) { line.price = +v; say(`${v} Ft`); } else if (k === 'stripw') { this.design.strips[this.strip].w = +v; say(`${v.replace('.', ',')} m`); if (final) this.renderPanel(); } else if (k === 'rspeed') { this.design.speed = +v; say(`${v} km/h`); if (final) this.renderPanel(); } else if (k === 'rname') this.design.name = v; else if (k === 'rsurface') { this.design.surface = v as Surface; this.renderPanel(); }
    else if (k === 'look') { if (a === 'floors') say(v); else if (a === 'sx') say(pct(+v)); if (final) this.look({ [a]: a === 'floors' || a === 'sx' ? +v : v }); } else if (k === 'colour') { if (final) this.look({ [a]: `${b2}${v}` }); } else if (k === 'bname') { const b = this.bld(); if (b) { b.name = v.trim() || undefined; const s = g.tr.stops.find(q => q?.b === b.id); if (s && b.name) s.name = b.name; } }
    else if (k === 'lname' && line) line.name = v || line.name; else if (k === 'lcolor' && line) { line.color = v; if (final) { g.emit({ t: 'line' }); this.renderPanel(); } } else if (k === 'veh' && line && final) { this.fail(g.setVehicle(line, v)); this.renderPanel(); } else if (k === 'dname' && dist) { dist.name = v || dist.name; } else if (k === 'dstyle' && dist && final) { g.setStyle(dist, v as Style['id']); this.renderPanel(); }
    else if (k === 'quality' && final) { w.pin = true; w.setQuality(v as Quality); } else if (k === 'weather') { this.weather = v; w.auto = v === 'auto'; w.rainy = v === 'eso' || v === 'ho' ? 1 : 0; w.snowy = v === 'ho' ? 1 : 0; } else if (k === 'file' && final && n.files?.[0]) void n.files[0].text().then(unpack).then(j => this.loadJson(j)).catch(() => this.toast('Ez nem érvényes mentés', 'baj'));
  }

  // ---- pointer and keyboard ------------------------------------------------------------------------------------------------------------------
  private pointers() {
    const c = this.canvas, P = new Map<number, { x: number; y: number; b: number }>(); let moved = 0, start = [0, 0], tooling = false, pinch: { d: number; a: number; x: number; y: number } | null = null;
    const at = (x: number, y: number): Pt | null => { const lv = this.tool instanceof RoadTool ? this.tool.level * 8 : 0, q = this.w.ground(x, y, lv); return q ? { ...q, mx: x, my: y } : null; };
    const pan = (x0: number, y0: number, x1: number, y1: number) => { const a = this.w.ground(x0, y0), b = this.w.ground(x1, y1); if (a && b) { const dx = a.x - b.x, dz = a.z - b.z, m = this.w.dist * .25, l = Math.hypot(dx, dz), k = l > m ? m / l : 1; this.w.pT.x += dx * k; this.w.pT.z += dz * k; this.w.p.copy(this.w.pT); this.w.follow = 0; } };
    const turn = (dx: number, dy: number) => { this.w.yawT -= dx * .006; this.w.tiltT += dy * .005; };
    c.addEventListener('contextmenu', e => e.preventDefault());
    c.addEventListener('pointerdown', e => {
      if (!this.playing) return; c.setPointerCapture(e.pointerId); (document.activeElement as HTMLElement | null)?.blur?.(); P.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button }); this.mouse = [e.clientX, e.clientY]; if (P.size === 1) { moved = 0; start = [e.clientX, e.clientY]; }
      if (P.size === 2) { if (tooling) { this.tool?.up?.({ x: 0, z: 0, mx: 0, my: 0 }); tooling = false; } pinch = null; return; }
      if (e.button === 0 && this.tool?.paint) { const p = at(e.clientX, e.clientY); if (p) { tooling = true; this.tool.down(p); } } else if (e.button === 0 && this.tool && e.pointerType !== 'mouse') { const p = at(e.clientX, e.clientY); if (p) this.tool.move(p); }
    });
    c.addEventListener('pointermove', e => {
      if (!this.playing) return; this.mouse = [e.clientX, e.clientY]; if (!this.tipEl.hidden) this.placeTip(); const q = P.get(e.pointerId);
      if (!q) { const p = this.tool && at(e.clientX, e.clientY); if (p) this.tool!.move(p); return; } const x0 = q.x, y0 = q.y; q.x = e.clientX; q.y = e.clientY; moved = Math.max(moved, Math.hypot(e.clientX - start[0], e.clientY - start[1]));
      if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a.x - b.x, a.y - b.y), an = Math.atan2(b.y - a.y, b.x - a.x), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2; if (pinch) { this.w.distT *= pinch.d / Math.max(20, d); let t = an - pinch.a; if (t > Math.PI) t -= 2 * Math.PI; if (t < -Math.PI) t += 2 * Math.PI; this.w.yawT += t; pan(pinch.x, pinch.y, x, y); } pinch = { d, a: an, x, y }; return; }
      if (q.b === 2) { if (moved > 4) turn(e.clientX - x0, e.clientY - y0); return; } if (q.b === 1) { pan(x0, y0, e.clientX, e.clientY); return; }
      if (this.tool) { const p = at(e.clientX, e.clientY); if (tooling && p) this.tool.drag?.(p); else if (p) this.tool.move(p); } else if (moved > 5) pan(x0, y0, e.clientX, e.clientY);
    });
    const end = (e: PointerEvent) => {
      const q = P.get(e.pointerId); if (!q) return; const two = P.size > 1; P.delete(e.pointerId); pinch = null; if (two) { moved = 99; return; } const p = at(e.clientX, e.clientY);
      if (tooling) { tooling = false; if (p) this.tool?.up?.(p); return; } if (e.type === 'pointercancel') return; if (q.b === 2) { if (moved <= 4) this.escape(); return; }
      if (q.b === 0 && p) { if (this.tool) { if (e.pointerType !== 'mouse' || moved < 12 || this.tool instanceof RoadTool) this.tool.down(p); } else if (moved <= 5) this.pick(p); }
    };
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
    c.addEventListener('wheel', e => { e.preventDefault(); if (!this.playing) return; const f = Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * .0014), a = this.w.ground(e.clientX, e.clientY), d = this.w.distT; this.w.distT = clamp(d * f, 16, 3200); if (a && !this.w.follow) { const k = 1 - this.w.distT / d; this.w.pT.x += (a.x - this.w.pT.x) * k; this.w.pT.z += (a.z - this.w.pT.z) * k; } }, { passive: false });
  }
  /** A click without a tool: vehicle, building, stop or road. */
  private pick(p: Pt) {
    const { w, g } = this, stop = [...g.tr.allStops()].find(s => s.b === undefined && Math.hypot(s.x - p.x, s.z - p.z) < 5), v = w.pickVehicle(p.mx, p.my); if (v) { w.follow = v; w.distT = Math.min(w.distT, 70); this.toast('Kamera a járművön. Mozdítsd a térképet a leszálláshoz.', 'info'); return; }
    if (stop) { const l = [...g.tr.allLines()].find(q => q.stops.includes(stop.id)); this.lineId = l?.id ?? -1; this.openPanel('jaratok'); return; }
    const e = g.net.pickEdge(p.x, p.z, 0), id = w.city.pick(w.ray(p.mx, p.my)); if (id && !(e && e.d < g.net.type(e.e).width / 2 && Math.hypot(g.blds[id]!.x - p.x, g.blds[id]!.z - p.z) > 40)) { this.sel = id; w.city.selected = id; this.openPanel('epulet'); return; }
    if (e) { this.edge = e.e.id; w.city.selected = 0; this.openPanel('ut'); return; } if (this.panel && ['epulet', 'ut'].includes(this.panel)) this.closePanel();
  }
  private escape() { if (this.tool) { if (!this.tool.cancel()) { this.setTool(null); this.tray = null; this.renderDock(); } } else if (this.panel) this.closePanel(); else if (this.tray) { this.setView(null); this.tray = null; this.renderDock(); } }
  private keyboard() {
    const typing = () => { const n = document.activeElement as HTMLInputElement | null; return !!n && (n.tagName === 'TEXTAREA' || n.tagName === 'SELECT' || (n.tagName === 'INPUT' && n.type !== 'range')); };
    addEventListener('keydown', e => {
      if (!this.playing || typing()) return; const k = e.key.toLowerCase(); if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); this.back(); return; } if (e.ctrlKey || e.metaKey || e.altKey) return; if (!this.dialog.hidden) return;
      const range = (document.activeElement as HTMLInputElement | null)?.type === 'range'; if (this.tool?.key?.(e.key)) { e.preventDefault(); return; } if (k === 'escape') this.escape(); else if (k === ' ') { if ((document.activeElement as HTMLElement | null)?.closest('button')) return; e.preventDefault(); if (this.speed) { this.resume = this.speed; this.speed = 0; } else this.speed = this.resume; this.renderTop(); } else if ('123'.includes(k)) { this.speed = +k; this.renderTop(); } else if (!range || !k.startsWith('arrow')) this.keys.add(k);
    });
    addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase())); addEventListener('blur', () => this.keys.clear());
  }
}
