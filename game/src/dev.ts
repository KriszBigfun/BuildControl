// Development page: grows the sample town, then renders it from given cameras. /dev.html?months=30&hour=14
import { Game } from './sim/game';
import { town } from './sim/demo';
import { World, type Quality } from './render/world';
const q = new URLSearchParams(location.search), c = document.createElement('canvas'); c.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh'; document.body.style.margin = '0'; document.body.append(c);
const w = new World(c); w.quality = (q.get('q') ?? 'magas') as Quality; w.pin = true; await w.init(); const g = new Game((q.get('map') ?? 'folyo') as 'folyo', 3); const t0 = performance.now(); const t = town(g, +(q.get('months') ?? 30)); const t1 = performance.now(); w.setGame(g); w.hour = +(q.get('hour') ?? 14); w.autoTime = false; w.auto = q.has('auto');
const cam = (x: number, z: number, d: number, yaw: number, tilt: number) => { w.pT.set(x, 0, z); w.p.copy(w.pT); w.dist = w.distT = d; w.yaw = w.yawT = yaw; w.tilt = w.tiltT = tilt; };
const settle = (n = 400) => { let k = 0; do { w.frame(.05); if (k % 3 === 0) g.step(); w.drain(() => {}); } while ((w.city.loading || k < 10) && k++ < n); return k; };
Object.assign(window, { W: w, G: g, T: t, cam, settle, done: true, sim: t1 - t0 });
