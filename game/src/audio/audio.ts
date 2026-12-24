// Everything the player hears: radio stations with hosts, news and adverts, voiced campaign lines, narration, interface sounds and the city around them.
// Sound starts with the first click, because browsers allow it only then. Without the audio folder the game simply stays silent.
import type { Game } from '../sim/game';
import SFX from './sfx.json';
import VOICE from './voice.json';
import { ADVERTS, HOSTS, JINGLES, NEWS, STATIONS, WEATHER, type Item, type Said, type Scene, type Station, type Voice } from './script';

export type Bus = 'zene' | 'beszed' | 'hatas' | 'hatter';
export type Sfx = keyof typeof SFX;
export const BUS: Record<Bus, string> = { zene: 'Zene', beszed: 'Beszéd', hatas: 'Hanghatások', hatter: 'Környezet' };
interface Prefs { mute: boolean; radio: boolean; station: Station; ads: boolean; subs: boolean; helper: boolean; vol: Record<Bus, number> }
export const TRACKS: Record<Station, [string, string][]> = {
  rev: [['rev1', 'Első utca'], ['rev2', 'Vízpart'], ['rev3', 'Hazafelé'], ['rev4', 'Kockás terítő']], kikoto: [['kikoto1', 'Éjféli rakpart'], ['kikoto2', 'Kék zsilip'], ['kikoto3', 'Lassú dagály'], ['kikoto4', 'Utolsó komp']],
  neon: [['neon1', 'Zöld hullám'], ['neon2', 'Hármas körút'], ['neon3', 'Átszállás']], csend: [['csend1', 'Köd'], ['csend2', 'Nádas'], ['csend3', 'Hó alatt']],
};
export const SPEAKER: Record<Voice, string> = { ilona: 'Ilona', gergo: 'Gergő', viktor: 'Viktor', nora: 'Nóra', feri: 'Feri bácsi', mesel: 'Narrátor', zsofi: 'Zsófi', bela: 'Béla', volt: 'DJ Volt', hir: 'Hírek', reklam: 'Reklám', reklam2: 'Reklám' };
const LOUD: Record<Bus, number> = { zene: .62, beszed: 1, hatas: .8, hatter: .7 }, LOOPS = ['nappal', 'ejjel', 'varos', 'eso', 'folyo'] as const, RATE = 6000;   // speech packs: bytes per second
type Loop = (typeof LOOPS)[number];
interface Job { say: Said; kind: 'jelenet' | 'esemeny' | 'radio'; at: number; done?: () => void }

export class Sound {
  prefs: Prefs = { mute: false, radio: true, station: 'rev', ads: true, subs: false, helper: true, vol: { zene: .7, beszed: 1, hatas: .8, hatter: .6 } };
  title = ''; speaking: Said | null = null; ready = false; onChange = () => { }; city: () => [Game, Scene] | null = () => null;
  private ctx: AudioContext | null = null; private bus!: Record<Bus, GainNode>; private packs = new Map<string, Promise<ArrayBuffer | null>>(); private hits: AudioBuffer | null = null; private loops = new Map<Loop, { g: GainNode; to: number }>();
  private song: HTMLAudioElement | null = null; private old: HTMLAudioElement[] = []; private name = ''; private bed = 0; private theme: string | null = null; private voice: { stop(): void } | null = null; private jobs: Job[] = []; private job: Job | null = null; private used = new Map<string, number>(); private count = 0; private breaks = 0; private last: Record<string, number> = {}; private hidden = false;

