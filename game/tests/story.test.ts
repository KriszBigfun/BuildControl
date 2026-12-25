import { expect, it } from 'vitest';
import { town } from '../src/sim/demo';
import { Game } from '../src/sim/game';
import { CHAPTERS, REST, Story } from '../src/sim/story';

it('plays the campaign from the flood to the epilogue on both decision paths', () => {
  const base = new Game('folyo', 3); town(base, 40); const json = base.save();
  for (const pick of [0, 1]) {
    const g = Game.load(json), s = new Story(g); g.money = 9000; const seen: string[] = [];
    for (let k = 0; k < 40 && s.s.phase !== 'end'; k++) {
      while (s.queue.length) { const q = s.queue.shift()!; seen.push(q.title); expect(q.lines.length).toBeGreaterThan(0); if (q.choice) s.choose(q.choice.options[pick]); s.begin(); }
      if (s.s.phase === 'rest') { expect(s.queue.length).toBe(0); g.clock += REST; s.tick(); continue; } if (s.s.phase !== 'play') continue; for (const q of s.goals()) { expect(Number.isFinite(q.now)).toBe(true); expect(q.need).toBeGreaterThan(0); }
      // stand in for the player: satisfy whatever is asked
      const c = CHAPTERS[s.s.ch], keep = c.goals; c.goals = (a, b) => keep(a, b).map(q => ({ ...q, now: q.need })); for (let i = 0; i < 12; i++) s.tick(); c.goals = keep;
    }
    expect(s.s.phase).toBe('end'); expect(s.queue[0].end).toBe(true); expect(s.s.flags.length).toBe(CHAPTERS.filter(c => c.choice).length); expect(seen.filter(t => t.includes('fejezet')).length).toBe(8); const h = Game.load(g.save()); expect(new Story(h).s.phase).toBe('end'); for (let i = 0; i < 20; i++) h.step();
  }
}, 30000);
it('reaches the first goals by normal play', () => { const g = new Game('folyo', 3), s = new Story(g); s.queue.length = 0; s.begin(); g.onDay = () => s.tick(); town(g, 24); expect(s.s.ch).toBeGreaterThan(0); });
