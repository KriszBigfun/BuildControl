"""The game's vehicles, people and street objects. Each function models one piece; `build(names)` returns meshes for both detail levels."""
import math
import sys
from .forge import Piece, rrect, PI

M = {}
def model(name, *a, **k):
    def d(f): M[name] = (f, a, k); return f
    return d
def also(name, f, *a, **k): M[name] = (f, a, k)


# ---- cars ------------------------------------------------------------------------------------------------------------------------
def wheel(p, x, y, r=.33, w=.22, rim='alloy'):
    for s in (-1, 1):
        p.cyl((s * (x - w), y, r), (s * x, y, r), r, 'rubber', n=20, bevel=.045)
        p.cyl((s * (x - .05), y, r), (s * (x + .008), y, r), r * .66, rim, n=16, bevel=.02)
        if not p.lod:
            for k in range(5): a = 2 * PI * k / 5; p.cyl((s * (x + .008), y + math.cos(a) * r * .38, r + math.sin(a) * r * .38), (s * (x + .012), y + math.cos(a) * r * .38, r + math.sin(a) * r * .38), r * .15, 'gloss', n=6)
def arch(p, hw, y, r):
    for s in (-1, 1): p.cyl((s * (hw - .2), y, r * .98), (s * (hw + .004), y, r * .98), r + .075, 'gloss', n=20)

def car(p, kind):
    tall = kind == 'suv'; L = {'hatch': 1.98, 'suv': 2.3}.get(kind, 2.34); w = .93 + .03 * tall; wz = .84 + .14 * tall; top = 1.46 + .24 * tall; key = {'taxi': '#f5b81c', 'police': '#f1f3f5'}.get(kind, 'paint'); lo = .2 + .05 * tall
    waist = lambda y: wz - .17 * max(0, min(1, (-y - L * .30) / (L * .7))) ** 1.25 - (.05 * max(0, (y - L * .55) / (L * .45)) if kind not in ('hatch', 'suv') else 0)
    ring = lambda hw, a, b, r, z: [(x, y, z(y) if callable(z) else z) for x, y in rrect(hw, a, b, r, 4, 8)]
    p.loft([ring(w - .10, -L + .16, L - .14, .30, lo), ring(w - .01, -L + .03, L - .03, .36, lo + .12), ring(w, -L, L, .40, lambda y: lo + .12 + (waist(y) - lo - .12) * .6), ring(w - .035, -L + .05, L - .04, .42, lambda y: waist(y) - .045), ring(w - .10, -L + .14, L - .10, .40, waist), ring(w - .3, -L + .45, L - .35, .3, lambda y: waist(y) + .02)], lambda i, k, c: 'gloss' if i <= 0 else key, angle=60)
    f0, f1 = -L * .50, -L * .12; b0 = L * (.95 if kind in ('hatch', 'suv') else .70); b1 = L * (.70 if kind == 'hatch' else .78 if tall else .34); rr = lambda hw, a, b, r, z: [(x, y, z) for x, y in rrect(hw, a, b, r, 3, 1)]
    glass = lambda i, k, c: key if i >= 1 or k % 4 == 3 and False else 'carglass'
    p.loft([ring(w - .13, f0, b0, .20, lambda y: waist(y) - .02)] and [[(x, y, waist(y) - .02) for x, y in rrect(w - .13, f0, b0, .20, 3)], rr(w - .24, f1 - .05, b1 + .05, .20, top - .07), rr(w - .29, f1 + .05, b1 - .04, .20, top - .012), rr(w - .42, f1 + .22, b1 - .2, .16, top)], glass, cap0=False, angle=55)
    mid = (f1 + b0) / 2 - .05
    for s in (-1, 1):                                                 # pillars
        for y0, y1, t in ((mid, mid - .02, .05),) + (((b0 - .30, b1 - .10, .07),) if kind != 'sedan' else ()): p.tube([(s * (w - .118), y0, waist(y0)), (s * (w - .232), y1, top - .07)], t * .62, key if t > .06 else 'gloss', 6)
        p.box(s * (w + .06) - .085, f0 + .33, wz - .01, s * (w + .06) + .085, f0 + .47, wz + .11, key, .035)
        p.box(s * (w * .66) - .23, -L - .004, wz - .30, s * (w * .66) + .23, -L + .16, wz - .245, 'head', .012); p.box(s * (w - .02) - .012, mid + .16, wz - .16, s * (w - .02) + .012, mid + .34, wz - .13, 'chrome', .005)
    p.box(-w * .80, L - .09, wz - .20, w * .80, L + .006, wz - .15, 'tail', .012); p.box(-w * .62, -L + .0, lo + .10, w * .62, -L + .12, lo + .24, 'gloss', .02); p.box(-.26, -L - .012, lo + .27, .26, -L + .05, lo + .37, 'pvc', .008); p.box(-.26, L - .06, lo + .24, .26, L + .012, lo + .34, 'pvc', .008)
    for y in (-L + .80, L - .78): arch(p, w - .008, y, .33 + .03 * tall); wheel(p, w + .012, y, .33 + .03 * tall)
    if kind == 'taxi': p.box(-.26, (f1 + b1) / 2 - .09, top - .01, .26, (f1 + b1) / 2 + .09, top + .15, 'glow_warm', .04)
    if kind == 'police':
        for s in (-1, 1): p.box(s * (w + .004) - .006, -L + 1.15, .50, s * (w + .004) + .006, L - 1.15, .70, '#2459c9', 0)
        p.box(-.52, (f1 + b1) / 2 - .10, top - .01, .52, (f1 + b1) / 2 + .10, top + .11, 'glow_cool', .035)
