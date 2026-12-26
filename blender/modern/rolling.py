"""Lorries, buses, trams and trains. Glass is keyed `cab#belt,top,row` (centimetres): the game looks through it and draws seats, passengers and the far windows."""
import math
from .forge import PI, rrect
from .cars import strip, wheel as carwheel

BUS, TRAM, TRAIN, CAB = 'cab#105,262,80', 'cab#118,295,90', 'cab#172,300,105', 'cab#168,250,2'


def wheel(p, x, y, r=.49, w=.28, twin=False, one=None):
    """A lorry wheel: deep dish, ring of nuts, hub. twin: a pair, as on driven axles."""
    for s in (one,) if one else (-1, 1):
        n = 16 if p.lod else 34; X = lambda d: s * (x - d); w_ = w * (2.1 if twin else 1); R = [[(X(d), y + math.cos(2 * PI * k / n) * q, r + math.sin(2 * PI * k / n) * q) for k in range(n)] for d, q in ((w_, r * .6), (w_ - .01, r * .95), (w_ - .05, r), (.05, r), (.014, r * .95), (0, r * .84), (.012, r * .68))]
        p.loft(R if s > 0 else [q[::-1] for q in R], 'rubber', cap1=False, angle=60); a = r * .69
        if p.lod: p.cyl((X(.06), y, r), (X(.008), y, r), a, 'alloy', n=20); continue
        d1 = .13 if twin else .045; p.loft([[(X(d), y + math.cos(2 * PI * k / n) * q, r + math.sin(2 * PI * k / n) * q) for k in range(n)][::s] for d, q in ((.010, a), (.0, a * .95), (.02, a * .88), (d1, a * .70), (d1 + .005, a * .42))], 'alloy', cap0=False, cap1=True, angle=40)
        p.cyl((X(d1 + .005), y, r), (X(d1 - .055), y, r), a * .27, 'steel_dark', n=20, bevel=.012); [p.cyl((X(d1 + .008), y + math.cos(q) * a * .37, r + math.sin(q) * a * .37), (X(d1 - .018), y + math.cos(q) * a * .37, r + math.sin(q) * a * .37), a * .045, 'steel_dark', n=5) for q in [2 * PI * k / 10 for k in range(10)]]; [p.cyl((X(.034 + (d1 - .02) * .45), y + math.cos(q) * a * .78, r + math.sin(q) * a * .78), (X(.052 + (d1 - .02) * .45), y + math.cos(q) * a * .78, r + math.sin(q) * a * .78), a * .085, 'gloss', n=8) for q in [2 * PI * (k + .5) / 10 for k in range(10)]]
def mud(p, x, y, r=.49, w=.30, key='gloss'):
    """Mudguard over a wheel."""
    n = 5 if p.lod else 10; q = [(y + math.cos(PI * k / n) * (r + .09), r + math.sin(PI * k / n) * (r + .09)) for k in range(n + 1)]
    for s in (-1, 1):
        A, B = [(s * x, a, b) for a, b in q], [(s * (x - w), a, b) for a, b in q]; strip(p, A, B, key, (0, 0, 1)); strip(p, A, [(s * x, y + (a - y) * .92, r + (b - r) * .92) for a, b in q], key, (s, 0, 0))
def house(p, x, y, r=.49):
    """Dark wheel house let into the side of a cab, with a raised lip around it."""
    n = 7 if p.lod else 14; A = [(-.12 + (PI + .24) * k / n) for k in range(n + 1)]
    for s in (-1, 1):
        q = [(y + math.cos(a) * (r + .075), r + .02 + math.sin(a) * (r + .075)) for a in A][::-s]; p.loft([[(s * (x - .30), a, b) for a, b in q], [(s * (x + .004), a, b) for a, b in q]], 'gloss', angle=40)
        if not p.lod: p.tube([(s * (x + .008), y + math.cos(a) * (r + .085), r + .02 + math.sin(a) * (r + .085)) for a in A], .022, 'gloss', 6)
def mirror(p, x, y, z, s, arm=.16): p.tube([(s * (x - .04), y + .10, z + .42), (s * (x + arm), y + .02, z + .44), (s * (x + arm), y + .02, z + .10)], .015, 'gloss', 5); p.box(s * (x + arm) - .10, y - .02, z - .18, s * (x + arm) + .10, y + .09, z + .24, 'gloss', .04); p.box(s * (x + arm) - .08, y + .088, z - .15, s * (x + arm) + .08, y + .096, z + .21, 'chrome', 0) if not p.lod else None


