import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { SANE } from '../src/render/sane';

const src = (f: string) => readFileSync(`src/render/${f}.ts`, 'utf8');
/** The shader's own function, run here with the same bits. */
const body = /bcSane1\(highp float x, float top\) \{([^}]*)\}/.exec(SANE)![1].replace('highp uint b', 'const b').replace(/(0x[0-9a-f]+)u/g, '$1').replace('(b & 0x7f800000)', '((b & 0x7f800000) >>> 0)');
const bits = (x: number) => { const v = new DataView(new ArrayBuffer(4)); v.setFloat32(0, x); return v.getUint32(0); };
const sane = new Function('x', 'top', 'floatBitsToUint', 'clamp', body).bind(null) as (x: number, top: number, f: typeof bits, c: (v: number, a: number, b: number) => number) => number;
const run = (x: number, top = 8) => sane(x, top, bits, (v, a, b) => Math.min(b, Math.max(a, v)));

it('invalid numbers become black, a glint ends at the brightest light allowed', () => {
  expect(run(NaN)).toBe(0); expect(run(-Infinity)).toBe(0); expect(run(Infinity)).toBe(8); expect(run(447)).toBe(8); expect(run(70000)).toBe(8); expect(run(-3)).toBe(0); expect(run(.25)).toBe(.25); expect(run(0)).toBe(0);
});
it('one faulty dot does not outlive the next mirror picture', () => {
  // each new picture shows the one before it, and blurring hands a fault on to every dot
  const life = (clean: boolean) => { let env = .3; const seen: number[] = []; for (let i = 0; i < 6; i++) { const dots = Array.from({ length: 64 }, (_, k) => i === 1 && k === 9 ? NaN : .2 + .1 * env); const kept = clean ? dots.map(v => run(v)) : dots; env = kept.reduce((a, b) => a + b) / 64; seen.push(env); } return seen; };
  expect(life(false)[5]).toBeNaN(); expect(life(true).every(v => v > .2 && v < .25)).toBe(true);
});
it('the room, the street behind the windows and the finished picture are all cleaned', () => {
  for (const f of ['home', 'backdrop']) { expect(src(f)).toContain('new Surround('); expect(src(f)).not.toContain('PMREMGenerator'); }
  expect(src('sky')).toContain('gl_FragColor = vec4(bcSane(c, 60.), 1.)');
  const post = src('post'); expect(post).toContain('bcSane(texelFetch(tC, q, 0).rgb * k + add, 60.)'); expect(post).toContain('gl_FragColor = vec4(bcSane(un(max(rgb(mix(hc, cur, a)), 0.)), 60.), 1.)');
});
