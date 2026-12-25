// Turns road edges and junctions into geometry: strips, kerbs, markings, crossings, rails, wires, lamps, trees, bridges.
import type { RoadType, StripKind } from '../data/roads';
import { SURFACES } from '../data/roads';
import { Geo } from '../geo/geo';
import { carBox } from '../geo/parts';
import { isRing, lanesOf, lit } from '../sim/junction';
import { PARKED } from './flow';
import { right, type Edge, type Net, type Node, type Ring } from '../sim/net';

type P3 = [number, number, number];
interface Sec { x: number; z: number; y: number; rx: number; rz: number; dx: number; dz: number; s: number }
export const RAISED = .14, MARK = .018;
const HIGH: Partial<Record<StripKind, number>> = { s: RAISED, t: RAISED, g: RAISED, f: RAISED, m: RAISED, q: .06, n: RAISED, w: .03, k: .12 };
const top = (k: StripKind) => HIGH[k] ?? 0;
function matOf(k: StripKind, t: RoadType): string {
  const base = SURFACES[t.surface].mat;
  switch (k) {
    case 's': return t.surface === 'macskako' ? 'stone#c9c2b6' : 'pavers#cfcac2';
    case 'w': return 'pavers#e6d3bb';
    case 't': case 'g': case 'q': return 'grass';
    case 'f': return 'soil';
    case 'm': return 'concrete#c8c8c4';
    case 'n': return 'concrete#b9bbba';
    case 'k': return 'gravel#a7a19a';
    case 'r': return t.surface === 'terko' ? 'pavers#b9ab98' : 'cobble#a9a9ab';
    case 'c': return t.surface === 'aszfalt' ? 'asphalt#ff9a86' : base;
    case 'b': return t.surface === 'aszfalt' ? 'asphalt#ffb9a4' : base;
    case 'p': return t.surface === 'aszfalt' ? 'pavers#83868c' : base;
    default: return base;
  }
}
const A = (x: number, z: number, y: number): P3 => [x, -z, y];           // world -> authoring space of Geo
const pt = (c: Sec, off: number, h: number): P3 => A(c.x + c.rx * off, c.z + c.rz * off, c.y + h);
/** Is this strip raised between the kerbs? */
const ground = (net: Net, x: number, z: number) => net.land.y(x, z);

function section(net: Net, e: Edge, s: number): Sec {
  const p = net.at(e, s), [rx, rz] = right(p.dx, p.dz); return { x: p.x, z: p.z, y: p.y, rx, rz, dx: p.dx, dz: p.dz, s };
}
/** Sections share a mitred line with the neighbouring edge where a road simply continues. */
function mitre(c: Sec, n: Node) {
  let bx = n.bx, bz = n.bz; const d = bx * c.dx + bz * c.dz; if (d < 0) { bx = -bx; bz = -bz; }
  const k = 1 / Math.max(.5, Math.abs(d)), [rx, rz] = right(bx, bz); c.rx = rx * k; c.rz = rz * k; c.x = n.x; c.z = n.z; c.y = n.y;
}
const hash = (n: number) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

