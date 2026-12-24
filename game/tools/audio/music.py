"""Composes and renders the soundtrack: every track is written by code, then played by FluidSynth (GM, MIT-licensed FluidR3) and a small numpy synth.

usage: music.py OUT_DIR WORK_DIR [track ...]
"""
import os, subprocess, sys
from concurrent.futures import ProcessPoolExecutor
import mido, numpy as np
from scipy.signal import butter, fftconvolve, sosfilt
from scipy.io import wavfile

SR = 44100; SF = '/usr/share/sounds/sf2/FluidR3_GM.sf2'
SCALE = {'maj': [0, 2, 4, 5, 7, 9, 11], 'min': [0, 2, 3, 5, 7, 8, 10], 'dor': [0, 2, 3, 5, 7, 9, 10], 'mix': [0, 2, 4, 5, 7, 9, 10], 'lyd': [0, 2, 4, 6, 7, 9, 11]}


class Song:
    """Notes in beats; `play` renders each part with one GM program."""
    def __init__(s, bpm, key, mode, seed, swing=0.):
        s.bpm, s.key, s.mode, s.r, s.swing, s.parts = bpm, key, SCALE[mode], np.random.default_rng(seed), swing, {}
    def deg(s, d, o=0):
        return s.key + 12 * (d // 7 + o) + s.mode[d % 7]
    def add(s, part, t, n, d, v):
        if s.swing and abs(t * 2 % 2 - 1) < .02: t += s.swing          # late off-beat eighths
        if s.swing and abs(t * 4 % 2 - 1) < .02: t += s.swing * .4
        s.parts.setdefault(part, []).append((max(0, t + s.r.normal(0, .006)), int(n), max(.05, d), int(np.clip(v + s.r.normal(0, 4), 8, 124))))
    def chord(s, root, size=4, inv=0, o=0):
        """Diatonic seventh/ninth chord as midi notes, close voicing around the middle."""
        c = [s.deg(root + 2 * i, o) for i in range(size)]
        for _ in range(inv): c = sorted(c[1:] + [c[0] + 12])
        return c


def voice_lead(prev, notes, lo=53, hi=76):
    """Each pitch class goes to the octave nearest to the previous chord."""
    mid = np.mean(prev) if prev else (lo + hi) / 2
    out = []
    for n in notes:
        c = [n + 12 * k for k in range(-4, 5) if lo <= n + 12 * k <= hi]; out.append(min(c, key=lambda q: abs(q - mid) + (4 if q in out else 0)))
    return sorted(set(out))


def melody(s, prog, bars, rest=.3, span=(0, 9), dens=.5, seed_len=2):
    """A motif of `seed_len` bars that returns varied; strong beats land on chord tones."""
    motif, out, d = [], [], 4
    for b in range(seed_len):
        for e in range(8):
            if s.r.random() < dens * (1.3 if e % 2 == 0 else .7): motif.append((b * 4 + e / 2, int(s.r.integers(-2, 3))))
    for p in range(0, bars, seed_len):
        if s.r.random() < rest: continue
        for i, (t, step) in enumerate(motif):
            root = prog[(p + int(t // 4)) % len(prog)]; d = int(np.clip(d + (step if p % (2 * seed_len) == 0 or s.r.random() < .75 else -step), *span))
            if t % 2 == 0: d = min((root + k + 7 * o for k in (0, 2, 4, 6) for o in (-1, 0, 1, 2)), key=lambda q: abs(q - d) + (5 if not span[0] <= q <= span[1] else 0))
            nx = motif[i + 1][0] if i + 1 < len(motif) else seed_len * 4
            out.append((p * 4 + t, d, min(nx - t, 2) * .92))
    return out


# ---- rendering -------------------------------------------------------------------------------------------------------------------
def fluid(s, part, prog, length, work, bank=0, drums=False, gain=.6):
    m = mido.MidiFile(ticks_per_beat=480); tr = mido.MidiTrack(); m.tracks.append(tr); ch = 9 if drums else 0; tr.append(mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(s.bpm)))
    if not drums: tr.append(mido.Message('program_change', channel=ch, program=prog))
    ev = []
    for t, n, d, v in s.parts.get(part, []): ev += [(round(t * 480), 1, n, v), (round((t + d) * 480), 0, n, 0)]
    last = 0
    for t, on, n, v in sorted(ev, key=lambda q: (q[0], q[1])): tr.append(mido.Message('note_on' if on else 'note_off', channel=ch, note=n, velocity=v, time=t - last)); last = t
    f = os.path.join(work, part + '.mid'); m.save(f); w = f[:-4] + '.wav'
    subprocess.run(['fluidsynth', '-ni', '-q', '-g', str(gain), '-R', '0', '-C', '0', '-r', str(SR), '-F', w, SF, f], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    a = wavfile.read(w)[1].astype(np.float32) / 32768; os.remove(w); os.remove(f); return fit(a, length)

def fit(a, n):
    if a.ndim == 1: a = np.stack([a, a], 1)
    return a[:n] if len(a) >= n else np.pad(a, ((0, n - len(a)), (0, 0)))
def filt(a, f, kind='low', order=2): return sosfilt(butter(order, f, kind, fs=SR, output='sos'), a, axis=0).astype(np.float32)
def hz(n): return 440 * 2 ** ((n - 69) / 12)
def env(n, a, d, sus, rel, hold):
    t = np.arange(n) / SR; e = np.minimum(1, t / max(a, 1e-4)) * (sus + (1 - sus) * np.exp(-t / max(d, 1e-3))); return e * np.clip(1 - (t - hold) / rel, 0, 1)
def reverb(a, sec=2.2, mix=.25, dark=5200, seed=5):
    r = np.random.default_rng(seed); n = int(sec * SR); ir = r.normal(size=(n, 2)) * np.exp(-6.2 * np.arange(n) / n)[:, None]; ir[:int(.012 * SR)] = 0; ir = filt(filt(ir, dark), 180, 'high'); ir /= np.sqrt((ir ** 2).sum(0))
    w = np.stack([fftconvolve(a[:, i], ir[:, i])[:len(a)] for i in (0, 1)], 1); return a * (1 - mix * .4) + w.astype(np.float32) * mix
def delay(a, sec, fb=.35, mix=.25, n=4):
    out = a.copy()
    for i in range(1, n + 1):
        k = int(sec * SR * i)
        if k < len(a): out[k:] += a[:-k][:, ::-1 if i % 2 else 1] * mix * fb ** (i - 1)
    return out
def pan(a, p): return a * np.array([np.cos((p + 1) * np.pi / 4), np.sin((p + 1) * np.pi / 4)], np.float32) * 1.414

def synth(s, part, length, wave='saw', cut=2400, a=.01, d=.3, sus=.5, rel=.15, det=.12, voices=3, sweep=0., q_seed=1):
    """Detuned band-limited oscillators with a per-note low-pass sweep."""
    out = np.zeros((length + SR * 3, 2), np.float32); r = np.random.default_rng(q_seed); sp = 60 / s.bpm
    for t, n, du, v in s.parts.get(part, []):
        i = int(t * sp * SR); h = du * sp; m = int((h + rel) * SR); 
        if i >= length: continue
        x = np.arange(m) / SR; o = np.zeros((m, 2), np.float32); f0 = hz(n)
        for k in range(voices):
            f = f0 * 2 ** ((k - (voices - 1) / 2) * det / 12); ph = r.random(); y = np.zeros(m, np.float32)
            top = min(40, int(min(9000, cut * 3) / f)) or 1; tt = 2 * np.pi * (x * f + ph)
            for hn in range(1, top + 1):
                if wave == 'square' and hn % 2 == 0: continue
                if wave == 'sine' and hn > 1: break
                g = 1 / hn / np.sqrt(1 + (hn * f / cut) ** 4); y += (np.sin(tt * hn) * g * (np.exp(-x * sweep * hn * .12) if sweep else 1)).astype(np.float32)
            pp = 0 if voices == 1 else (k / (voices - 1) - .5) * .8; o += pan(np.stack([y, y], 1), pp)
        out[i:i + m] += o * (env(m, a, d, sus, rel, h) * v / 127 / voices ** .6)[:, None]
    return out[:length]

def hits(s, length, times, kind, seed=3):
    """Drum machine: kick, snare, clap, hat, open."""
    r = np.random.default_rng(seed); n = int(.5 * SR); t = np.arange(n) / SR; no = r.normal(size=n).astype(np.float32)
    x = {'kick': np.sin(2 * np.pi * (46 * t + 26 * (1 - np.exp(-t * 34)) / 6)) * np.exp(-t * 9) + .25 * no * np.exp(-t * 400),
         'snare': .55 * np.sin(2 * np.pi * 185 * t) * np.exp(-t * 22) + .6 * filt(no, 1500, 'high') * np.exp(-t * 17),
         'clap': filt(filt(no, 900, 'high'), 5200) * (np.exp(-t * 14) * (1 - .6 * (np.sin(2 * np.pi * 85 * t) > 0) * (t < .035))),
         'hat': filt(no, 7500, 'high') * np.exp(-t * 60) * .6, 'open': filt(no, 6800, 'high') * np.exp(-t * 11) * .5,
         'rim': (np.sin(2 * np.pi * 1700 * t) + .4 * no) * np.exp(-t * 90) * .6}[kind].astype(np.float32)
    out = np.zeros(length + n, np.float32); sp = 60 / s.bpm
    for b, v in times:
        i = int((b + (s.swing if abs(b * 2 % 2 - 1) < .02 else 0)) * sp * SR)
        if i < length: out[i:i + n] += x * v
    return fit(out, length)

def duck(length, s, times, depth=.6, rel=.28):
    g = np.ones(length, np.float32); sp = 60 / s.bpm; n = int(rel * SR); c = 1 - depth * (1 - np.linspace(0, 1, n)) ** 1.6
    for b, _ in times:
        i = int(b * sp * SR)
        if i < length: g[i:i + n] = np.minimum(g[i:i + n], c[:max(0, min(n, length - i))])
    return g[:, None]

def master(a, name, out, lufs=-16.5, fade=3.5):
    n = int(fade * SR); a = filt(a, 28, 'high'); a[:int(.02 * SR)] *= np.linspace(0, 1, int(.02 * SR))[:, None]; a[-n:] *= (np.linspace(1, 0, n) ** 1.5)[:, None]; a = np.tanh(a / (np.abs(a).max() + 1e-9) * 1.25)
    w = os.path.join(out, name + '.wav'); wavfile.write(w, SR, (a * 30000).astype(np.int16)); m = w[:-4] + '.mp3'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', w, '-af', f'loudnorm=I={lufs}:TP=-1.5:LRA=9', '-ar', str(SR), '-c:a', 'libmp3lame', '-b:a', '128k', m], check=True); os.remove(w); return name, os.path.getsize(m) // 1024, round(len(a) / SR)


# ---- the tracks ------------------------------------------------------------------------------------------------------------------
def lofi(name, out, work, bpm, key, mode, prog, seed, lead, bars=40, keys=4, rain=False):
    s = Song(bpm, key, mode, seed, .13); L = int((bars * 4 * 60 / bpm + 3) * SR); prev = None
    for b in range(bars):
        r = prog[b % len(prog)]; c = voice_lead(prev, [n % 12 + 60 for n in s.chord(r, 5)[(1 if b % 2 else 0):]], 52, 74); prev = c; t = b * 4
        for i, n in enumerate(c):
            s.add('keys', t + i * .018, n, 1.6, 62); 
            if b % 4 != 3: s.add('keys', t + 2.5 + i * .012, n, 1.2, 48)
        if b >= 4:
            lo = 36 + (s.deg(r) - 36) % 12; s.add('bass', t, lo, 1.3, 92); s.add('bass', t + 1.5, lo, .4, 70); s.add('bass', t + 2.5, lo + (7 if s.r.random() < .6 else 12), .9, 82)
            if s.r.random() < .4: s.add('bass', t + 3.5, lo + 10, .4, 66)
    for t, d, du in melody(s, prog, bars - 8, .22, (3, 12), .42): s.add('lead', t + 16, s.deg(d, 1), du, 66)
    for b in range(0, bars, 4):
        for i in range(8): s.add('pad', b * 4 + i * 2, s.deg(prog[(b + i // 2) % len(prog)] + [0, 4, 2, 6][i % 4], 1), 1.9, 34)
    on = [b for b in range(4, bars - 2) if b % 16 != 3]; kick = [(b * 4 + q, v) for b in on for q, v in ((0, 1), (1.75, .5), (2.5, .85))]; sn = [(b * 4 + q, .8) for b in on for q in (1, 3)]; hh = [(b * 4 + q / 2, .5 if q % 2 else .32) for b in on for q in range(8) if s.r.random() < .93]
    dr = hits(s, L, kick, 'kick') * .95 + filt(hits(s, L, sn, 'snare'), 4200) * .5 + hits(s, L, hh, 'hat') * .32 + pan(hits(s, L, [(b * 4 + 3.75, .5) for b in on if b % 2], 'rim'), .5) * .3
    k = filt(fluid(s, 'keys', keys, L, work), 2600); wob = 1 + .12 * np.sin(2 * np.pi * .9 * np.arange(L) / SR); k = k * np.stack([wob, 2 - wob], 1)
    r = np.random.default_rng(seed); vin = filt(r.normal(size=(L, 2)), 2500) * .006 + (filt((r.random((L, 2)) > .99993) * 1., 3500) * .25)
    mix = reverb(k * 1.1, 1.6, .2, 3500) + filt(fluid(s, 'bass', 33, L, work), 900) * 1.25 + delay(reverb(filt(fluid(s, 'lead', lead, L, work), 4200), 2.4, .38), 60 / bpm * .75, .4, .22) * .8 + reverb(filt(fluid(s, 'pad', 88, L, work), 1800), 3, .5) * .32
    mix = mix * duck(L, s, kick, .22, .2) + dr * .55 + vin.astype(np.float32); 
    if rain: mix += filt(filt(r.normal(size=(L, 2)), 900, 'high'), 6500).astype(np.float32) * .012
    return master(filt(mix, 11500), name, out)

def jazz(name, out, work, bpm, key, prog, seed, lead, feel='swing', bars=36, comp=0):
    """prog: list of (root offset, quality) per bar."""
    Q = {'m7': [0, 3, 7, 10, 14], '7': [0, 4, 7, 10, 14], 'maj7': [0, 4, 7, 11, 14], 'm7b5': [0, 3, 6, 10, 14], '7b9': [0, 4, 7, 10, 13], '6': [0, 4, 7, 9, 14], 'm6': [0, 3, 7, 9, 14]}
    s = Song(bpm, key, 'maj', seed, .16 if feel == 'swing' else 0); L = int((bars * 4 * 60 / bpm + 4) * SR); prev = None; rng = s.r; last = 74
    for b in range(bars):
        o, q = prog[b % len(prog)]; o2, _ = prog[(b + 1) % len(prog)]; tones = [key + o + i for i in Q[q]]; c = voice_lead(prev, tones[1:], 55, 74); prev = c; t = b * 4
        pat = [(0, 1.4), (2.5, .7)] if feel != 'swing' else [[(0, .5), (1.5, .4)], [(1.5, 1.6)], [(.5, .4), (2.5, 1.)]][rng.integers(3)]
        if feel == 'ballad': pat = [(0, 3.7)]
        for q0, d in pat:
            for i, n in enumerate(c): s.add('comp', t + q0 + i * (.03 if feel == 'ballad' else .008), n, d, 54 if q0 else 60)
        lo = 36 + (key + o - 36) % 12; nx = 36 + (key + o2 - 36) % 12
        if feel == 'swing':
            for i, n in enumerate([lo, lo + Q[q][1], lo + Q[q][2], nx + (1 if rng.random() < .5 else -1)]): s.add('bass', t + i, n, .92, 88 if i % 2 == 0 else 80)
        elif feel == 'bossa':
            for q0, n, d in ((0, lo, 1.4), (1.5, lo + 7, .5), (2, lo + 7, 1.4), (3.5, lo, .5)): s.add('bass', t + q0, n, d, 84)
        else: s.add('bass', t, lo, 2.9, 80); s.add('bass', t + 3, lo + 7, .9, 66)
        if 4 <= b < bars - 2 and (b // 2) % 4 != 3:
            q0 = 0. if rng.random() < .6 else .5
            while q0 < 3.9:
                d = rng.choice([.5, .5, 1, 1.5]) if feel != 'ballad' else rng.choice([1, 1.5, 2]); ch = [n + 12 * k for n in tones for k in (0, 1, 2) if 66 <= n + 12 * k <= 86]; near = sorted(ch, key=lambda n: abs(n - last))[:4]
                n = int(rng.choice(near)) if q0 % 1 == 0 else last + int(rng.choice([-2, -1, 1, 2, 3])); last = int(np.clip(n, 66, 86))
                if rng.random() < .8: s.add('lead', t + q0, last, d * .9, 70 + 10 * rng.random())
                q0 += d
        if feel == 'swing':
            for q0 in (0, 1, 1.5, 2, 3, 3.5): s.add('dr', t + q0, 51, .3, 52 if q0 % 1 else 64)
            for q0 in (1, 3): s.add('dr', t + q0, 44, .2, 58)
            for q0 in (0, 2): s.add('dr', t + q0, 36, .2, 34)
            if rng.random() < .5: s.add('dr', t + float(rng.choice([1.5, 2.5, 3.5])), 38, .2, 40)
        elif feel == 'bossa':
            for i in range(8): s.add('dr', t + i / 2, 42, .2, 46 if i % 2 else 56)
            for q0 in ((0, 1.5, 3) if b % 2 == 0 else (1, 2.5)): s.add('dr', t + q0, 37, .2, 66)
            for q0 in (0, 1.5, 2, 3.5): s.add('dr', t + q0, 36, .2, 52)
        else:
            for q0 in (1, 3): s.add('dr', t + q0, 40, .3, 36); s.add('dr', t + q0 - .5, 51, .3, 30)
    mix = reverb(fluid(s, 'comp', comp, L, work), 1.8, .2) * .85 + fluid(s, 'bass', 32, L, work) * 1.15 + pan(reverb(fluid(s, 'lead', lead, L, work), 2.2, .3), .18) * 1.05 + pan(reverb(fluid(s, 'dr', 0, L, work, drums=True), 1.2, .18), -.12) * .7
    return master(mix, name, out)

def neon(name, out, work, bpm, key, mode, prog, seed, bars=48, style='wave'):
    s = Song(bpm, key, mode, seed); L = int((bars * 4 * 60 / bpm + 3) * SR); prev = None; sec = bars // 6
    full = lambda b: sec <= b < bars - sec // 2 and not (3 * sec <= b < 4 * sec); 
    for b in range(bars):
        r = prog[b // 2 % len(prog)]; t = b * 4; lo = 33 + (s.deg(r) - 33) % 12
        if b % 2 == 0:
            c = voice_lead(prev, [n % 12 + 60 for n in s.chord(r, 4)], 54, 74); prev = c
            for n in c: s.add('pad', t, n, 7.8, 70)
        if b >= sec // 2:
            for i in range(16):
                if style == 'wave' and i % 2 == 0 or style == 'house' and i % 4 == 2 or style == 'pulse' and i % 4 != 0: s.add('bass', t + i / 4, lo + (12 if style == 'wave' and i % 8 == 6 else 0), .22, 96)
        c4 = s.chord(r, 4, 0, 1); 
        if b >= sec // 2 * 2 or style == 'pulse':
            for i in range(16):
                if s.r.random() < (.95 if style != 'house' else .55): s.add('arp', t + i / 4, c4[[0, 2, 1, 3, 2, 1, 3, 2][i % 8]] + (12 if i % 16 > 11 else 0), .2, 78 if i % 4 == 0 else 58)
    for t, d, du in melody(s, [prog[i // 2 % len(prog)] for i in range(len(prog) * 2)], bars - 2 * sec, .2, (2, 11), .4, 4): s.add('lead', t + sec * 4, s.deg(d, 1), du * 1.05, 82)
    kick = [(b * 4 + q, 1) for b in range(bars) if full(b) for q in range(4)]; clap = [(b * 4 + q, .8) for b in range(bars) if full(b) for q in (1, 3)]; hat = [(b * 4 + q / 4, .55 if q % 4 == 2 else .28) for b in range(sec, bars - sec // 2) for q in range(16)]
    sp = 60 / bpm; pad = synth(s, 'pad', L, 'saw', 900, .5, 2, .8, .6, .16, 5, q_seed=seed); bass = synth(s, 'bass', L, 'saw', 520, .004, .16, .35, .05, .06, 2, 3., seed + 1); arp = synth(s, 'arp', L, 'square', 2200, .003, .12, .15, .12, .05, 2, 2., seed + 2); lead = synth(s, 'lead', L, 'saw', 2600, .02, .4, .6, .25, .1, 3, 0, seed + 3)
    dk = duck(L, s, kick, .62); mix = reverb(pad, 3, .4) * dk * .62 + bass * dk * .8 + delay(reverb(arp, 2, .3), sp * .75, .45, .35) * (.4 + .6 * dk) * .34 + delay(reverb(lead, 2.6, .35), sp, .4, .25) * (.5 + .5 * dk) * .36
    dr = hits(s, L, kick, 'kick') * .9 + reverb(hits(s, L, clap, 'clap'), .9, .3) * .42 + hits(s, L, hat, 'hat') * .2 + hits(s, L, [(b * 4 + q + .5, .6) for b in range(bars) if full(b) for q in range(4)], 'open') * .13
    return master(mix + dr * .8, name, out)

def calm(name, out, work, bpm, key, mode, prog, seed, bars=28, strings=True, lead=0, pulse=False):
    s = Song(bpm, key, mode, seed); L = int((bars * 4 * 60 / bpm + 6) * SR); prev = None
    for b in range(bars):
        r = prog[b % len(prog)]; t = b * 4; lo = 36 + (s.deg(r) - 36) % 12; c = voice_lead(prev, [n % 12 + 60 for n in s.chord(r, 4)], 55, 74); prev = c
        A = [lo, lo + 7, lo + 12] + c; pat = [0, 1, 2, 3, 5, 4, 3, 2] if len(A) > 5 else [0, 1, 2, 3, 2, 3, 2, 1]
        for i, k in enumerate(pat): s.add('piano', t + i / 2, A[min(k, len(A) - 1)], 1.8 if i else 3.6, 54 + 8 * (i == 0) + 6 * np.sin(b / bars * np.pi))
        if strings and b >= bars // 4:
            for n in c[:4]: s.add('str', t, n, 4.1, 46)
            s.add('cel', t, lo + 12, 4.1, 50)
        if pulse and b >= 4:
            for i in range(8): s.add('pul', t + i / 2, lo + 12 + (7 if i % 4 == 3 else 0), .3, 62 if i % 4 == 0 else 46)
            if b >= bars // 3:
                for q in (0, 2.5): s.add('tim', t + q, lo + 12, 1, 70)
    for t, d, du in melody(s, prog, bars - 4, .18, (3, 12), .34, 4): s.add('lead', t + 8, s.deg(d, 1), du * 1.3, 72)
    mix = reverb(fluid(s, 'piano', 0, L, work), 3.2, .34) + reverb(fluid(s, 'lead', lead, L, work), 3.4, .4) * .8
    if strings: mix += reverb(filt(fluid(s, 'str', 48, L, work), 3800), 3.6, .5) * .55 + reverb(fluid(s, 'cel', 42, L, work), 3, .4) * .5
    if pulse: mix += reverb(fluid(s, 'pul', 45, L, work), 2, .3) * .8 + reverb(fluid(s, 'tim', 47, L, work), 3, .4) * .6
    return master(mix, name, out, -17.5, 5)

ii = [(2, 'm7'), (7, '7'), (0, 'maj7'), (9, '7b9')]
T = {
    'fotema': lambda n, o, w: calm(n, o, w, 76, 62, 'maj', [0, 4, 5, 3, 0, 2, 3, 4], 11, 28, True, 73, True), 'arviz': lambda n, o, w: calm(n, o, w, 92, 57, 'min', [0, 5, 3, 4, 0, 6, 5, 4], 23, 32, True, 60, True),
    'rev1': lambda n, o, w: lofi(n, o, w, 78, 62, 'dor', [0, 3, 6, 2], 101, 11), 'rev2': lambda n, o, w: lofi(n, o, w, 84, 57, 'min', [5, 6, 2, 0], 107, 26, keys=5), 'rev3': lambda n, o, w: lofi(n, o, w, 72, 65, 'maj', [3, 2, 1, 0], 113, 73, rain=True), 'rev4': lambda n, o, w: lofi(n, o, w, 88, 60, 'lyd', [0, 1, 0, 4], 127, 12, keys=4),
    'kikoto1': lambda n, o, w: jazz(n, o, w, 132, 60, ii + [(2, 'm7'), (7, '7'), (0, '6'), (0, '6')], 201, 11, 'swing', 44), 'kikoto2': lambda n, o, w: jazz(n, o, w, 124, 65, [(0, 'maj7'), (0, 'maj7'), (2, '7'), (2, '7'), (2, 'm7'), (7, '7'), (0, 'maj7'), (7, '7b9')], 211, 73, 'bossa', 44, 24), 'kikoto3': lambda n, o, w: jazz(n, o, w, 66, 58, [(9, 'm7'), (2, 'm7b5'), (7, '7b9'), (0, 'maj7'), (5, 'maj7'), (11, 'm7b5'), (4, '7b9'), (9, 'm6')], 223, 66, 'ballad', 28), 'kikoto4': lambda n, o, w: jazz(n, o, w, 116, 63, [(0, '7'), (5, '7'), (0, '7'), (0, '7'), (5, '7'), (5, '7'), (0, '7'), (9, '7b9'), (2, 'm7'), (7, '7'), (0, '7'), (7, '7')], 229, 0, 'swing', 40, 26),
    'neon1': lambda n, o, w: neon(n, o, w, 104, 57, 'min', [0, 5, 2, 6], 301), 'neon2': lambda n, o, w: neon(n, o, w, 122, 62, 'dor', [0, 3, 5, 4], 307, 60, 'house'), 'neon3': lambda n, o, w: neon(n, o, w, 112, 64, 'min', [0, 2, 5, 3], 311, 54, 'pulse'),
    'csend1': lambda n, o, w: calm(n, o, w, 62, 65, 'maj', [0, 5, 3, 4], 401, 24, True, 0), 'csend2': lambda n, o, w: calm(n, o, w, 58, 60, 'lyd', [0, 1, 5, 4], 409, 22, True, 71), 'csend3': lambda n, o, w: calm(n, o, w, 66, 57, 'dor', [0, 3, 6, 2], 419, 24, False, 0),
}
def one(a):
    n, out, work = a; w = os.path.join(work, n); os.makedirs(w, exist_ok=True); return T[n](n, out, w)

if __name__ == '__main__':
    out, work = sys.argv[1:3]; os.makedirs(out, exist_ok=True)
    with ProcessPoolExecutor(3) as ex:
        for r in ex.map(one, [(n, out, work) for n in (sys.argv[3:] or T)]): print(*r); sys.stdout.flush()
