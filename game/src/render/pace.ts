import type { Quality } from './world';

/** Keeps the picture as sharp as the device can draw smoothly: fewer pixels when it stutters, more when there is room. */
export class Pace {
  res = 1; private tried = 0; private capped = false; private next = 0; private slow = 0; private idle = 0;
  /** Called every second or so with the measured frame rate, the rate aimed at, and the graphics chip's time per frame when the browser tells. Returns what should change, if anything. */
  step(fps: number, now: number, want = 60, gpu = 0, up = true): 'res' | 'lower' | 'raise' | null {
    if (want < 60) fps *= 60 / want; const load = gpu * Math.max(20, want) / 1000; if (fps < 24) this.slow++; else this.slow = 0;
    if (fps < 51) {
      this.idle = 0; if (gpu && load < .6) return null;   // the graphics chip is not what holds things up
      if (this.tried && fps < this.tried * 1.1) { this.tried = 0; this.capped = true; if (this.slow < 3 && this.res < 1) { this.res = 1; return 'res'; } }   // fewer pixels did not help (power saving, slow processor)
      if (!this.capped && this.res > .56) { this.tried = fps; this.res = Math.max(.55, this.res - .15); this.next = now + 20; return 'res'; }
      if (this.slow >= 3) { this.slow = 0; return 'lower'; }
    } else {
      this.tried = 0; if (gpu && load > .92 && this.res > .7) { this.idle = 0; this.res = Math.max(.7, this.res - .1); this.next = now + 30; return 'res'; }   // about to miss the beat
      if (fps > 56 && this.res < 1 && now > this.next && load < .7) { this.res = Math.min(1, this.res + .1); this.next = now + 20; return 'res'; }
      if (up && gpu && this.res >= 1 && load < .28 && fps > 56) { if (++this.idle >= 8) { this.reset(); return 'raise'; } } else this.idle = 0;
    }
    return null;
  }
  /** Nothing left to lower: stay at fewer pixels instead of trying again and again. */
  settle() { this.tried = 0; this.idle = 0; this.res = Math.min(this.res, .7); this.capped = true; }
  reset() { this.res = 1; this.tried = 0; this.capped = false; this.slow = 0; this.idle = 0; }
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

/** Time the graphics chip spends on a frame, where the browser gives it away. */
export class Clock {
  private x: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null; private q: WebGLQuery | null = null; private busy = false; private n = 0; ms = 0;
  constructor(private g: WebGL2RenderingContext) { this.x = g.getExtension('EXT_disjoint_timer_query_webgl2'); }
  begin() { const g = this.g; if (!this.x || this.q || this.n++ % 6) return; this.q = g.createQuery(); if (this.q) { g.beginQuery(this.x.TIME_ELAPSED_EXT, this.q); this.busy = true; } }
  end() {
    const g = this.g; if (!this.x || !this.q) return; if (this.busy) { g.endQuery(this.x.TIME_ELAPSED_EXT); this.busy = false; return; }
    if (!g.getQueryParameter(this.q, g.QUERY_RESULT_AVAILABLE)) return; const t = g.getQueryParameter(this.q, g.QUERY_RESULT) as number / 1e6; if (!g.getParameter(this.x.GPU_DISJOINT_EXT) && t > 0 && t < 1000) this.ms = this.ms ? this.ms + (t - this.ms) * .2 : t; g.deleteQuery(this.q); this.q = null;
  }
}