# ---- lorries -------------------------------------------------------------------------------------------------------------------------------
def cab(p, y, h=3.0, sleeper=False, fairing=False, key='paint'):
    """Cab over the engine; y is its front."""
    L = 2.2 if sleeper else 1.85; w = 1.235; n = 4; k = lambda z, d, f=0., b=0.: [(x, yy, z) for x, yy in rrect(w - d, y + f + d * .6, y + L - b, .20, n, 5)]
    rk = lambda z: max(0, z - 1.62) * .13; top = h - .42
    p.loft([k(.62, .03, .02), k(.80, 0), k(1.34, 0, .0), k(1.62, .006, .01), k(1.66, .02, rk(1.66) + .015), k(top, .055, rk(top) + .015), k(top + .05, .04, rk(top) + .0), k(h - .10, .07, rk(h) + .03), k(h, .24, rk(h) + .24, .16)], lambda i, q, c: 'gloss' if i <= 0 else ((CAB if c.y < y + 1.30 and (abs(c.x) < w - .3 or c.y > y + .30) else key) if i == 4 else key), angle=40)
    p.loft([k(.34, .04, .06, L - .85), k(.42, -.01, -.03, L - .95), k(.66, -.01, -.045, L - .95), k(.72, .02, .0, L - .9)], 'gloss', angle=40)                                            # bumper
    for s in (-1, 1):
        p.box(s * .92 - .19, y - .052, .50, s * .92 + .19, y + .05, .64, 'head', .02); p.box(s * .92 - .20, y - .044, .47, s * .92 + .20, y + .05, .665, 'steel_dark', .02); mirror(p, w, y + .22, 1.78, s)
        if p.lod: continue
        p.tube([(s * (w + .002), y + 1.38, .74), (s * (w + .002), y + 1.38, 1.62), (s * (w - .045), y + 1.40, top)], .006, 'gloss', 4); p.tube([(s * (w + .002), y + .26, .74), (s * (w + .002), y + .26, 1.62)], .006, 'gloss', 4); p.box(s * w - .012, y + 1.16, 1.40, s * w + .014, y + 1.32, 1.43, 'gloss', .006); [p.box(s * (w - .10) - .10, y + .55, z, s * (w - .10) + .11, y + 1.15, z + .035, 'steel_dark', .008) for z in (.42, .66)]
        p.tube([(s * .12, y + .012, 1.665), (s * .62, y - .002 + .03, 1.72)], .010, 'gloss', 4); p.cyl((s * .74, y + .30, h - .02), (s * .74, y + .30, h + .03), .035, 'glow_warm', n=8)
    p.box(-.86, y - .018, .84, .86, y + .03, 1.42, 'gloss', .03)
    if not p.lod: [p.box(-.82, y - .030, z, .82, y - .012, z + .035, 'chrome' if i % 5 == 4 else 'steel_dark', .006) for i, z in enumerate([.88 + .095 * j for j in range(6)])]; p.cyl((0, y - .036, 1.50), (0, y - .002, 1.50), .062, 'chrome', n=14, bevel=.006); p.box(-.26, y - .062, .37, .26, y - .03, .48, 'pvc', .004)
    p.box(-1.06, y - .02 + rk(top) - .20, top + .02, 1.06, y + rk(top) + .05, top + .10, 'gloss', .02)                                   # visor
    if fairing: p.loft([[(x, yy, z) for x, yy in rrect(1.10 - d, y + .35 + f, y + L - .02, .16, 3)] for z, d, f in ((h - .03, .0, .0), (h + .25, .02, .28), (h + .52, .05, .66), (h + .62, .12, .90))], key, angle=45)
    if fairing: strip(p, [(1.225, y + L - .02, .75), (1.225, y + L - .02, h + .3)], [(1.225, y + L + .42, .75), (1.215, y + L + .30, h + .3)], key, (1, 0, 0)); strip(p, [(-1.225, y + L - .02, .75), (-1.225, y + L - .02, h + .3)], [(-1.225, y + L + .42, .75), (-1.215, y + L + .30, h + .3)], key, (-1, 0, 0))
    house(p, 1.235, y + 1.18); wheel(p, 1.268, y + 1.18)
def frame(p, y0, y1, z=.92):
    for s in (-1, 1): p.box(s * .43 - .05, y0, z - .24, s * .43 + .05, y1, z, 'steel_dark', .01)
