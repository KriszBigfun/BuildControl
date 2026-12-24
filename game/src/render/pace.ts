/** Keeps the picture as sharp as the device can draw smoothly: fewer pixels when it stutters, more when there is room. */
export class Pace {
  res = 1; private tried = 0; private capped = false; private next = 0; private slow = 0;
  /** Called with the measured frame rate every second or so. Returns what should change, if anything. */
  step(fps: number, now: number): 'res' | 'lower' | null {
    if (fps < 24) this.slow++; else this.slow = 0;
    if (fps < 42) {
      if (this.tried && fps < this.tried * 1.1) { this.tried = 0; this.capped = true; if (this.slow < 3 && this.res < 1) { this.res = 1; return 'res'; } }   // fewer pixels did not help (power saving, slow processor)
      if (!this.capped && this.res > .56) { this.tried = fps; this.res = Math.max(.55, this.res - .15); this.next = now + 20; return 'res'; }
      if (this.slow >= 3) { this.reset(); return 'lower'; }
    } else { this.tried = 0; if (fps > 56 && this.res < 1 && now > this.next) { this.res = Math.min(1, this.res + .1); this.next = now + 20; return 'res'; } }
    return null;
  }
  /** Nothing left to lower: stay at fewer pixels instead of trying again and again. */
  settle() { this.reset(); this.res = .7; this.capped = true; }
  reset() { this.res = 1; this.tried = 0; this.capped = false; this.slow = 0; }
}
