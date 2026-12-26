// A tiling patch of single leaves lying over one another. The photographs of far trees are only sharp up to their own size; this puts leaves
// back on them: light and dark (r), the way each leaf leans (g, b). Its mean is neutral, so far away, where the mipmaps flatten it, nothing changes.
import * as THREE from 'three';

export const PATCH = 2.6; // metres along each side
/** r light, gb lean, a covered (0 where one looks between the leaves), N x N texels. */
export function patch(N = 256, count = 900, seed = 7): Uint8Array {
  let q = seed; const rnd = () => { q = (q * 16807) % 2147483647; return q / 2147483647; }, d = new Float32Array(N * N * 4); for (let i = 0; i < N * N; i++) d.set([.12, 0, 0, 0], i * 4);
  for (let n = 0; n < count; n++) { // painted from the back to the front, the front ones lighter
    const z = n / count, cx = rnd() * N, cy = rnd() * N, a = rnd() * Math.PI * 2, L = N / PATCH * (.085 + .075 * rnd()), W = L * (.42 + .16 * rnd()), c = Math.cos(a), s = Math.sin(a), tx = (rnd() - .5) * 1.5, ty = (rnd() - .5) * 1.5 + .12, light = .26 + .5 * z + .3 * (rnd() - .5) + .16 * ty, R = Math.ceil(L);
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const u = (x * c + y * s) / L, v = (-x * s + y * c) / W, w = (1 - u * u) * (1 - .25 * u); if (Math.abs(u) > 1 || Math.abs(v) > w) continue; const X = ((Math.round(cx) + x) % N + N) % N, Y = ((Math.round(cy) + y) % N + N) % N, rib = 1 - .22 * Math.exp(-v * v * 60); d.set([(light * (.86 + .2 * Math.abs(v) + .1 * u)) * rib, tx + v * .5 * -s, ty + v * .5 * c, 1], (Y * N + X) * 4); }
  }
  const m = [0, 0, 0]; for (let i = 0; i < N * N; i++) for (let k = 0; k < 3; k++) m[k] += d[i * 4 + k] / (N * N); const o = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) { o[i * 4] = Math.max(0, Math.min(255, Math.round(d[i * 4] / m[0] * 127.5))); for (const k of [1, 2]) o[i * 4 + k] = Math.max(0, Math.min(255, Math.round(127.5 + (d[i * 4 + k] - m[k]) * 105))); o[i * 4 + 3] = d[i * 4 + 3] * 255; }
  return o;
}
export function leaves(): THREE.DataTexture { const N = 256, t = new THREE.DataTexture(patch(N), N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true; return t; }
