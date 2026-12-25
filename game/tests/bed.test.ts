// Nobody may show through the blanket they sleep under, or sink into the pillow. SLEEPER=1 writes the shape of a sleeper for Blender (blender/modern/home.py).
import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { kit, parseKit } from '../src/geo/kit';
import { LIE, SIDE, SINK } from '../src/render/home';
import { DO } from '../src/render/rig';
import { read, skin } from './skin';
const WHO = ['m', 'w'].flatMap(q => [.88, 1, 1.08].filter(k => q === 'm' ? k > .9 : k < 1.05).flatMap(k => [.92, 1.18].flatMap(girth => [.2, .8].flatMap(s => [0, 1.4, 2.9].map(t => ({ q, k, girth, s, t }))))));
/** Heights over the mattress every 25 mm, from the middle of the head to beyond the feet: whoever is highest. */
const NX = 45, NZ = 85, D = .025, X0 = -.55, at = (x: number, z: number) => Math.round((z) / D) * NX + Math.round((x - X0) / D);
const sleeper = () => { const H = new Float32Array(NX * NZ); for (const w of WHO) { const [b] = skin([`${w.q}_pizsi`], DO.alszik, w); for (let i = 0; i < b.bone.length; i++) { const x = b.pos[i * 3], z = b.pos[i * 3 + 2] + 1.63 * w.k; if (z < 0) continue; const j = at(x, z); H[j] = Math.max(H[j], b.pos[i * 3 + 1]); } } return H; };
if (process.env.SLEEPER) writeFileSync(new URL('../../blender/modern/sleeper.json', import.meta.url), JSON.stringify({ nx: NX, nz: NZ, d: D, x0: X0, h: [...sleeper()].map(v => Math.round(v * 1000)) }));
it('covers a sleeper of any size', () => {
  const b = read('../public/art/otthon.bin'); parseKit(b, true); const bad: string[] = [];
  [1, 2, 3].forEach(k => {
    // the upper side of the blanket, looked up from above
    const p = kit(`takaro${k}b`), top = [.43, .52, .60][k - 1], S = .02, map = new Map<number, number>(), key = (x: number, z: number) => Math.round(x / S) * 1000 + Math.round(z / S), edge = LIE[k - 1] + .36; for (let t = 0; t < p.idx.length; t += 3) { const [a, c, d] = [0, 1, 2].map(i => p.idx[t + i] * 3), L = Math.ceil(Math.max(Math.hypot(p.pos[a] - p.pos[c], p.pos[a + 2] - p.pos[c + 2]), Math.hypot(p.pos[a] - p.pos[d], p.pos[a + 2] - p.pos[d + 2]), Math.hypot(p.pos[c] - p.pos[d], p.pos[c + 2] - p.pos[d + 2])) / S * 2) + 1; for (let i = 0; i <= L; i++) for (let j = 0; j <= L - i; j++) { const u = i / L, v = j / L, w = 1 - u - v, q = [0, 1, 2].map(n => p.pos[a + n] * u + p.pos[c + n] * v + p.pos[d + n] * w), m = key(q[0], q[2]); map.set(m, Math.max(map.get(m) ?? -9, q[1])); } }
    for (const w of WHO) { const [b] = skin([`${w.q}_pizsi`], DO.alszik, w); let n = 0, worst = 0, where = ''; for (let i = 0; i < b.bone.length; i++) { const x = b.pos[i * 3] + SIDE[k - 1], y = b.pos[i * 3 + 1] + top - SINK, z = b.pos[i * 3 + 2] + LIE[k - 1] + 1.63 * w.k; if (z < edge) continue; const over = y - (map.get(key(x, z)) ?? -9); if (over > -.004) { n++; if (over > worst) { worst = over; where = `${x.toFixed(2)} ${y.toFixed(2)} ${z.toFixed(2)}`; } } } if (n) bad.push(`bed ${k}, ${w.q} ${w.k} ${w.girth}: ${n} points, ${(worst * 100).toFixed(1)} cm at ${where}`); }
  }); expect(bad).toEqual([]);
});
it('lays the head on the pillow', () => {
  parseKit(read('../public/art/otthon.bin'), true); for (const k of [1, 2, 3]) { const p = kit(`takaro${k}b`), top = [.43, .52, .60][k - 1]; let hi = -9; for (let i = 0; i < p.pos.length / 3; i++) if (Math.abs(p.pos[i * 3] - SIDE[k - 1]) < .07 && Math.abs(p.pos[i * 3 + 2] - LIE[k - 1]) < .08) hi = Math.max(hi, p.pos[i * 3 + 1]); for (const w of WHO) { const [, h] = skin([`${w.q}_pizsi`, `${w.q}1`], DO.alszik, w); let lo = 9, up = -9; for (let i = 0; i < h.pos.length / 3; i++) { lo = Math.min(lo, h.pos[i * 3 + 1]); up = Math.max(up, h.pos[i * 3 + 1]); } lo += top - SINK; up += top - SINK; expect(hi - lo, `bed ${k}: the head rests on the pillow`).toBeGreaterThan(-.01); expect((hi - lo) / (up - lo), `bed ${k}: the face is free`).toBeLessThan(.38); } }
});