def tail(p, y, w=1.2, z=.72):
    p.box(-w, y - .06, z - .28, w, y + .02, z - .16, 'steel_dark', .015); [p.box(s * (w - .22) - .20, y - .04, z - .12, s * (w - .22) + .20, y + .03, z + .03, 'gloss', .015) for s in (-1, 1)]; [p.box(s * (w - .22) - .17, y + .02, z - .09, s * (w - .22) + .17, y + .036, z, 'tail', .01) for s in (-1, 1)]; p.box(-.26, y + .02, z - .28, .26, y + .03, z - .17, 'pvc', .004)
def box(p, y0, y1, z0, z1, w=1.27, key='#f0f1f1', cool=False):
    """Box body with corner posts, ribs, a coloured band and two rear doors."""
    p.box(-w, y0, z0, w, y1, z1, key, .035); p.box(-w - .006, y0 - .004, z0 - .02, w + .006, y1 + .006, z0 + .09, 'steel', .012)
    for s in (-1, 1):
        for y in (y0 + .05, y1 - .05): p.box(s * (w - .02) - .035, y - .06, z0, s * (w - .02) + .035, y + .06, z1 + .012, 'steel', .02)
        H = z1 - z0; Y = [y0 + .35, y0 + (y1 - y0) * .48, y0 + (y1 - y0) * .62]; strip(p, [(s * (w + .004), Y[0], z0 + H * .20), (s * (w + .004), Y[1], z0 + H * .20), (s * (w + .004), Y[2] - .25, z0 + H * .20)], [(s * (w + .004), Y[0], z0 + H * .78), (s * (w + .004), Y[1], z0 + H * .78), (s * (w + .004), Y[2] + .45, z0 + H * .78)], 'paint', (s, 0, 0))
        if not p.lod: n = int((y1 - y0) / .62); [strip(p, [(s * (w + .005), y0 + (y1 - y0) * i / n - .012, z0 + .10), (s * (w + .005), y0 + (y1 - y0) * i / n - .012, z1 - .05)], [(s * (w + .005), y0 + (y1 - y0) * i / n + .012, z0 + .10), (s * (w + .005), y0 + (y1 - y0) * i / n + .012, z1 - .05)], '#c3c7ca', (s, 0, 0)) for i in range(1, n)]; [p.box(s * (w + .008) - .008, y, z0 + .02, s * (w + .008) + .008, y + .10, z0 + .06, 'glow_warm', .004) for y in [y0 + 1 + 2.2 * i for i in range(int((y1 - y0 - 1) / 2.2) + 1)]]
    if not p.lod:
        p.box(-.008, y1 + .002, z0 + .1, .008, y1 + .012, z1 - .08, 'steel_dark', 0); [p.tube([(s * q, y1 + .035, z0 + .08), (s * q, y1 + .035, z1 - .06)], .016, 'steel', 5) for s in (-1, 1) for q in (.28, .72)]; [p.box(s * q - .05, y1 + .01, z0 + .52, s * q + .05, y1 + .06, z0 + .58, 'steel_dark', .01) for s in (-1, 1) for q in (.28, .72)]
    if cool: p.box(-.95, y0 - .42, z1 - 1.25, .95, y0 + .01, z1 - .12, 'pvc', .07); p.box(-.75, y0 - .435, z1 - .75, .75, y0 - .40, z1 - .28, 'gloss', .02)
def truck(p):
    cab(p, -4.4, 2.95); frame(p, -2.4, 4.3); box(p, -2.30, 4.4, 1.02, 3.42, cool=True); tail(p, 4.42); mud(p, 1.24, 2.55, .49, .55); wheel(p, 1.235, 2.55, twin=True); p.cyl((.86, -.9, .62), (.86, .35, .62), .27, 'steel', n=16, bevel=.03); p.box(-1.18, -1.0, .42, -.62, .1, .90, 'gloss', .04)
    if not p.lod: [p.box(s * 1.2 - .012, .55, z, s * 1.2 + .012, 1.75, z + .09, 'steel', .008) for s in (-1, 1) for z in (.42, .68)]
