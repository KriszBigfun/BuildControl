// What a person looks like: body, clothes and colours drawn from one number, so that the same person always looks the same.
export type Sex = 'f' | 'n';
/** Colours are 24-bit numbers with red in the lowest byte; `k` is the height compared with the model. */
export interface Look { m: string; top: string; skin: number; hair: number; bottom: number; accent: number; k: number; /** face, hair or hat, glasses and how stout: drawn from the rest where they are not given */ face?: string; cut?: string; specs?: string; girth?: number }
export interface Who { seed: number; sex: Sex; age: number; /** what they are dressed for */ as?: 'munka' | 'iroda' | 'sport' | 'szabad'; /** clothes change from day to day, within what they like */ day?: number; /** made by the player */ fix?: Look }

export const hex = (c: string) => parseInt(c.slice(1, 3), 16) + parseInt(c.slice(3, 5), 16) * 256 + parseInt(c.slice(5, 7), 16) * 65536;
export const SKIN = ['#f3cfb3', '#ecc0a0', '#dfb193', '#d0a081', '#b78a6c', '#916952', '#694836'], HAIR = ['#17120f', '#2b1c13', '#46301f', '#6a4a2c', '#8f6a3c', '#c49a58', '#dcc089', '#7d3a1e'], GREY = ['#8d8b88', '#b5b3af', '#d9d7d2', '#efeeea'];
export const TOPS = ['#2f3e55', '#5b6b7d', '#8a949c', '#ece9e1', '#d8cbb3', '#a98f6d', '#6e7a55', '#47614f', '#7c2f35', '#b34a3c', '#d9793f', '#e2b04a', '#4f7fae', '#8db2cf', '#5d4a72', '#c58a9c', '#24272c', '#3b7d78', '#ffffff', '#c9d6c4'];
export const BOTTOMS = ['#26334a', '#34486a', '#4c6485', '#1f2227', '#4a4d52', '#8b8069', '#b9a98a', '#5a4634', '#3d4a3c', '#6f7681'], ACCENTS = ['#a8322d', '#d9a441', '#2f5f8f', '#e6e1d6', '#3f6b52', '#7a4a2e', '#8a4f7d', '#1f2125', '#c96f4a', '#6fa3b8'];
const SUITS = ['#232a38', '#2d2f34', '#4a505a', '#3a3230', '#5d5a55', '#28384a'];
/** Repeatable draws from a seed. */
export function draws(seed: number) { let a = (Math.imul(seed ^ 0x5bd1e995, 0x9e3779b1) ^ 0x2545f491) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export const FACES_M = ['m1', 'm2', 'm3', 'm4', 'm5', 'mo'], FACES_W = ['w1', 'w2', 'w3', 'w4', 'wo'], CUTS_M = ['rovid', 'oldalt', 'nyirt', 'kopasz', 'gondor', 'sapka', 'baseball'], CUTS_W = ['hosszu', 'hullam', 'felhosszu', 'bubi', 'lofarok', 'konty', 'fiusrovid', 'dauer'];
export interface Features { face: string; cut: string; specs: string; girth: number }
const known = new WeakMap<Look, Features>();
/** Face, hair, glasses and build of somebody; older saved games know only their clothes. */
export function features(k: Look): Features {
  let f = known.get(k); if (f) return f; const r = draws((k.skin ^ Math.imul(k.hair, 31)) + Math.round(k.k * 977)), kid = k.m[0] === 'k', w = k.m[0] === 'w', old = /old$/.test(k.m), pick = (L: string[], u = r()) => L[Math.min(L.length - 1, Math.floor(u * L.length))];
  f = { face: k.face ?? (kid ? (k.m === 'k_girl' ? 'k2' : 'k1') : old ? (w ? 'wo' : 'mo') : pick(w ? FACES_W.slice(0, 4) : FACES_M.slice(0, 5))), cut: k.cut ?? (k.m === 'm_work' ? 'sisak' : kid ? (k.m === 'k_girl' ? (r() < .6 ? 'copfok' : 'hosszu') : 'kisfiu') : w ? pick(CUTS_W.slice(0, old ? 8 : 7), old ? .4 + r() * .6 : r()) : pick(CUTS_M.slice(0, 5))), specs: k.specs ?? '', girth: k.girth ?? 1 }; known.set(k, f); return f;
}
/** cold: 0 in summer .. 1 in deep winter. */
export function look(w: Who, cold = 0): Look {
  if (w.fix) return dressed(w.fix, w.as, cold);
  const r = draws(w.seed), pick = <T>(L: readonly T[], u = r()) => L[Math.min(L.length - 1, Math.floor(u * L.length))], f = w.sex === 'f', a = w.age, taste = r(), skin = pick(SKIN, r() ** 1.9), hairU = r(), tall = r(), top0 = r(), bot0 = r(), acc0 = r(), feel = r(), style = STYLE[Math.floor(r() * STYLE.length)], q = draws(w.seed + (w.day ?? 0) % 6 * 104729), topU = w.day === undefined ? top0 : q(), botU = w.day === undefined ? bot0 : (bot0 + q() * .35) % 1, accU = w.day === undefined ? acc0 : (acc0 + q() * .25) % 1;
  const hair = a > 74 || (a > 56 && hairU < (a - 50) / 26) ? pick(GREY, (a - 52) / 40 * .7 + hairU * .3) : pick(HAIR, a < 14 ? .3 + hairU * .65 : hairU), chilly = cold + (feel - .5) * .35;
  let m: string, bottom = pick(BOTTOMS, botU), top = w.day === undefined ? pick(TOPS, topU) : pick(style, topU);
  if (a < 14) m = f ? 'k_girl' : 'k_boy';
  else if (w.as === 'munka') m = f ? (chilly > .5 ? 'w_coat' : 'w_jeans') : 'm_work';
  else if (w.as === 'iroda') { m = f ? (chilly > .55 ? 'w_coat' : 'w_office') : (chilly > .6 ? 'm_coat' : taste < .7 ? 'm_suit' : 'm_shirt'); bottom = pick(SUITS, botU); if (m === 'm_suit' || m === 'w_office') top = '#eef0f1'; }
  else if (w.as === 'sport') m = f ? 'w_sport' : chilly > .45 ? 'm_hood' : 'm_shorts';
  else if (chilly > .62) m = f ? (taste < .6 ? 'w_coat' : 'w_knit') : taste < .55 ? 'm_puffer' : taste < .8 || a > 45 ? 'm_coat' : 'm_hood';
  else if (a > 64) m = f ? (taste < .8 ? 'w_old' : 'w_coat') : taste < .68 ? 'm_old' : taste < .85 ? 'm_shirt' : 'm_coat';
  else if (chilly > .34) m = f ? pick(['w_knit', 'w_jeans', 'w_coat', 'w_knit'], taste) : pick(['m_shirt', 'm_hood', 'm_shirt', 'm_coat', 'm_hood'], a > 42 ? taste * .5 : taste);
  else m = f ? pick(a < 30 ? ['w_jeans', 'w_dress', 'w_jeans', 'w_sport', 'w_dress'] : ['w_jeans', 'w_dress', 'w_office', 'w_dress', 'w_knit'], taste) : pick(a < 30 ? ['m_tee', 'm_hood', 'm_shorts', 'm_tee', 'm_tee'] : ['m_tee', 'm_shirt', 'm_shirt', 'm_shorts', 'm_tee', 'm_suit'], taste);
  if (m === 'm_suit') bottom = pick(SUITS, botU);
  const k = a < 14 ? .56 + a * .021 + tall * .03 : (f ? .945 : 1) * (.955 + tall * .09) * (a > 70 ? .97 : 1); // features come from draws of their own, so that known people keep their colours
  const z = draws(w.seed ^ 0x1f83d9ab), kid = a < 14, face = kid ? (f ? 'k2' : 'k1') : a > 60 ? (f ? 'wo' : 'mo') : pick(f ? FACES_W.slice(0, 4) : FACES_M.slice(0, 5), z()), h0 = z(), hat = z(), own = f ? pick(kid ? ['copfok', 'copfok', 'hosszu', 'lofarok'] : a > 60 ? ['dauer', 'dauer', 'konty', 'bubi', 'fiusrovid'] : a > 40 ? ['bubi', 'felhosszu', 'hullam', 'konty', 'fiusrovid', 'lofarok'] : ['hosszu', 'hullam', 'felhosszu', 'lofarok', 'konty', 'bubi', 'hosszu', 'fiusrovid'], h0) : pick(kid ? ['kisfiu', 'kisfiu', 'rovid', 'gondor'] : a > 58 ? ['kopasz', 'oldalt', 'nyirt', 'kopasz', 'rovid'] : ['rovid', 'oldalt', 'nyirt', 'rovid', 'gondor', 'oldalt', 'kopasz'], h0);
  const cut = m === 'm_work' ? 'sisak' : cold > .5 && hat < .42 && w.as !== 'iroda' ? 'sapka' : !f && w.as !== 'iroda' && cold < .5 && a < 45 && hat < .13 ? 'baseball' : f && w.as === 'sport' && !kid ? 'lofarok' : own, specs = z() < (a > 60 ? .5 : kid ? .08 : .2) ? (z() < .55 ? 'szogletes' : 'kerek') : '', girth = kid ? 1 : .94 + z() * .13 + (z() < .18 ? .08 : 0) + (a > 45 ? .03 : 0);
  return { m, top, face, cut, specs, girth, skin: hex(skin), hair: hex(hair), bottom: hex(bottom), accent: hex(m === 'm_work' ? pick(['#f2c230', '#f4f4f0', '#2f6fb5'], accU) : pick(ACCENTS, accU)), k };
}
/** Clothes that go together: every person keeps to one of these. */
const STYLE: string[][] = [['#2f3e55', '#5b6b7d', '#8a949c', '#24272c', '#ece9e1'], ['#ece9e1', '#d8cbb3', '#a98f6d', '#c9d6c4', '#ffffff'], ['#6e7a55', '#47614f', '#a98f6d', '#3b7d78', '#d8cbb3'], ['#b34a3c', '#d9793f', '#e2b04a', '#7c2f35', '#ece9e1'], ['#4f7fae', '#8db2cf', '#ffffff', '#2f3e55', '#3b7d78'], ['#5d4a72', '#c58a9c', '#ece9e1', '#24272c', '#7c2f35'], ['#24272c', '#2f3e55', '#24272c', '#7c2f35', '#5b6b7d'], ['#e2b04a', '#c58a9c', '#8db2cf', '#d9793f', '#c9d6c4']];
/** The player's own character changes clothes for work, sport and winter but keeps the chosen colours. */
function dressed(k: Look, as: Who['as'], cold: number): Look { const f = k.m[0] === 'w'; if (as === 'sport') return { ...k, m: f ? 'w_sport' : 'm_shorts' }; if (as === 'munka') return { ...k, m: f ? 'w_jeans' : 'm_work', cut: f ? k.cut : 'sisak' }; if (cold > .62 && !/coat|puffer|hood|knit/.test(k.m)) return { ...k, m: f ? 'w_coat' : 'm_coat' }; return k; }
/** Somebody or other: ages and outfits as they are out on the streets at that hour. */
export function anyone(seed: number, hour = 12, weekend = false): Who {
  const r = draws(seed ^ 0x3c6ef372), sex: Sex = r() < .5 ? 'f' : 'n', u = r(), v = r(), school = !weekend && ((hour > 6.8 && hour < 8.2) || (hour > 13.5 && hour < 16.5)), late = hour > 20 || hour < 6, kid = late ? .02 : school ? .28 : weekend ? .18 : hour > 8.2 && hour < 13.5 ? .04 : .14, old = late ? .04 : !weekend && hour > 8.5 && hour < 15 ? .38 : .2;
  const age = u < kid ? 5 + v * 9 : u < kid + old ? 62 + v * 24 : 15 + v ** 1.15 * 47, busy = !weekend && hour > 6 && hour < 18.5, w = r(); return { seed, sex, age, as: age < 18 || age > 66 ? 'szabad' : busy && w < .3 ? 'iroda' : busy && w < .42 ? 'munka' : w > .9 ? 'sport' : 'szabad' };
}
