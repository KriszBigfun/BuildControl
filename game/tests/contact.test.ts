import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { OWN } from '../src/render/post';

const src = readFileSync('src/render/post.ts', 'utf8');
/** Which dot a sample lands on, seen from the middle of its own dot; `least` keeps it away. */
const lands = (a: number, dots: number, least: number) => { const l = Math.max(dots, least); return [Math.floor(.5 + Math.cos(a) * l), Math.floor(.5 + Math.sin(a) * l)]; };
const self = (least: number) => { let n = 0; for (let m = 200; m < 6000; m *= 1.13) for (let k = 0; k < 360; k++) for (let i = 0; i < 4; i++) for (const j of [0, .25, .5, .75, .99]) { const f = ((i + j) / 4) ** 2 + .015, [x, y] = lands(k / 57.2958, Math.min(m * .035, 11) * 2.9 / m * .5 * 720 * f, least); if (!x && !y) n++; } return n; };

it('contact shade never measures a dot against itself, however far away the ground lies', () => {
  expect(self(0)).toBeGreaterThan(10000);   // without the least distance it does so all the time
  expect(self(+OWN)).toBe(0);
});
it('the shader keeps that distance and never divides by nought', () => {
  const at = src.indexOf('q *= max(1., ${OWN} / length(q / uPx));'), look = src.indexOf('e0 = pos(vv + q) - p'); expect(at).toBeGreaterThan(0); expect(look).toBeGreaterThan(at);
  expect(src).toContain('m0 = max(length(e0), 1e-4), m1 = max(length(e1), 1e-4)');
});
