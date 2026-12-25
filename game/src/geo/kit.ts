// Models made in Blender (blender/modern). kit.bin holds, for every piece and both detail levels, positions, normals, baked contact shade and material keys.
import { mat, type Geo, type Packed, type Prop } from './geo';

interface Raw { pos: Float32Array; nor: Int8Array; sh: Uint8Array; key: Uint8Array; idx: Uint32Array; keys: string[] }
const raw = new Map<string, Raw>(), done = new Map<string, Packed>();
export const kitReady = () => raw.size > 0;
export const kitNames = () => [...raw.keys()];

/** `add` keeps what has been read before. */
export function parseKit(b: ArrayBuffer, add = false) {
  const n = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) as { keys: string[]; pieces: Record<string, [number, number, number, number]> }, o = 4 + n, keys = h.keys; if (!add) { raw.clear(); done.clear(); }
  for (const [name, [at, v, t, k]] of Object.entries(h.pieces)) {
    // every column holds differences from the value before; wide ones have their low bytes first and carry the sign in the lowest bit
    let q = o + at; const B = new Uint8Array(b), wide = (n: number, put: (i: number, v: number) => void) => { let s = 0; for (let i = 0; i < n; i++) { const d = B[q + i] | B[q + n + i] << 8; s += d & 1 ? -(d + 1) / 2 : d / 2; put(i, s); } q += n * 2; }, slim = (n: number, put: (i: number, v: number) => void) => { let s = 0; for (let i = 0; i < n; i++) { s = s + B[q + i] & 255; put(i, s); } q += n; }, sg = (v: number) => v > 127 ? v - 256 : v;
    const pos = new Float32Array(v * 3), nor = new Int8Array(v * 4), sh = new Uint8Array(v), key = new Uint8Array(v), idx = new Uint32Array(t);
    wide(v, (i, s) => { pos[i * 3] = s * k; }); wide(v, (i, s) => { pos[i * 3 + 2] = -s * k; }); wide(v, (i, s) => { pos[i * 3 + 1] = s * k; }); slim(v, (i, s) => { nor[i * 4] = sg(s); }); slim(v, (i, s) => { nor[i * 4 + 2] = -sg(s); }); slim(v, (i, s) => { nor[i * 4 + 1] = sg(s); });
    slim(v, (i, s) => { sh[i] = s; }); slim(v, (i, s) => { key[i] = s; }); wide(t, (i, s) => { idx[i] = s; }); raw.set(name, { pos, nor, sh, key, idx, keys });
  }
}
/** Fetches a gzipped asset; the single-file build carries it as a data url, which pages under a strict policy cannot fetch. */
export async function unpack(url: string): Promise<ArrayBuffer> {
  const z = url.startsWith('data:') ? Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), c => c.charCodeAt(0)) : new Uint8Array(await (await fetch(url)).arrayBuffer());
  return z[0] === 0x1f && z[1] === 0x8b ? await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : z.buffer;
}
export const loadKit = async (url: string, add = false) => parseKit(await unpack(url), add);
export const hasKit = (n: string) => raw.has(n);
const get = (n: string) => { const r = raw.get(n); if (!r) throw new Error(`no kit model ${n}`); return r; };

/** Ready-to-draw geometry of a piece; add '~' to the name for the far version. Paint keeps alpha 0, so instances can colour it. */
export function kit(name: string): Packed {
  let p = done.get(name); if (p) return p; const r = get(name), n = r.sh.length, uv = new Float32Array(n * 2), col = new Uint8Array(n * 4), aM = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const m = mat(r.keys[r.key[i]].split('|')[0]), s = r.sh[i], a = Math.abs(r.nor[i * 4]), b = Math.abs(r.nor[i * 4 + 1]), c = Math.abs(r.nor[i * 4 + 2]), x = r.pos[i * 3], y = r.pos[i * 3 + 1], z = r.pos[i * 3 + 2];
    uv[i * 2] = (a > b && a > c ? z : x) * m.s; uv[i * 2 + 1] = (b >= a && b >= c ? -z : y) * m.s; col[i * 4] = m.c[0] * s; col[i * 4 + 1] = m.c[1] * s; col[i * 4 + 2] = m.c[2] * s; col[i * 4 + 3] = m.a; aM[i * 4] = m.layer; aM[i * 4 + 1] = m.r * 255; aM[i * 4 + 2] = m.m * 255; aM[i * 4 + 3] = m.g * 255;
  }
  done.set(name, p = { pos: r.pos, nor: r.nor, uv, col, aM, idx: r.idx }); return p;
}
const GARB = ['', 'skin', 'hair', 'bottom', 'accent'], CLOTH = new Set(['paint', 'bottom', 'accent']);
/** A person: the last byte of the material says which bone moves a point (0..7) and which of the wearer's own colours it takes (times 8), instead of a glow. */
export function kitWalk(name: string): Packed {
  const p = kit(name), r = get(name), col = p.col.slice(), aM = p.aM.slice(); for (let i = 0; i < r.sh.length; i++) { const [k, b] = r.keys[r.key[i]].split('|'), n = k.split('#')[0], g = k.includes('#') ? 0 : Math.max(0, GARB.indexOf(k)); if (g) col[i * 4] = col[i * 4 + 1] = col[i * 4 + 2] = r.sh[i]; if (CLOTH.has(n)) aM[i * 4 + 1] = 218; aM[i * 4 + 3] = +(b ?? 0) + g * 8; } return { ...p, col, aM };
}
/** The triangles of a piece sorted into groups by material and height; the groups share their points. */
export function kitParts(name: string, pick: (key: string, y: number) => string): Record<string, Packed> {
  const p = kit(name), r = get(name), o: Record<string, number[]> = {}; for (let i = 0; i < p.idx.length; i += 3) { const a = p.idx[i], b = p.idx[i + 1], c = p.idx[i + 2]; (o[pick(r.keys[r.key[a]], (p.pos[a * 3 + 1] + p.pos[b * 3 + 1] + p.pos[c * 3 + 1]) / 3)] ??= []).push(a, b, c); } return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { ...p, idx: new Uint32Array(v) }]));
}
/** Half of the largest extent, used to decide how far away a piece is worth drawing. */
export function kitSize(name: string): number { let m = 0; for (const v of get(name).pos) if (v > m) m = v; else if (-v > m) m = -v; return m; }

export function stamp(g: Geo, p: Prop, far: boolean) {
  const k = kit(p.n + (far && raw.has(p.n + '~') ? '~' : '')), base = g.pos.length / 3, c = Math.cos(p.r), s = Math.sin(p.r), n = k.pos.length / 3;
  for (let i = 0; i < n; i++) {
    const x = k.pos[i * 3] * p.s[0], y = k.pos[i * 3 + 1] * p.s[1], z = k.pos[i * 3 + 2] * p.s[2], a = k.nor[i * 4], b = k.nor[i * 4 + 1], d = k.nor[i * 4 + 2], w = k.col[i * 4 + 3] === 0;
    g.pos.push(p.x + x * c + z * s, p.y + y, p.z - x * s + z * c); g.nor.push(a * c + d * s, b, -a * s + d * c, 0); g.uvs.push(k.uv[i * 2], k.uv[i * 2 + 1]);
    for (let j = 0; j < 3; j++) g.col.push(k.col[i * 4 + j] * (w ? p.c[j] : 1)); g.col.push(255); g.aM.push(k.aM[i * 4], k.aM[i * 4 + 1], k.aM[i * 4 + 2], k.aM[i * 4 + 3]);
  }
  for (const i of k.idx) g.idx.push(base + i);
}
