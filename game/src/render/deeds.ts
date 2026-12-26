// What people really do with the things at home, step by step: open the fridge, chop, fry, serve, carry the plate to the table, eat, wash up.
import type { Thing } from '../sim/sims';
import { DO } from './rig';

export interface Spot { /** in front of the thing */ x: number; z: number; /** using it */ ux: number; uy: number; uz: number; dx: number; dz: number; pose: number; amp?: number; via?: [number, number]; thing?: Thing; /** points between the front and the place of use: through the door of the shower */ path?: [number, number][] }
/** right hand, left hand, both hands, on the head, or a place in the room with a turn */
export type Where = 'j' | 'b' | 'k' | 'fej' | [number, number, number, number];
/** Size along x, y and z, or one for all; u runs from 0 to 1 during the step. */
export interface Prop { what: string; at: Where; size?: (u: number) => number | [number, number, number]; /** seen on the way too */ way?: boolean; from?: number; to?: number }
export interface Fx { kind: 'goz' | 'zuhany' | 'csap' | 'ontoz'; at: [number, number, number]; to?: number; k?: number; from?: number }
export interface Beat { spot: Spot; /** Share of the time that is left over from the steps with a fixed length. */ w?: number; /** Seconds. */ sec?: number; open?: 'huto' | 'zuhany'; props?: Prop[]; fx?: Fx[]; /** how they walk there */ way?: number; robe?: boolean; /** behind the curtain */ hidden?: boolean; screen?: boolean }

type Own = Record<Thing, number>;
export interface Rooms { own: Own; /** The simple way of doing it. */ spot(id: string): Spot | null; use(t: Thing, front: [number, number], spot: [number, number, number], face: [number, number], pose: number, amp?: number): Spot; at(t: Thing, x: number, z: number): [number, number] }
const ramp = (a: number, b: number) => (u: number) => Math.min(1, Math.max(0, (u - a) / (b - a)));
/** Heights of worktop, table and wash basin. */
const TOP = .906, TABLE = [.742, .746, .761], BASIN = [.84, .93, .93], TAP = [.95, 1.04, 1.04];
/** Where the doors hang: the hinge in front of the piece, and how far they open. */
export const HINGE: Record<string, [number, number, number]> = { huto1: [.276, .27, 1.75], huto2: [.298, .275, 1.75], huto3: [.458, .295, 1.8], zuhany2: [.46, .464, 1.65], zuhany3: [.675, .475, 1.7] };

