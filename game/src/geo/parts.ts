// Reusable building parts: volumes with facades, roofs, roof equipment, yard furniture.
import { Geo } from './geo';

export interface Style {
  wall: string; trim?: string; frame?: string; office?: boolean; tint?: string; accent?: string;
  bay?: number; win?: [number, number, number]; cols?: number; rows?: number; depth?: number;   // window width/height/sill as share of the bay
  ground?: 'shop' | 'lobby' | 'garage' | 'blank' | 'arcade' | 'same'; groundH?: number; groundWall?: string;
  balcony?: '' | 'glass' | 'iron' | 'slab' | 'loggia'; every?: number;
  curtain?: boolean; fins?: number; spandrel?: string;
  cornice?: number; bands?: boolean; piers?: boolean; quoins?: boolean; shutters?: string; surround?: boolean; pediment?: boolean;
  signs?: string[]; awning?: string; door?: boolean; big?: boolean; checker?: boolean;
}

export const rect = (w: number, d: number, x = 0, y = 0): [number, number][] => [[x - w / 2, y - d / 2], [x + w / 2, y - d / 2], [x + w / 2, y + d / 2], [x - w / 2, y + d / 2]];
export const chamfer = (w: number, d: number, c: number, x = 0, y = 0): [number, number][] => {
  const X = w / 2, Y = d / 2;
  return ([[-X + c, -Y], [X - c, -Y], [X, -Y + c], [X, Y - c], [X - c, Y], [-X + c, Y], [-X, Y - c], [-X, -Y + c]] as [number, number][]).map(p => [p[0] + x, p[1] + y]);
};

const DOORS: Record<string, string> = { frame_brown: '#8a5a3a', frame_green: '#4a7a62', green: '#3f7a58', blue: '#2f6aa8', red: '#c4473a', frame_dark: '#3b4148' };
/** Calls fn(side index, length) in the local frame of every wall of a CCW footprint. */
export function sides(g: Geo, poly: [number, number][], z: number, fn: (i: number, L: number) => void) {
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length];
    g.at(a[0], a[1], z, Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI, () => fn(i, Math.hypot(b[0] - a[0], b[1] - a[1])));
  });
}

/** The same number for the same spot, whichever detail level is being built. */
const spot = (...n: number[]) => { let h = 17.17; for (const v of n) h = Math.abs(Math.sin(h * 12.9898 + v * 78.233) * 43758.5453) % 1 * 97.3; return h % 1; };
const BLOOM = ['#d8365a', '#e8b53a', '#f3eef6', '#8f5bc0', '#ee6f3c', '#e77fa6'], POTS = ['#a85a3c', '#d9d4c8', '#4a5560', '#7f8f86'];
/** Wall cell with a framed, recessed window. */
export function win(g: Geo, a: number, b: number, z0: number, z1: number, o: [number, number, number, number], s: Style, wall = s.wall, cols = s.cols ?? 2, rows = s.rows ?? 1, office: boolean | 2 = !!s.office) {
  const [x0, x1, w0, w1] = o, dp = s.depth ?? .2, fr = s.frame ?? 'white', t = .07;
  if (g.lod) {
    g.quad(a, b, z0, z1, 0, wall);
    g.quad(x0, x1, w0, w1, -.03, fr);
    g.pane(x0 + t, x1 - t, w0 + t, w1 - t, -.05, office, s.tint, [cols, rows, /dark|steel|black|brown/.test(fr)]);
    return;
  }
  g.quad(a, x0, z0, z1, 0, wall); g.quad(x1, b, z0, z1, 0, wall); g.quad(x0, x1, z0, w0, 0, wall); g.quad(x0, x1, w1, z1, 0, wall);
  g.face([[x0, 0, w0], [x0, dp, w0], [x0, dp, w1], [x0, 0, w1]], wall); g.face([[x1, dp, w0], [x1, 0, w0], [x1, 0, w1], [x1, dp, w1]], wall);
  g.face([[x0, 0, w1], [x0, dp, w1], [x1, dp, w1], [x1, 0, w1]], wall); g.face([[x0, dp, w0], [x0, 0, w0], [x1, 0, w0], [x1, dp, w0]], s.trim ?? wall);
  const y = dp - .05;
  g.quad(x0, x0 + t, w0, w1, y, fr); g.quad(x1 - t, x1, w0, w1, y, fr); g.quad(x0, x1, w0, w0 + t, y - .002, fr); g.quad(x0, x1, w1 - t, w1, y - .002, fr);
  for (let i = 1; i < cols; i++) { const x = x0 + (x1 - x0) * i / cols; g.quad(x - t / 2, x + t / 2, w0, w1, y - .004, fr); }
  for (let i = 1; i < rows; i++) { const z = w0 + (w1 - w0) * i / rows; g.quad(x0, x1, z - t * .4, z + t * .4, y - .006, fr); }
  g.pane(x0, x1, w0, w1, dp, office, s.tint);
}

export function railing(g: Geo, pts: [number, number][], z: number, h = 1.05, key = 'steel_dark', glass = false) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (g.lod) { g.face([[a[0], a[1], z], [b[0], b[1], z], [b[0], b[1], z + h], [a[0], a[1], z + h]], glass ? 'glass' : key); continue; }
    g.tube([a[0], a[1], z + h], [b[0], b[1], z + h], .03, key, 4);
    if (glass) g.face([[a[0], a[1], z + .05], [b[0], b[1], z + .05], [b[0], b[1], z + h - .05], [a[0], a[1], z + h - .05]], 'glass');
    const n = Math.max(1, Math.round(L / (glass ? 1.5 : .3)));
    for (let k = 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, y = a[1] + (b[1] - a[1]) * k / n; g.box(x - .015, y - .015, z, x + .015, y + .015, z + h, key, 'bt'); }
  }
}