export function edgeMesh(net: Net, e: Edge): Geo {
  const g = new Geo(e.id + 1), T = net.type(e), na = net.nodes[e.a]!, nb = net.nodes[e.b]!, s0 = e.cutA, s1 = e.len - e.cutB, w2 = T.width / 2;
  const st = [s0]; for (let i = 0; i <= e.n; i++) { const s = e.len * i / e.n; if (s > s0 + 1 && s < s1 - 1) st.push(s); } st.push(s1);
  const C = st.map(s => section(net, e, s)); if (na.smooth) mitre(C[0], na); if (nb.smooth) mitre(C[C.length - 1], nb);
  const N = C.length - 1, seg = (i: number, x0: number, x1: number, h: number, key: string) => g.face([pt(C[i], x0, h), pt(C[i], x1, h), pt(C[i + 1], x1, h), pt(C[i + 1], x0, h)], key);
  /** A side wall that reaches down to the ground, however far that is. */
  const skirt = (i: number, x: number, lo: number[], hi: number, side: -1 | 1, key: string) => side < 0 ? g.face([pt(C[i + 1], x, lo[i + 1]), pt(C[i], x, lo[i]), pt(C[i], x, hi), pt(C[i + 1], x, hi)], key) : g.face([pt(C[i], x, lo[i]), pt(C[i + 1], x, lo[i + 1]), pt(C[i + 1], x, hi), pt(C[i], x, hi)], key);
  const wall = (i: number, x: number, lo: number, hi: number, side: -1 | 1, key: string) => side < 0 ? g.face([pt(C[i + 1], x, lo), pt(C[i], x, lo), pt(C[i], x, hi), pt(C[i + 1], x, hi)], key) : g.face([pt(C[i], x, lo), pt(C[i + 1], x, lo), pt(C[i + 1], x, hi), pt(C[i], x, hi)], key);
  const SS = T.strips, kerb = 'concrete#d6d6d2', hilly = net.land.on, tun = C.map(c => net.tunnel(e, c.s)), hid = (i: number) => tun[i] && tun[i + 1], foot = (sd: -1 | 1) => C.map(c => Math.max(-16, Math.min(-.6, ground(net, c.x + c.rx * sd * (w2 + .4), c.z + c.rz * sd * (w2 + .4)) - c.y - .7))), footL = hilly ? foot(-1) : [], footR = hilly ? foot(1) : [], air = C.map(c => hilly ? c.y - ground(net, c.x, c.z) > .9 : Math.max(c.y - ground(net, c.x, c.z), c.y - ground(net, c.x + c.rx * w2, c.z + c.rz * w2), c.y - ground(net, c.x - c.rx * w2, c.z - c.rz * w2)) > .9), deck = (i: number) => air[i] || air[i + 1];
  for (let i = 0; i < N; i++) {
    if (hid(i)) continue;
    for (const s of SS) {
      const a = s.x - s.w / 2, b = s.x + s.w / 2, h = top(s.k); seg(i, a, b, h, matOf(s.k, T));
      if (s.k === 'f') { const q = Math.min(.18, s.w * .16); wall(i, a + q, h, h + .3, -1, 'hedge'); wall(i, b - q, h, h + .3, 1, 'hedge'); seg(i, a + q, b - q, h + .3, 'leaf'); }
      if (s.k === 'n') { const H = s.w >= .5 ? 3.4 : .85, key = s.w >= .5 ? 'panel#a9b8b0' : 'concrete#d2d2ce'; wall(i, a + .08, h, H, -1, key); wall(i, b - .08, h, H, 1, key); seg(i, a + .08, b - .08, H, 'concrete#d2d2ce'); }
    }
    for (let k = 0; k < SS.length - 1; k++) { const h0 = top(SS[k].k), h1 = top(SS[k + 1].k), x = SS[k].x + SS[k].w / 2; if (Math.abs(h0 - h1) > .01) wall(i, x, Math.min(h0, h1), Math.max(h0, h1), h1 > h0 ? -1 : 1, kerb); }
    const hl = top(SS[0].k), hr = top(SS[SS.length - 1].k), under = deck(i), lo = under ? -1.15 : -.6, side = under ? 'concrete#c3c2bc' : hl ? kerb : 'soil';
    const dl = hilly && !under ? Math.min(footL[i], footL[i + 1]) : 0, dr = hilly && !under ? Math.min(footR[i], footR[i + 1]) : 0; if (dl < -.65) skirt(i, -w2, footL, hl, -1, dl < -1.9 ? 'stone#cfc8bb' : side); else wall(i, -w2, lo, hl, -1, side); if (dr < -.65) skirt(i, w2, footR, hr, 1, dr < -1.9 ? 'stone#cfc8bb' : side); else wall(i, w2, lo, hr, 1, side);
    if (under) g.face([pt(C[i], w2, lo), pt(C[i], -w2, lo), pt(C[i + 1], -w2, lo), pt(C[i + 1], w2, lo)], 'concrete#a9a8a2');
    if (!T.walls) for (const x of [-w2 + .12, w2 - .12]) {
      if (!under && (x < 0 ? dl : dr) > -2.2) continue;
      for (const h of [.6, .85, 1.1]) { g.face([pt(C[i], x, h + hl), pt(C[i + 1], x, h + hl), pt(C[i + 1], x, h + hl + .05), pt(C[i], x, h + hl + .05)], 'steel_dark'); g.face([pt(C[i + 1], x, h + hl), pt(C[i], x, h + hl), pt(C[i], x, h + hl + .05), pt(C[i + 1], x, h + hl + .05)], 'steel_dark'); }
      const L = C[i + 1].s - C[i].s, n = Math.max(1, Math.round(L / 2.4)); for (let q = 0; q < n; q++) { const c = section(net, e, C[i].s + L * q / n), p = pt(c, x, 0); g.box(p[0] - .04, p[1] - .04, p[2] + hl, p[0] + .04, p[1] + .04, p[2] + hl + 1.15, 'steel_dark'); }
    }
  }
  const rotOf = (c: Sec) => Math.atan2(-c.dz, c.dx) * 180 / Math.PI, each = (step: number, off: number, fn: (c: Sec, i: number) => void, a = s0 + 1, b = s1 - 1) => { let i = 0; for (let s = a + off; s < b; s += step, i++) if (!net.tunnel(e, s)) fn(section(net, e, s), i); };
  // ---- markings
  const line = (x: number, w: number, dash = 0, gap = 0, a = s0, b = s1, key = 'paint_white') => {
    if (!dash) { for (let i = 0; i < N; i++) if (!hid(i) && C[i + 1].s > a && C[i].s < b) seg(i, x - w / 2, x + w / 2, MARK, key); return; }
    for (let s = a + gap / 2; s + dash <= b; s += dash + gap) { if (net.tunnel(e, s)) continue; const p = section(net, e, s), q = section(net, e, s + dash); g.face([pt(p, x - w / 2, MARK), pt(p, x + w / 2, MARK), pt(q, x + w / 2, MARK), pt(q, x - w / 2, MARK)], key); }
  };
  const cross = (n: Node) => n.e.length > 2 && T.cat !== 'palya' && !T.rail && !isRing(T) && T.walk && SS.some(s => s.k === 's') && (T.fwd + T.back > 0), za = cross(na) ? 4.6 : 0, zb = cross(nb) ? 4.6 : 0, long = s1 - s0 > 13;
  if (T.surface === 'aszfalt') {
    const lanes = T.fwd + T.back, ma = s0 + (long ? za : 0), mb = s1 - (long ? zb : 0);
    for (let k = 0; k < SS.length; k++) {
      const p = SS[k], q = SS[k + 1]; const x = p.x + p.w / 2, set = 'dbxch';
      if (q && set.includes(p.k) && set.includes(q.k)) {
        const kk = p.k + q.k;
        if (kk === 'dd') { if (p.dir !== q.dir) { if (lanes > 2 || T.speed > 60) { line(x - .14, .12, 0, 0, ma, mb); line(x + .14, .12, 0, 0, ma, mb); } else if (T.speed >= 40) line(x, .12, T.speed > 40 ? 4 : 2, T.speed > 40 ? 4 : 4, ma, mb); } else line(x, .12, T.speed > 80 ? 6 : 3, T.speed > 80 ? 10 : 5, ma, mb); }
        else if (kk.includes('h')) line(x, .2, 0, 0, ma, mb); else if (kk.includes('x')) line(x, .12, 2, 2, ma, mb); else line(x, .14, 0, 0, ma, mb);
      } else if (p.k === 'd' && T.speed >= 70) { if (!q || top(q.k)) line(x - .25, .15, 0, 0, ma, mb); if (k && top(SS[k - 1].k)) line(p.x - p.w / 2 + .25, .15, 0, 0, ma, mb); }
      if (p.k === 'c') each(26, 9, c => { const o = p.x; for (const [a, b, w] of [[-.55, -.15, .5], [.25, .65, .5]]) g.face([pt({ ...c, x: c.x + c.dx * a, z: c.z + c.dz * a }, o - w / 2, MARK), pt({ ...c, x: c.x + c.dx * a, z: c.z + c.dz * a }, o + w / 2, MARK), pt({ ...c, x: c.x + c.dx * b, z: c.z + c.dz * b }, o + w / 2, MARK), pt({ ...c, x: c.x + c.dx * b, z: c.z + c.dz * b }, o - w / 2, MARK)], 'paint_white'); });
    }
    // zebra crossings and stop lines
    for (const [on, a, d] of [[za, s0, 1], [zb, s1, -1]] as [number, number, number][]) if (on && long) {
      const c = section(net, e, a + d * .5), f = section(net, e, a + d * 3.4), l0 = section(net, e, a + d * 4.3), l1 = section(net, e, a + d * 4.7), quad = (p: Sec, q: Sec, x0: number, x1: number) => d > 0 ? g.face([pt(p, x0, MARK), pt(p, x1, MARK), pt(q, x1, MARK), pt(q, x0, MARK)], 'paint_white') : g.face([pt(q, x0, MARK), pt(q, x1, MARK), pt(p, x1, MARK), pt(p, x0, MARK)], 'paint_white');
      for (const s of SS) if (!top(s.k)) { const n = Math.floor(s.w / 1.05); for (let i = 0; i < n; i++) { const x = s.x - s.w / 2 + (i + .5) * s.w / n; quad(c, f, x - .27, x + .27); } if ('dbx'.includes(s.k) && (s.dir === -d || !s.dir)) quad(l0, l1, s.x - s.w / 2 + .1, s.x + s.w / 2 - .1); }
    }
  }
  // ---- rails, sleepers, contact wires
  for (const s of SS) if ('rqk'.includes(s.k)) {
    const h = top(s.k), rail = s.k === 'r' ? .015 : .1;
    for (let i = 0; i < N; i++) if (!hid(i)) for (const o of [-.75, .75]) { const x = s.x + o; seg(i, x - .045, x + .045, h + rail, 'steel'); if (rail > .05) { wall(i, x - .045, h, h + rail, -1, 'rust'); wall(i, x + .045, h, h + rail, 1, 'rust'); } }
    if (s.k === 'k') each(1.3, 0, c => { const q = (d: number, x: number) => pt({ ...c, x: c.x + c.dx * d, z: c.z + c.dz * d }, x, h + .03); g.face([q(-.14, s.x - 1.25), q(-.14, s.x + 1.25), q(.14, s.x + 1.25), q(.14, s.x - 1.25)], 'concrete#9b958c'); }, s0, s1);
    for (let i = 0; i < N; i++) if (!hid(i)) g.tube(pt(C[i], s.x, 5.7), pt(C[i + 1], s.x, 5.7), .022, 'steel_dark', 3);
  }
  if (T.wires) for (const s of SS) if (s.k === 'd' && (s === SS.find(q => q.k === 'd') || s === [...SS].reverse().find(q => q.k === 'd'))) for (const o of [-.3, .3]) for (let i = 0; i < N; i++) if (!hid(i)) g.tube(pt(C[i], s.x + o, 5.7), pt(C[i + 1], s.x + o, 5.7), .02, 'steel_dark', 3);
  if (T.rail || SS.some(s => 'rq'.includes(s.k)) || T.wires) each(36, 14, (c, i) => {
    const track = SS.filter(s => 'rqk'.includes(s.k)), sd = i % 2 ? 1 : -1, x = T.rail || T.id === 'villamospalya' ? sd * (w2 + .35) : sd * (w2 - .5), to = track.length ? (sd > 0 ? track[0].x : track[track.length - 1].x) : -x, p = pt(c, x, 0), q = pt(c, to, 6.3); g.cyl(p[0], p[1], p[2], p[2] + 7, .11, 'steel_dark', .08, 7); g.tube([p[0], p[1], p[2] + 6.6], q, .035, 'steel_dark', 4);
    for (const s of track) { const a = pt(c, s.x, 6.35), b = pt(c, s.x, 5.7); g.tube(a, b, .02, 'steel_dark', 3); }
  });
  // ---- street trees, flowers, lamps, parked cars
  for (const [k, s] of SS.entries()) {
    if (s.k === 't') each(9.5, 3.2 + (k % 2) * 3, (c, i) => { if (c.y - ground(net, c.x, c.z) > 1.2) return; const p = pt(c, s.x, 0); g.trees.push({ x: p[0], z: -p[1], y: p[2], kind: hash(e.id * 7.3 + k) < .3 ? 1 : 0, s: .74 + hash(i * 3.1 + e.id + k) * .26 }); });
    if (s.k === 'f') each(1.1, .3, (c, i) => { const p = pt(c, s.x + (hash(i + e.id) - .5) * s.w * .5, top('f') + .3), col = ['#e0496b', '#f2c94c', '#f4f0f7', '#a259c4', '#ee7b3a'][(hash(i * 1.7 + e.id) * 5) | 0]; g.box(p[0] - .16, p[1] - .16, p[2], p[0] + .16, p[1] + .16, p[2] + .12, col); });
    if (s.k === 's' && s.w >= 2.4 && T.speed <= 50 && !air.some(Boolean)) each(44, 17 + (k % 2) * 13, (c, i) => { const sd = s.x > 0 ? 1 : -1, x = s.x + sd * (s.w / 2 - .45), p = pt(c, x, top('s')); if (hash(i * 2.3 + e.id + k) < .6) { g.prop('bench', p[0], p[1], p[2], rotOf(c) + (sd > 0 ? 180 : 0)); const q = pt(section(net, e, Math.min(s1, c.s + 1.6)), x, top('s')); g.prop('bin', q[0], q[1], q[2]); } });
    if (s.k === 'p') each(5.6, 3, (c, i) => {
      const a = pt(c, s.x - s.w / 2, MARK), b = pt(c, s.x + s.w / 2, MARK), d = .05; g.face([[a[0] - c.dx * d, a[1] + c.dz * d, a[2]], [b[0] - c.dx * d, b[1] + c.dz * d, b[2]], [b[0] + c.dx * d, b[1] - c.dz * d, b[2]], [a[0] + c.dx * d, a[1] - c.dz * d, a[2]]], 'paint_white');
      if (hash(i * 5.3 + e.id * 1.9 + k) < PARKED) { const m = section(net, e, Math.min(s1, c.s + 2.8)), p = pt(m, s.x, -.05); g.at(p[0], p[1], p[2], rotOf(m) + 90 + (s.x > 0 ? 0 : 180), () => carBox(g, 0, 0, ['#eceeee', '#30353b', '#d0463a', '#3f78b5', '#f3f1ea', '#7d858c', '#4d8a6c', '#e2a73c'][(hash(i + e.id * 3.7) * 8) | 0], (hash(i * 3.1 + e.id) * 3) | 0)); }
    }, s0 + 6, s1 - 9);
  }
  if (T.lamps) {
    const H = T.cat === 'palya' ? 10 : T.lamps === 2 ? 8.5 : 6, step = T.cat === 'palya' ? 44 : 30, over = T.lamps === 2 ? 2 : 1.3, [l, r] = T.road, has = (sd: number) => sd > 0 ? r < w2 - .3 : l > -w2 + .3;
    each(step, 9, (c, i) => {
      for (const sd of [-1, 1]) {
        if (T.lamps === 1 && (i % 2 ? 1 : -1) !== sd) continue;
        const x = T.fwd + T.back === 0 && T.cat === 'gyalogos' ? sd * (w2 - .4) : has(sd) ? (sd > 0 ? r + .42 : l - .42) : sd * (w2 + .15), p = pt(c, x, 0), q = pt(c, x - sd * over, H); g.prop(T.cat === 'palya' ? 'lamp3' : T.lamps === 2 ? 'lamp2' : 'lamp1', p[0], p[1], p[2], rotOf(c) + (sd > 0 ? 180 : 0)); g.light(q[0], q[1], 0, T.lamps === 2 ? 17 : 13);
      }
    });
  }
  // ---- where to go from which lane
  if (T.surface === 'aszfalt' && !T.rail && s1 - s0 > 26) for (const [n, m, d] of [[na, s0, 1], [nb, s1, -1]] as [Node, number, 1 | -1][]) {
    const J = n.e.length > 2 ? net.junctions.get(n.id) : null, a = J ? J.arm(e.id) : -1; if (!J || a < 0) continue; const X = J.exits(a), L = lanesOf(T, d < 0, 'd'), R = J.lanes(a); if (!X.length || (L.length < 2 && X.every(b => R[0]?.includes(J.arms[b].e)))) continue;
    for (const at of s1 - s0 > 60 ? [9, 27] : [9]) { const c = section(net, e, m + d * at); if (net.tunnel(e, m + d * at)) continue; L.forEach((k, i) => { const x = SS[k].x, w = new Set((R[i] ?? []).map(q => J.arm(q)).filter(b => b >= 0).map(b => J.turn(a, b))), P = (u: number, v: number): P3 => { const f = -d * u, r = -d * v; return A(c.x + c.dx * f + c.rx * (x + r), c.z + c.dz * f + c.rz * (x + r), c.y + MARK + .004); }, q = (...L: [number, number][]) => g.face(L.map(([u, v]) => P(u, v)), 'paint_white'), up = w.has(0) ? 2.3 : 1.5;
      if (!w.size) { for (const t of [-1, 1]) q([.2, -.62 * t - .1], [.2, -.62 * t + .1], [1.8, .62 * t + .1], [1.8, .62 * t - .1]); return; }
      q([-1.6, -.09], [-1.6, .09], [up, .09], [up, -.09]); if (w.has(0)) q([2.2, -.34], [2.2, .34], [3.3, 0]); if (w.has(-1)) { q([1.25, -.62], [1.25, 0], [1.45, 0], [1.45, -.62]); q([.95, -.6], [1.35, -1.12], [1.75, -.6]); } if (w.has(1)) { q([1.25, 0], [1.25, .62], [1.45, .62], [1.45, 0]); q([.95, .6], [1.75, .6], [1.35, 1.12]); } }); }
  }
  const isle = net.rings.find(r => r.edges[0] === e.id); if (isle) island(g, net, isle, e.id);
  // ---- piers and arches
  let run = -1; for (let i = 0; i <= N; i++) {
    if (i < N && deck(i) && run < 0) run = i;
    if (run >= 0 && (i === N || !deck(i))) {
      const a = C[run].s, b = C[i].s, L = b - a, n = Math.max(1, Math.round(L / 34));
      for (let q = 0; q <= n; q++) { if ((q === 0 && run === 0 && !na.smooth && n > 1) || (q === n && i === N && n > 1)) continue; const c = section(net, e, a + L * (q + (n === 1 && q === 0 ? .5 : 0)) / n), gy = ground(net, c.x, c.z); if (c.y - gy < 1.4 || (n === 1 && q)) continue; const p = pt(c, 0, 0); g.at(p[0], p[1], 0, rotOf(c), () => { const W = Math.max(1.6, w2 * .62); g.box(-.75, -W, gy - .6, .75, W, c.y - 1.75, 'concrete#b5b3ad'); g.box(-1.1, -w2 * .92, c.y - 1.8, 1.1, w2 * .92, c.y - 1.14, 'concrete#c3c2bc', 't'); }); }
      if (L > 90 && ground(net, C[(run + i) >> 1].x, C[(run + i) >> 1].z) < -3) for (const sd of [-1, 1]) {
        const H = Math.min(34, L * .17), m = Math.round(L / 7), P = (q: number): P3 => { const c = section(net, e, a + L * q / m), u = q / m; return pt(c, sd * (w2 + .45), H * 4 * u * (1 - u)); }, key = '#8fa8a2'; for (let q = 0; q < m; q++) { const u = P(q), v = P(q + 1); g.tube(u, v, .42, key, 6); if (q) { const c = section(net, e, a + L * q / m); g.tube(u, pt(c, sd * (w2 + .45), -.6), .06, 'steel', 4); } }
      }
      run = -1;
    }
  }
  // ---- tunnel mouths
  for (let i = 0; i < e.n; i++) for (const d of [1, -1] as const) if (d > 0 ? e.st[i] !== 2 && e.st[i + 1] === 2 : e.st[i] === 2 && e.st[i + 1] !== 2) portal(g, net, e, (d > 0 ? i : i + 1) * e.len / e.n, d, w2, T.rail || T.cat === 'palya' ? 6.4 : 5.4);
  // buffer stop at a free railway end
  for (const [n, s, d] of [[na, 0, 1], [nb, e.len, -1]] as [Node, number, number][]) if (T.rail && n.e.length === 1 && !n.ext) { const c = section(net, e, s + d * 1.2); for (const k of SS) if (k.k === 'k') { const p = pt(c, k.x, .1); g.at(p[0], p[1], p[2], rotOf(c), () => { g.box(-.3, -1.3, 0, .3, 1.3, 1.1, 'red', ''); g.box(-.35, -1.35, .5, .35, 1.35, .75, 'white', ''); }); } }
  return g;
}