for k in ('hatch', 'sedan', 'suv', 'taxi', 'police'): also(k, car, k)

@model('van')
def van(p, key='paint', stripe=None, beacon=False):
    w, L, h = 1.0, 2.65, 2.35; nose = lambda z: -L + max(0, z - .95) * .62 + max(0, z - 1.75) * .25; R = []
    for z, d in ((.24, .08), (.36, .01), (.9, 0), (1.12, .015), (1.95, .06), (h - .12, .10), (h - .02, .2), (h, .42)): R.append([(x, y, z) for x, y in rrect(w - d, nose(z) + d * .6, L - d * .5, .26, 4, 6)])
    p.loft(R, lambda i, k, c: 'gloss' if i <= 0 else 'carglass' if i == 3 and c.y < -1.15 else key, angle=50); 
    for s in (-1, 1):
        p.box(s * .60 - .22, -L - .004, .86, s * .60 + .22, -L + .14, .93, 'head', .012); p.box(s * .92 - .06, L - .06, .95, s * .92 + .06, L + .012, 1.75, 'tail', .02); p.box(s * 1.12 - .09, -1.75, 1.18, s * 1.12 + .09, -1.62, 1.45, 'gloss', .04); p.box(s * 1.002 - .008, -.45, 1.12, s * 1.002 + .008, 2.3, 1.14, 'gloss', 0)
        if stripe: p.box(s * 1.004 - .006, -1.6, .70, s * 1.004 + .006, 2.45, .92, stripe, 0)
    p.box(-.7, -L + .0, .42, .7, -L + .1, .68, 'gloss', .03)
    if beacon: p.box(-.7, -.85, h - .02, .7, -.6, h + .13, 'glow_cool', .04)
    for y in (-1.72, 1.62): arch(p, .99, y, .35); wheel(p, 1.01, y, .35)

def cab(p, y, h=3.1, key='paint'):
    R = [[(x, yy, z) for x, yy in rrect(1.22 - d, y + d + max(0, z - 1.5) * .10, y + 2.1 - d, .28, 4)] for z, d in ((.55, .05), (.7, 0), (1.5, 0), (1.62, .01), (h - .55, .03), (h - .25, .05), (h - .06, .14), (h, .34))]
    p.loft(R, lambda i, k, c: 'gloss' if i <= 0 else 'carglass' if i == 3 and c.y < y + 1.5 else key, angle=50); p.box(-1.12, y - .03, .34, 1.12, y + .5, .62, 'gloss', .05)
    for s in (-1, 1): p.box(s * .85 - .2, y - .045, .74, s * .85 + .2, y + .1, .82, 'head', .015); p.box(s * 1.36 - .1, y + .25, 1.6, s * 1.36 + .1, y + .4, 2.2, 'gloss', .04)
    wheel(p, 1.2, y + 1.15, .5, .3, 'alloy')
def cargo(p, y0, y1, z0, z1, w=1.25, key='#eef0f1'):
    p.box(-w, y0, z0, w, y1, z1, key, .06); p.box(-w - .012, y0 + .3, z0 + .5, w + .012, y1 - .3, z0 + .58, 'paint', 0); p.box(-w + .1, y1 - .02, z0 + .1, w - .1, y1 + .02, z1 - .1, '#dfe3e6', .015)
    for s in (-1, 1): p.box(s * w * .82 - .14, y1 - .02, z0 - .22, s * w * .82 + .14, y1 + .04, z0 - .08, 'tail', .02)
@model('truck')
def truck(p): cab(p, -4.4); p.box(-.45, -2.4, .62, .45, 4.3, .95, 'steel_dark', .03); cargo(p, -2.05, 4.4, 1.0, 3.45); [wheel(p, 1.2, y, .5, .3) for y in (1.9, 3.1)]
@model('tractor')
def tractor(p): cab(p, -3, 3.5); p.box(-.45, -1, .62, .45, 2.6, .92, 'steel_dark', .03); p.cyl((0, 1.5, .92), (0, 1.5, 1.05), .55, 'gloss', n=16); [wheel(p, 1.2, y, .5, .3) for y in (.9, 2.1)]
@model('trailer')
def trailer(p): cargo(p, -6.2, 6.4, 1.15, 3.95, 1.27); p.box(-.55, -5, .8, .55, 6.2, 1.15, 'steel_dark', .03); [wheel(p, 1.2, y, .5, .3) for y in (3, 4.3, 5.6)]