  constructor(private base = 'audio/') {
    try { const p = JSON.parse(localStorage.getItem('bc-hang') ?? '{}'); this.prefs = { ...this.prefs, ...p, vol: { ...this.prefs.vol, ...p.vol } }; } catch { /* private window */ } if (!STATIONS.some(s => s.id === this.prefs.station)) this.prefs.station = 'rev';
    const go = () => { removeEventListener('pointerdown', go, true); removeEventListener('keydown', go, true); this.unlock(); }; addEventListener('pointerdown', go, true); addEventListener('keydown', go, true);
    document.addEventListener('visibilitychange', () => { this.hidden = document.hidden; if (this.hidden) { this.song?.pause(); void this.ctx?.suspend(); } else { void this.ctx?.resume(); this.play(); } });
  }
  private store() { try { localStorage.setItem('bc-hang', JSON.stringify(this.prefs)); } catch { /* private window */ } this.onChange(); }
  private url(n: string) { return `${this.base}${n}.mp3`; }
  private pack(n: string) { let p = this.packs.get(n); if (!p) { p = fetch(this.url(n)).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null); this.packs.set(n, p); } return p; }

  private unlock() {
    if (this.ctx) return; const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (!C) return; const c = this.ctx = new C(); void c.resume(); const lim = c.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 6; lim.connect(c.destination);
    this.bus = Object.fromEntries((Object.keys(BUS) as Bus[]).map(k => { const g = c.createGain(); g.connect(lim); return [k, g]; })) as Record<Bus, GainNode>; this.levels(); this.ready = true;
    void this.pack('hatas').then(b => b ? c.decodeAudioData(b.slice(0)) : null).then(b => { this.hits = b; }).catch(() => { });
    for (const n of LOOPS) { const g = c.createGain(); g.gain.value = 0; g.connect(this.bus.hatter); const q = { g, to: 0 }; this.loops.set(n, q); void this.pack(`kornyezet-${n}`).then(b => b ? c.decodeAudioData(b.slice(0)) : null).then(b => { if (!b) return; const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = .05; s.loopEnd = b.duration - .05; s.connect(g); s.start(); }).catch(() => { }); }
    this.play(); this.next();
  }
  private levels() { if (!this.ctx) return; for (const k of Object.keys(BUS) as Bus[]) this.bus[k].gain.setTargetAtTime(this.prefs.mute ? 0 : this.prefs.vol[k] ** 1.5 * LOUD[k], this.ctx.currentTime, .05); }

  // ---- settings
  volume(k: Bus, v: number) { this.prefs.vol[k] = v; this.levels(); this.store(); }
  mute(v = !this.prefs.mute) { this.prefs.mute = v; this.levels(); this.store(); }
  flip(k: 'ads' | 'subs' | 'helper') { this.prefs[k] = !this.prefs[k]; this.store(); }
  tune(s: Station) { this.prefs.station = s; this.prefs.radio = true; this.quiet('radio'); this.hit('zaj'); this.theme = null; this.advance(true); this.store(); }
  radio(on = !this.prefs.radio) { this.prefs.radio = on; if (!on) this.quiet('radio'); this.store(); if (on) this.advance(true); else if (!this.theme) this.start(null); }
  skip() { this.quiet('radio'); this.advance(false); }

  // ---- interface sounds
  hit(n: Sfx, v = 1) {
    const c = this.ctx, now = performance.now(); if (!c || !this.hits || this.prefs.mute || this.hidden || now - (this.last[n] ?? -1e9) < 60) return; this.last[n] = now; const [at, len] = SFX[n], T = this.hits.duration, all = Math.max(...Object.values(SFX).map(q => q[0] + q[1])), s = c.createBufferSource(), g = c.createGain(); g.gain.value = v; s.buffer = this.hits; s.connect(g).connect(this.bus.hatas); s.start(0, at / all * T, len / all * T);
  }

  // ---- music: one <audio> at a time, the previous one fades away
  /** Fixed music for the title page and the flood; null hands the word back to the radio. */
  scene(t: string | null) { if (this.theme === t) return; this.theme = t; if (t) { this.quiet('radio'); this.start(t); } else if (this.prefs.radio) this.advance(true); else this.start(null); }
  private start(n: string | null) {
    if (this.song) { this.song.onended = null; this.old.push(this.song); this.song = null; } this.name = n ?? ''; this.title = Object.values(TRACKS).flat().find(q => q[0] === n)?.[1] ?? ''; if (n) { const a = this.song = new Audio(this.url(`zene-${n}`)); a.preload = 'auto'; a.volume = 0; a.onended = () => { if (this.theme) { a.currentTime = 0; void a.play().catch(() => { }); } else this.advance(false); }; this.play(); } this.onChange();
  }
  private play() { if (this.ready && this.song && !this.hidden) void this.song.play().catch(() => { }); }
  /** Next song; between two songs the host has a word over its opening bars. */
  private advance(fresh: boolean) {
    if (this.theme || !this.prefs.radio) return; const L = TRACKS[this.prefs.station], pick = this.fresh(L.map(q => ({ id: q[0] })).filter(q => q.id !== this.name)); this.start(pick!.id); if (!STATIONS.find(s => s.id === this.prefs.station)!.host) return;
    const q = this.city(), J = JINGLES.find(j => j.on === this.prefs.station), P: Said[] = []; if (!q) return; const [g, s] = q, ok = (L2: Item[]) => L2.filter(i => (!i.on || i.on === this.prefs.station) && (!i.when || i.when(g, s))), add = (L2: Item[], gap = 14) => { const i = this.fresh(ok(L2).filter(o => this.count - (this.used.get(o.id) ?? -99) > gap)); if (i) P.push(i); };
    if (fresh) { if (J) P.push(J); } else { this.breaks++; add(HOSTS, 6); if (this.breaks % 2 === 0) { add(NEWS); if (this.breaks % 4 === 0) add(WEATHER); } else if (this.breaks % 3 === 0 && this.prefs.ads) add(ADVERTS); if (this.breaks % 2 && J) P.push(J); }
    for (const p of P) this.jobs.push({ say: p, kind: 'radio', at: performance.now() }); this.next();
  }
  /** The entry heard longest ago; ties fall at random, so nothing repeats until everything has had its turn. */
  private fresh<T extends { id: string }>(L: T[]): T | undefined { let b: T | undefined, v = Infinity; for (const i of L) { const q = (this.used.get(i.id) ?? -1) + Math.random() * .9; if (q < v) { v = q; b = i; } } if (b) this.used.set(b.id, ++this.count); return b; }

  // ---- speech: scenes interrupt, events wait their turn, the radio comes last
  has(id: string) { return id in VOICE; }
  say(s: Said, kind: Job['kind'], done?: () => void) {
    if (!this.has(s.id)) { done?.(); return; } if (kind === 'jelenet') { this.jobs = this.jobs.filter(j => j.kind === 'radio'); this.cut(); this.jobs.unshift({ say: s, kind, at: performance.now(), done }); }
    else { if (this.jobs.some(j => j.kind === kind) || this.job?.kind === 'jelenet') return; const i = this.jobs.findIndex(j => j.kind === 'radio'); this.jobs.splice(i < 0 ? this.jobs.length : i, 0, { say: s, kind, at: performance.now(), done }); } this.next();
  }
  /** Silences one kind of speech, or all of it. */
  quiet(kind?: Job['kind']) { this.jobs = this.jobs.filter(j => kind && j.kind !== kind); if (this.job && (!kind || this.job.kind === kind)) { this.cut(); this.next(); } }
  private cut() { const v = this.voice; this.voice = null; this.job = null; this.speaking = null; v?.stop(); this.onChange(); }
  private next() {
    if (!this.ready || this.job) return; const now = performance.now(); let j = this.jobs.shift(); while (j && j.kind === 'esemeny' && now - j.at > 15000) j = this.jobs.shift(); if (!j) return; const me = this.job = j; this.speaking = j.say; this.onChange();
    const [pk, at, len, sec] = (VOICE as unknown as Record<string, [string, number, number, number]>)[j.say.id], over = () => { if (this.job !== me) return; this.voice = null; this.job = null; this.speaking = null; this.onChange(); me.done?.(); setTimeout(() => this.next(), me.kind === 'radio' ? 450 : 200); };
    void this.pack(`hang-${pk}`).then(b => b && this.ctx ? this.ctx.decodeAudioData(b.slice(at, at + len)) : null).catch(() => null).then(b => {
      if (this.job !== me) return; if (b) { const s = this.ctx!.createBufferSource(); s.buffer = b; s.connect(this.bus.beszed); s.onended = over; s.start(); this.voice = { stop: () => { s.onended = null; try { s.stop(); } catch { /* not started */ } } }; return; }
      const a = new Audio(this.url(`hang-${pk}`)), t = setTimeout(() => { a.pause(); over(); }, sec * 1000 + 400); a.volume = this.prefs.mute ? 0 : this.prefs.vol.beszed; a.currentTime = at / RATE; this.voice = { stop: () => { clearTimeout(t); a.pause(); } }; a.play().catch(() => { clearTimeout(t); setTimeout(over, 300); });   // no fetch here: seek inside the pack instead
    });
  }

  // ---- every frame
  tick(dt: number, w: { day: number; rain: number; zoom: number; town: number; river: number } | null) {
    if (!this.ready) return; const p = this.prefs, full = p.mute ? 0 : p.vol.zene ** 1.5 * LOUD.zene, duck = this.job ? this.job.kind === 'radio' ? .24 : .30 : 1; this.bed += (duck - this.bed) * Math.min(1, dt * (duck < this.bed ? 5 : 1.6));
    const to = full * this.bed, a = this.song; if (a) { const v = a.volume; a.volume = Math.max(0, Math.min(1, v + Math.sign(to - v) * Math.min(Math.abs(to - v), dt * .8))); }
    this.old = this.old.filter(o => { const v = o.volume - dt * .45; if (v <= 0 || p.mute) { o.pause(); o.removeAttribute('src'); o.load(); return false; } o.volume = v; return true; });
    const near = w ? Math.max(0, 1 - Math.max(0, w.zoom - 60) / 900) : 0, q: Record<Loop, number> = w ? { nappal: (.25 + .75 * near) * w.day * (1 - w.rain * .7), ejjel: (.25 + .75 * near) * (1 - w.day) * (1 - w.rain * .6), varos: w.town * (.2 + .8 * near), eso: w.rain * (.45 + .55 * near), folyo: w.river * near } : { nappal: 0, ejjel: 0, varos: 0, eso: 0, folyo: 0 };
    for (const [n, l] of this.loops) if (Math.abs(q[n] - l.to) > .02) { l.to = q[n]; l.g.gain.setTargetAtTime(q[n] * .8, this.ctx!.currentTime, .8); }
  }
}