function balcony(g: Geo, a: number, b: number, z: number, kind: string, slab: string) {
  const d = kind === 'iron' ? .95 : 1.5;
  g.box(a, -d, z - .16, b, 0, z, slab, 'k');
  if (kind === 'slab') { g.box(a, -d, z, b, -d + .12, z + 1, slab, 'b'); g.box(a, -d, z, a + .1, 0, z + 1, slab, 'bk'); g.box(b - .1, -d, z, b, 0, z + 1, slab, 'bk'); }
  else railing(g, [[a + .04, 0], [a + .04, -d + .05], [b - .04, -d + .05], [b - .04, 0]], z, 1.02, 'steel_dark', kind === 'glass');
}

function shop(g: Geo, a: number, b: number, h: number, s: Style, k: number) {
  const wall = s.groundWall ?? s.wall, o: [number, number, number, number] = [a + .3, b - .3, .25, h - 1.05];
  win(g, a, b, 0, h, o, { ...s, frame: 'frame_dark', depth: .3 }, wall, Math.max(2, Math.round((b - a) / 1.7)), 1, 2);
  const name = s.signs?.[k % s.signs.length];
  if (name) g.sign(name, (a + b) / 2, 0, h - .92, .62, '#17191c', k % 2 ? '#ffd9a0' : '#e9f2ff', b - a - .5);
  const q = spot(a, h, k); if (q < .22) g.prop('board', b - .1, -1.1, .08, q * 90 - 10); else if (/ABC|BOLT|ZÖLD|PIAC|GYÜM/.test(name ?? '')) g.prop('fruit', (a + b) / 2, -.62, .08); else if (q > .62) for (const e of [a + .25, b - .25]) g.prop('pot', e, -.4, .08, q * 300, .9 + q * .3, POTS[q * 37 % 1 * 4 | 0]);
  if (s.awning && !g.lod) {
    const n = Math.max(3, Math.round((b - a) / .6));
    for (let i = 0; i < n; i++) {
      const x0 = o[0] + (o[1] - o[0]) * i / n, x1 = o[0] + (o[1] - o[0]) * (i + 1) / n, m = i % 2 ? 'canvas_cream' : s.awning;
      g.face([[x0, -1.3, h - 1.75], [x1, -1.3, h - 1.75], [x1, -.02, h - 1.08], [x0, -.02, h - 1.08]], m); g.face([[x0, -1.3, h - 1.95], [x1, -1.3, h - 1.95], [x1, -1.3, h - 1.75], [x0, -1.3, h - 1.75]], m);
    }
  }
}