# ---- buses, trams, trains ----------------------------------------------------------------------------------------------------------
def coach(p, y0, y1, front, back, doors, axles, h=3.05, w=1.27, key='paint', band=None, rail=False, nose=.0, wh=.48):
    """One carriage: rounded shell, continuous glass band, slim roof units. Open ends get a bellows ring."""
    lo = .2 if rail else .28; wa = 1.05 if not rail else 1.12; hd = h - .42; band = band or key
    def R(z, d, cr):
        a = y0 + (d + nose * max(0, z - .9) / (h - .9) * 1.2 + .05 * max(0, z - wa) if front else d * .2); b = y1 - (d + (nose * max(0, z - .9) / (h - .9) * 1.2 if nose else 0) if back else d * .2)
        return [(x, y, z) for x, y in rrect(w - d, a, b, cr if front or back else .12, 4, 6)]
    L = [R(lo, .07, .3), R(lo + .1, .0, .36), R(wa - .02, 0, .36), R(wa, .015, .36), R(hd, .045, .36), R(hd + .02, .03, .36), R(h - .13, .055, .36), R(h - .02, .17, .34), R(h, .4, .28)]
    p.loft(L, lambda i, k, c: 'gloss' if i <= 0 else 'carglass' if i in (3,) else band if i in (4, 5) else ('roofwhite' if i >= 7 else key), angle=48)
    n = max(2, round((y1 - y0) / 1.7))
    for s in (-1, 1):
        if not p.lod:
            for i in range(1, n): y = y0 + (y1 - y0) * i / n; p.box(s * (w - .03) - .022, y - .022, wa, s * (w - .03) + .012, y + .022, hd, 'gloss', 0)
        p.box(s * (w - .002) - .01, y0 + .5, wa - .22, s * (w - .002) + .01, y1 - .5, wa - .17, 'roofwhite', 0)
    for d in doors:
        p.box(w - .05, d - .62, lo + .08, w + .014, d + .62, hd + .02, 'gloss', .02)
        for q in (-.3, .3): p.box(w - .02, d + q - .25, lo + .22, w + .022, d + q + .25, hd - .06, 'carglass', .02)
    for a, b in ((y0 + 1.0, y0 + min(3.2, (y1 - y0) * .42)), (y1 - min(3.4, (y1 - y0) * .42), y1 - .9)): p.box(-w * .62, a, h - .03, w * .62, b, h + .22, 'roofwhite', .08)
    for y in axles:
        if not rail: arch(p, w - .006, y, wh)
        else: p.box(-w + .1, y - 1.05, .18, w - .1, y + 1.05, .5, 'gloss', .06)
        wheel(p, w + .006 if not rail else w - .22, y, wh, .28, 'alloy' if not rail else 'steel_dark')
    lamp = lambda y, s, m: [p.box(q * w * .66 - .24, y - .02, .62, q * w * .66 + .24, y + .10 * s if s > 0 else y + .02, .70, m, .012) for q in (-1, 1)]
    if front: p.box(-w * .62, y0 + .05 + nose * 1.02, hd + .06, w * .62, y0 + .2 + nose * 1.02, h - .13, 'glow_warm', .02); lamp(y0 + .01, 1, 'head')
    if back: lamp(y1 - .01, -1, 'tail')
    for flag, y, s in ((front, y0, -1), (back, y1, 1)):
        if not flag and s > 0:
            for i in range(6 if not p.lod else 2): t = .12 + i * (.75 / (6 if not p.lod else 2)); p.box(-w + .14, y + t - .1, lo + .12, w - .14, y + t + .02, h - .14, 'bellows', .05)
