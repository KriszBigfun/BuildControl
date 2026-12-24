// The "what next" list and the building search must only ever offer things the interface can really do.
import { describe, expect, it } from 'vitest';
import { DEF } from '../src/data/buildings';
import { ROAD } from '../src/data/roads';
import { MODES, ZONES, ZONE_IDS } from '../src/data/rules';
import { advise, lookup, needs, suggest, vacant } from '../src/sim/advisor';
import { town } from '../src/sim/demo';
import { Game } from '../src/sim/game';
import { CHAPTERS, Story } from '../src/sim/story';
import { PANELS } from '../src/ui/panels';

const valid = (go: string) => { const [k, v = ''] = go.split(':'); return k === 'raze' || (k === 'road' ? !!ROAD[v] : k === 'zone' ? v === 'R' || !!ZONES[v as never] : k === 'build' ? !!DEF[v] : k === 'line' ? !!MODES[v as never] : k === 'panel' ? v.split('/')[0] in PANELS : k === 'view' ? v.length > 0 : false); };

describe('advisor', () => {
  it('starts with a road, then a home zone', () => {
    const g = new Game('folyo', 3), s = g.start(); expect(advise(g)[0].go).toBe('road:lakoutca');
    const n = g.net, a = n.snap(s.x, s.z, 0), b = n.snap(s.x + 200, s.z, 0); g.buildRoad(n.plan(a, b, s.x + 100, s.z, ROAD.lakoutca)); expect(advise(g)[0].go.startsWith('zone:R') || advise(g)[0].go.startsWith('build:')).toBe(true); expect(needs(g).some(q => q.go === 'zone:RL')).toBe(true);
  });
  it('only gives commands that exist while a town grows', () => {
    const g = new Game('folyo', 7); let n = 0; town(g, 30, () => {
      const L = advise(g); expect(L.length).toBeGreaterThan(0); expect(L.length).toBeLessThanOrEqual(3); for (const s of needs(g)) { expect(valid(s.go), s.go).toBe(true); expect(s.title && s.why && s.icon).toBeTruthy(); if (s.go.startsWith('build:')) expect(g.open(DEF[s.go.slice(6)].unlock), s.go).toBe(true); n++; }
      const B = suggest(g); expect(B.length).toBeGreaterThan(0); expect(B.length).toBeLessThanOrEqual(9); expect(new Set(B.map(q => q.id)).size).toBe(B.length); for (const q of B) expect(g.open(DEF[q.id].unlock) || (g.gift[q.id] ?? 0) > 0, q.id).toBe(true);
      const v = vacant(g); for (const z of ZONE_IDS) expect(Number.isFinite(v[z])).toBe(true);
    }); expect(n).toBeGreaterThan(20);
  }, 30000);
  it('campaign goals lead to real tools', () => {
    const g = new Game('folyo', 11); g.start(); const s = new Story(g); let n = 0; for (const c of CHAPTERS) for (const q of c.goals(g, s.s as never)) if (q.go) { expect(valid(q.go), q.go).toBe(true); n++; } expect(n).toBeGreaterThan(8);
  });
  it.each([['iskola', ['altalanos', 'gimnazium', 'ovoda']], ['áram', ['szeneromu', 'szelturbina']], ['orvos', ['rendelo', 'korhaz']], ['Rendőr', ['rendorors', 'kapitanysag']], ['VIZ', ['viztorony', 'vizmu']], ['tűzoltó', ['tuzoltosag', 'tuzorseg']], ['szemét', ['szemettelep', 'hulladekegeto']], ['park', ['kispark', 'varosipark']], ['busz', ['buszgarazs']]])('search "%s" finds the obvious buildings', (q, want) => { const L = lookup(q).slice(0, 9); for (const w of want) expect(L, q).toContain(w); });
  it('search ignores nonsense and empty text', () => { expect(lookup('')).toEqual([]); expect(lookup('   ')).toEqual([]); expect(lookup('qwxz')).toEqual([]); });
});
