// Drawings made from data: road cross-sections, pictures from the Blender sheets, problem icons for the 3D view.
import * as THREE from 'three';
import type { RoadType, Strip } from '../data/roads';
import { SURFACES } from '../data/roads';
import ART from './art.json';
import { rawIcon } from './dom';

const SURF: Record<string, string> = { aszfalt: '#5a6068', macskako: '#8d857a', terko: '#b7a48d', murva: '#b9b0a0', fold: '#a88a63' };
const FILL: Record<Strip['k'], string> = { d: '', b: '#a4483c', c: '#3f8a63', p: '#6d747d', x: '', h: '#6a7078', r: '#7a8087', q: '#7fae58', k: '#9a9184', s: '#cfd3d2', w: '#d9c7ae', t: '#8bb765', g: '#8bb765', f: '#8bb765', m: '#c3c8c7', n: '#7d8b92' };

/** Cross-section of a road, left to right, drawn to scale. `hot` marks a selected strip. */
export function section(r: Pick<RoadType, 'strips' | 'width' | 'surface' | 'wires'>, o: { h?: number; hot?: number; pad?: number; crop?: number } = {}): string {
  const H = o.h ?? 46, pad = o.pad ?? 1, W = r.width + pad * 2, top = o.crop ?? 0, K = H / (11 - top), y0 = 8.6, base = SURF[r.surface], raised = 'stgfmnq';
  let s = '';
  r.strips.forEach((q, i) => {
    const x = q.x - q.w / 2 + r.width / 2 + pad, up = raised.includes(q.k) ? .28 : 0, y = y0 - up, c = x + q.w / 2, fill = FILL[q.k] || base;
    s += `<rect x="${x}" y="${y}" width="${q.w}" height="${11 - y}" fill="${fill}"/>`;
    if (i === o.hot) s += `<rect x="${x}" y="0" width="${q.w}" height="${y}" fill="#f4b400" opacity=".28"/>`;
    if (q.k === 't') s += `<rect x="${c - .13}" y="${y - 2.6}" width=".26" height="2.6" fill="#6b4b33"/><circle cx="${c}" cy="${y - 4}" r="1.9" fill="#4d8a3c"/><circle cx="${c - .6}" cy="${y - 4.6}" r="1" fill="#67a552"/>`;
    if (q.k === 'f') for (let k = 0; k < 3; k++) s += `<circle cx="${x + q.w * (k + .5) / 3}" cy="${y - .22}" r=".24" fill="${['#d2476a', '#e8b93a', '#fff'][k]}"/>`;
    if (q.k === 'n') s += `<rect x="${c - .12}" y="${y - (q.w >= .5 ? 2.8 : 1)}" width=".24" height="${q.w >= .5 ? 2.8 : 1}" fill="#6c7a82"/>`;
    if (q.k === 's' || q.k === 'w') s += person(c, y, i);
    if (q.k === 'c') s += `<circle cx="${c - .45}" cy="${y - .34}" r=".33" fill="none" stroke="#1b3a63" stroke-width=".13"/><circle cx="${c + .45}" cy="${y - .34}" r=".33" fill="none" stroke="#1b3a63" stroke-width=".13"/>` + person(c, y - .35, i);
    if (q.k === 'd' || q.k === 'p' || q.k === 'b' || q.k === 'r' || q.k === 'q' || q.k === 'k') s += vehicle(q.k, c, y, i, Math.min(q.w - .5, 2.5));
    if ((q.k === 'd' || q.k === 'x' || q.k === 'b') && r.strips[i + 1] && 'dxb'.includes(r.strips[i + 1].k)) s += `<rect x="${x + q.w - .08}" y="${y}" width=".16" height=".34" fill="#fff"/>`;
    if ('dbcrqk'.includes(q.k) && q.dir) s += `<path d="M${c - .5} ${10.2} h1 l0 0" stroke="#fff" stroke-width=".2" fill="none"/><path d="${q.dir > 0 ? `M${c - .45} 10.35 L${c} 9.55 L${c + .45} 10.35` : `M${c - .45} 9.55 L${c} 10.35 L${c + .45} 9.55`} Z" fill="#fff"/>`;
  });
  if (r.wires) s += `<path d="M${pad} 1.2 H${W - pad}" stroke="#4a5560" stroke-width=".09"/>`;
  return `<svg class="section" preserveAspectRatio="xMidYMax meet" viewBox="0 ${top} ${W} ${11 - top}" height="${H}" width="${Math.round(W * K)}" role="img" aria-label="Keresztmetszet, ${r.width.toFixed(1)} méter, ${SURFACES[r.surface].name}">${s}</svg>`;
}
const person = (x: number, y: number, i: number) => { const c = ['#1b3a63', '#b5493a', '#4f7a56', '#7a5a8c'][i % 4]; return `<path d="M${x - .2} ${y} L${x - .16} ${y - .8} H${x + .16} L${x + .2} ${y}" fill="#2c3440"/><rect x="${x - .24}" y="${y - 1.42}" width=".48" height=".7" rx=".14" fill="${c}"/><circle cx="${x}" cy="${y - 1.6}" r=".17" fill="#d9a983"/>`; };
function vehicle(k: string, x: number, y: number, i: number, w: number): string {
  const tall = k !== 'd' && k !== 'p', h = tall ? 3 : 1.35, col = k === 'b' ? '#1d4e89' : k === 'k' ? '#2f7a4d' : tall ? '#f4b400' : ['#c9ced2', '#b5493a', '#33475b', '#e8e6df', '#5d7f9b'][i % 5];
  if (!tall) return `<rect x="${x - .85}" y="${y - .4}" width=".3" height=".4" fill="#1c2026"/><rect x="${x + .55}" y="${y - .4}" width=".3" height=".4" fill="#1c2026"/><rect x="${x - .92}" y="${y - .95}" width="1.84" height=".72" rx=".18" fill="${col}"/><path d="M${x - .7} ${y - .95} L${x - .52} ${y - h - .1} H${x + .52} L${x + .7} ${y - .95} Z" fill="${col}"/><path d="M${x - .56} ${y - .98} L${x - .43} ${y - h} H${x + .43} L${x + .56} ${y - .98} Z" fill="#26323d"/>`;
  return `<rect x="${x - w / 2 + .2}" y="${y - .4}" width=".35" height=".4" fill="#1c2026"/><rect x="${x + w / 2 - .55}" y="${y - .4}" width=".35" height=".4" fill="#1c2026"/><rect x="${x - w / 2}" y="${y - h - .1}" width="${w}" height="${h - .15}" rx=".22" fill="${col}"/><rect x="${x - w / 2 + .2}" y="${y - h + .25}" width="${w - .4}" height="1.25" rx=".1" fill="#26323d"/>`;
}

