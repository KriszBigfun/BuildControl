import { expect, it } from 'vitest';
import { CALM, date, time, dial, fromDays, HOUR, hourOf, PACE, seasonOf, SEASON, SPEEDS, span, stamp } from '../src/sim/clock';
import { Game } from '../src/sim/game';
import { Story } from '../src/sim/story';

it('gives a day 15 minutes and a season 4 hours at normal speed', () => { expect(24 * HOUR).toBe(15 * 60); expect(SEASON * 24 * HOUR).toBe(4 * 3600); expect(SPEEDS[1]).toBe(1); });
it('keeps time with the steps of the simulation', () => {
  const g = new Game('folyo', 1); for (let i = 0; i < PACE * 24; i++) g.step(); expect(g.clock).toBeCloseTo(32, 6); expect(stamp(g.clock + 1e-4)).toBe('2027. tavasz, 2. nap, 08:00'); expect(g.hist.length).toBe(24);
  const h = Game.load(g.save()); expect(h.clock).toBeCloseTo(g.clock, 6);
});
it('runs the campaign slower than free play', () => { const g = new Game('folyo', 1); new Story(g); expect(g.pace).toBe(CALM); expect(CALM).toBeLessThan(PACE); for (let i = 0; i < CALM; i++) g.step(); expect(g.clock).toBeCloseTo(9, 6); expect(Game.load(g.save()).pace).toBe(CALM); });
it('walks through the seasons and starts in spring', () => { expect([0, 1, 2, 3, 4].map(i => seasonOf(i * SEASON * 24))).toEqual([0, 1, 2, 3, 0]); expect(date(SEASON * 24 * 4)).toBe('2028. tavasz, 1. nap'); expect(dial(0)).toBe(45); expect(dial(SEASON * 24)).toBe(135); });
it('places cities of the old calendar into the same season', () => { for (const d of [100, 200, 280, 470]) { const c = fromDays(d); expect(Math.abs(dial(c) - (d % 360))).toBeLessThan(9); expect(hourOf(c)).toBe(8); } });
it('says durations in words', () => { expect(span(5)).toBe('5 óra'); expect(span(36)).toBe('1,5 nap'); expect(span(96)).toBe('4 nap'); });
it('loads a save from before the calendar', () => { const g = new Game('folyo', 1); for (let i = 0; i < 40; i++) g.step(); const o = JSON.parse(g.save()); delete o.clock; delete o.pace; o.day = 700; o.msgs = [{ day: 640, kind: 'hir', text: 'x' }]; const h = Game.load(JSON.stringify(o)); expect(h.clock).toBe(fromDays(700)); expect(h.pace).toBe(PACE); expect(h.msgs[0].at).toBeLessThan(h.clock); });
it('never shows sixty minutes', () => { let c = 0; for (let i = 0; i < PACE * 24 * 3; i++) { expect(time(c)).toMatch(/^([01]\d|2[0-3]):[0-5][05]$/); c += 1 / PACE; } expect(time(2 - 1e-9)).toBe('02:00'); expect(stamp(24 - 1e-9)).toBe('2027. tavasz, 2. nap, 00:00'); });