/** Planted middle of a roundabout. */
function island(g: Geo, net: Net, o: Ring, seed: number) {
  const r = o.r0 + .05, n = Math.max(20, Math.round(r * 2.4)); if (r < 2 || o.y - ground(net, o.x, o.z) > 2.5) return; const P = (q: number, a: number, h: number): P3 => A(o.x + Math.cos(a) * q, o.z + Math.sin(a) * q, o.y + h), tau = Math.PI * 2, top = .34 + Math.min(1.1, r * .06), S: [number, number, string][] = [[r, RAISED, 'grass'], [r * .72, .3, 'grass'], [r * .5, top, 'hedge'], [r * .44, top + .02, 'soil']];
  for (let i = 0; i < n; i++) { const a = -tau * i / n, b = -tau * (i + 1) / n; for (let k = 0; k < S.length; k++) { const [q, h, key] = S[k], N = S[k + 1]; if (N) g.face([P(q, a, h), P(q, b, h), P(N[0], b, N[1]), P(N[0], a, N[1])], N[2] === 'hedge' ? 'grass' : N[2] === 'soil' ? 'leaf' : key); else g.face([P(0, 0, h), P(q, a, h), P(q, b, h)], key); } }
  const bed = r * .42, m = Math.round(bed * bed * 1.7), col = ['#e0496b', '#f2c94c', '#f4f0f7', '#a259c4', '#ee7b3a'], ring = Math.floor(hash(seed * 1.3) * 5); for (let i = 0; i < m; i++) { const q = bed * Math.sqrt((i + .5) / m), a = i * 2.39996, p = P(q, a, top); g.box(p[0] - .19, p[1] - .19, p[2], p[0] + .19, p[1] + .19, p[2] + .2, col[(ring + Math.floor(q / bed * 2.99)) % 5]); }
  const t = r > 20 ? 7 : r > 14 ? 5 : r > 9 ? 3 : 0; for (let i = 0; i < t; i++) { const a = tau * i / t + .6, p = P(r * .62, a, .3); g.trees.push({ x: p[0], z: -p[1], y: p[2], kind: i % 2, s: .62 + hash(i * 3.7 + seed) * .16 }); }
}