def poles(p, y): [p.tube([(s, y, 3.2), (s, y + 5.2, 5.65)], .025, 'steel_dark', 5) for s in (-.3, .3)]
def panto(p, y, h): p.box(-.55, y - .5, h - .02, .55, y + .5, h + .12, 'steel_dark', .03); p.tube([(0, y, h + .1), (0, y + 1.15, (h + 5.68) / 2), (0, y, 5.62)], .03, 'steel_dark', 5); p.box(-.8, y - .12, 5.6, .8, y + .12, 5.66, 'steel_dark', .02)
also('mini', coach, -4, 4, True, True, [-3, .6], [-2.6, 2.4], wh=.42, h=2.85); also('bus', coach, -6, 6, True, True, [-5, 0, 4.2], [-3.5, 3]); also('busA', coach, -5.6, 3.9, True, False, [-4.6, .2], [-3.2, 2.2]); also('busB', coach, -3.8, 4.2, False, True, [-1.6, 2.8], [1])
@model('trolley')
def trolley(p): coach(p, -6, 6, True, True, [-5, 0, 4.2], [-3.5, 3]); poles(p, 1)
@model('trolB')
def trolb(p): coach(p, -3.8, 4.2, False, True, [-1.6, 2.8], [1]); poles(p, -2)
@model('oldtram')
def oldtram(p): coach(p, -6.6, 6.6, True, True, [-5.6, 5.4], [-2, 2], 3.3, 1.12, band='#f3efe4', rail=True, wh=.34); panto(p, 0, 3.4); p.cyl((0, -6.62, 2.98), (0, -6.4, 2.98), .16, 'head', n=12)
T = dict(h=3.4, w=1.22, rail=True, wh=.32)
also('tramA', coach, -4.8, 4, True, False, [-2.6, 1.6], [-1.8], nose=.55, **T)
@model('tramB')
def tramb(p): coach(p, -3.6, 3.6, False, False, [0], [0], **T); panto(p, 0, 3.55)
@model('tramC')
def tramc(p): p.at(rz=180, fn=lambda: coach(p, -4.8, 4, True, False, [-2.6, 1.6], [-1.8], nose=.55, **T))
R_ = dict(h=4.1, w=1.45, rail=True, wh=.42)
also('trainA', coach, -11, 11, True, False, [-6, 5], [-7, 7], nose=1.1, **R_)
@model('trainB')
def trainb(p): coach(p, -11, 11, False, False, [-6, 5], [-7, 7], **R_); panto(p, 0, 4.25)
@model('trainC')
def trainc(p): p.at(rz=180, fn=lambda: coach(p, -11, 11, True, False, [-6, 5], [-7, 7], nose=1.1, **R_))
@model('ship')
def ship(p):
    H = [(2.5, 9), (2.8, 4), (2.9, 0), (2.8, -4), (2.0, -8), (.9, -10.4), (0, -11.2), (-.9, -10.4), (-2.0, -8), (-2.8, -4), (-2.9, 0), (-2.8, 4), (-2.5, 9)][::-1]; k = lambda z, s: [(x * s, y * (s * .5 + .5), z) for x, y in H]
    p.loft([k(-.5, .82), k(.4, .97), k(1.25, 1.0), k(1.4, 1.0)], lambda i, _, c: 'paint' if i in (0, 1) else 'roofwhite' if i == 2 else 'deck', angle=50); 
    for z0, z1, a, b, w in ((1.4, 3.5, -5.2, 6.6, 2.3), (3.5, 5.3, -4.4, -1.2, 1.6)):
        rr = lambda z, d: [(x, y, z) for x, y in rrect(w - d, a + d + (z - z0) * .22, b - d, .5, 5, 4)]; p.loft([rr(z0, 0), rr(z0 + .55, 0), rr(z0 + .57, .03), rr(z1 - .45, .06), rr(z1 - .43, .0), rr(z1 - .05, .02), rr(z1, .15)], lambda i, _, c: 'carglass' if i == 2 else 'roofwhite', angle=45)
    p.box(-2.0, .6, 3.5, 2.0, 6.2, 3.56, 'deck', .02); [p.box(-1.7, y, 3.56, 1.7, y + .35, 4.0, 'wood_warm', .03) for y in (1.4, 2.8, 4.2)]; [p.tube([(s * 2.05, .4, 4.4), (s * 2.05, 6.3, 4.4)], .03, 'steel', 6) for s in (-1, 1)]
    p.cyl((0, -3, 5.3), (0, -3, 7.4), .05, 'steel', n=6); [p.cyl((s * 2.86, y, .55), (s * 2.98, y, .55), .28, 'rubber', n=12, bevel=.04) for s in (-1, 1) for y in (-3, 0, 3)]
@model('gondola')
def gondola(p):
    rr = lambda z, d: [(x, y, z) for x, y in rrect(1.12 - d, -1.42 + d, 1.42 - d, .5, 5)]; p.loft([rr(-4.45, .3), rr(-4.3, .08), rr(-3.5, 0), rr(-3.48, .02), rr(-2.45, .08), rr(-2.42, .05), rr(-2.15, .14), rr(-2.05, .45)], lambda i, _, c: 'carglass' if i == 3 else 'paint', angle=50); p.tube([(0, 0, -2.05), (0, .3, -1.0), (0, 0, .1)], .06, 'steel_dark', 8); p.box(-.12, -.5, -.05, .12, .5, .2, 'steel_dark', .05)
@model('rotor')
def rotor(p):
    p.ball(0, -.3, 0, 1, 'roofwhite', sy=1.5, n=3)
    for i in range(3):
        a = 120 * i
        p.at(ry=a, fn=lambda: p.loft([[(x * w, y * t - .1, z) for x, y in ((1, 0), (.3, 1), (-1, .5), (-1, -.5), (.3, -1))] for z, w, t in ((.8, .55, .4), (3, 1.0, .32), (7, 1.05, .2), (16, .6, .1), (23.4, .2, .04), (24, .05, .02))], 'roofwhite', angle=60))