/** Plan of a junction type for the menu, seen from above. */
export function workPic(k: string): string {
  const road = (d: string, w = 7) => `<path d="${d}" stroke="#5a6572" stroke-width="${w}" fill="none"/><path d="${d}" stroke="#fff" stroke-width=".7" stroke-dasharray="3 3" fill="none" opacity=".7"/>`, ramp = (d: string) => `<path d="${d}" stroke="#7d8a96" stroke-width="4" fill="none"/>`, mw = `<path d="M0 32H96" stroke="#454f5b" stroke-width="13"/><path d="M0 32H96" stroke="#e9c46a" stroke-width="1.2"/><path d="M0 28.7H96M0 35.3H96" stroke="#fff" stroke-width=".6" stroke-dasharray="4 4" opacity=".7"/>`, over = road('M48 0V64', 9);
  const ring = (r: number, w: number) => `${road('M0 32H96')}${road('M48 0V64')}<circle cx="48" cy="32" r="${r}" fill="#7fae58" stroke="#5a6572" stroke-width="${w}"/><circle cx="48" cy="32" r="${r * .42}" fill="#e0496b"/>`;
  const S: Record<string, string> = {
    szabaly: `${road('M0 32H96', 12)}${road('M48 0V64', 12)}<rect x="60" y="4" width="14" height="32" rx="5" fill="#1d242c"/><circle cx="67" cy="11" r="3.6" fill="#e5533c"/><circle cx="67" cy="20" r="3.6" fill="#f4b400"/><circle cx="67" cy="29" r="3.6" fill="#3fbf72"/>`,
    kicsi: ring(9, 6), kozepes: ring(13, 8), nagy: ring(19, 8),
    rombusz: `${ramp('M6 32C22 30 34 14 46 14M50 14C62 14 74 30 90 32M90 32C74 34 62 50 50 50M46 50C34 50 22 34 6 32')}${mw}${over}`,
    korcsomopont: `${ramp('M4 32C16 30 24 22 32 24M64 24C72 22 80 30 92 32M92 32C80 34 72 42 64 40M32 40C24 42 16 34 4 32')}${mw}${road('M48 0V14M48 50V64', 9)}<circle cx="48" cy="32" r="18" fill="none" stroke="#5a6572" stroke-width="7"/>`,
    trombita: `${ramp('M4 32C20 30 34 12 47 12M50 12C62 12 76 30 92 32M50 52C70 62 20 66 8 34M46 50C26 56 22 40 38 36')}${mw}${road('M48 0V52', 8)}`,
    lohere: `${ramp('M54 14C78 4 80 28 54 28M42 14C18 4 16 28 42 28M42 50C18 60 16 36 42 36M54 50C78 60 80 36 54 36M4 30C24 28 40 14 44 0M92 30C72 28 56 14 52 0M4 34C24 36 40 50 44 64M92 34C72 36 56 50 52 64')}${mw}${over}`,
  };
  return `<svg class="work" viewBox="0 0 96 64" aria-hidden="true"><rect width="96" height="64" fill="#a9c98a"/>${S[k] ?? ''}</svg>`;
}

