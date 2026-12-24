// Economy constants, policies, loans, milestones, district styles and vehicle catalogue.
import type { Good, Mode, Svc, Zone } from './buildings';

export const GOODS: Record<Good, { name: string; price: number; perCapita: number }> = {
  gabona: { name: 'Gabona', price: .8, perCapita: 0 }, fa: { name: 'Fa', price: .9, perCapita: 0 }, erc: { name: 'Érc', price: 1.1, perCapita: 0 }, olaj: { name: 'Olaj', price: 1.6, perCapita: .0004 },
  etel: { name: 'Élelmiszer', price: 2.2, perCapita: .0032 }, butor: { name: 'Bútor', price: 3, perCapita: .0007 }, acel: { name: 'Acél', price: 2.8, perCapita: 0 },
  muanyag: { name: 'Műanyag', price: 3, perCapita: .0003 }, elektronika: { name: 'Elektronika', price: 6, perCapita: .0006 }, gep: { name: 'Gépek, járművek', price: 5, perCapita: .0005 },
};
export const ZONES: Record<Zone, { name: string; short: string; color: string; unlock: number }> = {
  RL: { name: 'Kertvárosi lakóövezet', short: 'Kertváros', color: '#7fc45c', unlock: 0 }, RM: { name: 'Városias lakóövezet', short: 'Városi lakó', color: '#3f9d4a', unlock: 80 },
  RH: { name: 'Nagyvárosi lakóövezet', short: 'Magas lakó', color: '#1f6e3c', unlock: 800 }, CL: { name: 'Helyi kereskedelem', short: 'Helyi bolt', color: '#5aa7e0', unlock: 0 },
  CH: { name: 'Nagy kereskedelem', short: 'Bevásárló', color: '#2765b8', unlock: 500 }, O: { name: 'Irodaövezet', short: 'Iroda', color: '#4cc3c0', unlock: 400 },
  I: { name: 'Ipari övezet', short: 'Ipar', color: '#e0b13a', unlock: 0 }, A: { name: 'Mezőgazdasági övezet', short: 'Mezőgazd.', color: '#b98a4a', unlock: 0 },
};
export const ZONE_IDS = Object.keys(ZONES) as Zone[];
export const SVCS: Record<Svc, { name: string; need: number }> = {
  tuz: { name: 'Tűzvédelem', need: .12 }, rend: { name: 'Rendőrség', need: .12 }, egeszseg: { name: 'Egészségügy', need: .14 }, alap: { name: 'Alapfokú oktatás', need: .12 },
  kozep: { name: 'Középfokú oktatás', need: .08 }, felso: { name: 'Felsőfokú oktatás', need: .06 }, park: { name: 'Pihenés és szabadidő', need: .16 }, temeto: { name: 'Temetkezés', need: .05 },
  szemet: { name: 'Hulladékszállítás', need: .03 }, net: { name: 'Internet', need: .3 },
};
export const SVC_IDS = Object.keys(SVCS) as Svc[];

