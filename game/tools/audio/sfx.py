"""Interface sounds, building sounds and looping ambience, all synthesised.  usage: sfx.py OUT_DIR
Short sounds go into one MP3 pack (hatas.mp3 + sfx.json with byte ranges); loops are separate files whose end is cross-faded into their start."""
import json, os, subprocess, sys
import numpy as np
from scipy.io import wavfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from music import SR, filt, reverb, pan, fit

R = np.random.default_rng(7)
def T(sec): return np.arange(int(sec * SR)) / SR
def noise(sec): return R.normal(size=int(sec * SR)).astype(np.float32)
def tone(f, sec, dec, a=.003, harm=((1, 1),)): t = T(sec); return sum(g * np.sin(2 * np.pi * f * h * t) for h, g in harm) * np.exp(-t / dec) * np.minimum(1, t / a)
def at(L, *p):
    o = np.zeros(int(L * SR), np.float32)
    for s, x, g in p: i = int(s * SR); x = x[:len(o) - i]; o[i:i + len(x)] += x * g
    return o
WOOD = ((1, 1), (2.76, .35), (5.4, .12)); BELL = ((1, 1), (2, .4), (3.01, .22), (4.2, .1)); 
def thud(f=70, d=.12): t = T(.5); return np.sin(2 * np.pi * (f * t + f * .6 * (1 - np.exp(-t * 40)) / 40 * 10)) * np.exp(-t / d)
def grit(sec, lo, hi, dec): return filt(filt(noise(sec), lo, 'high'), hi) * np.exp(-T(sec) / dec)

SFX = {
    'katt': at(.09, (0, tone(1850, .08, .010, .001, WOOD), .5), (0, grit(.05, 3000, 9000, .006), .25)),
    'nyit': at(.2, (0, tone(620, .2, .035, .002, WOOD), .5), (.035, tone(930, .15, .04, .002, WOOD), .42)), 'zar': at(.2, (0, tone(880, .2, .03, .002, WOOD), .42), (.035, tone(590, .15, .04, .002, WOOD), .42)),
    'huz': at(.12, (0, grit(.1, 900, 4200, .02), .5), (0, tone(300, .1, .02, .001, WOOD), .3)),
    'ut': at(.7, (0, thud(64, .13), .9), (.0, grit(.5, 250, 2600, .12), .55), (.14, grit(.4, 1200, 6000, .09), .2)),
    'epit': at(1., (0, thud(58, .16), 1.), (.02, grit(.6, 200, 3000, .10), .5), (.17, tone(740, .4, .05, .001, WOOD), .22), (.29, tone(690, .4, .05, .001, WOOD), .2), (.36, tone(1318, .6, .16, .004, BELL), .16)),
    'kijelol': at(.3, (0, tone(988, .25, .06, .003, BELL), .3), (.05, tone(1318, .25, .08, .003, BELL), .26)),
    'bont': at(1.3, (0, thud(48, .2), 1.), (0, grit(1.2, 120, 2200, .28), .9), (.12, grit(.9, 700, 5200, .16), .4), (.3, thud(66, .1), .5), (.44, thud(80, .08), .35)),
    'penz': at(.8, (0, tone(1568, .5, .11, .002, BELL), .34), (.075, tone(2093, .6, .16, .002, BELL), .34), (.0, grit(.1, 4000, 11000, .015), .15)),
    'hiba': at(.35, (0, tone(208, .3, .07, .004, ((1, 1), (2, .5), (3, .3))), .5), (.10, tone(185, .25, .08, .004, ((1, 1), (2, .5), (3, .3))), .5)),
    'uzenet': at(.7, (0, tone(784, .5, .12, .004, BELL), .3), (.09, tone(1175, .6, .16, .004, BELL), .3)),
    'baj': at(1., (0, tone(466, .4, .13, .006, ((1, 1), (2, .5), (3, .35))), .42), (.17, tone(466, .4, .13, .006, ((1, 1), (2, .5), (3, .35))), .42), (.34, tone(370, .6, .2, .006, ((1, 1), (2, .5), (3, .35))), .46)),
    'siker': at(2.2, *[(i * .11, tone(f, 1.6, .4, .004, BELL), .28) for i, f in enumerate((523, 659, 784, 1047, 1319))], (.44, tone(262, 1.6, .5, .01, ((1, 1), (2, .5))), .22)),
    'fejezet': at(3.2, (0, thud(44, .5)[:int(.5 * SR)], .8), *[(0.02 + i * .02, tone(f, 3., 1.1, .05, ((1, 1), (2, .45), (3, .2), (4, .08))), .2) for i, f in enumerate((147, 220, 294, 370, 440))]),
    'szigna': at(1.6, *[(i * .14, tone(f, 1.2, .35, .004, BELL), .3) for i, f in enumerate((587, 740, 880, 1175))]),
    'zaj': at(.55, (0, filt(filt(noise(.55), 700, 'high'), 5000) * (.4 + .6 * np.abs(np.sin(2 * np.pi * 9 * T(.55)))) * np.minimum(1, T(.55) / .03) * np.exp(-T(.55) / .22), .7), (.05, np.sin(2 * np.pi * np.cumsum(np.linspace(2600, 500, int(.4 * SR))) / SR) * np.exp(-T(.4) / .12), .1)),
}
WET = {'epit': .12, 'bont': .15, 'siker': .3, 'fejezet': .4, 'uzenet': .15, 'penz': .1, 'szigna': .3, 'ut': .08}
def mp3(a, f, rate, extra=()):
    w = f + '.wav'; wavfile.write(w, SR, (np.clip(a, -1, 1) * 32000).astype(np.int16)); subprocess.run(['lame', '--quiet', '--nores', '-t', '-b', str(rate), *extra, w, f], check=True); os.remove(w); return open(f, 'rb').read()
