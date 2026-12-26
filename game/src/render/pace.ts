import type { Quality } from './world';

/** Keeps the picture as sharp as the graphics chip can draw smoothly. Fewer pixels only when that chip is what holds things up, more when it has room; when something else is slow, blurring the picture would help nobody. */
export class Pace {
  /** Share of the pixels per side that the quality is meant to have. */ res = 1; private low = .8; private tried = 0; private capped = false; private next = 0; private slow = 0; private idle = 0;
  /** `top`: the share at which every dot of the screen is drawn. */
  constructor(public top = 1) { }
  private to(v: number, until: number): 'res' { this.res = v; this.next = until; this.idle = 0; return 'res'; }
  /** Called every second or so with the measured frame rate, the rate aimed at, and what a picture costs the graphics chip (0: unknown) and the processor, in milliseconds. Returns what should change, if anything. */
  step(fps: number, now: number, want = 60, gpu = 0, up = true, cpu = 0): 'res' | 'lower' | 'raise' | null {
    if (want < 60) fps *= 60 / want; const beat = Math.max(20, want) / 1000, G = gpu * beat, P = cpu * beat; if (fps < 30) this.slow++; else this.slow = 0; const lower = () => { this.slow = 0; return 'lower' as const; };
    if (fps < 51) {
      this.idle = 0; if ((P > .8 && P > G * 1.15) || (gpu && G < .6)) { if (this.res < 1 && now > this.next) return this.to(1, now + 15); return P > .8 && this.slow >= 5 ? lower() : null; }   // the processor, or the browser: pixels are not the matter
      if (gpu) { const t = Math.max(this.low, this.res * Math.sqrt(.8 / G)); if (this.res - t > .02) return this.to(t, now + 20); return this.slow >= 3 ? lower() : null; }
      if (this.tried && fps < this.tried * 1.06) { this.tried = 0; this.capped = true; if (this.slow < 3 && this.res < 1) return this.to(1, now + 60); }   // fewer pixels did not help (power saving, slow processor)
      if (!this.capped && this.res > this.low + .01) { this.tried = fps; return this.to(Math.max(this.low, this.res - .15), now + 20); }
      return this.slow >= 3 ? lower() : null;
    }
    this.tried = 0; if (gpu && G > .92 && this.res > this.low) return this.to(Math.max(this.low, this.res - .1), now + 30);   // about to miss the beat
    const hi = gpu ? Math.max(1, this.top) : 1; if (fps > 56 && this.res < hi - .005 && now > this.next && G < .62) { const t = Math.min(hi, this.res + .15, gpu ? this.res * Math.sqrt(.74 / G) : 9); if (t - this.res > .015) return this.to(t, now + 8); }
    if (up && gpu && this.res >= hi - .005 && G < .28 && fps > 56) { if (++this.idle >= 8) { this.reset(); return 'raise'; } } else this.idle = 0; return null;
  }
  /** Nothing left to lower: a few pixels fewer still, and stay there instead of trying again and again. */
  settle() { this.low = .7; this.tried = 0; this.idle = 0; this.res = Math.min(this.res, .7); this.capped = true; this.next = 1e9; }
  reset() { this.res = Math.max(1, Math.min(this.res, this.top)); this.low = .8; this.tried = 0; this.capped = false; this.slow = 0; this.idle = 0; this.next = 0; }
}

/** Decides which screen refreshes get a new picture, so that a fast monitor does not make the graphics chip work twice as hard for nothing. */
export class Beat {
  private per = 0; private last = 0; private k = 0;
  /** `want`: pictures per second worth drawing; 0 means every refresh. */
  due(now: number, want: number): boolean {
    const d = now - this.last; this.last = now; if (d > 0 && d < 100) this.per = this.per ? this.per + (d - this.per) * .06 : d;
    if (!want || !this.per) return true; const n = Math.max(1, Math.floor(1000 / this.per / (want * .92))); if (++this.k < n) return false; this.k = 0; return true;
  }
}