/** A storeyed volume. Returns the z of its top. */
export function vol(g: Geo, x: number, y: number, w: number, d: number, z: number, floors: number, fh: number, s: Style, poly = rect(w, d, x, y)): number {
  const gh = s.ground && s.ground !== 'same' ? s.groundH ?? 4.2 : 0, top = z + (gh ? gh + (floors - 1) * fh : floors * fh), trim = s.trim ?? s.wall;
  const r0 = g.r() * 7, sd = r0 % 1 * 50; let shopN = r0 | 0;
  sides(g, poly, z, (i, L) => {
    const front = i === 0, H = top - z;
    if (s.curtain) { if (gh) lobby(g, L, gh, s, front); curtain(g, L, gh, H, fh, s); if (s.cornice) g.box(-s.cornice, -s.cornice, H - .5, L + s.cornice, .02, H, trim, 'k'); return; }
    const n = Math.max(1, Math.round(L / (s.bay ?? 3.6))), bw = L / n, [ww, wh, sill] = s.win ?? [.42, .5, .28];
    if (gh) {
      for (let j = 0; j < n; j++) {
        const a = j * bw, b = a + bw, wall = s.groundWall ?? s.wall;
        if (s.ground === 'shop' && (front || (i & 1 && L > 9))) shop(g, a, b, gh, s, shopN++);
        else if (s.ground === 'garage' && front) { const o: [number, number, number, number] = [a + bw * .12, b - bw * .12, .02, gh * .78]; win(g, a, b, 0, gh, o, { ...s, depth: .35 }, wall, 1); if (g.lod) g.quad(o[0], o[1], o[2], o[3], -.07, s.accent ?? 'steel'); g.prop('garage', (o[0] + o[1]) / 2, .3, o[2], 0, [(o[1] - o[0]) / 2.6, 1, (o[3] - o[2]) / 2.3], tone(s.accent ?? 'steel')); }
        else if (s.ground === 'arcade' && front) { g.at(0, 1.8, 0, 0, () => win(g, a, b, 0, gh, [a + bw * .1, b - bw * .1, .1, gh - .95], { ...s, office: true, balcony: undefined, surround: false, pediment: false }, wall, 3)); g.box(a - .3, -.05, 0, a + .3, .6, gh, wall, 'bt'); if (j === n - 1) g.box(b - .3, -.05, 0, b + .3, .6, gh, wall, 'bt'); g.quad(a, b, gh - .7, gh, -.01, wall); }
        else if (s.ground === 'lobby' || (s.ground !== 'blank' && !front)) win(g, a, b, 0, gh, [a + bw * .12, b - bw * .12, s.ground === 'lobby' && front ? .05 : 1.1, gh - .7], { ...s, office: true }, wall, 3);
        else g.quad(a, b, 0, gh, 0, wall);
      }
      g.box(-.08, -.16, gh - .22, L + .08, .02, gh, trim, 'k');
    }
    const f0 = gh ? 1 : 0;
    for (let f = f0; f < floors; f++) {
      const zz = gh ? gh + (f - 1) * fh : f * fh;
      for (let j = 0; j < n; j++) {
        const a = j * bw, b = a + bw, m = (a + b) / 2, acc = s.accent && s.checker && (j * 7 + f * 3 + i) % 4 === 0 ? s.accent : s.wall;
        if (f === 0 && front && s.door !== false && j === n >> 1) {      // entrance
          const base = f0 === 0 ? 0 : 0, sw = (bw - 1.5) / 2;
          if (sw > .75) { g.quad(m - .75, m + .75, zz, zz + fh, 0, s.wall); for (const q of [-1, 1]) win(g, q < 0 ? a : m + .75, q < 0 ? m - .75 : b, zz, zz + fh, [q < 0 ? a + sw * .22 : m + .75 + sw * .22, q < 0 ? m - .75 - sw * .22 : b - sw * .22, zz + fh * .3, zz + Math.min(fh - .3, 2.3)], s, s.wall, 1, 1); } else g.quad(a, b, zz, zz + fh, 0, s.wall);
          g.prop('door', m, base, zz + .02, 0, 1, DOORS[s.shutters ?? ''] ?? DOORS[s.frame ?? ''] ?? ['#3d6b73', '#b5533c', '#4a6b4f', '#2f4a6d', '#d9a441'][spot(sd, 3) * 5 | 0]); g.light(m, -1, zz + 2.6, 5); if (sw > .3) g.prop('lantern', m + .8, 0, zz + 1.95); if (z < .5 && spot(sd, 8) < .7) for (const q of spot(sd, 9) < .5 ? [-1] : [-1, 1]) g.prop('pot', m + q * .98, -.42, Math.max(.08, zz + .02), 40 * q, .8 + spot(sd, q) * .35, POTS[spot(sd, 4) * 4 | 0]);
          if (!g.lod) { g.box(m - .95, -1.0, zz + 2.62, m + .95, 0, zz + 2.72, trim, 'k'); }
          continue;
        }
        const bal = s.balcony && !(i & 1) && f > 0 && (j + (s.checker ? f : 0)) % (s.every ?? 2) === 0;
        const hw = bw * (bal ? Math.min(.44, ww * .62) : ww / 2), z0 = zz + (bal ? .06 : fh * sill), z1 = Math.min(zz + fh - .18, zz + fh * (sill + wh));
        const o: [number, number, number, number] = [m - hw, m + hw, z0, bal ? Math.max(z1, zz + 2.4) : z1];
        win(g, a, b, zz, zz + fh, o, s, acc, bal ? 3 : s.cols, s.rows);
        if (bal) balcony(g, a + bw * .06, b - bw * .06, zz, s.balcony!, s.trim ?? 'concrete');
        const q1 = spot(sd, i * 41 + j, f), q2 = spot(sd, f, i * 17 + j + .5), wd = o[1] - o[0];
        if (bal && f < 14) { const y = s.balcony === 'iron' ? -.5 : -.8, hb = bw * .44; if (q1 < .30 && hb > 1.05 && s.balcony !== 'iron') g.prop('balkonset', m, y, zz, q2 * 30 - 15, .86); else if (q1 < .45 && hb > .8 && s.balcony !== 'iron') g.prop('rack', m + (q2 - .5) * .5, y, zz, 0, .9); else if (q1 < .85) for (const e of q2 < .5 ? [-1] : [-1, 1]) g.prop('pot', m + e * (hb - .32), y - .1, zz, q2 * 360, .75 + .5 * (q2 * 7 % 1), POTS[q2 * 13 % 1 * 4 | 0]); }
        else if (!s.office && front && f < 6 && q1 < .20 && wd > .92 && wd < 2.6) g.prop('flowerbox', m, -.02, o[2] + .2, 0, [wd / 1.2, 1, 1], BLOOM[q2 * 6 | 0]);
        else if (f < 9 && f >= f0 && (front ? q1 > .965 : q1 > .86) && fh * sill > .8 && z + zz + o[2] > 1.6) g.prop('ac', m + (q2 - .5) * .3, 0, o[2] - .76);
        else if (!s.office && f > 0 && f < 9 && q1 > .82 && q1 < .85 && o[0] - a > .45) g.prop('satdish', o[0] - .3, 0, o[2] + .4);
        if (g.lod) continue;
        if (!bal && s.trim) g.box(o[0] - .08, -.1, o[2] - .1, o[1] + .08, .02, o[2], trim, 'bk');
        if (s.surround) { g.box(o[0] - .15, -.07, o[2], o[0], 0, o[3], trim, 'kbt'); g.box(o[1], -.07, o[2], o[1] + .15, 0, o[3], trim, 'kbt'); g.box(o[0] - .2, -.1, o[3], o[1] + .2, 0, o[3] + .2, trim, 'k'); }
        if (s.pediment && f <= f0 + 1) g.face([[o[0] - .3, -.12, o[3] + .2], [o[1] + .3, -.12, o[3] + .2], [m, -.12, o[3] + .62]], trim);
        if (s.shutters && !bal) for (const q of [o[0] - hw * .9 - .03, o[1] + .03]) g.box(q, -.05, o[2], q + hw * .9, 0, o[3], s.shutters, 'kb');
      }
      if (s.bands && f > f0) g.box(-.06, -.08, zz - .1, L + .06, .02, zz + .08, trim, 'k');
      if (s.quoins && !g.lod) for (let q = 0; q < 5; q++) { const ww2 = q % 2 ? .6 : .42, za = zz + q * fh / 5 + .03, zb = zz + (q + 1) * fh / 5 - .03; g.box(-.05, -.05, za, ww2, 0, zb, trim, 'kl'); g.box(L - ww2, -.05, za, L + .05, 0, zb, trim, 'kr'); }
    }
    if (!(i & 1) && !s.piers && !s.quoins && H > 2.2 && H < 16 && L > 3.4 && (z < 3 || !front)) g.prop('pipe', L - .2, 0, 0, 0, [1, 1, H - .1]);
    if (s.piers) for (let j = 0; j <= n; j++) g.box(Math.max(-.12, j * bw - .3), -.16, 0, Math.min(L + .12, j * bw + .3), 0, H, s.wall, 'kb');
    if (s.cornice) { const c = s.cornice; g.box(-c * .4, -c * .4, H - .6, L + c * .4, .02, H - .3, trim, 'k'); g.box(-c, -c, H - .3, L + c, .02, H + .02 + i * .004, trim, 'k'); }
  });
  return top;
}