/** Head-and-shoulders portrait built from a few character traits. */
/** One picture from a Blender-rendered sheet (blender/modern/sheet.py); empty when there is none. */
type Sheet = 'epuletek' | 'utak' | 'ikonok' | 'arcok';
export function sprite(sheet: Sheet, id: string, cls = ''): string {
  const s = (ART as Record<Sheet, { cols: number; rows: number; ids: string[] }>)[sheet], i = s.ids.indexOf(id); if (i < 0) return ''; const x = i % s.cols / Math.max(1, s.cols - 1) * 100, y = Math.floor(i / s.cols) / Math.max(1, s.rows - 1) * 100;
  return `<i class="sp ${cls}" aria-hidden="true" style="background-image:url(art/${sheet}.webp);background-size:${s.cols * 100}% ${s.rows * 100}%;background-position:${x.toFixed(3)}% ${y.toFixed(3)}%"></i>`;
}

export async function problemAtlas(): Promise<THREE.Texture> {
  const S = 96, c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = c.height = S * 4;
  const L: [string, string][] = [['zap', '#c98a00'], ['droplet', '#1f6fb5'], ['droplets', '#6b5636'], ['trash-2', '#5d6b52'], ['link-2-off', '#c2362b'], ['user-x', '#7a4f9a'], ['store', '#7a4f9a'], ['package-x', '#7a4f9a'], ['flame', '#d9420b'], ['skull', '#4c5157'], ['siren', '#1b3a63'], ['factory', '#6b5636'], ['volume-2', '#a0562a'], ['cross', '#c2362b']];
  await Promise.all(L.map(async ([name, col], i) => {
    const img = new Image(); img.src = 'data:image/svg+xml,' + encodeURIComponent(rawIcon(name).replace('currentColor', '#ffffff').replace(/width="24"/, 'width="96"').replace(/height="24"/, 'height="96"')); await img.decode();
    const X = (i % 4 + .5) * S, Y = ((i >> 2) + .5) * S; x.beginPath(); x.arc(X, Y, S * .46, 0, 7); x.fillStyle = '#ffffff'; x.fill(); x.beginPath(); x.arc(X, Y, S * .4, 0, 7); x.fillStyle = col; x.fill(); x.drawImage(img, X - S * .25, Y - S * .25, S * .5, S * .5);
  }));
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
