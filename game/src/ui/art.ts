// Drawings made from data: road cross-sections, character portraits, problem icons for the 3D view.
import * as THREE from 'three';
import type { RoadType, Strip } from '../data/roads';
import { SURFACES } from '../data/roads';
import { PEOPLE, type Who } from '../sim/story';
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

/** Head-and-shoulders portrait built from a few character traits. */
export function portrait(who: Who): string {
  const p = PEOPLE[who], id = `p-${who}`, shade = 'rgba(20,30,50,.16)';
  const back: Record<string, string> = {
    konty: `<circle cx="60" cy="18" r="11" fill="${p.hair}"/><path d="M33 52 Q30 22 60 22 Q90 22 87 52 L86 66 H34 Z" fill="${p.hair}"/>`, rovid: `<path d="M35 50 Q32 24 60 23 Q88 24 85 50 Z" fill="${p.hair}"/>`,
    hatra: `<path d="M34 52 Q30 20 60 20 Q91 20 86 52 Z" fill="${p.hair}"/>`, bob: `<path d="M29 80 Q24 22 60 21 Q96 22 91 80 Q80 86 77 74 L43 74 Q40 86 29 80 Z" fill="${p.hair}"/>`, kalap: `<path d="M35 54 Q34 40 38 38 H82 Q86 40 85 54 Z" fill="${p.hair}"/>`,
  };
  const front: Record<string, string> = {
    konty: `<path d="M38 46 Q44 28 62 31 Q80 31 82 47 Q72 36 58 38 Q46 39 38 46 Z" fill="${p.hair}"/>`, rovid: `<path d="M38 45 Q40 29 60 29 Q80 29 82 45 Q74 39 66 40 Q50 41 38 45 Z" fill="${p.hair}"/>`,
    hatra: `<path d="M38 44 Q42 27 62 27 Q80 28 82 43 Q76 34 60 34 Q46 34 38 44 Z" fill="${p.hair}"/>`, bob: `<path d="M38 52 Q38 29 62 30 Q82 31 82 52 Q76 40 64 41 Q46 42 38 52 Z" fill="${p.hair}"/>`,
    kalap: `<path d="M22 40 Q60 28 98 40 Q96 47 60 43 Q24 47 22 40 Z" fill="#8a6a3f"/><path d="M39 37 Q40 13 60 14 Q80 13 81 37 Q60 31 39 37 Z" fill="#9c7a4a"/><path d="M39 36 Q60 30 81 36 L81 31 Q60 25 39 31 Z" fill="#5a4126"/>`,
  };
  const frown = who === 'viktor' ? 'M50 72 Q60 74 71 69' : who === 'gergo' ? 'M52 72 H68' : 'M50 70 Q60 78 70 70';
  return `<svg class="portrait" viewBox="0 0 120 120" role="img" aria-label="${p.name}"><defs><clipPath id="${id}"><rect width="120" height="120" rx="4"/></clipPath></defs><g clip-path="url(#${id})"><rect width="120" height="120" fill="#d7e3ea"/><path d="M0 74 L22 60 L40 72 L64 54 L92 70 L120 58 V120 H0 Z" fill="#b7cdb4"/><path d="M0 88 Q40 78 120 92 V120 H0 Z" fill="#8fb7cf"/>
  ${back[p.style]}<path d="M52 76 H68 V92 Q60 98 52 92 Z" fill="${p.skin}"/><path d="M52 80 Q60 88 68 80 V84 Q60 92 52 85 Z" fill="${shade}"/><path d="M14 122 Q16 96 44 90 L60 102 L76 90 Q104 96 106 122 Z" fill="${p.coat}"/><path d="M44 90 L60 104 L76 90 L70 88 L60 97 L50 88 Z" fill="#f2efe8"/><path d="M60 104 L76 90 Q104 96 106 122 H62 Z" fill="${shade}"/>
  <path d="M37 48 Q37 32 60 32 Q83 32 83 48 Q83 70 72 80 Q60 88 48 80 Q37 70 37 48 Z" fill="${p.skin}"/><path d="M63 33 Q83 34 83 48 Q83 70 72 80 Q66 84 61 84 Q74 70 72 52 Q71 40 63 33 Z" fill="${shade}"/><circle cx="36.500" cy="57" r="5" fill="${p.skin}"/><circle cx="83.500" cy="57" r="5" fill="${p.skin}"/>
  ${p.beard ? `<path d="M39 60 Q40 88 60 90 Q80 88 81 60 Q76 70 68 67 Q60 64 52 67 Q44 70 39 60 Z" fill="${p.beard}"/>` : ''}${front[p.style]}
  <ellipse cx="50.500" cy="55" rx="2.500" ry="3" fill="#26303a"/><ellipse cx="69.500" cy="55" rx="2.500" ry="3" fill="#26303a"/><path d="M45 48.500 Q50 ${who === 'viktor' ? 49 : 46} 55 48.500 M65 48.500 Q70 ${who === 'viktor' ? 45 : 46} 75 48.500" stroke="${p.style === 'kalap' ? '#a9a49b' : p.hair}" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M60 56 L58 64 H61.500" stroke="${shade}" stroke-width="1.800" fill="none" stroke-linecap="round"/><path d="${frown}" stroke="#8d3f35" stroke-width="2.200" fill="none" stroke-linecap="round"/>
  ${p.glasses ? '<g fill="none" stroke="#26303a" stroke-width="1.700"><circle cx="50.500" cy="55" r="7"/><circle cx="69.500" cy="55" r="7"/><path d="M57.500 55 H62.500 M43.500 54 L37 53 M76.500 54 L83 53"/></g>' : ''}</g></svg>`;
}

/** 4 x 4 atlas of problem badges, in the order of City.ICON. */
export async function problemAtlas(): Promise<THREE.Texture> {
  const S = 96, c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = c.height = S * 4;
  const L: [string, string][] = [['zap', '#c98a00'], ['droplet', '#1f6fb5'], ['droplets', '#6b5636'], ['trash-2', '#5d6b52'], ['link-2-off', '#c2362b'], ['user-x', '#7a4f9a'], ['store', '#7a4f9a'], ['package-x', '#7a4f9a'], ['flame', '#d9420b'], ['skull', '#4c5157'], ['siren', '#1b3a63'], ['factory', '#6b5636'], ['volume-2', '#a0562a'], ['cross', '#c2362b']];
  await Promise.all(L.map(async ([name, col], i) => {
    const img = new Image(); img.src = 'data:image/svg+xml,' + encodeURIComponent(rawIcon(name).replace('currentColor', '#ffffff').replace(/width="24"/, 'width="96"').replace(/height="24"/, 'height="96"')); await img.decode();
    const X = (i % 4 + .5) * S, Y = ((i >> 2) + .5) * S; x.beginPath(); x.arc(X, Y, S * .46, 0, 7); x.fillStyle = '#ffffff'; x.fill(); x.beginPath(); x.arc(X, Y, S * .4, 0, 7); x.fillStyle = col; x.fill(); x.drawImage(img, X - S * .25, Y - S * .25, S * .5, S * .5);
  }));
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