function lobby(g: Geo, L: number, h: number, s: Style, front: boolean) {
  const n = Math.max(1, Math.round(L / 4)), bw = L / n;
  for (let j = 0; j < n; j++) win(g, j * bw, (j + 1) * bw, 0, h, [j * bw + .3, (j + 1) * bw - .3, .1, h - .8], { ...s, office: true, depth: .5, frame: 'frame_dark' }, s.groundWall ?? 'stone', 2, 2);
  if (front) { g.box(L / 2 - 4, -3, Math.min(3.6, h - .8), L / 2 + 4, 0, Math.min(3.6, h - .8) + .25, 'steel_dark', ''); g.light(L / 2, -2, 3.2, 10); }
}

function curtain(g: Geo, L: number, z0: number, z1: number, fh: number, s: Style) {
  const nf = Math.max(1, Math.round((z1 - z0) / fh)), h = (z1 - z0) / nf, pw = g.lod ? 4.5 : s.big ? 3 : 1.6, n = Math.max(1, Math.round(L / pw)), sp = s.spandrel ?? 'steel_dark', fr = s.frame ?? 'steel_dark', f = s.fins ?? 0;
  for (let k = 0; k < nf; k++) {
    const a = z0 + k * h;
    g.quad(0, L, a, a + .75, -.02, sp);
    for (let j = 0; j < n; j++) g.pane(L * j / n, L * (j + 1) / n, a + .75, a + h, .04, true, s.tint);
  }
  const every = g.lod ? 1 : 1;
  for (let j = 0; j <= n; j += every) { const x = L * j / n; g.box(x - .05, -(f || .07), z0, x + .05, .05, z1, fr, 'kbt'); }
}

// ---- roofs ---------------------------------------------------------------

export function flatRoof(g: Geo, x: number, y: number, w: number, d: number, z: number, o: { parapet?: number; wall?: string; floor?: string; cap?: string } = {}) {
  const p = o.parapet ?? .8, wall = o.wall ?? 'plaster', cap = o.cap ?? 'steel_dark', t = .28, X = w / 2, Y = d / 2;
  g.at(x, y, z, 0, () => {
    g.flat(-X, -Y, X, Y, .01, o.floor ?? 'gravel');
    if (p > 0) { g.box(-X, -Y, -.02, X, -Y + t, p, wall, 'b', cap); g.box(-X, Y - t, -.02, X, Y, p, wall, 'b', cap); g.box(-X, -Y + t, -.02, -X + t, Y - t, p, wall, 'bfk', cap); g.box(X - t, -Y + t, -.02, X, Y - t, p, wall, 'bfk', cap); }
  });
  if (w > 8 && d > 7 && z > 4) { const q = spot(w, d, z); if (q < .5) g.prop('antenna', x + X - 1, y + Y - .9, z, q * 700); if (q > .25 && q < .8) g.prop('vent', x - X + 1.1, y + Y - 1, z); }
  g.roofs.push({ x, y, w: w - 1, d: d - 1, z });
}

/** Gable (or hip) roof over a centred rectangle; ridge along x unless turn is set. Returns ridge height. */
export function pitched(g: Geo, x: number, y: number, w: number, d: number, z: number, pitch: number, key: string, o: { over?: number; gable?: string; hip?: boolean; turn?: boolean; fascia?: string } = {}): number {
  const [W, D] = o.turn ? [d, w] : [w, d], k = Math.tan(pitch * Math.PI / 180), ov = o.over ?? .45, X = W / 2 + ov, Y = D / 2 + ov, ez = -ov * k, rz = D / 2 * k, t = .14, f = o.fascia ?? 'white';
  const rx = o.hip ? Math.max(.05, W / 2 - D / 2) : X;
  g.at(x, y, z, o.turn ? 90 : 0, () => {
    for (const s of [-1, 1]) {
      const F = (p: [number, number, number][], m: string) => g.face(s < 0 ? p : p.slice().reverse(), m);
      F([[-X, s * Y, ez + t], [X, s * Y, ez + t], [rx, 0, rz + t], [-rx, 0, rz + t]], key);
      F([[-X, s * Y, ez - .04], [X, s * Y, ez - .04], [X, s * Y, ez + t], [-X, s * Y, ez + t]], f);
      F([[-rx, 0, rz], [rx, 0, rz], [X, s * Y, ez - .04], [-X, s * Y, ez - .04]], f);
      if (!g.lod) g.tube([-X, s * (Y + .06), ez + .05], [X, s * (Y + .06), ez + .05], .07, 'steel_dark', 5);
      if (o.hip) g.face(s > 0 ? [[X, -Y, ez + t], [X, Y, ez + t], [rx, 0, rz + t]] : [[-X, Y, ez + t], [-X, -Y, ez + t], [-rx, 0, rz + t]], key);
      else {
        for (const q of [-1, 1]) { const xx = q * X, p: [number, number, number][] = [[xx, s * Y, ez - .04], [xx, 0, rz], [xx, 0, rz + t], [xx, s * Y, ez + t]]; g.face(s * q < 0 ? p : p.reverse(), f); }
        if (o.gable) { const xx = s * W / 2, p: [number, number, number][] = [[xx, -D / 2, 0], [xx, D / 2, 0], [xx, 0, rz]]; g.face(s > 0 ? p : p.reverse(), o.gable); }
      }
    }
    if (!o.hip && !g.lod) g.tube([-X, 0, rz + t], [X, 0, rz + t], .12, key, 6);
  });
  return z + rz + t;
}

export function dormer(g: Geo, x: number, y: number, z: number, w: number, h: number, slope: number, wall: string, roof: string) {
  const dl = (h + w * .35) / slope + .3;
  g.at(x - w / 2, y, z, 0, () => {
    win(g, 0, w, -.2, h, [.25, w - .25, .3, h - .12], { wall, frame: 'white', depth: .12 }, wall, 2, 2);
    g.face([[0, h / slope + .3, h], [0, 0, h], [0, 0, -.2]], wall); g.face([[w, 0, -.2], [w, 0, h], [w, h / slope + .3, h]], wall);
  });
  pitched(g, x, y + dl / 2 - .1, w, dl, z + h - .05, 35, roof, { turn: true, over: .15, gable: wall });
}