# ---- people, bikes -----------------------------------------------------------------------------------------------------------------
def person(p, coat=False, hair='#3a2a1c', skin='#d6a585', hat=None, bag=False, legs='#2f3b4d'):
    e = lambda cx, cy, rx, ry, z, n=8: [(cx + rx * math.cos(2 * PI * k / n), cy + ry * math.sin(2 * PI * k / n), z) for k in range(n)]
    for s in (-1, 1): p.loft([e(s * .095, .0, .065, .075, .03, 7), e(s * .095, .0, .06, .07, .42, 7), e(s * .10, 0, .088, .10, .86, 7)], legs, angle=70); p.box(s * .095 - .055, -.15, 0, s * .095 + .055, .08, .075, '#23262b', .025)
    p.loft([e(0, 0, .20 if coat else .175, .13, .60 if coat else .84), e(0, 0, .17, .115, 1.05), e(0, 0, .215, .125, 1.36), e(0, 0, .15, .10, 1.47), e(0, 0, .06, .06, 1.51)], 'paint', angle=70)
    for s in (-1, 1): p.tube([(s * .225, 0, 1.39), (s * .27, .02, 1.12), (s * .255, -.07, .88)], [.055, .048, .038], 'paint', 7); p.ball(s * .253, -.085, .84, .045, skin, n=1)
    p.cyl((0, 0, 1.48), (0, 0, 1.56), .05, skin, n=8); p.ball(0, -.005, 1.665, .118, skin, sz=1.16, n=2); p.ball(0, .022, 1.70, .127, hair, sz=1.05, sy=.98, n=2)
    if hat: p.cyl((0, 0, 1.73), (0, 0, 1.745), .21, hat, n=14); p.cyl((0, 0, 1.74), (0, 0, 1.86), .125, hat, r1=.105, n=12, bevel=.02)
    if bag: p.box(-.15, .10, 1.02, .15, .25, 1.38, '#e07a3f', .05)
also('person', person); also('person2', person, True, '#8c5a2b', '#f0c9a8'); also('person3', person, False, '#15120f', '#9c6b48', None, True, '#6d7480'); also('person4', person, True, '#cfcac2', '#e3b596', '#5b4a3a', False, '#4a4038')
@model('bike')
def bike(p):
    for y in (-.52, .52): p.tube([(0, y + math.cos(2 * PI * k / 16) * .33, .34 + math.sin(2 * PI * k / 16) * .33) for k in range(16)], .022, 'rubber', 5, close=True)
    p.tube([(0, -.52, .34), (0, -.42, 1.0)], .02, 'paint', 6); p.tube([(0, -.44, .86), (0, .08, .36), (0, .52, .34)], .02, 'paint', 6); p.tube([(0, .08, .36), (0, .18, .92)], .02, 'paint', 6); p.tube([(-.26, -.36, 1.03), (0, -.43, 1.0), (.26, -.36, 1.03)], .015, 'gloss', 5); p.box(-.07, .06, .9, .07, .3, .95, 'gloss', .02)
    p.at(0, .16, .16, fn=lambda: p.at(rx=0, fn=lambda: (p.loft([[(.17 * math.cos(a) , .12 * math.sin(a) + dy, z) for a in [2 * PI * k / 8 for k in range(8)]] for z, dy in ((.78, 0), (1.0, -.10), (1.28, -.26), (1.38, -.30))], 'paint', angle=70), [p.tube([(s * .10, 0, .80), (s * .11, -.30, .62), (s * .10, -.10, .25)], [.075, .065, .045], '#2f3b4d', 7) for s in (-1, 1)], [p.tube([(s * .20, -.28, 1.31), (s * .24, -.45, 1.08), (s * .22, -.56, .92)], [.05, .045, .035], 'paint', 6) for s in (-1, 1)], p.ball(0, -.33, 1.55, .115, '#d6a585', sz=1.1), p.ball(0, -.32, 1.61, .13, '#f1f3f5', sz=.8))))


# ---- street objects ----------------------------------------------------------------------------------------------------------------
@model('stop')
def stop(p):
    p.box(-1.75, .15, 0, 1.75, 1.45, .06, 'concrete', .02)
    for x in (-1.55, 0, 1.55): p.box(x - .035, 1.24, .05, x + .035, 1.31, 2.42, 'graphite', .012)
    for a, b in ((-1.5, -.05), (.05, 1.5)): p.box(a, 1.262, .28, b, 1.282, 2.2, 'glass', .006)
    p.box(1.53, .45, .28, 1.55, 1.25, 2.2, 'glass', .006); p.box(-1.85, .0, 2.40, 1.85, 1.5, 2.50, 'graphite', .045); p.box(-1.75, .06, 2.385, 1.75, .12, 2.405, 'strip', 0)
    for i in range(3): p.box(-1.2, .82 + i * .11, .46, .7, .91 + i * .11, .50, 'wood_warm', .015)
    for x in (-1.0, .5): p.box(x - .03, .85, .06, x + .03, 1.10, .46, 'graphite', .01)
    p.cyl((2.35, .35, 0), (2.35, .35, 2.75), .04, 'graphite', n=10); p.box(2.12, .325, 2.2, 2.58, .375, 2.68, 'paint', .05); p.box(2.2, .318, 2.3, 2.5, .322, 2.58, 'roofwhite', 0); p.box(2.17, .33, 1.2, 2.53, .37, 1.75, 'roofwhite', .02)