/** How often to draw: fully while somebody plays, less while the town is only watched, paused or in the background. */
export const rate = (cap: number, s: { playing: boolean; paused: boolean; focus: boolean; idle: number }): number => { const low = !s.focus ? 24 : s.paused && s.idle > 2 ? 20 : !s.playing || s.idle > 60 ? 30 : 0; return low ? Math.min(cap || 60, low) : cap; };

/** Best first guess from the name the graphics chip gives itself; the game corrects it while running. */
export function guess(gpu: string, phone: boolean): { q: Quality; soft: boolean } {
  const n = gpu.toLowerCase(), is = (r: RegExp) => r.test(n), num = (r: RegExp) => +(r.exec(n)?.[1] ?? 0); if (is(/swiftshader|llvmpipe|softpipe|basic render|software/)) return { q: 'alacsony', soft: true };
  let q: Quality = 'kozepes'; if (phone) { if (num(/adreno[^0-9]*(\d{3})/) && num(/adreno[^0-9]*(\d{3})/) < 640 || is(/mali-(t|4|g3|g5)|powervr/)) q = 'alacsony'; }
  else if (is(/nvidia|geforce|quadro/)) { const g = num(/gtx\D{0,6}(\d{3,4})/); q = is(/rtx/) || g >= 1060 || g === 970 || g === 980 ? 'magas' : g && g < 750 ? 'alacsony' : 'kozepes'; }
  else if (is(/apple/)) q = 'magas'; else if (is(/intel/)) q = is(/\barc\b/) ? 'magas' : is(/iris|uhd graphics 7|\(r\) graphics/) ? 'kozepes' : 'alacsony';
  else if (is(/radeon|amd/)) q = is(/\brx\b|radeon pro|\br9\b/) ? 'magas' : 'kozepes'; return { q, soft: false };
}

/** The graphics chip by its plain name, and whether it is the small one inside the processor. */
export function chip(gpu: string): { name: string; shared: boolean } {
  let n = gpu.replace(/^ANGLE \((.*)\)$/, '$1').replace(/^[^,]*,\s*/, m => /angle|nvidia|intel|amd|google|apple|qualcomm|arm|ati|microsoft/i.test(m) ? '' : m).replace(/\((R|TM|C)\)/gi, '').replace(/\(0x[0-9a-f]+\)/gi, '').replace(/ANGLE Metal Renderer:\s*/i, '').replace(/\s*(Direct3D|D3D|OpenGL|vs_|Vulkan|, or similar|\/PCIe|\/SSE).*$/i, '').replace(/\s+/g, ' ').trim(); n = n.replace(/,$/, '');
  return { name: n || 'ismeretlen', shared: (/intel/i.test(n) && !/\barc\b/i.test(n)) || (/radeon|amd/i.test(n) && !/\brx\b|radeon pro|\br[579]\b|\bhd\b/i.test(n)) };
}

/** Time the graphics chip spends on a frame, where the browser gives it away. */
export class Clock {
  private x: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null; private q: WebGLQuery | null = null; private busy = false; private n = 0; private anew = 1; ms = 0;
  constructor(private g: WebGL2RenderingContext) { this.x = g.getExtension('EXT_disjoint_timer_query_webgl2'); }
  /** The picture has another size now: what was measured before does not count any more. */
  again() { this.anew = this.q ? 2 : 1; }
  begin() { const g = this.g; if (!this.x || this.q || this.n++ % 7) return; this.q = g.createQuery(); if (this.q) { g.beginQuery(this.x.TIME_ELAPSED_EXT, this.q); this.busy = true; } }
  end() {
    const g = this.g; if (!this.x || !this.q) return; if (this.busy) { g.endQuery(this.x.TIME_ELAPSED_EXT); this.busy = false; return; }
    if (!g.getQueryParameter(this.q, g.QUERY_RESULT_AVAILABLE)) return; const t = g.getQueryParameter(this.q, g.QUERY_RESULT) as number / 1e6; if (!g.getParameter(this.x.GPU_DISJOINT_EXT) && t > 0 && t < 1000) { this.ms = this.ms && !this.anew ? this.ms + (t - this.ms) * .2 : t; if (this.anew) this.anew--; } g.deleteQuery(this.q); this.q = null;
  }
}