/** Mansard with optional dormers; returns the flat top's height. */
export function mansard(g: Geo, x: number, y: number, w: number, d: number, z: number, h: number, key: string, trim = 'white', dormers = true): number {
  const i = h * .42, X = w / 2, Y = d / 2;
  g.at(x, y, z, 0, () => {
    const o = rect(w, d), n = rect(w - 2 * i, d - 2 * i);
    for (let k = 0; k < 4; k++) { const a = o[k], b = o[(k + 1) % 4], c = n[(k + 1) % 4], e = n[k]; g.face([[...a, 0], [...b, 0], [...c, h], [...e, h]], key); }
    g.flat(-X + i, -Y + i, X - i, Y - i, h, 'seam#b9bcc0');
    if (dormers) sides(g, o, 0, (_s, L) => { const c = Math.max(1, Math.round((L - 2) / 4)); for (let q = 0; q < c; q++) dormer(g, L * (q + .5) / c, .28, .45, 1.45, h * .55, h / i, trim, key); });
  });
  g.roofs.push({ x, y, w: w - 2 * i - 1, d: d - 2 * i - 1, z: z + h });
  return z + h;
}

export function sawtooth(g: Geo, x: number, y: number, w: number, d: number, z: number, n: number, h: number, roof: string, wall: string) {
  const s = w / n;
  g.at(x - w / 2, y, z, 0, () => {
    for (let i = 0; i < n; i++) {
      const a = i * s, b = a + s, Y = d / 2;
      g.face([[b, -Y, .1], [b, Y, .1], [a, Y, h], [a, -Y, h]], roof);
      g.face([[a, -Y, 0], [b, -Y, 0], [a, -Y, h]], wall); g.face([[b, Y, 0], [a, Y, 0], [a, Y, h]], wall);
      g.at(a, Y, 0, -90, () => { const c = g.lod ? 3 : Math.round(d / 2); g.quad(0, d, 0, .5, 0, 'steel_dark'); g.quad(0, d, h - .25, h, 0, 'steel_dark'); for (let q = 0; q < c; q++) g.pane(d * q / c, d * (q + 1) / c, .5, h - .25, 0, true, '#cfe8dc'); });
    }
  });
}

export function dome(g: Geo, x: number, y: number, z: number, r: number, key: string, lantern = true, sz = 1) {
  g.sphere(x, y, z, r, key, sz, true, 28);
  if (lantern) { const t = z + r * sz; g.cyl(x, y, t - .15 * r, t + r * .28, r * .17, 'white', r * .17, 10); g.cyl(x, y, t + r * .28, t + r * .5, r * .2, key, .02, 10); g.cyl(x, y, t + r * .5, t + r * .95, .05, 'gold', .02, 5); }
}

export function barrel(g: Geo, x: number, y: number, w: number, d: number, z: number, h: number, key: string, end = 'glass', turn = false) {
  const n = g.lod ? 6 : 14;
  g.at(x, y, z, turn ? 90 : 0, () => {
    const [W, D] = turn ? [d, w] : [w, d], P = (i: number): [number, number] => { const t = Math.PI * i / n; return [-Math.cos(t) * D / 2, Math.sin(t) * h]; };
    for (let i = 0; i < n; i++) { const [a, b] = [P(i), P(i + 1)]; g.face([[-W / 2, a[0], a[1]], [W / 2, a[0], a[1]], [W / 2, b[0], b[1]], [-W / 2, b[0], b[1]]], key); }
    const ring = Array.from({ length: n + 1 }, (_, i) => P(i));
    g.face(ring.map(p => [W / 2, p[0], p[1]] as [number, number, number]), end); g.face(ring.slice().reverse().map(p => [-W / 2, p[0], p[1]] as [number, number, number]), end);
  });
}

// ---- roof equipment and yard -------------------------------------------