export type Fx = 'power' | 'water' | 'garbage' | 'hap' | 'crime' | 'fire' | 'soil' | 'noise' | 'car' | 'tourism' | 'edu' | 'land' | 'shop' | 'health' | 'indust' | 'growth' | 'speed' | 'transit';
export interface Policy { id: string; name: string; desc: string; cost: number; perCap?: boolean; unlock: number; fx: Partial<Record<Fx, number>>; district?: boolean }
export const POLICIES: Policy[] = [
  { id: 'takarekos', name: 'Energiatakarékos lámpák', desc: 'Az áramfogyasztás 12%-kal csökken.', cost: .7, perCap: true, unlock: 100, fx: { power: -.12 }, district: true },
  { id: 'viztakarekos', name: 'Víztakarékos csapok', desc: 'A vízfogyasztás 15%-kal csökken.', cost: .6, perCap: true, unlock: 100, fx: { water: -.15 }, district: true },
  { id: 'szelektiv', name: 'Szelektív hulladékgyűjtés', desc: '30%-kal kevesebb hulladék.', cost: 1.2, perCap: true, unlock: 300, fx: { garbage: -.3 }, district: true },
  { id: 'fustjelzo', name: 'Füstjelzők minden házba', desc: 'Feleannyi tűzeset.', cost: .5, perCap: true, unlock: 150, fx: { fire: -.5 }, district: true },
  { id: 'szomszedok', name: 'Szomszédok egymásért', desc: 'Csökkenti a bűnözést.', cost: .4, perCap: true, unlock: 200, fx: { crime: -.25 }, district: true },
  { id: 'csend', name: 'Éjszakai csendrendelet', desc: 'Kevesebb zaj, de gyengébb kereskedelem.', cost: 0, unlock: 400, fx: { noise: -.3, shop: -.06, hap: 1 }, district: true },
  { id: 'fasitas', name: 'Fásítási program', desc: 'Tisztább levegő, szebb utcák.', cost: 1.1, perCap: true, unlock: 300, fx: { soil: -.15, land: 4, hap: 1 }, district: true },
  { id: 'filterek', name: 'Kötelező füstszűrők', desc: '-35% ipari szennyezés, de kisebb termelés.', cost: 0, unlock: 500, fx: { soil: -.35, indust: -.08 }, district: true },
  { id: 'dugodij', name: 'Dugódíj', desc: 'Kevesebben ülnek autóba, a belvárosi boltok panaszkodnak.', cost: -1, perCap: true, unlock: 1500, fx: { car: -.22, shop: -.05, hap: -2 }, district: true },
  { id: 'ingyenbkv', name: 'Ingyenes tömegközlekedés', desc: 'Nincs jegybevétel, de sokkal több az utas.', cost: 0, unlock: 1000, fx: { transit: .12, hap: 2 } },
  { id: 'berlet', name: 'Városi bérlet', desc: 'Ötödével kevesebb a jegybevétel, de az utasok fele annyira nézik az árat, és könnyebben szállnak át.', cost: .2, perCap: true, unlock: 600, fx: { hap: 1 } },
  { id: 'kozbringa', name: 'Közbringa', desc: 'Több kerékpáros, kevesebb autó.', cost: .8, perCap: true, unlock: 800, fx: { car: -.08, hap: 1 }, district: true },
  { id: 'oktatas', name: 'Tanulmányi ösztöndíj', desc: 'Gyorsabban nő a képzettség.', cost: 1.8, perCap: true, unlock: 600, fx: { edu: .4 } },
  { id: 'szures', name: 'Ingyenes szűrővizsgálatok', desc: 'Egészségesebb lakosság.', cost: 1.4, perCap: true, unlock: 500, fx: { health: .15, hap: 1 } },
  { id: 'kampany', name: 'Turisztikai kampány', desc: '+30% látogató.', cost: 25, unlock: 1000, fx: { tourism: .3 } },
  { id: 'kisvall', name: 'Kisvállalkozói támogatás', desc: 'A helyi boltok gyorsabban fejlődnek.', cost: .9, perCap: true, unlock: 250, fx: { shop: .1 }, district: true },
  { id: 'iparpart', name: 'Iparűzési kedvezmény', desc: '+12% ipari termelés, több szennyezés.', cost: 18, unlock: 700, fx: { indust: .12, soil: .1 } },
  { id: 'bolcsode', name: 'Családtámogatás', desc: 'Több gyermek és beköltöző.', cost: 1.6, perCap: true, unlock: 400, fx: { growth: .3, hap: 1 } },
  { id: 'harminc', name: '30-as övezet', desc: 'Lassabb, csendesebb, biztonságosabb utcák.', cost: .1, perCap: true, unlock: 300, fx: { noise: -.2, speed: -.25, hap: 1 }, district: true },
];
export const POLICY = Object.fromEntries(POLICIES.map(p => [p.id, p]));

export const LOANS = [
  { id: 0, name: 'Fejlesztési hitel', sum: 1500, months: 36, rate: .06, unlock: 0 },
  { id: 1, name: 'Városi kötvény', sum: 5000, months: 60, rate: .08, unlock: 1500 },
  { id: 2, name: 'Nemzetközi bankhitel', sum: 18000, months: 96, rate: .11, unlock: 8000 },
];
export const MILESTONES: { pop: number; name: string; bonus: number }[] = [
  { pop: 0, name: 'Telep', bonus: 0 }, { pop: 80, name: 'Tanyavilág', bonus: 150 }, { pop: 250, name: 'Falu', bonus: 250 }, { pop: 500, name: 'Nagyközség', bonus: 400 }, { pop: 1000, name: 'Mezőváros', bonus: 600 },
  { pop: 2000, name: 'Kisváros', bonus: 900 }, { pop: 3500, name: 'Járásszékhely', bonus: 1200 }, { pop: 6000, name: 'Város', bonus: 1800 }, { pop: 10000, name: 'Megyeszékhely', bonus: 2600 },
  { pop: 16000, name: 'Megyei jogú város', bonus: 3600 }, { pop: 25000, name: 'Nagyváros', bonus: 5000 }, { pop: 40000, name: 'Regionális központ', bonus: 8000 }, { pop: 60000, name: 'Metropolisz', bonus: 12000 },
];