@model('bench')
def bench(p):
    for i in range(4): p.box(-.95, -.24 + i * .125, .43, .95, -.135 + i * .125, .475, 'wood_warm', .014)
    for i in range(3): p.at(0, .27, .56 + i * .125, rx=-12, fn=lambda: p.box(-.95, -.018, 0, .95, .018, .10, 'wood_warm', .012))
    for x in (-.72, .72): p.tube([(x, -.2, 0), (x, -.2, .42), (x, .22, .42), (x, .33, .92)], .024, 'graphite', 6); p.tube([(x, .22, .42), (x, .26, 0)], .024, 'graphite', 6)
@model('bin')
def bin_(p): p.cyl((0, 0, .06), (0, 0, .82), .20, 'graphite', r1=.23, n=18, bevel=.02); p.cyl((0, 0, .82), (0, 0, .93), .245, 'wood_warm', n=18, bevel=.03); p.cyl((0, 0, .93), (0, 0, .935), .13, 'gloss', n=14)
def lamp(p, h, arm, two=False):
    p.cyl((0, 0, 0), (0, 0, .35), .13, 'graphite', r1=.10, n=12, bevel=.02); p.cyl((0, 0, .3), (0, 0, h - .5), .068, 'graphite', r1=.045, n=10)
    for s in ((1, -1) if two else (1,)):
        p.tube([(0, 0, h - .55), (0, -s * .10, h - .16), (0, -s * .38, h), (0, -s * arm, h + .04)], [.045, .042, .038, .034], 'graphite', 8); p.box(-.14, -s * (arm + .30) - .42, h - .02, .14, -s * (arm + .30) + .34, h + .06, 'graphite', .03); p.box(-.10, -s * (arm + .30) - .36, h - .035, .10, -s * (arm + .30) + .26, h - .018, 'lamp', 0)
also('lamp1', lamp, 6., 1.0); also('lamp2', lamp, 8.5, 1.7); also('lamp3', lamp, 10., 2.2)
@model('lampP')
def lampp(p): p.cyl((0, 0, 0), (0, 0, .25), .11, 'graphite', n=12, bevel=.02); p.cyl((0, 0, .2), (0, 0, 3.75), .05, 'graphite', r1=.04, n=10); p.cyl((0, 0, 3.72), (0, 0, 4.18), .10, 'lamp', r1=.16, n=14); p.cyl((0, 0, 4.18), (0, 0, 4.26), .26, 'graphite', r1=.06, n=16, bevel=.015)
@model('signal')
def signal(p):
    p.box(-.15, -.13, -.52, .15, .13, .52, 'gloss', .05); p.box(-.24, .10, -.62, .24, .13, .62, 'gloss', .04)
    for z in (-.32, 0, .32): p.tube([(.13 * math.cos(a), -.13 - (.10 if True else 0) * 0, z + .13 * math.sin(a)) for a in [PI * k / 8 for k in range(9)]], .012, 'gloss', 4); p.cyl((0, -.128, z), (0, -.14, z), .10, 'graphite', n=14)
@model('planter')
def planter(p): p.slab(rrect(.75, -.32, .32, .12, 4), 0, .5, 'concrete#d9d5cc', .03); [p.ball(x, y, .62, .24, 'leaf' if i % 2 else 'hedge', n=2, rough=.35, seed=i) for i, (x, y) in enumerate(((-.5, 0), (-.18, .05), (.16, -.04), (.5, .03)))]; [p.ball(-.55 + i * .16, (-1) ** i * .1 - .05, .78 + (i % 3) * .04, .05, ('#e8597a', '#f6c344', '#f4f1ea')[i % 3], n=1) for i in range(8)]
@model('cafe')
def cafe(p):
    p.cyl((0, 0, 0), (0, 0, .04), .28, 'graphite', n=16, bevel=.01); p.cyl((0, 0, 0), (0, 0, 2.5), .028, 'graphite', n=8); p.cyl((0, 0, .70), (0, 0, .74), .45, 'wood_warm', n=22, bevel=.012); n = 8
    p.loft([[(1.45 * math.cos(2 * PI * k / n), 1.45 * math.sin(2 * PI * k / n), z) for k in range(n)] for z in (1.98, 2.12)] + [[(.9 * math.cos(2 * PI * k / n), .9 * math.sin(2 * PI * k / n), 2.36) for k in range(n)], [(.05 * math.cos(2 * PI * k / n), .05 * math.sin(2 * PI * k / n), 2.62) for k in range(n)]], 'paint', cap0=False, angle=12)
    for a in (35, 155, 275): p.at(rz=a, fn=lambda: p.at(0, -.85, 0, fn=lambda: (p.box(-.21, -.20, .42, .21, .20, .46, 'wood_warm', .02), p.box(-.21, -.23, .50, .21, -.19, .84, 'wood_warm', .02), [p.cyl((x, y, 0), (x * .9, y * .9, .43), .015, 'graphite', n=5) for x in (-.18, .18) for y in (-.17, .17)])))
