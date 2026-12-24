import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TRACKS } from '../src/audio/audio';
import { ADVICE, lineKey, SPOKEN, STATIONS } from '../src/audio/script';
import SFX from '../src/audio/sfx.json';
import VOICE from '../src/audio/voice.json';
import ART from '../src/ui/art.json';
import { DEFS } from '../src/data/buildings';
import { ROADS } from '../src/data/roads';
import { needs } from '../src/sim/advisor';
import { Game } from '../src/sim/game';

const V = VOICE as unknown as Record<string, [string, number, number, number]>, file = (n: string) => new URL(`../public/${n}`, import.meta.url);
describe('sound', () => {
  it('has a recording for every line of narration, advice and radio', () => { for (const s of Object.values(SPOKEN).flat()) expect(V[s.id], s.id).toBeDefined(); });
  it('has a recording for every line of the campaign', () => {
    const src = readFileSync(new URL('../src/sim/story.ts', import.meta.url), 'utf8'), un = (s: string) => s.replace(/\\(.)/g, '$1'), miss: string[] = []; let n = 0;
    for (const m of src.matchAll(/who: '(\w+)', text: '((?:[^'\\]|\\.)*)'/g)) { n++; if (!V[lineKey(m[1], un(m[2]))]) miss.push(m[2]); } for (const m of src.matchAll(/who: '(\w+)', text: `[^`]*`, say: '((?:[^'\\]|\\.)*)'/g)) { n++; if (!V[lineKey(m[1], `*${un(m[2])}`)]) miss.push(m[2]); }
    expect(n).toBeGreaterThan(40); expect(miss).toEqual([]); expect([...src.matchAll(/who: '\w+', text: `[^`]*`(?!, say)/g)].map(m => m[0])).toEqual([]);   // texts with numbers need their own spoken form
  });
  it('cuts every recording from inside its file', () => { for (const [k, [p, at, len, sec]] of Object.entries(V)) { const f = file(`audio/hang-${p}.mp3`); expect(existsSync(f), p).toBe(true); expect(at + len, k).toBeLessThanOrEqual(statSync(f).size); expect(len / sec, k).toBeGreaterThan(5000); expect(len / sec, k).toBeLessThan(7000); } });
  it('has every song, loop and effect', () => { for (const s of STATIONS) for (const [t] of TRACKS[s.id]) expect(existsSync(file(`audio/zene-${t}.mp3`)), t).toBe(true); for (const t of ['zene-fotema', 'zene-arviz', 'kornyezet-nappal', 'kornyezet-ejjel', 'kornyezet-varos', 'kornyezet-eso', 'kornyezet-folyo']) expect(existsSync(file(`audio/${t}.mp3`)), t).toBe(true); const end = Math.max(...Object.values(SFX).map(q => q[0] + q[1])); expect(end).toBeLessThanOrEqual(statSync(file('audio/hatas.mp3')).size); });
  it('knows advice for the first troubles of a town', () => { const g = new Game('folyo', 11); g.start(); for (const q of needs(g).filter(o => o.urgent)) expect(ADVICE[q.id], q.id).toBeDefined(); });
});
describe('pictures', () => {
  it('has a Blender picture for every building, road and speaker', () => { expect(DEFS.filter(d => !ART.epuletek.ids.includes(d.id)).map(d => d.id)).toEqual([]); expect(ROADS.filter(r => !r.custom && !ART.utak.ids.includes(r.id)).map(r => r.id)).toEqual([]); for (const w of ['ilona', 'gergo', 'viktor', 'nora', 'feri', 'zsofi', 'bela', 'volt']) expect(ART.arcok.ids).toContain(w); });
});
