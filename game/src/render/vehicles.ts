// Vehicle and people models from the Blender kit. Fronts face +Z.
import { kit } from '../geo/kit';

export interface Model { id: string; len: number; parts: string[]; gap: number[] }   // articulated vehicles: parts and their distances behind the front
export const PARTS: Record<string, () => ReturnType<typeof kit>> = Object.fromEntries(['hatch', 'sedan', 'suv', 'taxi', 'police', 'van', 'truck', 'tractor', 'trailer', 'mini', 'bus', 'busA', 'busB', 'trolley', 'trolB', 'oldtram', 'tramA', 'tramB', 'tramC', 'trainA', 'trainB', 'trainC', 'ship', 'gondola', 'person', 'person2', 'person3', 'person4', 'bike'].flatMap(n => [n, n + '~']).concat('rotor', 'stop').map(n => [n, () => kit(n)]));
export const MODELS: Record<string, Model> = Object.fromEntries(([
  ['hatch', 4, ['hatch'], [0]], ['sedan', 4.6, ['sedan'], [0]], ['suv', 4.6, ['suv'], [0]], ['taxi', 4.6, ['taxi'], [0]], ['police', 4.6, ['police'], [0]], ['van', 5.2, ['van'], [0]], ['truck', 8.8, ['truck'], [0]], ['semi', 17, ['tractor', 'trailer'], [0, 8]],
  ['mini', 8, ['mini'], [0]], ['szolo', 12, ['bus'], [0]], ['csuklos', 18, ['busA', 'busB'], [0, 8.5]], ['troli', 12, ['trolley'], [0]], ['csukltroli', 18, ['busA', 'trolB'], [0, 8.5]], ['nosztalgia', 13.2, ['oldtram'], [0]], ['modern', 34, ['tramA', 'tramB', 'tramB', 'tramC'], [0, 8.4, 16.4, 24.8]],
  ['elov', 90, ['trainA', 'trainB', 'trainB', 'trainC'], [0, 22.8, 45.6, 68.4]], ['vizibusz', 20, ['ship'], [0]], ['gondola', 3, ['gondola'], [0]], ['m3', 56, [], []], ['m5', 93, [], []], ['person', .5, ['person'], [0]], ['person2', .5, ['person2'], [0]], ['person3', .5, ['person3'], [0]], ['person4', .5, ['person4'], [0]], ['bike', 1.7, ['bike'], [0]],
] as [string, number, string[], number[]][]).map(([id, len, parts, gap]) => [id, { id, len, parts, gap }]));