def tractor(p): cab(p, -3, 3.35, True, True); frame(p, -1, 2.75); p.cyl((0, 1.5, .93), (0, 1.5, 1.05), .50, 'gloss', n=18, bevel=.02); [(mud(p, 1.24, y, .49, .55), wheel(p, 1.235, y, twin=True)) for y in (1.55,)]; wheel(p, 1.235, .45, .44) if False else None; p.cyl((.88, -.45, .60), (.88, .70, .60), .29, 'steel', n=16, bevel=.03); p.cyl((-.88, -.45, .60), (-.88, .55, .60), .27, 'steel', n=16, bevel=.03); tail(p, 2.78, 1.1); p.tube([(0, -.4, 1.05), (.2, -.2, 1.5), (.15, 0, 1.9)], .02, '#2459c9', 5)
def under(p, y0=-5.2, y1=6.2):
    frame(p, y0, y1, 1.16); [wheel(p, 1.24, y, .48, .32) for y in (3, 4.3, 5.6)]; tail(p, 6.42, 1.22, .84); [p.box(s * .75 - .07, -2.9, .12, s * .75 + .07, -2.72, 1.0, 'steel_dark', .01) for s in (-1, 1)]
    if not p.lod: [p.box(s * 1.22 - .012, -2.3, z, s * 1.22 + .012, 2.2, z + .11, 'steel', .008) for s in (-1, 1) for z in (.50, .80)]
def trailer(p): box(p, -6.2, 6.4, 1.18, 3.95, 1.275, cool=True); under(p)
def tanker(p):
    under(p); n = 12 if p.lod else 24; o = lambda y, k, z=0.: [(-math.cos(2 * PI * i / n) * 1.20 * k, y, 2.42 + math.sin(2 * PI * i / n) * 1.06 * k + z) for i in range(n)]; p.loft([o(-6.1, .55), o(-5.98, .86), o(-5.78, 1), o(-2.0, 1), o(2.2, 1), o(6.0, 1), o(6.22, .86), o(6.32, .55)], '#e3e7ea', angle=40)
    for y in (-5.7, -2.6, .5, 3.6, 5.95): p.loft([o(y - .035, 1.0), o(y - .03, 1.012), o(y + .03, 1.012), o(y + .035, 1.0)], 'steel', angle=40, cap0=False, cap1=False)
    p.loft([o(-1.9, 1.004), o(1.6, 1.004)], 'paint', angle=60, cap0=False, cap1=False); p.box(-.30, -5.2, 3.44, .30, 5.6, 3.50, 'steel_dark', .01); [p.cyl((0, y, 3.48), (0, y, 3.62), .25, 'steel', n=14, bevel=.02) for y in (-4, -1, 2, 4.8)]; [p.tube([(s * .5, -5.4, 3.42), (s * .5, -5.4, 3.80), (s * .5, 5.6, 3.80), (s * .5, 5.6, 3.42)], .018, 'steel', 5) for s in (-1, 1) if not p.lod]
def curtain(p):
    """Trailer with coloured tarpaulin sides."""
    under(p); y0, y1, z0, z1, w = -6.2, 6.4, 1.18, 3.95, 1.27; p.box(-w, y0, z0 - .02, w, y1, z0 + .14, 'steel_dark', .015); p.box(-w, y0, z1 - .14, w, y1, z1, '#e8eaea', .03); p.box(-w, y0, z0, w, y0 + .08, z1, '#e8eaea', .02); p.box(-w, y1 - .08, z0, w, y1, z1, '#d9dcde', .02); n = 10 if p.lod else 42
    for s in (-1, 1): A = [(s * (w - .010 + (.012 if i % 2 else 0)), y0 + .06 + (y1 - y0 - .12) * i / n) for i in range(n + 1)]; strip(p, [(x, y, z0 + .10) for x, y in A], [(x, y, z1 - .10) for x, y in A], 'paint', (s, 0, 0), 60); [p.box(s * (w + .008) - .006, y0 + .3 + (y1 - y0 - .5) * i / 14, z0 + .06, s * (w + .008) + .006, y0 + .33 + (y1 - y0 - .5) * i / 14, z0 + .34, 'gloss', 0) for i in range(15) if not p.lod]
