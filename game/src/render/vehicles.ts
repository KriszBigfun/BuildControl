// Vehicle models from the Blender kit. Fronts face +Z.
import { kit } from '../geo/kit';

/** Articulated vehicles have parts at distances behind the first one. `front` and `rear` reach from the middle of the first part to the two ends, `half` to the sides. */
export interface Model { id: string; len: number; parts: string[]; gap: number[]; front: number; rear: number; half: number }
const ENDS: Record<string, [number, number]> = { semi: [3.1, 14.5], semiT: [3.1, 14.5], semiP: [3.1, 14.5], csuklos: [5.6, 12.7], csukltroli: [5.6, 12.7], modern: [4.8, 29.6], elov: [11, 79.4], vizibusz: [11.2, 9] };
export const PARTS: Record<string, () => ReturnType<typeof kit>> = Object.fromEntries(['hatch', 'city', 'sedan', 'kombi', 'suv', 'mpv', 'coupe', 'oldie', 'pickup', 'taxi', 'police', 'van', 'ambulance', 'truck', 'tractor', 'trailer', 'tanker', 'curtain', 'mini', 'bus', 'busA', 'busB', 'trolley', 'trolB', 'oldtram', 'tramA', 'tramB', 'tramC', 'trainA', 'trainB', 'trainC', 'ship', 'gondola', 'bike', 'bike2', 'umbrella', 'dog', ...Array.from({ length: 8 }, (_, i) => `dog${i}`)].flatMap(n => [n, n + '~']).concat('rotor', 'stop').map(n => [n, () => kit(n)]));
export const MODELS: Record<string, Model> = Object.fromEntries(([
  ['hatch', 4.1, ['hatch'], [0]], ['city', 3.6, ['city'], [0]], ['sedan', 4.7, ['sedan'], [0]], ['kombi', 4.7, ['kombi'], [0]], ['suv', 4.7, ['suv'], [0]], ['mpv', 4.8, ['mpv'], [0]], ['coupe', 4.5, ['coupe'], [0]], ['oldie', 4.1, ['oldie'], [0]], ['pickup', 4.99, ['pickup'], [0]], ['taxi', 4.7, ['taxi'], [0]], ['police', 4.7, ['police'], [0]], ['van', 5.4, ['van'], [0]], ['ambulance', 5.4, ['ambulance'], [0]], ['truck', 8.8, ['truck'], [0]], ['semi', 17, ['tractor', 'trailer'], [0, 8]], ['semiT', 17, ['tractor', 'tanker'], [0, 8]], ['semiP', 17, ['tractor', 'curtain'], [0, 8]],
  ['mini', 8, ['mini'], [0]], ['szolo', 12, ['bus'], [0]], ['csuklos', 18, ['busA', 'busB'], [0, 8.5]], ['troli', 12, ['trolley'], [0]], ['csukltroli', 18, ['busA', 'trolB'], [0, 8.5]], ['nosztalgia', 13.2, ['oldtram'], [0]], ['modern', 34, ['tramA', 'tramB', 'tramB', 'tramC'], [0, 8.4, 16.4, 24.8]],
  ['elov', 90, ['trainA', 'trainB', 'trainB', 'trainC'], [0, 22.8, 45.6, 68.4]], ['vizibusz', 20, ['ship'], [0]], ['gondola', 3, ['gondola'], [0]], ['m3', 56, [], []], ['m5', 93, [], []], ['person', .5, [], []], ['bike', 1.7, ['bike'], [0]],
] as [string, number, string[], number[]][]).map(([id, len, parts, gap]) => [id, { id, len, parts, gap, front: ENDS[id]?.[0] ?? len / 2, rear: ENDS[id]?.[1] ?? len / 2, half: len < 1 ? .25 : len < 2 ? .32 : len < 5 ? .98 : 1.27 }]));
/** What drives about: every body style with its share. r runs from 0 to 1. */
const FLEET: [string, number][] = [['hatch', .23], ['city', .13], ['sedan', .15], ['kombi', .13], ['suv', .16], ['mpv', .07], ['coupe', .035], ['oldie', .025], ['pickup', .03], ['taxi', .035], ['police', .012], ['ambulance', .008]];
const SUM = FLEET.reduce((s, f) => s + f[1], 0);
export const carOf = (r: number): string => { let q = r * SUM; for (const [id, w] of FLEET) if ((q -= w) < 0) return id; return 'hatch'; };
export const lorryOf = (r: number): string => r < .55 ? 'semi' : r < .85 ? 'semiP' : 'semiT';