@model('hvac')
def hvac(p):
    p.box(-1.1, -.7, .12, 1.1, .7, 1.25, '#d3d7da', .05); p.box(-1.12, -.5, .3, -1.09, .5, 1.05, 'graphite', .01)
    for x in (-.52, .52): p.cyl((x, 0, 1.24), (x, 0, 1.36), .42, '#c2c7cb', n=20, bevel=.02); p.cyl((x, 0, 1.355), (x, 0, 1.365), .36, 'graphite', n=20); [p.at(x, 0, 1.37, rz=60 * i, fn=lambda: p.box(-.34, -.05, 0, .34, .05, .012, 'steel', 0)) for i in range(3)]
    [p.box(x - .1, -.7, 0, x + .1, .7, .13, 'steel_dark', .01) for x in (-.85, .85)]
@model('vent')
def vent(p): p.cyl((0, 0, 0), (0, 0, .6), .14, '#c2c7cb', n=14); p.cyl((0, 0, .58), (0, 0, .74), .24, '#c2c7cb', r1=.05, n=14, bevel=.01)
@model('solar')
def solar(p):
    p.at(0, 0, .55, rx=24, fn=lambda: (p.box(-.52, -.86, -.02, .52, .86, .03, 'steel', .01), p.box(-.49, -.83, .028, .49, .83, .036, 'solar', 0)))
    for x in (-.4, .4): p.cyl((x, .62, 0), (x, .62, .84), .02, 'steel', n=5); p.cyl((x, -.62, 0), (x, -.62, .28), .02, 'steel', n=5)
@model('dish')
def dish(p): p.cyl((0, 0, 0), (0, 0, .9), .035, 'steel_dark', n=8); p.at(0, -.1, .95, rx=60, fn=lambda: (p.loft([[(r * math.cos(2 * PI * k / 16), r * math.sin(2 * PI * k / 16), z) for k in range(16)] for r, z in ((.05, 0), (.28, .05), (.45, .16), (.46, .17), (.28, .075), (.05, .03))], 'roofwhite', angle=60), p.cyl((0, 0, .02), (0, 0, .4), .012, 'steel', n=5)))
@model('door')
def door(p):
    p.box(-.56, -.03, 0, .56, .05, 2.28, 'roofwhite', .015); p.box(-.47, -.05, .02, .47, .0, 2.16, 'paint', .012); [p.box(-.33, -.062, z0, .33, -.045, z1, 'paint', .02) for z0, z1 in ((.18, .85), (.98, 1.4))]; p.box(-.33, -.058, 1.52, .33, -.045, 2.0, 'carglass', .01); p.cyl((.36, -.05, 1.04), (.36, -.12, 1.04), .018, 'chrome', n=8); p.box(.24, -.13, 1.025, .375, -.11, 1.055, 'chrome', .008); p.box(-.75, -.62, -.12, .75, .02, 0, 'concrete#d9d5cc', .025)
@model('chimney')
def chimney(p): p.box(-.38, -.38, 0, .38, .38, 1.0, 'brick_red', .02); p.box(-.46, -.46, 1.0, .46, .46, 1.12, 'concrete#d9d5cc', .025); [p.cyl((x, 0, 1.1), (x, 0, 1.45), .10, '#b5613f', r1=.115, n=10) for x in (-.18, .18)]
@model('hedge')
def hedge(p):
    """One metre of clipped hedge, one metre high and .7 deep; ends overlap."""
    import bmesh; from mathutils import noise, Vector
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=1 if p.lod else 4, use_grid_fill=True)
    for v in bm.verts:
        c = v.co; k = Vector((c.x * 1.12, c.y * .72, c.z)); q = Vector((c.x * 1.3, c.y * 1.0, max(c.z, -.2) * 1.0)); r = max(0, q.length - .52); k -= Vector((0, c.y, max(0, c.z))) * r * .42; k += noise.noise_vector(Vector((k.x * 5.3, k.y * 5.3 + 7, k.z * 5.3))) * (.05 if not p.lod else 0); k.z += .5; v.co = Vector((k.x, k.y, max(0, k.z)))
    p.put(bm, 'hedge', 0, 0, 70)