def firetruck(p):
    r = '#c81f1f'; cab(p, -4.1, 2.95, key=r); frame(p, -2.2, 3.7); p.box(-1.25, -2.15, .78, 1.25, 3.75, 2.75, r, .05); p.box(-1.262, -1.95, .95, 1.262, 3.5, 1.08, '#f2f3f3', .0); tail(p, 3.78); mud(p, 1.25, 2.1, .49, .5, r); wheel(p, 1.24, 2.1, twin=True)
    for s in (-1, 1):
        for a, b in ((-1.95, -.65), (-.55, .85), (.95, 1.40), (2.75, 3.55)): p.box(s * 1.25 - .01, a, 1.18, s * 1.25 + .012, b, 2.48, 'steel', .01); [strip(p, [(s * 1.264, a + .03, 1.22 + .15 * i), (s * 1.264, b - .03, 1.22 + .15 * i)], [(s * 1.264, a + .03, 1.24 + .15 * i), (s * 1.264, b - .03, 1.24 + .15 * i)], 'steel_dark', (s, 0, 0)) for i in range(9) if not p.lod]
        p.tube([(s * .32, -4.2, 3.12), (s * .32, 3.9, 3.02)], .035, 'steel', 6)
    [p.tube([(-.32, y, 3.10), (.32, y, 3.10)], .018, 'steel', 5) for y in [-4.0 + .34 * i for i in range(23 if not p.lod else 0)]]; p.box(-.9, -3.75, 2.93, .9, -3.45, 3.08, 'glow_cool', .04); p.cyl((.75, 1.6, 2.75), (.75, 2.7, 2.95), .16, 'steel', n=12, bevel=.02)