/** Concrete mouth of a tunnel: a frame, a short gallery into the hillside and darkness behind it. `d` is the way in along the road. */
function portal(g: Geo, net: Net, e: Edge, s: number, d: 1 | -1, w: number, H: number) {
  const at = (q: number): Sec => { const t = s + d * q, u = Math.min(e.len, Math.max(0, t)), c = section(net, e, u); c.x += c.dx * (t - u); c.z += c.dz * (t - u); if (d < 0) { c.rx = -c.rx; c.rz = -c.rz; } return c; }, two = (a: P3, b: P3, c: P3, f: P3, key: string) => { g.face([a, b, c, f], key); g.face([f, c, b, a], key); };
  const wall = 'concrete#c9c6bd', L = w + 13, W = w + 1, T = H + 1.1, S = [0, 3, 7, 11, L].filter((q, i) => !i || q <= L).map(at), front = at(-.35);
  for (let i = 0; i < S.length - 1; i++) { const a = S[i], b = S[i + 1]; two(pt(a, -W, T), pt(a, W, T), pt(b, W, T), pt(b, -W, T), 'concrete#aeada6'); for (const x of [-W, W]) two(pt(a, x, -.8), pt(b, x, -.8), pt(b, x, T), pt(a, x, T), wall); }
  const a = S[0], b = at(5); for (const x of [-w, w]) two(pt(a, x, 0), pt(b, x, 0), pt(b, x, H), pt(a, x, H), 'panel#8d918f'); two(pt(a, -w, H), pt(a, w, H), pt(b, w, H), pt(b, -w, H), 'concrete#77776f'); two(pt(b, -w, -.1), pt(b, w, -.1), pt(b, w, H), pt(b, -w, H), '#050607');
  const slab = (x0: number, x1: number, h0: number, h1: number, key: string) => { const f = front, k = S[0]; g.face([pt(f, x0, h0), pt(f, x1, h0), pt(f, x1, h1), pt(f, x0, h1)], key); g.face([pt(f, x0, h1), pt(f, x1, h1), pt(k, x1, h1), pt(k, x0, h1)], key); g.face([pt(f, x1, h0), pt(k, x1, h0), pt(k, x1, h1), pt(f, x1, h1)], key); g.face([pt(k, x0, h0), pt(f, x0, h0), pt(f, x0, h1), pt(k, x0, h1)], key); g.face([pt(k, x0, h0), pt(k, x1, h0), pt(f, x1, h0), pt(f, x0, h0)], key); };
  slab(-W - .5, -w, -.6, T + .7, 'stone#d8d2c6'); slab(w, W + .5, -.6, T + .7, 'stone#d8d2c6'); slab(-w, w, H, T + .7, 'stone#d8d2c6'); slab(-W - .8, W + .8, T + .7, T + 1.05, 'concrete#dcdad4'); const m = pt(at(-3), 0, 0); g.light(m[0], m[1], 0, 13);
}
/** Retaining walls around a building plot that stands above the ground next to it; null on level land. */
export function foundation(net: Net, b: { id: number; x: number; y: number; z: number; rot: number }, lot: [number, number]): Geo | null {
  const L = net.land; if (!L.on) return null; const w = lot[0] * 4 - .1, d = lot[1] * 4 - .1, c = Math.cos(b.rot), s = Math.sin(b.rot), P: [number, number][] = [], side = (x0: number, z0: number, x1: number, z1: number) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 4)); for (let i = 0; i < n; i++) P.push([x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n]); };
  side(-w, d, w, d); side(w, d, w, -d); side(w, -d, -w, -d); side(-w, -d, -w, d); let deep = 0; const Q = P.map(([u, v]) => { const x = b.x + u * c + v * s, z = b.z - u * s + v * c, o = .5 / Math.hypot(u, v), gy = Math.min(L.y(x, z), L.y(x + (x - b.x) * o, z + (z - b.z) * o)) - b.y; deep = Math.min(deep, gy); return { x, z, lo: Math.max(-16, Math.min(-.3, gy - .8)) }; });
  if (deep > -.22) return null; const g = new Geo(b.id + 7), key = deep < -1.3 ? 'stone#cbc4b7' : 'concrete#bdbab2'; for (let i = 0; i < Q.length; i++) { const p = Q[i], q = Q[(i + 1) % Q.length]; g.face([[p.x, -p.z, b.y + p.lo], [q.x, -q.z, b.y + q.lo], [q.x, -q.z, b.y + .1], [p.x, -p.z, b.y + .1]], key); }
  g.face([[-w, d], [w, d], [w, -d], [-w, -d]].map(([u, v]): P3 => [b.x + u * c + v * s, -(b.z - u * s + v * c), b.y - .02]), 'grass'); return g;
}
interface Arm { e: Edge; T: RoadType; f: boolean; c: Sec; dx: number; dz: number; l: number; r: number; ang: number; side: boolean; w: number }
export function arms(net: Net, n: Node): Arm[] {
  return n.e.map(id => {
    const e = net.edges[id]!, T = net.type(e), f = e.a === n.id, c = section(net, e, f ? e.cutA : e.len - e.cutB), k = f ? 1 : -1; c.dx *= k; c.dz *= k; c.rx *= k; c.rz *= k; c.y = f ? c.y : c.y;
    return { e, T, f, c, dx: c.dx, dz: c.dz, l: f ? T.road[0] : -T.road[1], r: f ? T.road[1] : -T.road[0], ang: Math.atan2(net.out(e, n.id)[1], net.out(e, n.id)[0]), side: T.strips.some(s => s.k === 's' || s.k === 'w'), w: T.width / 2 };
  }).sort((p, q) => p.ang - q.ang);
}
export function nodeMesh(net: Net, n: Node): Geo | null {
  if (n.smooth || !n.e.length || (n.ext && n.e.length === 1)) return null;
  const g = new Geo(n.id + 1), L = arms(net, n); if ((L.length === 1 && (L[0].T.rail || L[0].T.cat === 'palya')) || L.every(a => net.tunnel(a.e, a.f ? 0 : a.e.len))) return null; const low = (p: P3) => net.land.on ? Math.max(-16, Math.min(-.6, ground(net, p[0], -p[1]) - p[2] - .7)) : -.6;
  const widest = L.reduce((p, q) => q.T.width > p.T.width ? q : p), rail = L.every(a => a.T.rail), key = rail ? 'gravel#a7a19a' : SURFACES[widest.T.surface].mat, h0 = rail ? .12 : widest.T.cat === 'gyalogos' && !widest.T.fwd ? .03 : 0;
  const at = (a: Arm, o: number, h: number): P3 => pt(a.c, o, h), P: P3[] = [], O: P3[] = [];
  L.forEach((a, i) => {
    const b = L[(i + 1) % L.length], k1 = at(a, a.r, h0), k2 = at(b, b.l, h0), o1 = at(a, a.w, 0), o2 = at(b, -b.w, 0);
    P.push(at(a, a.l, h0), k1);
    const curve = (p: P3, q: P3, seg: number): P3[] => {
      if (L.length === 1) { const R: P3[] = [], rad = Math.hypot(p[0] - q[0], p[1] - q[1]) / 2, mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, sx = (p[0] - mx), sy = (p[1] - my), fx = -a.dx * rad, fy = a.dz * rad; for (let j = 1; j < 10; j++) { const t = Math.PI * j / 10; R.push([mx + sx * Math.cos(t) + fx * Math.sin(t), my + sy * Math.cos(t) + fy * Math.sin(t), p[2]]); } return R; }
      const D = a.dx * b.dz - a.dz * b.dx, ux = q[0] - p[0], uz = -(q[1] - p[1]); if (Math.abs(D) < .12) return [];
      const t = (ux * b.dz - uz * b.dx) / D, X = p[0] + a.dx * t, Z = -p[1] + a.dz * t; if (t > .5) return [];
      const R: P3[] = []; for (let j = 1; j < seg; j++) { const s = j / seg, u = 1 - s; R.push([u * u * p[0] + 2 * u * s * X + s * s * q[0], u * u * p[1] + 2 * u * s * -Z + s * s * q[1], u * p[2] + s * q[2]]); } return R;
    };
    const K = [k1, ...curve(k1, k2, 7), k2], Q = [o1, ...curve(o1, o2, 7), o2]; for (let j = 1; j < K.length - 1; j++) P.push(K[j]);
    const inner = isRing(a.T) && isRing(b.T), walk = !inner && (a.side || b.side), solid = Math.abs(a.r - a.w) > .05 || Math.abs(-b.l - b.w) > .05, m = walk ? 'pavers#cfcac2' : 'grass', H = walk || solid ? RAISED : 0, up = (p: P3, h: number): P3 => [p[0], p[1], p[2] + h];
    const lerp = (R: P3[], t: number): P3 => { const f = t * (R.length - 1), j = Math.min(R.length - 2, f | 0), u = f - j; return [0, 1, 2].map(q => R[j][q] + (R[j + 1][q] - R[j][q]) * u) as P3; }, M = Math.max(K.length, Q.length) - 1;
    for (let j = 0; j < M; j++) {
      const kA = lerp(K, j / M), kB = lerp(K, (j + 1) / M), qA = lerp(Q, j / M), qB = lerp(Q, (j + 1) / M); kA[2] -= h0; kB[2] -= h0;
      if (solid) { g.face([up(kB, H), up(kA, H), up(qA, H), up(qB, H)].reverse() as P3[], m); g.face([up(kA, h0), up(kB, h0), up(kB, H), up(kA, H)], 'concrete#d6d6d2'); }
      g.face([up(qB, H), up(qA, H), up(qA, low(qA)), up(qB, low(qB))].reverse() as P3[], solid ? 'concrete#d6d6d2' : 'soil'); O.push(qA);
    }
  });
  let cx = 0, cy = 0, cz = 0; for (const p of P) { cx += p[0]; cy += p[1]; cz += p[2]; } const c: P3 = [cx / P.length, cy / P.length, cz / P.length];
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; g.face([c, b, a], key); }
  // tram and train tracks straight across
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const a = L[i], b = L[j], tr = (q: Arm, d: number) => q.T.strips.filter(s => 'rqk'.includes(s.k) && (!s.dir || (q.f ? s.dir : -s.dir) === d)).map(s => q.f ? s.x : -s.x), join = (xa: number, xb: number) => {
      const p0 = a.c, p1 = b.c, A0 = [p0.x + p0.rx * xa, p0.z + p0.rz * xa], B0 = [p1.x + p1.rx * xb, p1.z + p1.rz * xb], d = Math.hypot(A0[0] - B0[0], A0[1] - B0[1]) * .45, c1 = [A0[0] - a.dx * d, A0[1] - a.dz * d], c2 = [B0[0] - b.dx * d, B0[1] - b.dz * d], n = 10, W = (t: number) => { const u = 1 - t, q = [0, 1].map(k => u * u * u * A0[k] + 3 * u * u * t * c1[k] + 3 * u * t * t * c2[k] + t * t * t * B0[k]), v = [0, 1].map(k => 3 * u * u * (c1[k] - A0[k]) + 6 * u * t * (c2[k] - c1[k]) + 3 * t * t * (B0[k] - c2[k])), l = Math.hypot(v[0], v[1]) || 1; return [q[0], q[1], v[0] / l, v[1] / l]; };
      for (let k = 0; k < n; k++) { const u = W(k / n), v = W((k + 1) / n), hh = h0 + .02 + (rail ? .08 : 0); for (const o of [-.75, .75]) { const q = (w: number[], e: number): P3 => A(w[0] - w[3] * (o + e), w[1] + w[2] * (o + e), n0 + hh); g.face([q(u, -.045), q(u, .045), q(v, .045), q(v, -.045)], 'steel'); } g.tube(A(u[0], u[1], n0 + 5.7), A(v[0], v[1], n0 + 5.7), .02, 'steel_dark', 3); }
    }, n0 = n.y;
    const oa = tr(a, 1), ia = tr(a, -1), ob = tr(b, 1), ib = tr(b, -1); if (ia[0] !== undefined && ob[0] !== undefined) join(ia[0], ob[0]); if (ib[0] !== undefined && oa[0] !== undefined) join(oa[0], ib[0]);
  }
  // deck under a raised junction
  if (n.y - ground(net, n.x, n.z) > .9) { const B = O.map(p => [p[0], p[1], p[2] - 1.15] as P3); for (let i = 0; i < O.length; i++) { const a = O[i], b = O[(i + 1) % O.length]; g.face([b, a, [a[0], a[1], a[2] - 1.15], [b[0], b[1], b[2] - 1.15]].reverse() as P3[], 'concrete#c3c2bc'); g.face([[c[0], c[1], c[2] - 1.15], B[i], B[(i + 1) % B.length]], 'concrete#a9a8a2'); } g.box(n.x - 1.6, -n.z - 1.6, ground(net, n.x, n.z) - .6, n.x + 1.6, -n.z + 1.6, n.y - 1.1, 'concrete#b5b3ad'); }
  if (lit(net, n)) for (const a of L) { if (!(a.f ? a.T.back : a.T.fwd)) continue; const s = signal(a); g.cyl(s.x, -s.z, a.c.y, a.c.y + 5.4, .08, 'steel_dark', .06, 6); const q = pt(a.c, a.l + 2.2, 5.3); g.tube([s.x, -s.z, a.c.y + 5.3], q, .05, 'steel_dark', 4); for (const [x, y, z] of [[s.x, -s.z, a.c.y + 3.2], [q[0], q[1], q[2] - .35]]) g.at(x, y, z, Math.atan2(-a.dz, a.dx) * 180 / Math.PI, () => g.prop('signal', .17, 0, 0, 90)); }
  else { const J = n.e.length > 2 ? net.junctions.get(n.id) : null; if (J && (J.mode === 'fout' || J.mode === 'stop' || J.mode === 'kor')) for (const a of L) { const q = J.arms[J.arm(a.e.id)]; if (q && !q.rank && a.T.cat !== 'gyalogos' && !a.T.rail && a.T.surface !== 'fold' && lanesOf(a.T, !a.f, 'd').length) sign(g, a, q.stop); } }
  if (n.e.length > 2 && !lit(net, n) && L.some(a => a.T.lamps)) { const s = L[0], p = pt(s.c, s.w - .5, 0); g.light(p[0], p[1], 0, 14); }
  return g;
}
/** Give-way or stop sign at the right-hand kerb, facing whoever drives in. */
function sign(g: Geo, a: Arm, stop: boolean) {
  const s = signal(a), y = a.c.y; g.cyl(s.x, -s.z, y, y + 2.75, .045, 'steel', .045, 6); const face = (n: number, r: number, turn: number, off: number, key: string) => { const P: P3[] = []; for (let i = 0; i < n; i++) { const t = turn + i * Math.PI * 2 / n, w = Math.cos(t) * r, u = Math.sin(t) * r; P.push(A(s.x - a.c.rx * w + a.dx * off, s.z - a.c.rz * w + a.dz * off, y + 2.4 + u)); } g.face(P, key); g.face(P.slice().reverse(), '#8d9498'); };
  if (stop) { face(8, .46, Math.PI / 8, .07, '#f4f4f2'); face(8, .41, Math.PI / 8, .08, '#c4202b'); const b = (w0: number, w1: number, u0: number, u1: number) => g.face([[w0, u0], [w1, u0], [w1, u1], [w0, u1]].map(([w, u]) => A(s.x - a.c.rx * w + a.dx * .09, s.z - a.c.rz * w + a.dz * .09, y + 2.4 + u)), '#f4f4f2'); b(-.28, .28, -.07, .07); } else { face(3, .56, -Math.PI / 2, .07, '#c4202b'); face(3, .36, -Math.PI / 2, .08, '#f4f4f2'); }
}
/** Traffic-light pole beside the incoming lanes of an arm (their right-hand kerb is the arm's left side seen from the node). */
export const signal = (a: Arm) => { const x = a.l - .45; return { x: a.c.x + a.c.rx * x, z: a.c.z + a.c.rz * x }; };
