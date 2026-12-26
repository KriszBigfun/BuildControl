import { expect, it } from 'vitest';
import { Beat, chip, guess, Pace, rate } from '../src/render/pace';

it('draws fewer pixels while that helps, then recovers', () => {
  const p = new Pace(); let t = 0; const fps = () => 60 / Math.max(1, p.res * p.res * 1.5); for (let i = 0; i < 12; i++) p.step(fps(), t += 1.5); expect(p.res).toBeLessThan(1); expect(p.res).toBeGreaterThanOrEqual(.8); expect(fps()).toBeGreaterThanOrEqual(50);
  for (let i = 0; i < 90; i++) p.step(60, t += 1.5); expect(p.res).toBe(1);
});
it('goes back to full sharpness when the frame rate is capped elsewhere', () => { const p = new Pace(); let t = 0; for (let i = 0; i < 40; i++) expect(p.step(30, t += 1.5)).not.toBe('lower'); expect(p.res).toBe(1); });
it('asks for a lower quality only when it really crawls', () => { const p = new Pace(); let t = 0, low = 0; for (let i = 0; i < 8; i++) if (p.step(12, t += 1.5) === 'lower') low++; expect(low).toBeGreaterThan(0); });
it('gives up pixels before the picture stutters when the graphics chip is nearly full', () => { const p = new Pace(); expect(p.step(60, 30, 60, 16)).toBe('res'); expect(p.res).toBeLessThan(1); expect(p.step(60, 100, 60, 8)).toBe('res'); expect(p.res).toBe(1); });
it('does not blame the graphics chip for a slow processor', () => { const p = new Pace(); for (let i = 0; i < 10; i++) expect(p.step(25, i * 1.5, 60, 4)).toBeNull(); expect(p.res).toBe(1); });
it('never blurs the picture when pixels are not what holds things up', () => {   // 16 pictures a second, graphics chip at 70%, processor swamped: what a player's home once looked like
  const p = new Pace(1.3); let t = 0, low = 0; for (let i = 0; i < 40; i++) { if (p.step(16, t += 1.5, 60, 11.7, true, 62) === 'lower') low++; expect(p.res).toBe(1); } expect(low).toBeGreaterThan(0);
  const b = new Pace(1.3); for (let i = 0; i < 20; i++) { b.step(16, i * 1.5, 60, 20, true, 62); expect(b.res).toBe(1); }   // both are late, but the processor more so
  const q = new Pace(1.3); q.res = .8; expect(q.step(16, 100, 60, 11.7, true, 62)).toBe('res'); expect(q.res).toBe(1);
});
it('sharpens up to every dot of the screen when the graphics chip has room, and stops before it is full', () => {
  const run = (cost: number) => { const p = new Pace(1.3); let t = 0; for (let i = 0; i < 80; i++) { const g = cost * p.res * p.res; p.step(Math.min(60, 1000 / g), t += 1.5, 60, g, false, 4); } return p.res; };
  expect(run(3)).toBeCloseTo(1.3, 2); expect(run(9)).toBeGreaterThan(1.05); expect(run(9)).toBeLessThan(1.3); expect(run(12)).toBeCloseTo(1, 1); expect(run(18)).toBeLessThan(.95); expect(run(30)).toBeCloseTo(.8, 2); for (const c of [3, 9, 12, 16]) expect(c * run(c) ** 2, `${c}`).toBeLessThan(15.4);
});
it('calls the graphics chip by its name', () => {
  expect(chip('ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toEqual({ name: 'Intel Iris Xe Graphics', shared: true }); expect(chip('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Laptop GPU (0x00002520) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toEqual({ name: 'NVIDIA GeForce RTX 3060 Laptop GPU', shared: false });
  expect(chip('ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toEqual({ name: 'AMD Radeon Graphics', shared: true }); expect(chip('ANGLE (AMD, AMD Radeon RX 6600M (0x000073FF) Direct3D11 vs_5_0 ps_5_0, D3D11)').shared).toBe(false); expect(chip('ANGLE (Intel, Intel(R) Arc(TM) A750 Graphics (0x000056A1) Direct3D11 vs_5_0 ps_5_0, D3D11)').shared).toBe(false);
  expect(chip('ANGLE (Intel, Intel(R) UHD Graphics Direct3D11 vs_5_0 ps_5_0), or similar')).toEqual({ name: 'Intel UHD Graphics', shared: true }); expect(chip('ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)').shared).toBe(false); expect(chip('').name).toBe('ismeretlen');
});
it('raises the quality only with plenty of room, and never to save power', () => {
  const up = (want: number, gpu: number, ok = true) => { const p = new Pace(); for (let i = 0; i < 20; i++) if (p.step(want, i * 1.5, want, gpu, ok) === 'raise') return true; return false; };
  expect(up(60, 3)).toBe(true); expect(up(60, 9)).toBe(false); expect(up(60, 0)).toBe(false); expect(up(30, 3, false)).toBe(false);
});
it('a wanted 30 pictures a second is not taken for stuttering', () => { const p = new Pace(); for (let i = 0; i < 20; i++) expect(p.step(30, i * 1.5, 30)).toBeNull(); });
it('skips refreshes of fast screens but keeps up with ordinary ones', () => {
  const drawn = (hz: number, want: number) => { const b = new Beat(); let n = 0; for (let i = 0; i < hz * 4; i++) if (b.due(1000 + i * 1000 / hz, want) && i >= hz * 2) n++; return n / 2; };
  expect(drawn(60, 60)).toBeCloseTo(60, 0); expect(drawn(144, 60)).toBeCloseTo(72, 0); expect(drawn(240, 60)).toBeCloseTo(60, 0); expect(drawn(60, 30)).toBeCloseTo(30, 0); expect(drawn(75, 60)).toBeCloseTo(75, 0); expect(drawn(144, 0)).toBeCloseTo(144, 0); expect(drawn(60, 20)).toBeCloseTo(20, 0);
});
it('draws less while nobody plays', () => {
  const s = { playing: true, paused: false, focus: true, idle: 0 }; expect(rate(60, s)).toBe(60); expect(rate(0, s)).toBe(0); expect(rate(60, { ...s, paused: true, idle: 5 })).toBe(20); expect(rate(60, { ...s, paused: true })).toBe(60); expect(rate(60, { ...s, focus: false })).toBe(24); expect(rate(0, { ...s, playing: false })).toBe(30); expect(rate(20, { ...s, playing: false })).toBe(20);
});
it('guesses a quality the machine can carry', () => {
  const q = (n: string, phone = false) => guess(n, phone).q; expect(guess('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))', false)).toEqual({ q: 'alacsony', soft: true });
  expect(q('ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('alacsony'); expect(q('ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('kozepes'); expect(q('ANGLE (Intel, Intel(R) Arc(TM) A750 Graphics Direct3D11)')).toBe('magas');
  expect(q('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('magas'); expect(q('ANGLE (NVIDIA, NVIDIA GeForce GTX 1050 Ti Direct3D11)')).toBe('kozepes'); expect(q('ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti Direct3D11)')).toBe('magas'); expect(q('ANGLE (NVIDIA, NVIDIA GeForce GTX 660 Direct3D11)')).toBe('alacsony');
  expect(q('ANGLE (AMD, AMD Radeon RX 6600 Direct3D11)')).toBe('magas'); expect(q('ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11)')).toBe('kozepes'); expect(q('ANGLE (Apple, ANGLE Metal Renderer: Apple M1)')).toBe('magas');
  expect(q('Adreno (TM) 730', true)).toBe('kozepes'); expect(q('Adreno (TM) 610', true)).toBe('alacsony'); expect(q('Mali-G57 MC2', true)).toBe('alacsony'); expect(q('Mali-G710', true)).toBe('kozepes'); expect(q('Apple GPU', true)).toBe('kozepes'); expect(q('', false)).toBe('kozepes');
});
it('a device too slow even for the lowest quality ends at the fewest pixels, not at a heavier picture', () => {
  const p = new Pace(), fps = () => Math.min(60, 21 / (.25 + .75 * p.res * p.res)); let t = 0, first = fps(); for (let i = 0; i < 60; i++) if (p.step(fps(), t += 1.5) === 'lower') p.settle(); expect(p.res).toBeLessThanOrEqual(.71); expect(fps()).toBeGreaterThan(first * 1.5);
});
it('steps in at 48 pictures a second already', () => { const p = new Pace(); expect(p.step(48, 30)).toBe('res'); expect(p.res).toBeLessThan(1); });