export function hvac(g: Geo, x: number, y: number, z: number, w = 2.4, d = 1.5, h = 1.3) { g.prop('hvac', x, y, z, 0, [w / 2.2, d / 1.4, h / 1.25]); g.prop('vent', x + w * .5 + .7, y - d * .3, z); }
export function roofKit(g: Geo, n = 3) {
  const f = g.roofs[g.roofs.length - 1];
  if (!f || f.w < 5 || f.d < 4) return;
  for (let i = 0; i < n; i++) hvac(g, f.x + (i - (n - 1) / 2) * Math.min(4.5, f.w / n), f.y + f.d * .18, f.z, 1.8 + g.r(), 1.3, 1 + g.r() * .5);
}
export function chimney(g: Geo, x: number, y: number, z: number, h: number, key = 'brick_red') { if (key === 'brick_red') { g.prop('chimney', x, y, z + Math.max(0, h - 1)); if (h > 1.05) g.cbox(x, y, z, .74, .74, h - .98, key); return; } g.cbox(x, y, z, .75, .75, h, key); g.cbox(x, y, z + h, .9, .9, .12, 'concrete', ''); g.cyl(x, y, z + h + .1, z + h + .45, .14, 'rust', .12, 8); }
export function stack(g: Geo, x: number, y: number, z: number, h: number, r: number, key = 'brick_red') {
  const at = (t: number) => r * (1 - .42 * t);
  g.cyl(x, y, z, z + h * .7, r, key, at(.7), 22, null);
  for (let i = 0; i < 4; i++) g.cyl(x, y, z + h * (.7 + i * .075), z + h * (.775 + i * .075), at(.7 + i * .075), i % 2 ? 'paint_white' : 'red', at(.775 + i * .075), 22, i === 3 ? 'black' : null);
  g.puff(x, y, z + h);
}
export function solarRow(g: Geo, x: number, y: number, z: number, w: number, d = 1.9, h = 1) { g.face([[x - w / 2, y - d / 2, z + .25], [x + w / 2, y - d / 2, z + .25], [x + w / 2, y + d / 2, z + h], [x - w / 2, y + d / 2, z + h]], 'solar'); g.face([[x + w / 2, y + d / 2, z], [x - w / 2, y + d / 2, z], [x - w / 2, y + d / 2, z + h], [x + w / 2, y + d / 2, z + h]], 'steel_dark'); }
export function ground(g: Geo, w: number, d: number, key = 'grass', z = .04) { g.box(-w / 2, -d / 2, -.6, w / 2, d / 2, z, key); }
export function path(g: Geo, x0: number, y0: number, x1: number, y1: number, key = 'pavers', z = .08) { g.box(x0, y0, 0, x1, y1, z, key); }
export function fence(g: Geo, pts: [number, number][], h = 1.1, key = 'wood_warm') {
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    g.at(a[0], a[1], 0, Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI, () => {
      if (g.lod) { g.face([[0, 0, 0], [L, 0, 0], [L, 0, h], [0, 0, h]], key); return; }
      const n = Math.max(1, Math.round(L / 2.2));
      for (let q = 0; q <= n; q++) g.cbox(L * q / n, .045, 0, .1, .1, h + .08, key);
      for (const z of [h * .24, h * .74]) g.box(0, 0, z, L, .035, z + .075, key, 'blr');
      const long = L > 24, m = Math.max(1, Math.round(L / (long ? .42 : .155))), w = long ? .32 : .098; for (let q = 0; q < m; q++) { const x = (q + .5) * L / m; g.box(x - w / 2, -.024, .06, x + w / 2, 0, h - .05, key, 'bt'); g.face([[x - w / 2, -.024, h - .05], [x + w / 2, -.024, h - .05], [x, -.024, h]], key); g.face([[x + w / 2, 0, h - .05], [x - w / 2, 0, h - .05], [x, 0, h]], key); }
    });
  }
}
/** Clipped hedge: a plain core for the distance and leafy pieces near the camera. */
export function hedge(g: Geo, x0: number, y0: number, x1: number, y1: number, h = 1.1) {
  g.box(x0 + .06, y0 + .06, 0, x1 - .06, y1 - .06, h - .07, 'hedge'); const X = x1 - x0, Y = y1 - y0, along = X > Y, L = along ? X : Y, W = along ? Y : X, n = Math.max(1, Math.round(L / 1.5)); if (n > 60) return;
  for (let i = 0; i < n; i++) { const t = (i + .5) / n; g.prop('hedge', along ? x0 + X * t : (x0 + x1) / 2, along ? (y0 + y1) / 2 : y0 + Y * t, 0, (along ? 0 : 90) + (i % 2) * 180, [L / n, W / .7, h]); }
}
export function lamp(g: Geo, x: number, y: number, h = 4.5) { const k = h / 4.05; g.prop('lampP', x, y, 0, 0, k); g.light(x, y, h, 10); }
export function bench(g: Geo, x: number, y: number, rot = 0) { g.prop('bench', x, y, 0, rot); }
export function bed(g: Geo, x0: number, y0: number, x1: number, y1: number, c = '#c8506a') {
  const w = x1 - x0, d = y1 - y0, nx = Math.max(1, Math.round(w / .92)), ny = Math.max(1, Math.round(d / .92)); g.box(x0, y0, 0, x1, y1, .14, 'soil'); g.box(x0 + .1, y0 + .1, .14, x1 - .1, y1 - .1, .19, 'leaf', 't');
  const M = [c, c, '#f1ece0', tone(c) === '#e8b63a' ? '#c8506a' : '#e8b63a']; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = x0 + (i + .5) * w / nx, y = y0 + (j + .5) * d / ny, q = spot(x, y, i + j); g.prop('flowers', x, y, .13, Math.floor(q * 4) * 90, [.98, .85 + q * .4, .98], M[Math.floor(spot(y, x, i) * 4)]); }
}
/** Marked car park with a few parked cars. */
export function parking(g: Geo, x0: number, y0: number, x1: number, y1: number, fill = .6) {
  g.box(x0, y0, 0, x1, y1, .06, 'asphalt');
  const cols = ['#d5d9dc', '#30353b', '#d0463a', '#3f78b5', '#f3f1ea', '#7d858c'], n = Math.floor((x1 - x0) / 2.6), rows = Math.max(1, Math.floor((y1 - y0) / 8.5));
  for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
    const x = x0 + 1.3 + i * 2.6 + ((x1 - x0) - n * 2.6) / 2, y = y0 + 2.7 + r * 8.5;
    g.flat(x - 1.33, y - 2.4, x - 1.25, y + 2.4, .075, 'paint_white');
    if (g.r() < fill) carBox(g, x, y, cols[g.r() * 6 | 0]);
  }
}
/** A plain colour for something painted, out of a material name. */
const TONES: Record<string, string> = { steel: '#aeb6bc', red: '#b8332a', blue: '#2f6aa8', green: '#3f7a58', orange: '#d87a2c', white: '#eef0ef', black: '#25282c', alu: '#c4cacd', steel_dark: '#454c53', frame_dark: '#3b4148', paint_yellow: '#e3b52e', concrete: '#b9b7b0' };
export const tone = (k: string) => k.includes('#') ? '#' + k.split('#')[1] : TONES[k] ?? '#aeb6bc';
const PARK = ['hatch', 'sedan', 'suv', 'city', 'kombi', 'hatch', 'mpv', 'kombi', 'suv', 'city', 'sedan', 'coupe', 'pickup', 'hatch', 'oldie', 'suv', 'van'];
/** A parked car. */
export function carBox(g: Geo, x: number, y: number, c: string, k = Math.abs(Math.sin(x * 12.99 + y * 78.23) * 437.58) % 1) { const w = k * 61 % 1; g.prop(PARK[Math.floor(k * PARK.length)], x + (w - .5) * .22, y + (k * 23 % 1 - .5) * .35, .06, (k * 7 % 1 < .3 ? 180 : 0) + (w - .5) * 3, 1, c); }
const CARS = ['#eceeee', '#30353b', '#d0463a', '#3f78b5', '#f3f1ea', '#7d858c', '#4d8a6c', '#e2a73c', '#a9483f', '#8fb7d3'];
/** Paved strip from the street with, more often than not, a car on it. `y1` is where it ends. */
export function drive(g: Geo, x0: number, y0: number, x1: number, y1: number, chance = .7) { const a = g.r(), b = g.r(); path(g, x0, y0, x1, y1, a < .5 ? 'pavers' : 'gravel', .07); const w = (x0 + x1) / 2; if (a * 13 % 1 < .6) g.prop('post', x0 - .22, y0 + .35, .04, 0, 1, POTS[a * 57 % 1 * 4 | 0]); if (b >= chance && y1 - y0 > 2.4) g.prop('bins', w, y1 - .55, .07, 0, .9); if (b < chance && y1 - y0 > 4.6) carBox(g, (x0 + x1) / 2, Math.min(y0 + 3.4, y1 - 2.3), CARS[Math.floor(a * 97) % CARS.length]); }
/** What people keep behind the house: terrace, vegetables, shed, swing, trampoline, washing line, sandpit. */
export function garden(g: Geo, x0: number, y0: number, x1: number, y1: number) {
  const w = x1 - x0, d = y1 - y0, n = Math.min(4, Math.floor(w / 4.2)), R = Array.from({ length: 9 }, () => g.r()); if (n < 1 || d < 2.6) return; const all = ['terasz', 'agyas', 'kamra', 'hinta', 'trambulin', 'kotel', 'homok', 'agyas'], s = w / n, k0 = Math.floor(R[0] * 8);
  for (let i = 0; i < n; i++) {
    const t = i ? all[(k0 + i * 3) % 8] : 'terasz', x = x0 + (i + .5) * s, y = y0 + 1.7 + R[i + 1] * Math.max(0, d - 3.4), e = Math.min(1.5, d / 2 - .1);
    if (t === 'terasz') { g.box(x - 1.9, y0 - .2, 0, x + 1.9, y0 + 2.6, .1, 'wood_grey'); g.at(0, 0, .1, 0, () => umbrella(g, x, y0 + 1.2, ['canvas_red', 'canvas_cream', 'canvas_green'][Math.floor(R[5] * 3)])); if (R[4] < .6) g.prop('grill', x - 1.55, y0 + .35, .1, R[4] * 500); if (R[3] < .7) g.prop('pot', x + 1.6, y0 + .1, .1, R[3] * 500, 1, POTS[R[3] * 4 | 0]); }
    else if (t === 'agyas') { const L = Math.min(4.6, d - .6); for (let r = 0; r < 3; r++) { const X = x - 1.5 + r * 1.15; g.box(X, y0 + .4, 0, X + .8, y0 + .4 + L, .22, 'wood_grey', 'b', 'soil'); g.prop('veg', X + .4, y0 + .4 + L / 2, .2, r % 2 ? 90 : -90, [L / 2.9, 1, .8 + r * .12]); } }
    else if (t === 'kamra') { g.cbox(x, y1 - 1.5, 0, 2.6, 2.1, 2, R[6] < .5 ? 'wood_warm' : 'wood_grey'); g.face([[x - 1.5, y1 - 2.8, 1.95], [x + 1.5, y1 - 2.8, 1.95], [x + 1.5, y1 - 1.5, 2.75], [x - 1.5, y1 - 1.5, 2.75]], 'slate'); g.face([[x + 1.5, y1 - .2, 1.95], [x - 1.5, y1 - .2, 1.95], [x - 1.5, y1 - 1.5, 2.75], [x + 1.5, y1 - 1.5, 2.75]], 'slate'); g.quad(x - .45, x + .45, .05, 1.8, y1 - 2.57, 'frame_dark'); }
    else if (t === 'hinta') g.prop(R[7] < .6 ? 'swing' : 'slide', x, y, 0, R[7] < .6 ? 0 : 180, .92, ['#e8604c', '#3f9fd8', '#f0b429'][Math.floor(R[8] * 3)]);
    else if (t === 'trambulin') { g.cyl(x, y, .62, .72, e, 'blue', e, 16, null); g.cyl(x, y, .7, .72, e - .22, 'black', e - .22, 16); if (!g.lod) for (let q = 0; q < 6; q++) { const a = q * 1.047; g.cyl(x + Math.cos(a) * e, y + Math.sin(a) * e, 0, 2.1, .03, 'steel', .03, 4, null); } }
    else if (t === 'kotel') { if (g.lod) continue; for (const a of [-1.7, 1.7]) g.cyl(x + a, y, 0, 1.9, .05, 'steel', .05, 5); g.tube([x - 1.7, y, 1.8], [x + 1.7, y, 1.8], .012, 'white', 3); ['#e8e4da', '#5b86b0', '#c9574a', '#e6d9a8'].forEach((c, q) => { const a = x - 1.4 + q * .75; g.box(a, y - .015, 1, a + .6, y + .015, 1.78, c, ''); }); }
    else { g.box(x - 1.2, y - 1.1, 0, x + 1.2, y + 1.1, .22, 'wood_warm', 'b', 'sand'); if (!g.lod) { g.cbox(x + .4, y, .2, .3, .3, .22, 'red'); g.cbox(x - .5, y + .4, .2, .22, .22, .18, 'paint_yellow'); } }
  }
}
export function silo(g: Geo, x: number, y: number, r: number, h: number, key = 'corrugated') { g.cyl(x, y, 0, h, r, key, r, 20, null); g.cyl(x, y, h, h + r * .55, r * 1.03, 'steel', .2, 20); }
export function tank(g: Geo, x: number, y: number, r: number, h: number, key = 'white') { g.cyl(x, y, 0, h, r, key, r, 24); g.cyl(x, y, h * .8, h * .84, r + .06, 'steel_dark', r + .06, 24, null); if (!g.lod) railing(g, Array.from({ length: 13 }, (_, i) => [x + r * .97 * Math.cos(i * Math.PI / 6), y + r * .97 * Math.sin(i * Math.PI / 6)] as [number, number]), h, .9, 'paint_yellow'); }
export function basin(g: Geo, x: number, y: number, r: number, liquid = 'water') { g.cyl(x, y, 0, 1.3, r, 'concrete', r, 28, null); g.cyl(x, y, 1.0, 1.02, r - .35, liquid, r - .35, 28); g.cyl(x, y, 1.02, 1.3, r - .35, 'concrete', r, 28, null); g.box(x - r, y - .35, 1.35, x + r, y + .35, 1.5, 'steel_dark', ''); g.cyl(x, y, 1, 2, .5, 'concrete', .5, 10); }
export function container(g: Geo, x: number, y: number, z: number, c: string, rot = 0) { g.prop('container', x, y, z, rot, 1, c); }
export function flag(g: Geo, x: number, y: number, h = 9) { g.prop('flag', x, y, 0, 0, h / 9); }
export function helipad(g: Geo, x: number, y: number, z: number, r = 5) { g.cyl(x, y, z, z + .35, r, 'concrete', r, 24, 'court_green'); g.flat(x - 1.5, y - 1.9, x - .9, y + 1.9, z + .37, 'paint_white'); g.flat(x + .9, y - 1.9, x + 1.5, y + 1.9, z + .37, 'paint_white'); g.flat(x - .9, y - .3, x + .9, y + .3, z + .37, 'paint_white'); }
export function columns(g: Geo, x0: number, x1: number, y: number, z: number, h: number, n: number, key = 'stone', r = .42) { for (let i = 0; i < n; i++) { const x = x0 + (x1 - x0) * i / (n - 1); g.cbox(x, y, z, r * 2.5, r * 2.5, .3, key); g.cyl(x, y, z + .3, z + h - .3, r, key, r * .86, 14, null); g.cbox(x, y, z + h - .3, r * 2.5, r * 2.5, .3, key, ''); } }
/** Classical portico with a pediment, projecting from y towards -y. */
export function portico(g: Geo, x: number, y: number, w: number, z: number, h: number, n = 6, key = 'stone', dep = 3.4) {
  for (let i = 0; i < 5; i++) g.box(x - w / 2 - .5 - (4 - i) * .4, y - dep - .5 - (4 - i) * .4, 0, x + w / 2 + .5 + (4 - i) * .4, y, z * (i + 1) / 5, key, 'bk');
  columns(g, x - w / 2 + .6, x + w / 2 - .6, y - dep + .5, z, h, n, key);
  g.box(x - w / 2 - .2, y - dep, z + h, x + w / 2 + .2, y, z + h + .9, key, '');
  g.face([[x - w / 2 - .4, y - dep - .1, z + h + .9], [x + w / 2 + .4, y - dep - .1, z + h + .9], [x, y - dep - .1, z + h + .9 + w * .17]], key);
  for (const s of [-1, 1]) { const p: [number, number, number][] = [[x + s * (w / 2 + .5), y - dep - .3, z + h + .85], [x + s * (w / 2 + .5), y + 1, z + h + .85], [x, y + 1, z + h + .95 + w * .17], [x, y - dep - .3, z + h + .95 + w * .17]]; g.face(s > 0 ? p : p.reverse(), 'copper'); }
}
export function clock(g: Geo, x: number, y: number, z: number, r = 1) { g.at(x, y, z, 0, () => { const n = 20; g.face(Array.from({ length: n }, (_, i) => [Math.cos(2 * Math.PI * i / n) * r, -.08, Math.sin(2 * Math.PI * i / n) * r] as [number, number, number]), 'offwhite'); g.box(-.05, -.12, 0, .05, -.09, r * .8, 'black', ''); g.box(0, -.12, -.05, r * .55, -.09, .05, 'black', ''); }); }
export function crane(g: Geo, x: number, y: number, h: number, arm: number, key = 'paint_yellow') { for (const [a, b] of [[-.7, -.7], [.7, -.7], [.7, .7], [-.7, .7]]) g.box(x + a - .08, y + b - .08, 0, x + a + .08, y + b + .08, h, key); for (let z = 0; z < h - 2; z += 2.4) { g.tube([x - .7, y - .7, z], [x + .7, y - .7, z + 2.4], .04, key, 3); g.tube([x + .7, y + .7, z], [x - .7, y + .7, z + 2.4], .04, key, 3); } g.box(x - arm * .3, y - .5, h, x + arm, y + .5, h + .25, key, ''); g.tube([x, y, h + 3.5], [x + arm * .9, y, h + .3], .05, key, 4); g.tube([x, y, h + 3.5], [x - arm * .28, y, h + .3], .05, key, 4); g.box(x - .4, y - .4, h, x + .4, y + .4, h + 3.6, key); g.cbox(x - arm * .26, y, h - 1, 1.6, 1.2, 1.4, 'concrete', ''); }
export function fountain(g: Geo, x: number, y: number, r = 3) { g.prop('fountain', x, y, 0, 0, [r, r, r * .62 + .6]); }
export function pool(g: Geo, x0: number, y0: number, x1: number, y1: number) { g.box(x0 - .9, y0 - .9, 0, x1 + .9, y1 + .9, .18, 'wood_grey'); g.flat(x0, y0, x1, y1, .2, 'water'); }
export function umbrella(g: Geo, x: number, y: number, c = 'canvas_red') { const p = c.includes('green') ? '#5fae8b' : c.includes('cream') ? '#f3e6c4' : '#e8604c'; g.prop('cafe', x, y, 0, (x * 37 + y * 11) % 360, 1, p); }
