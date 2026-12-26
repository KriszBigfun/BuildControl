// Boots the renderer, grows the town shown behind the menu, then runs the game loop.
import './ui/style.css';
import { Beat, rate } from './render/pace';
import { World, type Quality } from './render/world';
import { SAMPLE, town } from './sim/demo';
import { Game } from './sim/game';
import { problemAtlas } from './ui/art';
import { store, UI } from './ui/ui';

const $ = (id: string) => document.getElementById(id)!;
const canvas = $('city') as HTMLCanvasElement;
const wait = () => new Promise(r => setTimeout(r, 20));
const step = async (text: string, v: number) => { $('boot-text').textContent = text; ($('boot-bar') as HTMLProgressElement).value = v; await wait(); };
interface Hot { ready?: (fn: (d: { save?: string }) => void) => void; snapshot?: (fn: () => unknown) => void; data?: { save?: string } }

async function boot() {
  let world: World;
  try { world = new World(canvas); } catch (e) { console.error(e); $('boot-bar').remove(); $('boot-text').textContent = 'A játékhoz WebGL 2 kell. Kapcsold be a hardveres gyorsítást a böngésző beállításaiban, vagy próbáld másik böngészővel.'; return; }
  const phone = matchMedia('(pointer: coarse)').matches, q = store.get('bc-q') as Quality | null; world.suit(phone, (q ?? store.get('bc-q-auto') ?? undefined) as Quality | undefined); if (q) { world.quality = q; world.pin = true; }
  await step('Anyagok és textúrák', 20); await world.init(); (world.city.icons.material as import('three').ShaderMaterial).uniforms.tI.value = await problemAtlas();
  await step('Mintaváros építése', 45); const sample = new Game('folyo', SAMPLE.seed); sample.city = 'Mintaváros'; town(sample, SAMPLE.months); sample.msgs.length = 0; const json = sample.save();
  await step('Házak felállítása', 75); const ui = new UI(world, $('ui'), canvas); ui.demo = () => Game.load(json);
  const show = (g: Game) => { world.setGame(g); world.hour = 16.6; world.autoTime = false; world.look(-440, 100, 560); world.p.copy(world.pT); world.dist = 560; world.tilt = world.tiltT = .42; world.yaw = world.yawT = .4; };
  show(sample); const showMenu = ui.menu.bind(ui); ui.menu = (sub = '') => { const back = ui.playing; showMenu(sub); if (back) show(Game.load(json)); };
  const begin = ui.start.bind(ui); ui.start = (g, story, hold) => { begin(g, story, hold); world.autoTime = true; };

  // draws only as often as it is worth it: the chosen limit while playing, less in the menu, in a pause or in the background
  let last = performance.now(), used = last; const beat = new Beat(), awake = () => { used = performance.now(); }; for (const e of ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchmove']) addEventListener(e, awake, { passive: true, capture: true });
  const loop = (now: number) => {
    requestAnimationFrame(loop); const from = performance.now(); const idle = (now - used) / 1000, r = rate(ui.cap, { playing: ui.playing, paused: ui.playing && !ui.speed, focus: document.hasFocus() || idle < 5, idle }); if (!beat.due(now, r)) return; world.aim(r, r !== ui.cap);
    const wall = (now - last) / 1000, dt = Math.min(.1, wall); last = now;   // the clock keeps real time even where few frames are drawn
    if (ui.playing) ui.tick(Math.min(1, wall)); else { world.speed = 1; world.yawT += dt * .025; world.drain(() => { }); }
    ui.snd.tick(dt, ui.playing ? ui.amb : null); world.frame(dt); { const ms = performance.now() - from; world.cpu += (Math.min(ms, 250) - world.cpu) * .05; }
  };
  addEventListener('resize', () => world.resize());
  Object.assign(window, { BC: { ui, world } });   // handy for tests and tinkering
  for (let i = 0; i < 6; i++) { world.frame(.016); await wait(); }
  $('boot').remove(); ui.menu(); if (world.soft) ui.warn(); requestAnimationFrame(loop);

  // a republished page reloads itself: carry the running city across
  const hot = (window as unknown as { claude?: { hot?: Hot } }).claude?.hot; hot?.snapshot?.(() => ui.playing ? { save: ui.g.save() } : {});
  const resume = (d: { save?: string }) => { if (d?.save) ui.loadJson(d.save); }; if (hot?.ready) hot.ready(resume); else if (hot?.data) resume(hot.data);
}
void boot();