export interface Style { id: string; name: string; desc: string; walls: string[]; roofs: string[]; trims: string[]; frames: string[] }
export const STYLES: Style[] = [
  { id: 'vegyes', name: 'Vegyes', desc: 'Minden ház a saját színeit kapja.', walls: [], roofs: [], trims: [], frames: [] },
  { id: 'belvaros', name: 'Régi belváros', desc: 'Meleg vakolatszínek, kő és pala.', walls: ['plaster#e6c98f', 'plaster#d9b27c', 'plaster#e3cfb0', 'plaster#c9a98a', 'stone', 'plaster#b9c0a5'], roofs: ['slate', 'tile_brown'], trims: ['plaster#f4ecda', 'stone'], frames: ['frame_brown', 'white'] },
  { id: 'teglavaros', name: 'Téglaváros', desc: 'Vörös, sárga és sötét tégla.', walls: ['brick_red', 'brick_yellow', 'brick_dark', 'brick_white'], roofs: ['slate', 'seam#4a5157'], trims: ['concrete', 'stone'], frames: ['frame_dark'] },
  { id: 'eszaki', name: 'Északi', desc: 'Fa, fehér vakolat, tiszta vonalak.', walls: ['wood_warm', 'wood_grey', 'plaster#f3f1ec', 'wood_warm#b5583c', 'plaster#40515c'], roofs: ['seam#3d444a', 'slate'], trims: ['white'], frames: ['white', 'frame_dark'] },
  { id: 'mediterran', name: 'Mediterrán', desc: 'Fehér és terrakotta, világos cserép.', walls: ['plaster#f7f1e3', 'plaster#eac9a0', 'plaster#d98e63', 'plaster#f0dcb8', 'plaster#a7c4cc'], roofs: ['tile_light', 'tile_red'], trims: ['white', 'plaster#f7f1e3'], frames: ['blue', 'frame_green', 'white'] },
  { id: 'modern', name: 'Modern', desc: 'Fehér, antracit, fa és üveg.', walls: ['plaster#f3f2ee', 'plaster#3a3f44', 'alu', 'concrete', 'wood_warm'], roofs: ['gravel', 'seam#3a4046'], trims: ['frame_dark', 'white'], frames: ['frame_dark'] },
  { id: 'pasztell', name: 'Pasztell', desc: 'Vidám halvány színek.', walls: ['plaster#f2c6c2', 'plaster#c5dff0', 'plaster#cfe8c9', 'plaster#f6e5a8', 'plaster#d9cdee', 'plaster#f7d9b8'], roofs: ['tile_red', 'slate'], trims: ['white'], frames: ['white'] },
];

export interface Vehicle { id: string; name: string; cap: number; cost: number; upkeep: number; speed: number }
export const VEHICLES: Record<Mode, Vehicle[]> = {
  busz: [{ id: 'mini', name: 'Midibusz', cap: 45, cost: 5, upkeep: .35, speed: 14 }, { id: 'szolo', name: 'Szóló busz', cap: 85, cost: 8, upkeep: .5, speed: 13 }, { id: 'csuklos', name: 'Csuklós busz', cap: 150, cost: 13, upkeep: .75, speed: 12 }],
  troli: [{ id: 'troli', name: 'Trolibusz', cap: 90, cost: 11, upkeep: .4, speed: 13 }, { id: 'csukltroli', name: 'Csuklós troli', cap: 155, cost: 17, upkeep: .6, speed: 12 }],
  villamos: [{ id: 'nosztalgia', name: 'Nosztalgia villamos', cap: 110, cost: 14, upkeep: .7, speed: 11 }, { id: 'modern', name: 'Alacsonypadlós villamos', cap: 220, cost: 30, upkeep: .95, speed: 14 }],
  metro: [{ id: 'm3', name: 'Háromkocsis metró', cap: 450, cost: 55, upkeep: 2, speed: 20 }, { id: 'm5', name: 'Ötkocsis metró', cap: 800, cost: 90, upkeep: 3, speed: 20 }],
  vonat: [{ id: 'elov', name: 'Elővárosi motorvonat', cap: 500, cost: 60, upkeep: 2.2, speed: 26 }],
  hajo: [{ id: 'vizibusz', name: 'Vízibusz', cap: 120, cost: 16, upkeep: .8, speed: 8 }],
  felvono: [{ id: 'gondola', name: 'Kabin', cap: 10, cost: 1.5, upkeep: .08, speed: 7 }],
};
export const MODES: Record<Mode, { name: string; line: string; stop: string; unlock: number; price: number; color: string; station: boolean }> = {
  busz: { name: 'Busz', line: 'buszjárat', stop: 'megálló', unlock: 250, price: 350, color: '#1d4e89', station: false },
  troli: { name: 'Trolibusz', line: 'trolijárat', stop: 'megálló', unlock: 500, price: 350, color: '#b3202c', station: false },
  villamos: { name: 'Villamos', line: 'villamosvonal', stop: 'megálló', unlock: 1000, price: 400, color: '#e0a514', station: false },
  metro: { name: 'Metró', line: 'metróvonal', stop: 'állomás', unlock: 3000, price: 450, color: '#c4252f', station: true },
  vonat: { name: 'Vasút', line: 'vasútvonal', stop: 'pályaudvar', unlock: 2500, price: 600, color: '#2f7a4d', station: true },
  hajo: { name: 'Vízibusz', line: 'hajójárat', stop: 'kikötő', unlock: 1000, price: 500, color: '#2a8fb8', station: true },
  felvono: { name: 'Felvonó', line: 'felvonó', stop: 'állomás', unlock: 2000, price: 600, color: '#8a4fb0', station: true },
};