# ---- buses, trams, trains --------------------------------------------------------------------------------------------------------------------
def coach(p, y0, y1, front, back, doors, axles, h=3.05, w=1.27, key='paint', band=None, rail=False, nose=.0, wh=.48, glass=BUS, belt=None, unit='steel'):
    """One carriage: smooth shell, glazing with slim posts and opening lights, doors, lamps, mirrors, roof units. Open ends get a bellows ring."""
    lo = .2 if rail else .28; wa = belt or (1.02 if not rail else 1.14); hd = h - .42; mask = 'gloss'; lean = lambda z: nose * max(0, z - .9) / (h - .9) * 1.2 + .04 * max(0, z - wa); full = not p.lod
    def R(z, d, cr, k=0.): a = y0 + (d + lean(z) + k if front else d * .2); b = y1 - (d + (nose * max(0, z - .9) / (h - .9) * 1.2 if nose else 0) + k if back else d * .2); return [(x, y, z) for x, y in rrect(w - d, a, b, cr if front or back else .10, 5, 6)]
    L = [R(lo, .07, .26), R(lo + .10, .0, .32), R(wa - .30, 0, .32), R(wa - .02, 0, .32), R(wa, .022, .32), R(hd, .050, .32), R(hd + .02, .030, .32), R(h - .13, .055, .32), R(h - .03, .16, .30), R(h, .4, .26)]
    fe, be = y0 + lean(hd) + .34, y1 - lean(hd) - .34; end = lambda c: (front and c.y < y0 + .30 + nose * .5) or (back and c.y > y1 - .30 - nose * .5)
    p.loft(L, lambda i, k, c: 'gloss' if i <= 0 else glass if i == 4 else (mask if front and c.y < y0 + .22 + nose and i in (3, 5) else band or key) if i in (3, 5, 6) else ('roofwhite' if i >= 8 else key), angle=46)
    n = max(2, round((y1 - y0) / 1.55)); ds = sorted(doors)
    for s in (-1, 1):
        for i in range(0, n + 1):
            y = y0 + (y1 - y0) * i / n
            if (front and y < y0 + .8 + nose) or (back and y > y1 - .5 - nose * .7): continue
            if full or i % 2 == 0: p.box(s * (w - .034) - .02, y - .035, wa, s * (w - .034) + .010, y + .035, hd, mask, 0)
        if front: p.box(s * (w - .04) - .02, y0 + .46 + nose * .95, wa - .02, s * (w - .04) + .018, y0 + .60 + nose * .95, hd + .02, mask, .005)
        if full:
            p.box(s * (w - .036) - .012, y0 + .7 + nose, hd - .40, s * (w - .036) + .010, y1 - .6 - (nose if back else 0), hd - .375, mask, 0)
            m = max(2, round((y1 - y0) / 1.25)); [strip(p, [(s * (w + .002), y0 + (y1 - y0) * i / m - .005, lo + .12), (s * (w + .002), y0 + (y1 - y0) * i / m - .005, wa - .05)], [(s * (w + .002), y0 + (y1 - y0) * i / m + .005, lo + .12), (s * (w + .002), y0 + (y1 - y0) * i / m + .005, wa - .05)], 'gloss', (s, 0, 0)) for i in range(1, m)]; p.box(s * w - .003, y0 + .4, lo + .30, s * w + .002, y1 - .4, lo + .31, 'gloss', 0)
        yy = [y0 + .45 + nose * .3 + (y1 - y0 - .9) * i / 10 for i in range(11)]; strip(p, [(s * (w + .003), y, wa - .23 - .10 * math.sin(i / 10 * PI)) for i, y in enumerate(yy)], [(s * (w + .003), y, wa - .15) for y in yy], 'roofwhite', (s, 0, 0))
    for d in doors:
        p.box(w - .05, d - .64, lo + .06, w + .012, d + .64, hd + .03, 'gloss', .02)
        for q in (-1, 1):
            p.box(w - .02, d + q * .31 - .25, lo + .20, w + .018, d + q * .31 + .25, hd - .05, glass, .012)
            if full: p.tube([(w + .035, d + q * .10, lo + .75), (w + .045, d + q * .10, lo + 1.35)], .013, '#f2c230', 5); p.box(w - .01, d + q * .31 - .27, lo + .14, w + .022, d + q * .31 + .27, lo + .20, 'steel', .004)
    for a, b in ((y0 + 1.1 + nose, y0 + min(3.4, (y1 - y0) * .44) + nose * .6), (y1 - min(3.5, (y1 - y0) * .42), y1 - .9 - (nose if back else 0))):
        p.box(-w * .64, a, h - .04, w * .64, b, h + .20, 'roofwhite', .07)
        if full: [p.quad([(-w * .52, a + .14 + .17 * i, h + .206), (w * .52, a + .14 + .17 * i, h + .206), (w * .52, a + .22 + .17 * i, h + .206), (-w * .52, a + .22 + .17 * i, h + .206)], 'steel_dark') for i in range(int((b - a - .25) / .17))]; [p.cyl((s * w * .3, b - .5, h + .2), (s * w * .3, b - .5, h + .235), .19, 'steel_dark', n=14) for s in (-1, 1)]
    if full and y1 - y0 > 7: p.box(-.36, (y0 + y1) / 2 - .36, h - .02, .36, (y0 + y1) / 2 + .36, h + .06, 'steel', .03)
    for y in axles:
        if not rail:
            r = wh + .10
            for s in (-1, 1): m = 6 if p.lod else 14; p.side([(y + math.cos(PI * i / m) * r, max(.24, wh + math.sin(PI * i / m) * r)) for i in range(m + 1)] + [(y - r, .24), (y + r, .24)], s * (w - .32), s * (w + .005), 'gloss', 0); strip(p, [(s * (w + .008), y + math.cos(PI * i / m) * (r + .035), wh + math.sin(PI * i / m) * (r + .035)) for i in range(m + 1)], [(s * (w + .008), y + math.cos(PI * i / m) * r, wh + math.sin(PI * i / m) * r) for i in range(m + 1)], 'steel_dark', (s, 0, 0))
            wheel(p, w + .012, y, wh, .28)
        else:
            p.box(-w + .12, y - 1.15, .20, w - .12, y + 1.15, .46, 'gloss', .05)
            for s in (-1, 1): p.box(s * (w - .10) - .04, y - 1.2, .26, s * (w - .10) + .04, y + 1.2, .42, 'steel_dark', .03) if full else None; [p.cyl((s * (w - .30), y + q, wh), (s * (w - .14), y + q, wh), wh, 'steel_dark', n=20, bevel=.015) for q in (-.72, .72)]
    def lamps(y, s, m):
        for q in (-1, 1):
            if m == 'head':
                p.box(q * w * .70 - .25, y - .012, .58, q * w * .70 + .25, y + .10, .79, 'gloss', .03); [p.cyl((q * w * .70 + d, y - .026, .685), (q * w * .70 + d, y + .02, .685), .070, 'head', n=14, bevel=.008) for d in (-.12, .10)]; p.box(q * w * .70 - .24, y - .022, .775, q * w * .70 + .24, y + .02, .795, 'head', 0)
            else: p.box(q * w * .86 - .07, y - .05, .62, q * w * .86 + .07, y + .014, 1.30 if not rail else 1.05, 'gloss', .02); [p.box(q * w * .86 - .05, y - .02, z, q * w * .86 + .05, y + .022, z + .14, m, .01) for z in ((.66, .84, 1.10) if not rail else (.66, .86))]
    def face(y0, s):
        """Front of a bus or tram, built looking along +y."""
        z = hd + .05; p.box(-w * .66, y0 + lean(z) - .008, z, w * .66, y0 + lean(z) + .12, h - .12, 'gloss', .03); p.box(-w * .52, y0 + lean(z) - .020, z + .035, w * .52, y0 + lean(z) + .02, h - .165, 'glow_warm', .008); lamps(y0 + .004, 1, 'head'); p.box(-w * .80, y0 - .02, lo + .06, w * .80, y0 + .10, lo + .20, 'gloss', .025); p.box(-.26, y0 - .030, lo + .09, .26, y0, lo + .19, 'pvc', .004)
        if full:
            yv = y0 + lean(wa + .1) + .020; [p.tube([(q * .08, yv - .012, wa + .02), (q * .55, yv + .012 + lean(wa + .5) - lean(wa + .1), wa + .42)], .012, 'gloss', 4) for q in (-1, 1)]; p.box(-.004, yv - .01, wa, .004, yv + .02, wa + .03, 'gloss', 0); p.cyl((0, y0 - .014, .86), (0, y0 + .02, .86), .07, 'chrome', n=14, bevel=.006)
        if not rail: [mirror(p, w - .03, y0 + .10, hd - .62, q, .17) for q in (-1, 1)]
    if front: face(y0, 1)
    if back and nose: p.at(0, y0 + y1, 0, rz=180, fn=lambda: face(y0, 1)) if False else lamps(y1 - .004, -1, 'tail')
    elif back:
        lamps(y1 - .004, -1, 'tail'); p.box(-w * .60, y1 - .03, .46, w * .60, y1 + .012, .94, 'gloss', .02); p.box(-.26, y1, lo + .06, .26, y1 + .018, lo + .16, 'pvc', .004)
        if full: [p.box(-w * .56, y1 + .006, .50 + .055 * i, w * .56, y1 + .020, .52 + .055 * i, 'steel_dark', 0) for i in range(8)]
    if not back:
        m = 7 if full else 2
        for i in range(m): t = .10 + i * (.78 / m); p.box(-w + .12 + .03 * (i % 2), y1 + t - .09, lo + .12, w - .12 - .03 * (i % 2), y1 + t + .03, h - .12 - .02 * (i % 2), 'bellows', .045)
