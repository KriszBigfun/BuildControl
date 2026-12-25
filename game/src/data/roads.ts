// Road types are cross-sections written as strips, left to right, e.g. "s3 <d3.2 >d3.2 s3".
// Traffic keeps right: strips with ">" run from the first to the second node, "<" the other way.

export type StripKind = 's' | 't' | 'g' | 'p' | 'd' | 'b' | 'c' | 'm' | 'f' | 'r' | 'q' | 'h' | 'n' | 'w' | 'k' | 'x';
export interface Strip { k: StripKind; w: number; dir: -1 | 0 | 1; x: number }   // x: centre offset from the road axis, + is right
export type RoadCat = 'utca' | 'gyujto' | 'fout' | 'kotott' | 'palya' | 'gyalogos';
export const ROAD_CATS: Record<RoadCat, string> = { utca: 'Utcák', gyalogos: 'Gyalogos és kerékpáros', gyujto: 'Gyűjtőutak', fout: 'Főutak és sugárutak', kotott: 'Villamos, busz, vasút', palya: 'Autópályák' };
export const STRIPS: Record<StripKind, { name: string; cost: number; upkeep: number; w: [number, number, number]; dir?: boolean; raised: boolean }> = {
  d: { name: 'Forgalmi sáv', cost: 40, upkeep: .5, w: [2.75, 3.25, 3.75], dir: true, raised: false },
  b: { name: 'Buszsáv', cost: 48, upkeep: .6, w: [3, 3.5, 4], dir: true, raised: false },
  c: { name: 'Kerékpársáv', cost: 22, upkeep: .2, w: [1.25, 1.75, 2.5], dir: true, raised: false },
  p: { name: 'Parkolósáv', cost: 20, upkeep: .2, w: [2, 2.25, 2.5], raised: false },
  x: { name: 'Kanyarodósáv', cost: 40, upkeep: .5, w: [3, 3.25, 3.5], raised: false },
  h: { name: 'Leállósáv', cost: 30, upkeep: .3, w: [1, 2.5, 3], raised: false },
  r: { name: 'Villamospálya (burkolt)', cost: 110, upkeep: 1, w: [3, 3.25, 3.5], dir: true, raised: false },
  q: { name: 'Villamospálya (füves)', cost: 95, upkeep: .9, w: [3, 3.25, 3.5], dir: true, raised: true },
  k: { name: 'Vasúti vágány', cost: 160, upkeep: 1.4, w: [4, 4.5, 5], dir: true, raised: false },
  s: { name: 'Járda', cost: 14, upkeep: .1, w: [1.5, 3, 6], raised: true },
  w: { name: 'Díszburkolat', cost: 30, upkeep: .2, w: [2, 4, 8], raised: false },
  t: { name: 'Fasor', cost: 18, upkeep: .3, w: [1.25, 1.75, 4], raised: true },
  g: { name: 'Zöldsáv', cost: 6, upkeep: .1, w: [.5, 1.5, 6], raised: true },
  f: { name: 'Virágágyás', cost: 24, upkeep: .5, w: [.75, 1.25, 3], raised: true },
  m: { name: 'Elválasztó sziget', cost: 14, upkeep: .1, w: [.5, 1, 3], raised: true },
  n: { name: 'Korlát, zajvédő fal', cost: 45, upkeep: .2, w: [.3, .5, .8], raised: true },
};
export type Surface = 'aszfalt' | 'macskako' | 'terko' | 'murva' | 'fold';
export const SURFACES: Record<Surface, { name: string; mat: string; cost: number; speed: number }> = {
  aszfalt: { name: 'Aszfalt', mat: 'asphalt', cost: 1, speed: 1 }, macskako: { name: 'Macskakő', mat: 'cobble', cost: 1.35, speed: .7 }, terko: { name: 'Térkő', mat: 'pavers', cost: 1.25, speed: .75 },
  murva: { name: 'Murva', mat: 'gravel', cost: .4, speed: .65 }, fold: { name: 'Föld', mat: 'sand#a88a63', cost: .25, speed: .5 },
};
export interface RoadType {
  id: string; name: string; cat: RoadCat; spec: string; strips: Strip[]; surface: Surface; speed: number; unlock: number; custom?: boolean;
  wires: boolean; lamps: 0 | 1 | 2; zone: boolean; walls: boolean;
  width: number; road: [number, number];                       // carriageway bounds (between the kerbs)
  fwd: number; back: number; cap: number; bus: boolean; tram: boolean; rail: boolean; bike: number; walk: boolean; trees: boolean; parking: boolean;
  cost: number; upkeep: number; noise: number;                 // per metre: M Ft
}

