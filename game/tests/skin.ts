// Works out on the processor where every point of a person is in a pose, the way the vertex shader does it.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { parseFigures, piece, rig } from '../src/render/figures';
import { act, BONES, pose, solve } from '../src/render/rig';

export const read = (n: string): ArrayBuffer => { const b = gunzipSync(readFileSync(new URL(n, import.meta.url))); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
let ready = false; export const people = () => { if (!ready) parseFigures(read('../public/art/emberek.bin')); ready = true; };
/** Points of the pieces `names` (clothes first, they carry the skeleton) of somebody `k` tall, doing `what`: x to the left, y up, z ahead. `bone` is the bone that moves a point the most. */
export function skin(names: string[], what: number, o: { t?: number; s?: number; k?: number; girth?: number; head?: number; ph?: number; a?: number } = {}): { n: string; pos: Float32Array; bone: Uint8Array; idx: Uint16Array }[] {
  people(); const P = pose(), M = new Float32Array(BONES * 12), k = o.k ?? 1; act(P, what, o.t ?? 0, o.ph ?? 0, o.a ?? 0, o.s ?? .3); solve(P, rig(names[0]), M, 0, o.girth ?? 1, o.head ?? 1.075);
  return names.map(n => { const l = piece(n)!.lod[0], pos = new Float32Array(l.n * 3), bone = new Uint8Array(l.n); for (let i = 0; i < l.n; i++) { const x = l.pos[i * 3], y = l.pos[i * 3 + 1], z = l.pos[i * 3 + 2]; let best = 0; for (let j = 0; j < 4; j++) { const w = l.bw[i * 4 + j] / 255, b = l.bi[i * 4 + j] * 12; if (!w) break; if (w > best) { best = w; bone[i] = b / 12; } for (let r = 0; r < 3; r++) pos[i * 3 + r] += w * k * (M[b + r * 4] * x + M[b + r * 4 + 1] * y + M[b + r * 4 + 2] * z + M[b + r * 4 + 3]); } } return { n, pos, bone, idx: l.idx }; });
}