@model('shrub')
def shrub(p): [p.ball(x, y, z, r, 'hedge' if i % 2 else 'leaf', n=2, rough=.45, seed=i * 3.1) for i, (x, y, z, r) in enumerate(((0, 0, .42, .45), (.34, .1, .3, .32), (-.3, .16, .32, .34), (.05, -.28, .28, .3)))]
@model('swing')
def swing(p):
    for x in (-1.5, 1.5): p.tube([(x, -.9, 0), (x, 0, 2.3), (x, .9, 0)], .045, 'paint', 8)
    p.cyl((-1.55, 0, 2.3), (1.55, 0, 2.3), .05, 'paint', n=10)
    for x, a in ((-.7, .35), (.7, -.2)): p.tube([(x - .2, 0, 2.28), (x - .2, a, .52)], .01, 'steel', 4); p.tube([(x + .2, 0, 2.28), (x + .2, a, .52)], .01, 'steel', 4); p.box(x - .24, a - .1, .48, x + .24, a + .1, .53, 'gloss', .02)
@model('slide')
def slide(p):
    p.box(-.5, .3, 1.35, .5, 1.3, 1.43, 'wood_warm', .02); [p.cyl((x, y, 0), (x, y, 2.3), .05, '#4aa3df', n=8) for x in (-.5, .5) for y in (.3, 1.3)]; p.at(0, .8, 2.3, fn=lambda: p.loft([[(x, y, 0) for x, y in rrect(.65, -.65, .65, .1, 2)], [(x, y, .55) for x, y in rrect(.04, -.04, .04, .01, 2)]], '#f2a33a', angle=20))
    p.loft([[(-.3, .3 - t * 2.5, 1.43 - (t ** .85) * 1.3), (-.3, .3 - t * 2.5, 1.70 - (t ** .85) * 1.3), (-.26, .3 - t * 2.5, 1.70 - (t ** .85) * 1.3), (-.24, .3 - t * 2.5, 1.47 - (t ** .85) * 1.3), (.24, .3 - t * 2.5, 1.47 - (t ** .85) * 1.3), (.26, .3 - t * 2.5, 1.70 - (t ** .85) * 1.3), (.3, .3 - t * 2.5, 1.70 - (t ** .85) * 1.3), (.3, .3 - t * 2.5, 1.43 - (t ** .85) * 1.3)] for t in (0, .2, .45, .7, .88, 1.05)], '#e8503a', angle=50); [p.box(-.4, 1.35 + i * .16, i * -.27 + 1.08, .4, 1.5 + i * .16, i * -.27 + 1.13, 'wood_warm', .01) for i in range(5)]
@model('container')
def container(p):
    p.box(-3, -1.2, .02, 3, 1.2, 2.58, 'paint', .03)
    if not p.lod:
        for i in range(23): x = -2.75 + i * .25; [p.box(x - .06, s * 1.2 - .025, .22, x + .06, s * 1.2 + .025, 2.4, 'paint', 0) for s in (-1, 1)]
    [p.cyl((3.0, y, .15), (3.04, y, 2.45), .025, 'steel', n=5) for y in (-.7, -.3, .3, .7)]
@model('fountain')
def fountain(p):
    C = lambda r, z, n=36: [(r * math.cos(2 * PI * k / n), r * math.sin(2 * PI * k / n), z) for k in range(n)]
    p.loft([C(1, 0), C(1, .16), C(.97, .18), C(.90, .18), C(.88, .17), C(.88, .05)], 'stone', cap1=False, angle=35); p.loft([C(.88, .13), C(.875, .135)], 'water', cap0=False); p.loft([C(.12, .05, 16), C(.07, .3, 16), C(.09, .42, 16), C(.36, .52, 16), C(.38, .55, 16), C(.33, .55, 16), C(.31, .53, 16)], 'stone', angle=45); p.loft([C(.31, .535, 16), C(.30, .54, 16)], 'water', cap0=False); p.loft([C(.05, .54, 12), C(.03, .74, 12), C(.12, .80, 12), C(.12, .82, 12)], 'stone', angle=45)
@model('flag')
def flag(p):
    p.cyl((0, 0, 0), (0, 0, 9), .06, 'roofwhite', r1=.035, n=10); p.ball(0, 0, 9.05, .08, 'gold', n=2)
    for i, c in enumerate(('#3f7a4d', '#f2f0ea', '#c23b40')): p.loft([[(.05 + t * 2.2, .16 * math.sin(t * 6) * t + d, 7.4 + i * .46 + q - .10 * t) for q, d in ((0, -.01), (0, .01), (.46, .01), (.46, -.01))] for t in (0, .2, .4, .6, .8, 1)], c, angle=60)


NOLOD = {'rotor'}
def build(names=None, lods=(0, 1)):
    out = {}
    for n in names or M:
        f, a, k = M[n]
        for l in lods: p = Piece(n, l); f(p, *a, **k); big = n.startswith(('t', 'b', 'c', 'v', 's')) ; out[n + ('' if not l else '~')] = p.mesh(rays=40 if not l else 24)
    return out
