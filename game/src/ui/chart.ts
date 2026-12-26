// Small charts: one series per chart, one axis, hover read-out.
import { clamp, el, esc } from './dom';

export interface Series { title: string; data: number[]; fmt: (v: number) => string; min?: number; max?: number; from?: number }
const nice = (v: number) => { const p = 10 ** Math.floor(Math.log10(Math.max(1e-6, v))), f = v / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; };

/** Line chart with an area wash; the latest value is the headline. `label(i)` names a point in time. */
export function lineChart(s: Series, label: (i: number) => string): HTMLElement {
  const W = 330, H = 104, L = 46, R = 10, T = 8, B = 18, d = s.data, n = d.length, last = d[n - 1] ?? 0;
  let lo = s.min ?? Math.min(0, ...d), hi = s.max ?? Math.max(...d, lo + 1e-6); if (s.max === undefined) hi = nice(hi) || 1; if (s.min === undefined && lo < 0) lo = -nice(-lo);
  const X = (i: number) => L + (n < 2 ? 0 : i / (n - 1)) * (W - L - R), Y = (v: number) => T + (1 - (clamp(v, lo, hi) - lo) / (hi - lo || 1)) * (H - T - B), pts = d.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' '), zero = Y(Math.max(lo, 0));
  const ticks = lo < 0 ? [lo, 0, hi] : [lo, (lo + hi) / 2, hi], old = d[Math.max(0, n - 13)] ?? last, diff = last - old, end = (i: number) => { const t = label(i).replace(/^\d{4}\. /, ''); return n > 48 ? t.replace(/, \d\d:\d\d$/, '') : t; };   // the read-out carries the year and the hour; under the axis two full dates would run into each other
  const f = el(`<figure class="chart"><figcaption><span>${esc(s.title)}</span><b>${esc(s.fmt(last))}</b><small>${n > 1 ? `${diff >= 0 ? '+' : '−'}${esc(s.fmt(Math.abs(diff)))} ${n > 12 ? '12 óra' : `${n - 1} óra`} alatt` : 'az első óra után rajzol'}</small></figcaption>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(s.title)}: ${esc(s.fmt(last))}"><g class="grid">${ticks.map(t => `<line x1="${L}" x2="${W - R}" y1="${Y(t)}" y2="${Y(t)}"/><text x="${L - 6}" y="${Y(t) + 4}" text-anchor="end">${esc(s.fmt(t).replace(/ (Ft|M Ft|fő)$/, ''))}</text>`).join('')}</g>
    ${n > 1 ? `<polygon class="wash" points="${X(0)},${zero} ${pts} ${X(n - 1)},${zero}"/><polyline class="line" points="${pts}"/>` : ''}${n ? `<circle class="dot" cx="${X(n - 1)}" cy="${Y(last)}" r="4"/>` : ''}
    <text x="${L}" y="${H - 3}">${esc(end(0))}</text><text x="${W - R}" y="${H - 3}" text-anchor="end">${esc(end(Math.max(0, n - 1)))}</text><g class="hover" hidden><line y1="${T}" y2="${H - B}"/><circle r="4"/></g></svg><output hidden></output></figure>`);
  const svg = f.querySelector('svg')!, g = f.querySelector<SVGGElement>('.hover')!, out = f.querySelector('output')!;
  if (n > 1) {
    svg.addEventListener('pointermove', e => { const b = svg.getBoundingClientRect(), i = Math.round(clamp(((e.clientX - b.left) / b.width * W - L) / (W - L - R)) * (n - 1)), x = X(i); g.removeAttribute('hidden'); g.querySelector('line')!.setAttribute('x1', `${x}`); g.querySelector('line')!.setAttribute('x2', `${x}`); g.querySelector('circle')!.setAttribute('cx', `${x}`); g.querySelector('circle')!.setAttribute('cy', `${Y(d[i])}`); out.hidden = false; out.textContent = `${label(i)}: ${s.fmt(d[i])}`; out.style.left = `${clamp(x / W, .2, .8) * 100}%`; });
    svg.addEventListener('pointerleave', () => { g.setAttribute('hidden', ''); out.hidden = true; });
  }
  return f;
}

/** Horizontal bars on one shared baseline, value at the tip. */
export const bars = (rows: [string, number][], fmt: (v: number) => string, cls = ''): string => { const m = Math.max(1e-6, ...rows.map(r => r[1])); return `<ul class="bars ${cls}">${rows.map(([k, v]) => `<li><span>${esc(k)}</span><i><u style="width:${v / m * 100}%"></u></i><b>${esc(fmt(v))}</b></li>`).join('')}</ul>`; };

/** One whole split into parts, with a legend that carries the shares. */
export const parts = (rows: [string, number, string][]): string => { const t = rows.reduce((s, r) => s + r[1], 0) || 1; return `<div class="parts"><div role="img" aria-label="${rows.map(r => `${esc(r[0])} ${Math.round(r[1] / t * 100)}%`).join(', ')}">${rows.filter(r => r[1] / t > .005).map(r => `<i style="flex:${r[1] / t};background:${r[2]}" title="${esc(r[0])}: ${Math.round(r[1] / t * 100)}%"></i>`).join('')}</div><ul>${rows.map(r => `<li><i style="background:${r[2]}"></i>${esc(r[0])} <b>${Math.round(r[1] / t * 100)}%</b></li>`).join('')}</ul></div>`; };
