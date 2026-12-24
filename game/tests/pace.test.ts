import { expect, it } from 'vitest';
import { Pace } from '../src/render/pace';

it('draws fewer pixels while that helps, then recovers', () => {
  const p = new Pace(); let t = 0; const fps = () => 60 / Math.max(1, p.res * p.res * 1.9); for (let i = 0; i < 12; i++) p.step(fps(), t += 1.5); expect(p.res).toBeLessThan(1); expect(p.res).toBeGreaterThanOrEqual(.55); expect(fps()).toBeGreaterThanOrEqual(42);
  for (let i = 0; i < 90; i++) p.step(60, t += 1.5); expect(p.res).toBe(1);
});
it('goes back to full sharpness when the frame rate is capped elsewhere', () => { const p = new Pace(); let t = 0; for (let i = 0; i < 40; i++) expect(p.step(30, t += 1.5)).not.toBe('lower'); expect(p.res).toBe(1); });
it('asks for a lower quality only when it really crawls', () => { const p = new Pace(); let t = 0, low = 0; for (let i = 0; i < 8; i++) if (p.step(12, t += 1.5) === 'lower') low++; expect(low).toBeGreaterThan(0); });