export function makeRoad(id: string, name: string, cat: RoadCat, spec: string, o: { speed?: number; surface?: Surface; unlock?: number; wires?: boolean; lamps?: 0 | 1 | 2; zone?: boolean; custom?: boolean } = {}): RoadType {
  const strips: Strip[] = []; let x = 0;
  for (const t of spec.trim().split(/\s+/)) {
    const m = /^([<>]?)([a-z])([\d.]+)$/.exec(t);
    if (!m || !STRIPS[m[2] as StripKind]) throw new Error(`bad strip "${t}" in ${id}`);
    const w = +m[3]; strips.push({ k: m[2] as StripKind, w, dir: m[1] === '<' ? -1 : m[1] === '>' ? 1 : 0, x: x + w / 2 }); x += w;
  }
  const width = x; strips.forEach(s => { s.x -= width / 2; });
  const edge = 'stgfmnw'; let a = 0, b = strips.length - 1;
  if (strips.some(s => !edge.includes(s.k))) { while (edge.includes(strips[a].k)) a++; while (edge.includes(strips[b].k)) b--; }
  const n = (k: string, d?: number) => strips.filter(s => k.includes(s.k) && (d === undefined || s.dir === d || s.dir === 0)).length;
  const surface = o.surface ?? 'aszfalt', sf = SURFACES[surface], speed = Math.round((o.speed ?? 50) * sf.speed);
  const fwd = strips.filter(s => s.k === 'd' && s.dir === 1).length, back = strips.filter(s => s.k === 'd' && s.dir === -1).length;
  const cost = strips.reduce((c, s) => c + STRIPS[s.k].cost * s.w / STRIPS[s.k].w[1] * ('dphxbc'.includes(s.k) ? sf.cost : 1), 0) / 1000 * (cat === 'palya' ? 2.2 : 1) + (o.wires ? .03 : 0);
  return {
    id, name, cat, spec, strips, surface, speed, unlock: o.unlock ?? 0, custom: o.custom, wires: !!o.wires, lamps: o.lamps ?? (width > 17 ? 2 : 1), zone: o.zone ?? cat !== 'palya', walls: strips.some(s => s.k === 'n'),
    width, road: [strips[a].x - strips[a].w / 2, strips[b].x + strips[b].w / 2], fwd, back, cap: 11 * Math.min(3.4, Math.max(.8, (speed / 30) ** .95)) * (strips.some(s => s.k === 'x') ? 1.25 : 1) * (sf.speed < .8 ? .6 : 1),
    bus: n('db') > 0, tram: n('rq') > 0, rail: n('k') > 0, bike: n('c') ? 1 : n('w') ? .6 : 0, walk: n('sw') > 0 || (n('d') > 0 && speed <= 50), trees: n('t') > 0, parking: n('p') > 0,
    cost, upkeep: strips.reduce((c, s) => c + STRIPS[s.k].upkeep * s.w / STRIPS[s.k].w[1], 0) / 1000 * (cat === 'palya' ? 1.6 : 1),
    noise: Math.max(0, (fwd + back) * (speed / 50) * (sf.speed < .8 ? 1.2 : 1) * (strips.some(s => s.k === 'n' && s.w >= .5) ? .5 : 1) * (n('t') ? .85 : 1)),
  };
}

