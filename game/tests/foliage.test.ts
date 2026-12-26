import { expect, test } from 'vitest';
import { patch } from '../src/render/foliage';
test('the leaves laid over far trees change neither their tone nor their lean on average', () => {
  const N = 256, d = patch(N), m = [0, 0, 0, 0]; let seam = 0, inner = 0;
  for (let i = 0; i < N * N; i++) for (let k = 0; k < 4; k++) m[k] += d[i * 4 + k] / (N * N);
  expect(m[0]).toBeGreaterThan(118); expect(m[0]).toBeLessThan(136); for (const k of [1, 2]) expect(Math.abs(m[k] - 127.5)).toBeLessThan(5); expect(m[3]).toBeGreaterThan(200);
  for (let y = 0; y < N; y++) { seam += Math.abs(d[y * N * 4] - d[(y * N + N - 1) * 4]); inner += Math.abs(d[(y * N + 60) * 4] - d[(y * N + 61) * 4]); } expect(seam).toBeLessThan(inner * 1.8 + 200); // it repeats without a seam
});
