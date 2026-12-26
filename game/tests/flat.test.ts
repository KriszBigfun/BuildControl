// Everybody in the flat can walk to every piece of furniture, whatever has been bought: no way may be closed, or people would walk through the sofa.
import { describe, it, expect } from 'vitest';
import { HomeView } from '../src/render/home';
import { ACTS, THING_IDS, Sim, type Thing } from '../src/sim/sims';
import { newLife, Career } from '../src/sim/career';
import { Council } from '../src/sim/council';
import { look } from '../src/render/looks';
import { stepOf, tidy } from '../src/render/deeds';

type Own = Record<Thing, number>;
const h = Object.create(HomeView.prototype) as any; h.tall = 1;
const JOBS = ['alszik', 'falat', 'foz', 'eszik', 'zuhany', 'mosdo', 'tv', 'olvas', 'hirek', 'beszed', 'edz', 'locsol'];
/** The things that cannot be reached with these pieces of furniture. */
function shut(own: Own): string[] {
  h.grid = h.floor(own); const G = [60, 42], seen = new Uint8Array(h.grid.length), q = [h.cell(1.25, -3.75)]; seen[q[0]] = 1;
  while (q.length) { const c = q.pop()!, x = c % G[0], z = Math.floor(c / G[0]); for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = x + u, b = z + v, n = b * G[0] + a; if (a >= 0 && b >= 0 && a < G[0] && b < G[1] && !h.grid[n] && !seen[n]) { seen[n] = 1; q.push(n); } } }
  const out: string[] = [], see = (name: string, x: number, z: number) => { const c = h.cell(x, z), d = Math.hypot(-6 + (c % G[0] + .5) * .2 - x, -4.2 + (Math.floor(c / G[0]) + .5) * .2 - z); if (!seen[c]) out.push(name); else if (d > (name.startsWith('hirek') ? .55 : .36)) out.push(`${name} ${d.toFixed(2)} m`); };
  for (const j of JOBS) { h.steps(j, own).forEach((b: any, i: number) => see(`${j} ${i}`, b.spot.x, b.spot.z)); const s = h.spot(j, own); if (s) { if (s.via) see(j + ' via', s.via[0], s.via[1]); } } const k = Math.max(1, own.kanape); for (const i of k === 1 ? [0] : [0, 2]) { const s = h.seat(k, i, 0); see('vendég ' + i, s.x, s.z); } for (const i of k === 1 ? [1, 2] : [2]) see('áll ' + i, -3.95 + (i - 2) * .8, 1.15); return out;
}
describe('the flat', () => {
  it('leaves a way to everything, whatever has been bought', () => {
    const bad = new Map<string, string>(); let n = 0; for (const base of [0, 1, 2, 3]) for (const a of THING_IDS) for (const b of THING_IDS) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { if (a > b) continue; const own = Object.fromEntries(THING_IDS.map(t => [t, base])) as Own; own[a] = i; own[b] = j; n++; for (const s of shut(own)) if (!bad.has(s)) bad.set(s, `base ${base} ${a} ${i} ${b} ${j}`); }
    expect(n).toBeGreaterThan(5000); expect([...bad]).toEqual([]);
  }, 60000);
  it('has guests who come, sit down and leave without walking through each other or the host', () => {
    const g = newLife('folyo', 7, { name: 'Teszt Elek', sex: 'n', age: 28, look: look({ seed: 5, sex: 'n', age: 28 }), trait: 'megbizhato', prof: 'iroda' }, 'Próbaváros'), k = new Career(g, new Council(g)), s = new Sim(g, k), A = g.folk.s.L.filter(c => c.id !== k.me!.id && g.folk.age(c) > 20).map(c => c.id), bad: Record<string, number> = {}; let most = 0, left = 0, sat = 0;
    for (const lvl of [1, 2, 3]) for (let round = 0; round < 8; round++) { for (const t of THING_IDS) s.s.own[t] = lvl; h.grid = h.floor(s.s.own); h.dolls = new Map(); h.was = 0; s.s.guests = A.slice(round * 3, round * 3 + 3);
      for (let i = 0; i < 1400; i++) { const t = i * .05; if (i % 180 === 0) { s.s.at = s.home; s.s.job = { id: JOBS[(round * 5 + i / 180) % JOBS.length], kind: 'tesz', t0: g.clock + t + round * 100 + lvl * 1000, t1: g.clock + 5000 }; } if (i === 860) { sat += [...h.dolls.values()].filter((d: any) => !d.way.length).length; s.s.guests = []; }
        h.direct(s); for (const d of [...h.dolls.values()] as any[]) { h.walk(d, .05); if (d.gone && !d.way.length && Math.hypot(d.x - 1.25, d.z + 3.75) < .45) h.dolls.delete(d.id); }
        const D = [...h.dolls.values()] as any[]; most = Math.max(most, D.length); for (let a = 0; a < D.length; a++) for (let b = 0; b < a; b++) { const p = D[a], q = D[b]; if ((p.way.length || q.way.length) && Math.hypot(p.x - q.x, p.z - q.z) < .4 && Math.abs(p.y - q.y) < .3) { const n = `${lvl}/${round} ${p.key.slice(0, 6)} × ${q.key.slice(0, 6)}`; bad[n] = (bad[n] ?? 0) + 1; } } } left += h.dolls.size - 1; }
    expect(most).toBe(4); expect(left).toBe(0); expect(sat).toBeGreaterThan(80); expect(bad).toEqual({});
  }, 60000);
});
it('there is time for the last steps too: drying off, washing up', () => {
  const cut: string[] = []; for (const v of [1, 2]) for (const n of [1, 2, 3]) { const own = Object.fromEntries(THING_IDS.map(t => [t, n])) as Own; h.owned = own; for (const id of JOBS) { const B = h.steps(id, own), H = ACTS[id].hours, pace = v / 37.5; let i = 0, sec = -1, from = NaN, t = 0; for (; t * pace < H; t += .05) { sec += .05; if (sec < 0) continue; if (Number.isNaN(from)) from = t * pace; const q = stepOf(B, i, sec, (t * pace - from) / Math.max(.001, H - from - tidy(B, pace, H - from))); if (q.next) { i++; sec = -1; } } const b = B[i]; if (i < B.length - 1 || (b.sec && sec < b.sec * .8)) cut.push(`${id} ${n} x${v}: ${i + 1}/${B.length}`); } }
  expect(cut.filter(q => !/x2/.test(q))).toEqual([]); expect(cut.length).toBeLessThan(12);
});