const R = makeRoad;
export const ROADS: RoadType[] = [
  R('foldut', 'Földút', 'utca', 'g1 <d2.75 >d2.75 g1', { surface: 'fold', speed: 40, lamps: 0 }),
  R('murvas', 'Murvás út', 'utca', 'g1 <d3 >d3 g1', { surface: 'murva', speed: 50, lamps: 0 }),
  R('lakoutca', 'Lakóutca', 'utca', 's2.5 <d3 >d3 s2.5', { speed: 40 }),
  R('lako_fas', 'Fasoros lakóutca', 'utca', 's2 t1.75 <d3 >d3 t1.75 s2', { speed: 40 }),
  R('lako_park', 'Lakóutca parkolósávval', 'utca', 's2.5 p2.25 <d3 >d3 p2.25 s2.5', { speed: 40 }),
  R('lako_zold', 'Virágos lakóutca', 'utca', 's2 f1.25 <d3 >d3 f1.25 s2', { speed: 30, unlock: 100 }),
  R('pihenoovezet', 'Lakó-pihenő övezet', 'utca', 't1.5 <d3 >d3 p2.25 t1.5', { surface: 'terko', speed: 25, unlock: 100 }),
  R('macskakoves', 'Macskaköves utca', 'utca', 's2.5 <d3 >d3 s2.5', { surface: 'macskako', speed: 40, unlock: 150 }),
  R('ovarosi', 'Óvárosi köz', 'utca', 's1.5 >d3.25 s1.5', { surface: 'macskako', speed: 30, unlock: 150 }),
  R('egyiranyu', 'Egyirányú utca', 'utca', 's2.5 >d3.5 s2.5', { speed: 40 }),
  R('egyir_park', 'Egyirányú utca parkolással', 'utca', 's2.5 p2.25 >d3.5 p2.25 s2.5', { speed: 40 }),
  R('egyir_kerek', 'Egyirányú utca kerékpársávval', 'utca', 's2.5 <c1.5 >d3.25 >c1.5 s2.5', { speed: 40, unlock: 100 }),
  R('egyir2', 'Kétsávos egyirányú utca', 'utca', 's3 >d3.25 >d3.25 s3', { unlock: 100 }),
  R('iskola', 'Csillapított forgalmú utca', 'utca', 's4 f1 <d2.75 >d2.75 f1 s4', { surface: 'terko', speed: 30, unlock: 200 }),
  R('ipari', 'Ipari út', 'utca', 's1.5 <d3.75 >d3.75 h2.5 s1.5', { speed: 50 }),
  R('uzleti', 'Üzletutca', 'utca', 's5 p2.25 <d3 >d3 p2.25 s5', { speed: 40, unlock: 200 }),

  R('setany', 'Sétálóutca', 'gyalogos', 'w8', { surface: 'terko', speed: 10, unlock: 150 }),
  R('setany_fas', 'Fás sétány', 'gyalogos', 'w4 t2 w4', { surface: 'terko', speed: 10, unlock: 200 }),
  R('korzo', 'Virágos korzó', 'gyalogos', 'w4 f1.5 t2 f1.5 w4', { surface: 'terko', speed: 10, unlock: 400 }),
  R('kerekparut', 'Kerékpárút', 'gyalogos', 'g.5 <c1.5 >c1.5 g.5', { speed: 25, unlock: 100, zone: false }),
  R('zoldfolyoso', 'Zöld folyosó', 'gyalogos', 's2 t2 <c1.75 >c1.75 t2 s2', { speed: 25, unlock: 300, zone: false }),

  R('gyujto', 'Kétsávos gyűjtőút', 'gyujto', 's3 <d3.5 >d3.5 s3'),
  R('gyujto_fa', 'Fasoros gyűjtőút', 'gyujto', 's2.5 t1.75 <d3.5 >d3.5 t1.75 s2.5'),
  R('gyujto_ker', 'Gyűjtőút kerékpársávval', 'gyujto', 's3 <c1.75 <d3.25 >d3.25 >c1.75 s3', { unlock: 100 }),
  R('gyujto_kozep', 'Gyűjtőút kanyarodósávval', 'gyujto', 's3 <d3.25 x3.25 >d3.25 s3', { unlock: 200 }),
  R('gyujto_busz', 'Gyűjtőút buszsávval', 'gyujto', 's3 <b3.5 <d3.25 >d3.25 >b3.5 s3', { unlock: 300 }),
  R('gyujto_troli', 'Trolivonalas gyűjtőút', 'gyujto', 's3 t1.5 <d3.5 >d3.5 t1.5 s3', { wires: true, unlock: 500 }),
  R('gyujto_teljes', 'Teljes értékű utca', 'gyujto', 's3 t1.5 <c1.75 p2.25 <d3 >d3 p2.25 >c1.75 t1.5 s3', { speed: 40, unlock: 400 }),
  R('egyir3', 'Háromsávos egyirányú út', 'gyujto', 's3 >d3.25 >d3.25 >d3.25 s3', { unlock: 500 }),
  R('harom', 'Aszimmetrikus út (2+1)', 'gyujto', 's3 <d3.25 >d3.25 >d3.25 s3', { unlock: 400 }),

  R('negy', 'Négysávos főút', 'fout', 's3 <d3.25 <d3.25 >d3.25 >d3.25 s3', { speed: 60, unlock: 300 }),
  R('negy_fa', 'Négysávos út fás elválasztóval', 'fout', 's3 <d3.25 <d3.25 t2.5 >d3.25 >d3.25 s3', { speed: 60, unlock: 300 }),
  R('negy_park', 'Négysávos út parkolással', 'fout', 's3.5 p2.25 <d3.25 <d3.25 >d3.25 >d3.25 p2.25 s3.5', { unlock: 400 }),
  R('negy_busz', 'Négysávos út buszsávval', 'fout', 's3 <b3.5 <d3.25 <d3.25 m1 >d3.25 >d3.25 >b3.5 s3', { unlock: 700 }),
  R('negy_ker', 'Négysávos út kerékpárúttal', 'fout', 's3 <c1.75 g1 <d3.25 <d3.25 m1 >d3.25 >d3.25 g1 >c1.75 s3', { unlock: 700 }),
  R('negy_troli', 'Négysávos trolivonal', 'fout', 's3 t1.75 <d3.25 <d3.25 >d3.25 >d3.25 t1.75 s3', { wires: true, unlock: 900 }),
  R('egyir4', 'Négysávos egyirányú főút', 'fout', 's3 >d3.25 >d3.25 >d3.25 >d3.25 s3', { speed: 60, unlock: 900 }),
  R('hat', 'Hatsávos főút', 'fout', 's3 <d3.25 <d3.25 <d3.25 m1.5 >d3.25 >d3.25 >d3.25 s3', { speed: 70, unlock: 1500 }),
  R('hat_fa', 'Hatsávos út fasorral', 'fout', 's3 t2 <d3.25 <d3.25 <d3.25 t3 >d3.25 >d3.25 >d3.25 t2 s3', { speed: 60, unlock: 1800 }),
  R('hat_busz', 'Hatsávos út buszsávval', 'fout', 's3 <b3.5 <d3.25 <d3.25 <d3.25 m1.5 >d3.25 >d3.25 >d3.25 >b3.5 s3', { speed: 60, unlock: 2500 }),
  R('nyolc', 'Nyolcsávos főút', 'fout', 's3 <d3.25 <d3.25 <d3.25 <d3.25 f2 >d3.25 >d3.25 >d3.25 >d3.25 s3', { speed: 70, unlock: 5000 }),
  R('sugarut', 'Sugárút', 'fout', 's4 t2.5 p2.25 <d3.25 <d3.25 >d3.25 >d3.25 p2.25 t2.5 s4', { unlock: 1200 }),
  R('rakpart', 'Rakpart', 'fout', 's2.5 <d3.25 >d3.25 <c1.5 >c1.5 t2 w5', { unlock: 600 }),

  R('villamos_utca', 'Villamosos utca', 'kotott', 's3 <d3.25 <r3.25 >r3.25 >d3.25 s3', { unlock: 1000 }),
  R('villamos_fuves', 'Villamosos út füves pályával', 'kotott', 's3 <d3.25 g1 <q3.25 >q3.25 g1 >d3.25 s3', { unlock: 1200 }),
  R('villamos_setany', 'Villamosos sétálóutca', 'kotott', 'w4 <r3.25 >r3.25 w4', { surface: 'terko', speed: 25, unlock: 1500 }),
  R('korut', 'Nagykörút', 'kotott', 's4 t1.5 <d3.25 <d3.25 <q3.25 >q3.25 >d3.25 >d3.25 t1.5 s4', { unlock: 2000 }),
  R('villamospalya', 'Önálló villamospálya', 'kotott', 'g.75 <q3.25 >q3.25 g.75', { speed: 60, unlock: 1000, zone: false, lamps: 0 }),
  R('buszut', 'Buszfolyosó', 'kotott', 's2.5 <b3.5 >b3.5 s2.5', { speed: 60, unlock: 800 }),
  R('vasut1', 'Egyvágányú vasút', 'kotott', 'g.5 k5 g.5', { speed: 120, unlock: 1500, zone: false, lamps: 0 }),
  R('vasut2', 'Kétvágányú vasút', 'kotott', 'g.5 <k4.5 >k4.5 g.5', { speed: 160, unlock: 2000, zone: false, lamps: 0 }),

  R('autout', 'Autóút', 'palya', 'n.4 h1.5 <d3.75 >d3.75 h1.5 n.4', { speed: 100 }),
  R('ap2', 'Autópálya 2×2 sáv', 'palya', 'n.4 h2.5 <d3.75 <d3.75 m1.5 >d3.75 >d3.75 h2.5 n.4', { speed: 130 }),
  R('ap3', 'Autópálya 2×3 sáv', 'palya', 'n.4 h2.5 <d3.75 <d3.75 <d3.75 m2 >d3.75 >d3.75 >d3.75 h2.5 n.4', { speed: 130, unlock: 3000 }),
  R('ap_zaj', 'Zajvédett autópálya', 'palya', 'n.8 h2.5 <d3.75 <d3.75 m1.5 >d3.75 >d3.75 h2.5 n.8', { speed: 110, unlock: 2500 }),
  R('ap_egy', 'Egyirányú autópálya', 'palya', 'n.4 >d3.75 >d3.75 h2.5 n.4', { speed: 130 }),
  R('lehajto', 'Le- és felhajtó', 'palya', 'n.4 >d3.75 h1.5 n.4', { speed: 70 }),
];
/** Rings of roundabouts, driven round with the island on the left. They come with the junction, not from the road menu. */
export const RINGS: RoadType[] = [
  R('kor_1', 'Körforgalom, egy sáv', 'gyujto', 'g1 >d5 s2.5', { speed: 30, zone: false, lamps: 1 }),
  R('kor_2', 'Körforgalom, két sáv', 'gyujto', 'g1 >d4 >d4 s2.5', { speed: 35, zone: false, lamps: 1 }),
  R('kor_ap', 'Körforgalom csomópontban', 'gyujto', 'g1 >d4 >d4 g1', { speed: 45, zone: false, lamps: 1 }),
];
export const ROAD: Record<string, RoadType> = Object.fromEntries([...ROADS, ...RINGS].map(r => [r.id, r]));

/** Registers (or replaces) a type made in the road designer. */
export function addCustomRoad(id: string, name: string, spec: string, o: { speed: number; surface: Surface; wires: boolean }): RoadType {
  const r = R(id, name, 'utca', spec, { ...o, custom: true });
  const i = ROADS.findIndex(q => q.id === id);
  if (i >= 0) ROADS[i] = r; else ROADS.push(r);
  return ROAD[id] = r;
}