export function script(id: string, R: Rooms): Beat[] {
  const n = (t: Thing) => Math.max(1, R.own[t]), base = R.spot(id); if (!base) return [];
  const world = (t: Thing, x: number, y: number, z: number, turn = 0): [number, number, number, number] => { const [a, b] = R.at(t, x, z); return [a, y, b, turn]; }, spot3 = (t: Thing, x: number, y: number, z: number): [number, number, number] => { const [a, b] = R.at(t, x, z); return [a, y, b]; };
  const counter = (x: number, pose: number) => R.use('tuzhely', [x, .56], [x, 0, .55], [0, -1], pose), PAN: [number, number, number] = [-.46, TOP + (R.own.tuzhely < 2 ? .032 : .008), .125], pan = world('tuzhely', ...PAN, .62), SINK = spot3('tuzhely', .55, .915, .03);
  switch (id) {
    case 'falat': { const k = n('huto'), x = k === 3 ? .02 : -.16, f = R.use('huto', [x, .90], [x, 0, .86], [.12, -1], DO.nyit); return [{ spot: f, sec: 1.0, open: 'huto' }, { spot: { ...f, pose: DO.kivesz }, sec: 2.2, open: 'huto', props: [{ what: 'sandwich', at: 'j', from: .55 }] }, { spot: { ...R.use('huto', [x - .02, 1.05], [x - .02, 0, 1.0], [.25, 1], DO.harap), thing: 'huto' }, w: 1, props: [{ what: 'sandwich', at: 'j', size: u => [1, 1, 1 - .75 * u], way: true }] }]; }
    case 'foz': { const k = n('huto'), x = k === 3 ? .02 : -.16, f = R.use('huto', [x, .90], [x, 0, .86], [.12, -1], DO.nyit);
      return [{ spot: f, sec: .9, open: 'huto' }, { spot: { ...f, pose: DO.kivesz }, sec: 2.2, open: 'huto', props: [{ what: 'repa', at: 'j', from: .5 }] },
        { spot: counter(.09, DO.vag), w: .30, props: [{ what: 'kes', at: 'j' }, { what: 'repa', at: world('tuzhely', .05, TOP + .023, .06), size: u => [1 - .8 * u, 1, 1] }, { what: 'szeletek', at: world('tuzhely', .16, TOP + .023, .02), size: u => [.35 + .65 * u, .4 + .6 * u, .35 + .65 * u] }, { what: 'serpenyo', at: pan }] },
        { spot: counter(-.44, DO.foz), w: .50, props: [{ what: 'ladle', at: 'j' }, { what: 'serpenyo', at: pan }, { what: 'szeletek', at: [pan[0], pan[1] + .008, pan[2], 1], size: u => u < .45 ? [1.2, .8, 1.2] : 0 }, { what: 'etel', at: [pan[0], pan[1] + .006, pan[2], 0], size: u => u < .45 ? 0 : [1.12, 1, 1.12] }], fx: [{ kind: 'goz', at: [pan[0], pan[1] + .06, pan[2]], k: 1, from: .08 }] },
        { spot: counter(-.36, DO.tal), w: .20, props: [{ what: 'ladle', at: 'j' }, { what: 'serpenyo', at: pan }, { what: 'etel', at: [pan[0], pan[1] + .006, pan[2], 0], size: u => 1.12 * (1 - ramp(.15, .8)(u)) }, { what: 'tanyer', at: world('tuzhely', -.21, TOP, .17) }, { what: 'etel', at: world('tuzhely', -.21, TOP + .007, .17), size: u => ramp(.2, .85)(u) }], fx: [{ kind: 'goz', at: [pan[0], pan[1] + .05, pan[2]], k: .5 }] }]; }
    case 'eszik': { const k = n('asztal'), T = TABLE[k - 1], p: [number, number, number, number] = [base.ux + base.dx * .37, T, base.uz + base.dz * .37, 0], turn = Math.atan2(-base.dx, -base.dz), food: Prop[] = [{ what: 'tanyer', at: 'k', way: true }, { what: 'etel', at: 'k', way: true }];
      return [{ spot: counter(-.21, DO.visz), sec: .7, props: food }, { spot: base, way: DO.visz, w: 1, props: [...food.map(q => ({ ...q, to: -1 })), { what: 'terit', at: [p[0], T, p[2], turn] }, { what: 'tanyer', at: p, from: 0 }, { what: 'etel', at: [p[0], T + .007, p[2], .4], from: 0, size: u => Math.max(.0, 1 - u * 1.04) ** .6 }], fx: [{ kind: 'goz', at: [p[0], T + .03, p[2]], k: .3, to: .45 }] },
        { spot: counter(.55, DO.mosogat), way: DO.visz, sec: 3.4, props: [{ what: 'tanyer', at: 'k', way: true, to: -1 }, { what: 'tanyer', at: 'b' }], fx: [{ kind: 'csap', at: [SINK[0], 1.165, SINK[2] - .005], to: .92 }] }]; }
    case 'zuhany': { const k = n('zuhany'), mat = R.use('zuhany', [k === 3 ? -.10 : -.24, .98], [k === 3 ? -.10 : -.24, 0, .96], [.3, -1], DO.nyit), door: [number, number] = [[.12, .20, .37][k - 1], .46], path: [number, number][] = [R.at('zuhany', door[0], door[1] + .22), R.at('zuhany', door[0], door[1] - .06)], hx = k === 3 ? .22 : 0, hz = k === 1 ? -.20 : k === 2 ? -.16 : -.175, inn: Spot = { ...base, x: mat.x, z: mat.z, path };
      return [{ spot: mat, sec: 1.0, open: 'zuhany' }, { spot: inn, w: 1, hidden: true, robe: true, fx: [{ kind: 'zuhany', at: spot3('zuhany', hx, k === 1 ? 2.0 : k === 2 ? 1.99 : 2.13, hz), k: k === 1 ? .05 : k === 2 ? .09 : .13 }, { kind: 'goz', at: spot3('zuhany', 0, k === 1 ? 1.75 : 1.9, 0), k: 2 }] }, { spot: { ...mat, dx: -mat.dx, dz: -mat.dz, pose: DO.torol }, sec: 3.2, open: 'zuhany', robe: true, props: [{ what: 'torolkozo', at: 'fej' }], fx: [{ kind: 'goz', at: spot3('zuhany', 0, 1.7, .1), k: 1, to: .7 }] }]; }
    case 'mosdo': { const k = n('mosdo'), x = k === 3 ? -.34 : 0, tap = spot3('mosdo', x, TAP[k - 1], -.035); return [{ spot: { ...base, pose: DO.fogmos }, w: .6, props: [{ what: 'fogkefe', at: 'j' }] }, { spot: base, w: .4, fx: [{ kind: 'csap', at: tap, k: BASIN[k - 1] - .06, to: .9 }] }]; }
    case 'alszik': case 'szundit': { const k = n('agy'), edge = [.5, .82, 1.0][k - 1], top = [.43, .52, .60][k - 1]; return [{ spot: { ...R.use('agy', [-edge - .2, .1], [-edge + .16, top - .43, .1], [-1, 0], DO.ul), thing: 'agy' }, sec: 1.4 }, { spot: base, w: 1 }]; }
    case 'tv': case 'pihen': case 'heverek': return id === 'heverek' ? [{ spot: base, w: 1 }] : [{ spot: { ...base, pose: DO.tavka }, sec: 1.8, props: [{ what: 'tavka', at: 'j' }] }, { spot: base, w: 1, screen: true }];
    case 'hirek': case 'jatek': case 'level': return [{ spot: base, w: 1, screen: true }];
    case 'beszed': return [{ spot: base, w: 1, props: [{ what: 'papir', at: 'b' }] }];
    case 'edz': { const k = R.own.edzo; if (k === 3) return [{ spot: base, w: 1 }]; const pair: Prop[] = [{ what: 'sulyzo', at: 'j' }, { what: 'sulyzo', at: 'b' }]; return k === 2 ? [{ spot: { ...base, pose: DO.emel }, w: .6, props: pair }, { spot: { ...base, pose: DO.edz }, w: .4 }] : [{ spot: base, w: .4 }, { spot: { ...R.use('edzo', [0, .4], [.12, .012, 0], [-1, 0], DO.fekvo) }, w: .35 }, { spot: { ...base, pose: DO.nyujt }, w: .25 }]; }
    case 'locsol': { const k = n('noveny'), L: [number, number][] = k === 1 ? [[0, -1]] : [[.50, -.87], [.86, -.50], [.97, -.22]].slice(0, k) as [number, number][], out: Beat[] = [{ spot: counter(.55, DO.mosogat), sec: 1.6, props: [{ what: 'ontozo', at: [SINK[0], .985, SINK[2] + .02, 0] }], fx: [{ kind: 'csap', at: [SINK[0], 1.165, SINK[2] - .005], k: 1.0 }] }];
      for (const f of L) out.push({ spot: R.use('noveny', [k > 1 ? -.54 : 0, .72], [k > 1 ? -.46 : 0, 0, k > 1 ? .60 : .66], f, DO.ontoz), w: 1 / L.length, props: [{ what: 'ontozo', at: 'j', way: true }], fx: [{ kind: 'ontoz', at: [0, 0, 0], from: .1, to: .92 }] }); return out; }
    default: return [{ spot: base, w: 1 }];
  }
}
/** Which step it is and how far that has got. `left` is how much of the time that is not spent on fixed steps has gone, 0..1. */
export function stepOf(B: Beat[], i: number, sec: number, gone: number): { next: boolean; u: number } {
  const b = B[i]; if (!b) return { next: false, u: 0 }; if (b.sec) return { next: sec >= b.sec && i < B.length - 1, u: Math.min(1, sec / b.sec) };
  let a = 0, all = 0; B.forEach((q, k) => { if (k < i) a += q.w ?? 0; all += q.w ?? 0; }); const e = (a + b.w!) / all; a /= all; return { next: gone >= e && i < B.length - 1, u: Math.min(1, Math.max(0, (gone - a) / (e - a))) };
}
/** Time to keep for what comes after: drying off, putting the plate in the sink. In hours; `pace` is hours per second, `all` the time there is. */
export function tidy(B: Beat[], pace: number, all: number): number { let i = B.length - 1, s = 0; for (; i >= 0 && B[i].sec; i--) s += B[i].sec! + 1.3; return i < 0 ? 0 : Math.min(s * pace, all * .45); }
