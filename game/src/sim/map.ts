// Terrain: a flat buildable plain at height 0 cut by water, ringed by hills. Everything is a pure function of the map id.
export const SIZE = 3072, HALF = SIZE / 2, WATER_Y = -4.5;
export type MapId = 'folyo' | 'sziget' | 'to' | 'delta';
export const MAPS: Record<MapId, { name: string; desc: string }> = {
  folyo: { name: 'Folyóvölgy', desc: 'Széles folyó szeli ketté a síkságot. A kampány helyszíne.' },
  sziget: { name: 'Szigetváros', desc: 'A folyó kettéágazik, középen nagy sziget várja a hidakat.' },
  to: { name: 'Tópart', desc: 'Nagy tó és sok összefüggő építési terület.' },
  delta: { name: 'Folyótorkolat', desc: 'Három folyóág, vízibuszra termett város.' },
};
const hash = (x: number, y: number) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export function noise(x: number, y: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), f = (t: number) => t * t * (3 - 2 * t), u = f(x - xi), v = f(y - yi);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const fbm = (x: number, y: number, o = 4) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 17.7; y = y * 2.03 - 9.1; a *= .5; } return s; };
const smooth = (a: number, b: number, t: number) => { t = Math.min(1, Math.max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t); };

const river = (x: number, z: number, base: number, amp: number, len: number, w: number, ph = 0) => Math.abs(x - base - amp * Math.sin(z / len + ph) - amp * .3 * Math.sin(z / len * 2.3 + 1 + ph)) - w * (1 + .16 * Math.sin(z / 310 + ph));
/** Signed distance to the shore in metres; negative is water. */
export function shore(map: MapId, x: number, z: number): number {
  if (map === 'folyo') return river(x, z, 330, 150, 520, 92);
  if (map === 'sziget') return Math.min(river(x, z, -20 - 420 * Math.exp(-((z / 620) ** 2)), 60, 480, 78), river(x, z, 20 + 420 * Math.exp(-((z / 620) ** 2)), 60, 480, 78, .5));
  if (map === 'to') return Math.min(Math.hypot((x - 620) / 1.25, z + 260) - 470 - 50 * Math.sin(Math.atan2(z + 260, x - 620) * 5) + 24 * Math.sin(Math.atan2(z + 260, x - 620) * 11), river(x, z, 640, 90, 400, 38));
  return Math.min(river(x, z, -640, 110, 460, 60), river(x, z, 120, 130, 540, 66, 1.4), river(x, z, 820, 90, 430, 54, 2.6));
}
export function height(map: MapId, x: number, z: number): number {
  const s = shore(map, x, z), r = Math.max(Math.abs(x), Math.abs(z));
  let h = s < 14 ? -13 * smooth(14, -26, s) : 0;
  const out = smooth(HALF + 30, HALF + 1000, r) * (x < -HALF ? smooth(45, 420, Math.min(Math.abs(z - 160), Math.abs(z + 560))) : 1);   // valley floors for the motorway and the railway
  if (out > 0) h += out * smooth(20, 260, s) * (40 + 330 * fbm(x / 900 + 5, z / 900 - 3, 5) * fbm(x / 2300, z / 2300, 2) * 2.2);
  return h;
}
export const inMap = (x: number, z: number, m = 0) => Math.abs(x) < HALF - m && Math.abs(z) < HALF - m;