def loop(a, x=1.5): n = int(x * SR); f = np.linspace(0, 1, n)[:, None]; b = a[:-n].copy(); b[:n] = b[:n] * np.sqrt(f) + a[-n:] * np.sqrt(1 - f); return b
def bird(o, i, f, p, g):
    for k in range(int(R.integers(2, 7))):
        d = R.uniform(.05, .13); t = T(d); s = np.sin(2 * np.pi * np.cumsum(f * (1 + .22 * np.sin(np.pi * t / d * R.uniform(.6, 1.6)))) / SR) * np.sin(np.pi * t / d) ** 1.5 * g; x = pan(np.stack([s, s], 1), p); o[i:i + len(x)] += x[:max(0, len(o) - i)]; i += int((d + R.uniform(.03, .11)) * SR)
        if i >= len(o) - SR // 4: break
def ambience():
    n = 26; N = n * SR; st = lambda: R.normal(size=(N, 2)).astype(np.float32); slow = lambda f, d: (1 - d + d * np.sin(2 * np.pi * f * np.arange(N) / N + R.random() * 6))[:, None]
    wind = filt(filt(st(), 380), 60, 'high') * slow(3, .4) * .28 + filt(filt(st(), 1500, 'high'), 4200) * slow(4, .55) * .012
    day = wind.copy(); 
    for _ in range(34): bird(day, int(R.integers(0, N - SR)), R.uniform(2600, 5200), R.uniform(-.9, .9), R.uniform(.008, .03))
    night = wind * .7; t = np.arange(N) / SR
    for k, (f, r, p) in enumerate(((4300, 2.6, -.5), (4650, 3.1, .6), (3900, 1.9, .1))): c = np.sin(2 * np.pi * f * t) * np.maximum(0, np.sin(2 * np.pi * 28 * t)) * (np.sin(2 * np.pi * r * t + k) > .2) * .011; night += pan(np.stack([c, c], 1), p).astype(np.float32)
    city = filt(filt(st(), 210), 38, 'high') * slow(2, .25) * .62 + filt(filt(st(), 1300), 350, 'high') * slow(3, .35) * .06
    for _ in range(26):
        i = int(R.integers(0, N - 6 * SR)); m = int(R.uniform(3, 5.5) * SR); x = np.linspace(-1, 1, m); e = np.exp(-(x / .38) ** 2); s = filt(R.normal(size=m), R.uniform(500, 1100)) * e * R.uniform(.12, .3); p = np.tanh(x * 3) * R.choice([-1, 1]) * .8; city[i:i + m] += (s[:, None] * np.stack([np.cos((p + 1) * np.pi / 4), np.sin((p + 1) * np.pi / 4)], 1)).astype(np.float32)
    for _ in range(3): i = int(R.integers(0, N - SR)); h = (np.sin(2 * np.pi * 415 * t[:SR // 3]) + np.sin(2 * np.pi * 523 * t[:SR // 3])) * np.hanning(SR // 3) ** .4 * .010; city[i:i + len(h)] += pan(np.stack([h, h], 1), R.uniform(-.8, .8)).astype(np.float32)
    rain = filt(filt(st(), 900, 'high'), 9000) * .10 + filt(filt((R.random((N, 2)) > .9988) * R.normal(size=(N, 2)), 1800, 'high'), 7000).astype(np.float32) * .55
    water = filt(filt(st(), 900), 180, 'high') * slow(9, .5) * .2 + filt(filt(st(), 2600, 'high'), 6000) * slow(13, .6) * .012
    return {'nappal': day, 'ejjel': reverb(night, 1.5, .2), 'varos': reverb(city, 1.6, .25), 'eso': rain, 'folyo': water}

if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); idx, pack = {}, b''
    for k, a in SFX.items():
        a = fit(np.asarray(a, np.float32), len(a) + (SR // 2 if k in WET else 0)); a = reverb(a, 1.4, WET[k]) if k in WET else a; a[-600:] *= np.linspace(1, 0, 600)[:, None]; b = mp3(a / np.abs(a).max() * .8, os.path.join(out, '_x.mp3'), 96, ('-m', 'j')); idx[k] = [len(pack), len(b)]; pack += b
    os.remove(os.path.join(out, '_x.mp3')); open(os.path.join(out, 'hatas.mp3'), 'wb').write(pack); json.dump(idx, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'audio', 'sfx.json'), 'w'), separators=(',', ':')); print('hatas', len(pack) // 1024, 'KB')
    for k, a in ambience().items(): a = loop(a); b = mp3(a / np.abs(a).max() * .7, os.path.join(out, f'kornyezet-{k}.mp3'), 80, ('-m', 'j')); print(k, len(b) // 1024, 'KB', round(len(a) / SR), 's', 'rms', round(float(np.sqrt((a ** 2).mean()) / np.abs(a).max() * .7), 3))
