import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { LAYERS, mat } from '../src/geo/geo';
import { kit, kitNames, parseKit } from '../src/geo/kit';
import { MICRO } from '../src/render/material';

/** Width and height from the header of a WebP file. */
const size = (f: string) => { const b = readFileSync(new URL(f.includes('/') ? `../public/${f}` : `../src/assets/${f}`, import.meta.url)), k = b.toString('latin1', 12, 16); if (k === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)]; if (k === 'VP8L') { const v = b.readUInt32LE(21); return [1 + (v & 0x3fff), 1 + (v >>> 14 & 0x3fff)]; } return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]; };

describe('pictures made in Blender', () => {
  it.each(['col.webp', 'nr.webp', 'hgt.webp'])('%s holds one tile for every surface', f => { expect(size(f)).toEqual([512, 512 * LAYERS.length]); });
  it.each(['art/apro-szin.webp', 'art/apro-forma.webp'])('%s holds one close-up tile for every surface that has one', f => { const [w, h] = size(f); expect(MICRO.length).toBeGreaterThan(3); expect(h).toBe(w * MICRO.length); });
  it('the undergrowth and the plants have the size the shaders expect', () => { expect(size('fu.webp')).toEqual([1024, 512]); expect(size('leaf.webp')).toEqual([1536, 1024]); expect(size('fak.webp')).toEqual([18 * 144, 16 * 144]); });
  it('the plant file lists every kind, with indices inside its vertices', () => {
    const b = gunzipSync(readFileSync(new URL('../src/assets/trees.bin.gz', import.meta.url))), n = b.readUInt32LE(0), h = JSON.parse(b.toString('utf8', 4, 4 + n)) as Record<string, number[]>, o = 4 + n;
    expect(Object.keys(h)).toEqual(expect.arrayContaining(['oak', 'lime', 'fir', 'bush', 'maple', 'birch', 'poplar', 'pine', 'willow', 'szikla', 'oszlop', 'tombok']));
    for (const [at, v, t] of Object.values(h)) { let e = at + v * 15; e += -e & 3; let top = 0; for (let i = 0; i < t; i++) top = Math.max(top, b.readUInt16LE(o + e + i * 2)); expect(top).toBeLessThan(v); expect(t % 3).toBe(0); }
  });
  it.each(['src/assets/kit.bin.gz', 'public/art/otthon.bin'])('every model of %s is made of materials the game knows', f => { const z = readFileSync(new URL(`../${f}`, import.meta.url)), b = z[0] === 0x1f ? gunzipSync(z) : z; parseKit(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer); expect(kitNames().length).toBeGreaterThan(20); for (const n of kitNames()) expect(() => kit(n), n).not.toThrow(); void mat; });
});
