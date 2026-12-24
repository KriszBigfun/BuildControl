// A scripted mayor: lays out a town and reacts to its needs. Used for the "Mintaváros" start and for balance tests.
import { DEF, type Zone } from '../data/buildings';
import { ROAD } from '../data/roads';
import type { Game } from './game';

export class Mayor {
  log: string[] = []; private ring = 0; private was = 0; private ind = 0;
  constructor(public g: Game, public ox: number, public oz: number) {}
  road(x0: number, z0: number, x1: number, z1: number, t: string, c?: [number, number]): boolean { const n = this.g.net, a = n.snap(x0, z0, 0), b = n.snap(x1, z1, 0), p = n.plan(a, b, c?.[0] ?? (a.x + b.x) / 2, c?.[1] ?? (a.z + b.z) / 2, ROAD[t]); const ok = this.g.buildRoad(p); if (!ok) this.log.push(`road ${t} ${x0},${z0}-${x1},${z1}: ${p.why || 'pénz'}`); return ok; }
  put(id: string, x: number, z: number, r = 260): boolean { const g = this.g, d = DEF[id]; for (let q = 0; q <= r; q += 14) for (let a = 0; a < 6.28; a += q ? Math.max(.25, 14 / q) : 9) { const X = x + Math.cos(a) * q, Z = z + Math.sin(a) * q, m = g.aim(d, X, Z); if (m.ok && !m.doomed.length) { const b = g.place(d, X, Z); if (typeof b !== 'string') return true; this.log.push(`${id}: ${b}`); return false; } } this.log.push(`${id}: nincs hely`); return false; }
  /** Main avenue with side streets; blocks are about 88 x 104 m. */
  core() {
    const { ox: x, oz: z } = this; this.road(x, z, x + 300, z, 'gyujto_fa'); this.road(x + 300, z, x + 620, z, 'gyujto_fa');
    for (const k of [80, 200, 320, 440, 560]) this.road(x + k, z - 120, x + k, z + 120, k === 320 ? 'gyujto_ker' : 'lako_fas');
    for (const s of [-120, 120]) this.road(x + 80, z + s, x + 560, z + s, 'lakoutca');
    this.zone(x + 320, z, 60, 'CL'); this.zone(x + 320, z, 330, 'RL'); this.road(x + 80, z - 120, x + 80, z - 330, 'ipari'); this.road(x + 80, z - 330, x + 320, z - 330, 'ipari'); this.road(x + 80, z - 230, x + 320, z - 230, 'ipari');
    this.zone(x + 200, z - 280, 135, 'I');
  }
  zone(x: number, z: number, r: number, k: Zone, empty = true) { this.g.paint(x, z, r, k, empty); }
  grow() {
    const { ox: x, oz: z } = this, n = this.ring++; const south = z + 120;
    if (n < 5) { const a = south + n * 120; for (const k of [80, 200, 320, 440, 560]) this.road(x + k, a, x + k, a + 120, k === 320 ? 'gyujto_ker' : 'lako_fas'); this.road(x + 80, a + 120, x + 560, a + 120, n % 2 ? 'gyujto' : 'lakoutca'); this.zone(x + 320, a + 60, 48, n === 2 ? 'CH' : 'CL'); if (n) this.zone(x + 170, a + 70, 95, 'O'); this.zone(x + 320, a + 70, 290, n > 2 ? 'RH' : n % 3 === 1 ? 'RM' : 'RL'); }
    else if (n < 10) { const a = x + 80 - (n - 5) * 120; for (const k of [120, 240, 360, 480]) this.road(a, z + k, a - 120, z + k, 'lako_park'); this.road(a - 120, z + 120, a - 120, z + 480, 'gyujto_fa'); this.zone(a - 60, z + 240, 40, 'CL'); this.zone(a - 60, z + 420, 70, 'O'); this.zone(a - 70, z + 300, 230, n % 2 ? 'RM' : 'RL'); }
  }
  first() { this.core(); this.put('szeneromu', this.ox + 200, this.oz - 420, 200); this.put('viztorony', this.ox + 60, this.oz + 100); this.put('szennyviz', this.ox + 340, this.oz - 380, 200); this.put('szemettelep', this.ox + 100, this.oz - 380, 240); }
  /** Called monthly. */
  tick() {
    const g = this.g, u = g.util, { ox: x, oz: z } = this, c = [x + 320, z + 120 + Math.min(4, this.ring) * 50] as const, avg = (i: number) => { let s = 0, n = 0; for (const b of g.all()) if (b.pop) { s += b.cov[i] * b.pop; n += b.pop; } return n ? s / n : 1; }, rich = (v: number) => g.money > v * 1.4 + 150;
    const buy = (id: string, X = c[0], Z = c[1], r = 420) => { if (g.open(DEF[id].unlock) && rich(DEF[id].cost)) { this.put(id, X, Z, r); return true; } return false; };
    if (u.power[1] > u.power[0] * .85) buy(g.pop > 3000 ? 'gazeromu' : 'szelturbina', x + 200, z - 300, 500);
    if (u.water[1] > u.water[0] * .85) buy(g.pop > 1200 && g.aim(DEF.vizmu, x + 700, z).ok ? 'vizmu' : 'viztorony');
    if (u.sewage[1] > u.sewage[0] * .85) buy('szennyviz', x + 200, z - 380, 500); if (u.garbage[1] > u.garbage[0] * .85) buy(g.pop > 1200 ? 'ujrahasznosito' : 'szemettelep', x + 200, z - 400, 600);
    if (g.pop > 60) { if (avg(3) < .55) buy(g.pop > 400 ? 'altalanos' : 'ovoda'); else if (avg(2) < .55) buy(g.pop > 1800 ? 'korhaz' : 'rendelo'); else if (avg(0) < .5) buy(g.pop > 2500 ? 'tuzoltosag' : 'tuzorseg'); else if (avg(1) < .5) buy(g.pop > 2800 ? 'kapitanysag' : 'rendorors'); else if (avg(6) < .5) buy(g.pop > 900 ? 'varosipark' : 'kispark'); else if (g.pop > 900 && avg(4) < .5) buy('gimnazium'); else if (g.pop > 700 && avg(9) < .5) buy('telekom'); else if (g.pop > 5200 && avg(5) < .4) buy('egyetem'); }
    const slow = g.pop - this.was < Math.max(4, g.pop * .02); this.was = g.pop; if (slow && g.unemp < .2 && rich(260)) this.grow();
    if (g.unemp > .09 && rich(200) && this.ind < 4) { const a = z - 330 - this.ind++ * 100; this.road(x + 80, a, x + 80, a - 100, 'ipari'); this.road(x + 320, a, x + 320, a - 100, 'ipari'); this.road(x + 80, a - 100, x + 320, a - 100, 'ipari'); this.zone(x + 200, a - 60, 125, this.ind % 2 ? 'I' : 'A'); }
  }
  buses() {
    const g = this.g, { ox: x, oz: z } = this, at = (X: number, Z: number) => { const p = g.net.pickEdge(X, Z, 14); if (!p || !g.tr.fits('busz', p.e)) return -1; const w = g.net.at(p.e, p.s); return g.tr.addStop('busz', p.e.id, p.s, w.x, w.z, g.street(p.e.id)).id; };
    const L = [[x + 200, z], [x + 320, z + 60], [x + 320, z + 180], [x + 320, z + 300], [x + 320, z + 420]].map(q => at(q[0], q[1])).filter(i => i >= 0), M = [[x + 200, z - 330], [x + 80, z - 180], [x + 140, z], [x + 440, z], [x + 440, z + 180], [x + 500, z + 240]].map(q => at(q[0], q[1])).filter(i => i >= 0);
    if (L.length > 1) g.tr.addLine('busz', L); if (M.length > 1) g.tr.addLine('busz', M);
  }
}
/** Simulates a town for some months. */
export function town(g: Game, months: number, onMonth?: (m: number, y: Mayor) => void): Mayor { const s = g.start(), y = new Mayor(g, s.x, s.z); y.first(); for (let m = 1; m <= months; m++) { for (let i = 0; i < 30; i++) g.step(); y.tick(); if (m === 10) y.buses(); onMonth?.(m, y); } return y; }
