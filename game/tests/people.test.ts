import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { parseFigures, piece } from '../src/render/figures';

const raw = gunzipSync(readFileSync(new URL('../public/art/emberek.bin', import.meta.url))), names = Object.keys(parseFigures(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer).pieces).filter(n => /^[mwk]_/.test(n));
const dist = (P: ArrayLike<number>, a: number, b: number) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]);
describe('people', () => {
  it('there are twenty outfits, each lighter from further off', () => { expect(names.length).toBe(20); for (const n of names) { const t = piece(n)!.lod.map(l => l.idx.length / 3); expect(t.length, n).toBe(3); expect(t[0]).toBeGreaterThan(t[1]); expect(t[1]).toBeGreaterThan(t[2]); expect(t[2], n).toBeLessThan(500); } });
  it('keep both their shoes at every distance', () => {
    for (const n of names) for (const l of piece(n)!.lod) for (const s of [-1, 1]) { let area = 0; for (let i = 0; i < l.idx.length; i += 3) { const [a, b, c] = [l.idx[i], l.idx[i + 1], l.idx[i + 2]]; if (Math.max(l.pos[a * 3 + 1], l.pos[b * 3 + 1], l.pos[c * 3 + 1]) > .13 || l.pos[a * 3] * s < 0) continue; const x = dist(l.pos, a, b), y = dist(l.pos, b, c), z = dist(l.pos, c, a), h = (x + y + z) / 2; area += Math.sqrt(Math.max(0, h * (h - x) * (h - y) * (h - z))); } expect(area, `${n} ${l.idx.length / 3}`).toBeGreaterThan(.035); }
  });
  it('no trousers tear between the legs in a stride', () => {
    for (const n of names.filter(n => !/coat|dress|office|w_old|k_girl/.test(n))) for (const l of piece(n)!.lod) {
      const Q = new Float32Array(l.n * 3); for (let i = 0; i < l.n; i++) { let a = 0, b = 0; for (let k = 0; k < 4; k++) { const j = l.bi[i * 4 + k], w = l.bw[i * 4 + k] / 255; if (j > 10 && j < 14) a += w; else if (j > 13) b += w; } const y = l.pos[i * 3 + 1] - .93, z = l.pos[i * 3 + 2], turn = (r: number) => [Math.cos(r) * y - Math.sin(r) * z, Math.sin(r) * y + Math.cos(r) * z], u = turn(.6), v = turn(-.6); Q[i * 3] = l.pos[i * 3]; Q[i * 3 + 1] = y * (1 - a - b) + u[0] * a + v[0] * b; Q[i * 3 + 2] = z * (1 - a - b) + u[1] * a + v[1] * b; }
      let worst = 0; for (let i = 0; i < l.idx.length; i += 3) for (let k = 0; k < 3; k++) { const a = l.idx[i + k], b = l.idx[i + (k + 1) % 3], d = dist(Q, a, b); if (d > dist(l.pos, a, b) * 2.2) worst = Math.max(worst, d); } expect(worst, `${n} ${l.idx.length / 3}`).toBeLessThan(.25);
    }
  });
});