def poles(p, y): p.box(-.45, y - .3, 3.02, .45, y + .7, 3.24, 'roofwhite', .06); [p.tube([(s, y, 3.2), (s, y + 5.2, 5.65)], .022, 'steel_dark', 5) for s in (-.3, .3)]; [p.tube([(s, y, 3.2), (s, y - .5, 3.45)], .03, 'steel', 5) for s in (-.3, .3)]
def panto(p, y, h):
    p.box(-.60, y - .55, h - .02, .60, y + .55, h + .06, 'steel_dark', .02); [p.cyl((s * .45, y + q, h + .02), (s * .45, y + q, h + .22), .05, '#8a4b36', n=8) for s in (-1, 1) for q in (-.4, .4)]; m = (h + 5.68) / 2; [p.tube([(s * .42, y - .1, h + .16), (s * .30, y + 1.15, m), (s * .10, y, 5.60)], .022, 'steel_dark', 5) for s in (-1, 1)]; p.tube([(-.30, y + 1.15, m), (.30, y + 1.15, m)], .02, 'steel_dark', 5)
    for q in (-.14, .14): p.tube([(-.95, y + q, 5.54), (-.72, y + q, 5.62), (.72, y + q, 5.62), (.95, y + q, 5.54)], .018, 'gloss', 5)
