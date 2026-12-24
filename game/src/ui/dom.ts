// Small DOM helpers: escaping, icons, elements.
const files = import.meta.glob<string>('/node_modules/lucide-static/icons/{milestone,route,map-pinned,building-2,grid-3x3,grid-2x2,bus,tram-front,train-front,ship,cable-car,train-front-tunnel,map,layers,trash-2,landmark,chart-line,wallet,scroll-text,newspaper,settings,pause,play,fast-forward,chevrons-right,users,smile,frown,coins,zap,droplet,droplets,recycle,flame,siren,heart-pulse,graduation-cap,school,trees,wifi,cross,store,factory,briefcase,wheat,house,building,warehouse,hammer,paintbrush,undo-2,save,folder-open,x,plus,minus,check,lock,lock-open,pencil,eye,eye-off,sun,moon,cloud-rain,snowflake,cloud-sun,volume-2,triangle-alert,info,circle-help,car,bike,footprints,arrow-left-right,copy,download,upload,chevron-left,chevron-right,chevron-up,chevron-down,move,spline,slash,star,ruler,palette,layers-2,power,pin,hand-coins,handshake,link-2-off,user-x,package-x,package,skull,repeat,pipette,gauge,trending-up,trending-down,book-open,plane,shield,crown,mouse-pointer-2,rows-3,eraser,brush,square-dashed,arrow-right,video,refresh-cw,house-plug,ferris-wheel,signpost,maximize,rotate-ccw,rotate-cw,menu,lightbulb,search,leaf,sliders-horizontal,music,skip-forward,volume-x,mountain,shovel,waves,land-plot}.svg', { query: '?raw', import: 'default', eager: true });
const SVG: Record<string, string> = Object.fromEntries(Object.entries(files).map(([k, v]) => [k.split('/').pop()!.replace('.svg', ''), v.replace(/<!--[\s\S]*?-->/, '').replace(/\s*class="[^"]*"/, '').replace(/\s+/g, ' ').trim()]));

export const icon = (name: string, cls = ''): string => (SVG[name] ?? SVG['circle-help']).replace('<svg', `<svg class="i ${cls}" aria-hidden="true"`);
export const rawIcon = (name: string) => SVG[name];
export const esc = (s: unknown): string => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const num = (v: number, d = 0) => v.toLocaleString('hu-HU', { maximumFractionDigits: d, minimumFractionDigits: 0 });
export const pct = (v: number) => `${Math.round(v * 100)}%`;
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export function el<T extends HTMLElement = HTMLElement>(html: string): T { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild as T; }

/** Meter whose colour carries severity: ok below .85, warning to 1, bad above. */
export const meter = (v: number, o: { invert?: boolean; label?: string } = {}) => { const k = o.invert ? (v < .35 ? 'bad' : v < .55 ? 'warn' : 'ok') : v > 1 ? 'bad' : v > .85 ? 'warn' : 'ok'; return `<span class="meter ${k}" role="img" aria-label="${esc(o.label ?? '')} ${pct(v)}"><i style="width:${clamp(v) * 100}%"></i></span>`; };
export const button = (act: string, v: string | number, html: string, cls = '', attr = '') => `<button type="button" class="${cls}" data-a="${act}" data-v="${esc(v)}" ${attr}>${html}</button>`;
export const slider = (inp: string, v: number, min: number, max: number, step: number, label: string, attr = '') => `<input type="range" id="i-${esc(inp)}" data-i="${esc(inp)}" min="${min}" max="${max}" step="${step}" value="${v}" aria-label="${esc(label)}" ${attr}>`;
