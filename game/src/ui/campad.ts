// The camera pad: turning, tilting and zooming for everybody who has no right mouse button at hand. The ball in the middle can be dragged like a globe.
import type { World } from '../render/world';
import { icon } from './dom';

type Go = 'bal' | 'jobb' | 'fel' | 'le' | 'be' | 'ki';
const B: [Go, string, string, string][] = [['bal', 'rotate-ccw', 'Kamera forgatása balra (Q)', 'a1'], ['fel', 'chevron-up', 'Kamera döntése felülnézet felé (R)', 'a2'], ['jobb', 'rotate-cw', 'Kamera forgatása jobbra (E)', 'a3'], ['ki', 'minus', 'Távolabb (görgő)', 'b1'], ['be', 'plus', 'Közelebb (görgő)', 'b3'], ['le', 'chevron-down', 'Kamera döntése az utca szintje felé (F)', 'c2']];
export class CamPad {
  private el = document.createElement('div'); private on = new Set<Go>(); private dial: HTMLElement;
  constructor(root: HTMLElement, private w: World, used: () => void) {
    const el = this.el; el.className = 'cam hud'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Kamera');
    el.innerHTML = B.map(([g, i, t, at]) => `<button type="button" data-go="${g}" style="grid-area:${at}" aria-label="${t}" title="${t}">${icon(i)}</button>`).join('') + `<button type="button" class="ball" style="grid-area:b2" aria-label="Alapnézet" title="Húzd a forgatáshoz és döntéshez, koppints az alapnézethez"><i></i></button>`;
    root.append(el); this.dial = el.querySelector('.ball i')!; let id = -1, x = 0, y = 0, far = 0; const ball = el.querySelector<HTMLElement>('.ball')!;
    el.addEventListener('pointerdown', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-go]'); used(); if (b) { this.on.add(b.dataset.go as Go); b.setPointerCapture(e.pointerId); this.step(.05); } else if ((e.target as HTMLElement).closest('.ball')) { id = e.pointerId; x = e.clientX; y = e.clientY; far = 0; ball.setPointerCapture(id); } e.stopPropagation(); });
    ball.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const dx = e.clientX - x, dy = e.clientY - y; x = e.clientX; y = e.clientY; far += Math.abs(dx) + Math.abs(dy); w.turn(-dx * .02, dy * .014); });
    const up = (e: PointerEvent) => { this.on.clear(); if (e.pointerId === id) { id = -1; if (far < 5 && e.type === 'pointerup') w.level(); } }; for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.addEventListener(t, up);
    el.addEventListener('keydown', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-go]'); if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { if (b) { this.on.add(b.dataset.go as Go); this.step(.12); this.on.clear(); } else w.level(); } }); el.addEventListener('contextmenu', e => e.preventDefault());
  }
  /** Keeps clear of the menu at the bottom: beside it where there is room, above it otherwise. */
  private size: [number, number] = [96, 88];
  /** Above whatever the dock has open on this side; when there is no room left under the boxes on the left, it steps aside. */
  place(dock: HTMLElement) {
    const H = innerHeight, E = this.el; if (E.offsetWidth) this.size = [E.offsetWidth, E.offsetHeight]; const me = this.size[0] + 14; let top = H, low = 0; for (const c of dock.children) { const r = c.getBoundingClientRect(); if (r.width && r.left < me) top = Math.min(top, r.top); } for (const c of E.parentElement?.querySelectorAll<HTMLElement>(':scope > .goals, :scope > .self, .left > *') ?? []) { const r = c.getBoundingClientRect(); if (r.width && r.left < me) low = Math.max(low, r.bottom); }
    const b = top < H ? `${Math.round(H - top + 6)}px` : ''; if (E.style.bottom !== b) E.style.bottom = b; const away = (top < H ? top - 6 : H - 8) - this.size[1] < low + 2; if (E.classList.contains('away') !== away) E.classList.toggle('away', away);
  }
  /** Moves while a button is held; also turns the needle. */
  tick(dt: number) { this.step(Math.min(dt, .1)); const s = `rotateX(${(this.w.eye.tilt * 57.3 - 90 + 90 * .55).toFixed(1)}deg) rotateZ(${(this.w.eye.yaw * 57.3).toFixed(1)}deg)`; if (this.dial.style.transform !== s) this.dial.style.transform = s; }
  private step(dt: number) { const o = this.on, w = this.w; if (!o.size) return; w.turn((o.has('jobb') ? 1.7 : 0) * dt - (o.has('bal') ? 1.7 : 0) * dt, (o.has('fel') ? .9 : 0) * dt - (o.has('le') ? .9 : 0) * dt); if (o.has('be')) w.zoom(Math.exp(-1.6 * dt)); if (o.has('ki')) w.zoom(Math.exp(1.6 * dt)); }
}