def bus(p): coach(p, -6, 6, True, True, [-5, 0, 4.2], [-3.5, 3])
def mini(p): coach(p, -4, 4, True, True, [-3, .6], [-2.6, 2.4], wh=.42, h=2.85, glass='cab#100,242,80')
def busA(p): coach(p, -5.6, 3.9, True, False, [-4.6, .2], [-3.2, 2.2])
def busB(p): coach(p, -3.8, 4.2, False, True, [-1.6, 2.8], [1])
def trolley(p): bus(p); poles(p, 1)
def trolB(p): busB(p); poles(p, -2)
T = dict(h=3.4, w=1.22, rail=True, wh=.32, glass=TRAM); R_ = dict(h=4.1, w=1.45, rail=True, wh=.42, glass=TRAIN, belt=1.72)
def oldtram(p):
    h, w, y0, y1 = 3.3, 1.12, -6.6, 6.6; c = '#f3efe4'; g = 'cab#120,240,85'; k = lambda z, d, r=.55: [(x, y, z) for x, y in rrect(w - d, y0 + d, y1 - d, r, 6, 6)]
    p.loft([k(.42, .10), k(.52, .0), k(.98, .0), k(1.16, .015)], lambda i, q, m: 'paint', angle=45, cap1=False); p.loft([k(1.16, .0), k(1.20, .0), k(1.21, .03), k(2.40, .045), k(2.41, .01), k(2.72, .03), k(2.80, .0)], lambda i, q, m: g if i == 2 else c, angle=45, cap0=False, cap1=False); p.loft([k(2.79, -.05), k(2.84, -.05), k(3.0, .12, .5), k(3.10, .45, .4)], '#b9bcb9', angle=50); p.loft([[(x, y, z) for x, y in rrect(.62 - d, y0 + 1.5 + d, y1 - 1.5 - d, .3, 4, 6)] for z, d in ((3.05, 0), (3.26, .0), (3.33, .12))], c, angle=45)
    for s in (-1, 1):
        n = 11; [p.box(s * (w - .03) - .02, y0 + .5 + (y1 - y0 - 1) * i / n - .045, 1.2, s * (w - .03) + .014, y0 + .5 + (y1 - y0 - 1) * i / n + .045, 2.42, c, .004) for i in range(n + 1)]; p.box(s * w - .004, y0 + .5, 1.09, s * w + .008, y1 - .5, 1.13, 'gold', 0); p.box(s * w - .004, y0 + .5, .60, s * w + .006, y1 - .5, .62, 'gold', 0) if not p.lod else None
        for d in (y0 + 1.15, y1 - 1.15): p.box(s * w - .02, d - .42, .46, s * w + .018, d + .42, 2.46, 'wood_warm', .012); p.box(s * w - .01, d - .30, 1.25, s * w + .026, d + .30, 2.32, g, .008); p.tube([(s * (w + .04), d + .50, 1.0), (s * (w + .04), d + .50, 1.9)], .015, 'gold', 5)
    for e, s in ((y0, -1), (y1, 1)): p.cyl((0, e + s * .07, 1.0), (0, e - s * .1, 1.0), .15, 'gold', n=16, bevel=.01); p.cyl((0, e + s * .078, 1.0), (0, e, 1.0), .12, 'head' if s < 0 else 'tail', n=16); p.box(-.5, min(e + s * .02, e - s * .1), 2.45, .5, max(e + s * .02, e - s * .1), 2.68, 'glow_warm', .01); p.tube([(-.75, e + s * -.05, .34), (0, e + s * .18, .30), (.75, e + s * -.05, .34)], .035, 'gloss', 6)
    for y in (-2, 2): p.box(-w + .16, y - .9, .16, w - .16, y + .9, .5, 'gloss', .05); [p.cyl((s * (w - .30), y + q, .34), (s * (w - .16), y + q, .34), .34, 'steel_dark', n=18, bevel=.015) for s in (-1, 1) for q in (-.6, .6)]
    panto(p, 0, 3.36)
def tramA(p): coach(p, -4.8, 4, True, False, [-2.6, 1.6], [-1.8], nose=.55, **T)
def tramB(p): coach(p, -3.6, 3.6, False, False, [0], [0], **T); panto(p, 0, 3.55)
def tramC(p): p.at(rz=180, fn=lambda: tramA(p))
def trainA(p): coach(p, -11, 11, True, False, [-6, 5], [-7, 7], nose=1.1, **R_)
def trainB(p): coach(p, -11, 11, False, False, [-6, 5], [-7, 7], **R_); panto(p, 0, 4.25)
def trainC(p): p.at(rz=180, fn=lambda: trainA(p))
ROLL = {'truck': truck, 'tractor': tractor, 'trailer': trailer, 'tanker': tanker, 'curtain': curtain, 'firetruck': firetruck, 'mini': mini, 'bus': bus, 'busA': busA, 'busB': busB, 'trolley': trolley, 'trolB': trolB, 'oldtram': oldtram, 'tramA': tramA, 'tramB': tramB, 'tramC': tramC, 'trainA': trainA, 'trainB': trainB, 'trainC': trainC}
