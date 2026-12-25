"""People: 22 dressed bodies, 12 faces and 16 hairdos and hats that go together, on one skeleton. Rest pose: arms 35 degrees away from the body.
  humans.py show <piece…>   renders pieces;   humans.py make <piece…>   writes them to cache;   humans.py pack   joins everything for the game."""
import json, os, sys, math, time
import numpy as np
from flesh import *

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.environ.get('HUMANS', '/tmp/humans')
SK, HA, OWN, BO, AC, TO = 1, 2, 0, 3, 4, 5     # whose colour
SN, CS = math.sin(math.radians(35)), math.cos(math.radians(35))


class Sex:
    def __init__(s, f=0., fat=0., age=0.):
        m = lambda a, b: a + (b - a) * f
        s.kid = False; s.f, s.fat, s.age = f, fat, age; s.sh, s.cw, s.cd = m(.184, .156), m(.146, .124), m(.100, .088); s.ww, s.wd = m(.136, .096) + fat * .040, m(.090, .076) + fat * .05; s.hw, s.hd = m(.131, .144) + fat * .02, m(.100, .102) + fat * .012; s.neck = m(.056, .045); s.arm = m(1., .82) + fat * .06; s.leg = m(1., .98) + fat * .05
        s.S = np.array((s.sh, .010, 1.432)); s.E = s.S + np.array((SN, 0, -CS)) * .285; s.W = s.E + np.array((SN * .92, -.10, -CS)) / np.linalg.norm((SN * .92, -.10, -CS)) * .250; s.d = (s.W - s.E) / .25
M, W = Sex(), Sex(1.)


# ---- skin
def torso(Q, s):
    d = smin(ell(Q, (0, .006, 1.320), (s.cw, s.cd, .170)), ell(Q, (0, -.004 - s.fat * .035, 1.125), (s.ww, s.wd, .155)), .07); d = smin(d, ell(Q, (0, .012, .965), (s.hw, s.hd, .125)), .07)
    d = smin(d, cone(Q, (.03, .016, 1.452), s.S, .064, .052 * (s.arm * .5 + .5)), .055); d = smin(d, cone(Q, (0, .026, 1.530), (.120, .020, 1.458), .034, .030), .05); d = smin(d, ell(Q, (.072, .050 - .005 * s.f, .930), (.076, .062 - .004 * s.f, .092)), .06)
    if s.kid: return d
    if s.f < .5: d = smin(d, ell(Q, (.066, -.050, 1.352), (.086, .036, .066)), .06)
    else: d = smin(d, ell(Q, (.058, -.050, 1.290), (.058, .043, .064)), .055); d = smin(d, ell(Q, (0, -.052, 1.300), (.050, .030, .055)), .04)
    return d
def arm(Q, s, o=0.):
    a = s.arm; S, E, Wr = s.S, s.E, s.W; d = smin(cone(Q, S, E, .047 * a + o, .037 * a + o), ell(Q, S + (E - S) * .06 + (-.002, 0, .002), np.array((.052, .054, .060)) * a + o), .035); d = smin(d, cone(Q, S + (E - S) * .40 + (0, -.012, 0), S + (E - S) * .72 + (0, -.010, 0), .039 * a + o, .035 * a + o), .03)
    return smin(d, smin(cone(Q, E, Wr, .036 * a + o, .0245 * a + o), cone(Q, E + (Wr - E) * .14, E + (Wr - E) * .42, .039 * a + o, .033 * a + o), .03), .025)
def hand(Q, s):
    k = .90 + .10 * (1 - s.f); W0, d = s.W, s.d; y = np.array((0, 1., 0)) - d * d[1]; y /= np.linalg.norm(y); n = np.cross(d, y); at = lambda l, w, t=0: W0 + d * l * k + y * w * k + n * t * k     # n points away from the body
    B = np.stack([y, n, d], 1).astype(F); q = (Q - V(*at(.052, 0))) @ B; q = np.abs(q) - V(.036, .0085, .040) * k + .010; r = np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - .013 * k; r = smin(r, cone(Q, at(-.01, 0), at(.03, .002), .0235 * s.arm + .001, .024 * k), .025)
    for w, l, c in ((-.0285, .072, .010), (-.0095, .081, .014), (.0095, .076, .018), (.0275, .060, .022)): r = smin(r, np.minimum(cone(Q, at(.088, w, .001), at(.088 + l * .52, w * 1.03, -.006 - c * .3), .0092 * k, .0084 * k), cone(Q, at(.088 + l * .52, w * 1.03, -.006 - c * .3), at(.088 + l * .96, w * 1.0, -.013 - c * .9), .0084 * k, .0066 * k)), .006)
    return smin(r, np.minimum(cone(Q, at(.020, -.026, -.004), at(.052, -.050, -.012), .0135 * k, .0112 * k), cone(Q, at(.052, -.050, -.012), at(.084, -.056, -.017), .0108 * k, .0076 * k)), .012)
HP, KN, AN = (.090, .008, .915), (.096, -.006, .500), (.100, .022, .085)
def leg(Q, s):
    k = s.leg; d = smin(cone(Q, HP, KN, .083 * k, .054 * k), ell(Q, (.094, -.022, .72), (.064 * k, .062 * k, .17)), .04); d = smin(d, cone(Q, KN, AN, .050 * k, .034 * k), .03); return smin(d, ell(Q, (.100, .034, .365), (.047 * k, .050 * k, .115)), .035)
def neck(Q, s): d = cone(Q, (0, .020, 1.44), (0, .010, 1.60), s.neck * 1.04, s.neck * .98); return smin(d, cone(Q, (.046, .030, 1.590), (.012, -.030, 1.470), .010, .009), .02)
def skin(s, feet=False, legs=True, sleeve=0., below=9.):
    def f(P):
        Q = flip(P); a = arm(Q, s)
        if sleeve: a = a + .010 * step(.98, .80, along(Q, s.E, s.W) + 1 - (sleeve - 1))
        d = smin(torso(Q, s) + .004, a, .035); d = smin(d, hand(Q, s), .010); d = smin(d, smax(leg(Q, s) + (0 if legs else .018), P[:, 2] - below, .02), .035); d = smin(d, neck(Q, s), .03); return smin(d, foot(Q, .0), .02) if feet else d
    return f
def foot(Q, o=0.): d = smin(ell(Q, (.100, .050, .045), (.033 + o, .042 + o, .044 + o)), ell(Q, (.106, -.100, .026), (.046 + o, .082 + o, .025 + o)), .05); d = smin(d, cone(Q, (.100, .020, .085), (.104, -.050, .045), .034 + o, .026 + o), .04); return smax(d, -Q[:, 2], .006)
def flesh_paint(P, N):
    n = noise(P * 38); c = np.full((len(P), 3), .5, F) * (1 + .05 * (n[:, None] - .5) + .03 * (noise(P * 160)[:, None] - .5)); kn = np.exp(-((P[:, 2] - .50) / .04) ** 2) * (np.abs(P[:, 0]) < .2) + np.exp(-(np.linalg.norm(P - V(0, 0, 0), axis=1) * 0 + 9)); c *= 1 + kn[:, None] * V(.03, -.05, -.06); return c


# ---- cloth
def along(P, a, b): a, b = V(*a), V(*b); d = b - a; return (P - a) @ d / (d @ d)
def folds(P, amp, f=(9, 9, 26), warp=.35, seed=0.):
    """Creases that run across the third axis; amp may be an array."""
    q = P * V(*f) + seed; w = noise(P * 7 + seed) * warp * 6; q = q + w[:, None]; return amp * (ridge(q) * .75 + ridge(q * 2.1 + 5) * .25 - .30)
def trousers(s, wide=0., top=1.0, end=.055, w1=.055, taper=0., crease=0., cloth=1.):
    def f(P):
        Q = flip(P); k = s.leg; z = P[:, 2]; o = .009 + wide; d = smin(ell(Q, (0, .012, .965), (s.hw + .010, s.hd + .010, .135)), ell(Q, (.072, .050, .930), (.080, .068, .098)), .06); L = smin(cone(Q, HP, KN, .090 * k + wide * .6, .066 * k + o * .5), cone(Q, KN, AN, .066 * k + o * .5, w1 + wide), .02); L = smin(smin(L, ell(Q, (.094, -.020, .72), (.070 * k + wide, .068 * k + wide, .17)), .04), ell(Q, (.100, .032, .365), (.056 * k + wide * .7, .058 * k + wide * .7, .13)), .04); d = smin(d, L, .045); d = smin(d, ell(Q, (0, -.004 - s.fat * .035, 1.08), (s.ww + .012, s.wd + .012, .13)), .06)
        kn = np.exp(-((z - .49) / .085) ** 2); an = np.exp(-((z - .13) / .075) ** 2); cr = np.exp(-((z - .86) / .06) ** 2) * (P[:, 1] < .03); d = d - cloth * (folds(P, .006 * kn + .0085 * an + .0045 * cr + .0012, (10, 10, 34)) + folds(P + 3, .0018, (26, 26, 5)))
        if crease: d = d - crease * .004 * np.exp(-((Q[:, 0] - .096) / .006) ** 2) * (P[:, 1] < 0) * step(.95, .8, z)
        d = smax(d, .006 - np.abs(P[:, 0]) - np.maximum(0, z - .765) * .6, .008)      # daylight between the legs
        return smax(smax(d, z - top, .006), end - z, .008)
    return f
def tube_top(s, o=.010, hem=.93, sleeve=1.0, sw=.0, neckr=.074, drape=1., loose=0., vneck=0., open=0., on=None):
    """Shirts, jumpers and jackets: the trunk with sleeves. sleeve: how far down the arm (1 = elbow, 1.94 = wrist)."""
    S, E, Wr = s.S, s.E, s.W
    def f(P):
        Q = flip(P); z = P[:, 2]; d = torso(Q, s) - o; d = smin(d, ell(Q, (0, .004, 1.06), (s.hw - .008 + o * .6 + loose, s.hd - .002 + o * .6 + loose, .20)), .05); lo = np.exp(-((z - hem - .03) / .07) ** 2)
        a = arm(Q, s, o + .003 + sw * .4); t = along(P * V(1, 1, 1) if False else Q, S, E); u = along(Q, E, Wr); d2 = smin(a, cone(Q, S, E, .050 * s.arm + o + sw, .043 * s.arm + o + sw), .02)
        if sleeve > 1: d2 = smin(d2, cone(Q, E, Wr, .046 * s.arm + o + sw, .033 * s.arm + o + sw), .02); d2 = smax(d2, (u - (sleeve - 1)) * .25, .006)
        else: d2 = smax(d2, (t - sleeve) * .285, .005)
        q = Q - V(*S); dirn = V(SN, 0, -CS); T = np.stack([q @ V(CS, 0, SN), q[:, 1], q @ dirn], 1); el = np.exp(-((T[:, 2] - .285) / .075) ** 2) * (Q[:, 0] > .24) + .8 * np.exp(-((T[:, 2] - .50) / .05) ** 2) * (Q[:, 0] > .24) + .35 * (Q[:, 0] > .2); d2 = d2 - drape * folds(T, .0062 * el * (sleeve > 1) + .003, (11, 11, 34), seed=2.)
        pit = np.exp(-(((Q[:, 0] - s.sh * .82) / .07) ** 2 + ((z - 1.33) / .10) ** 2)); wa = np.exp(-((z - 1.08) / .09) ** 2); dg = np.stack([Q[:, 0] * .7 + z * .7, P[:, 1], z * .7 - Q[:, 0] * .7], 1); d = d - drape * (folds(dg, .0060 * pit + .0012, (9, 9, 30)) + folds(P, .0050 * wa + .0035 * lo, (8, 8, 27), seed=4.) + folds(P + 1, .0014 + .003 * lo, (24, 24, 4)))
        d = smin(d, d2, .030)
        if on: d = smin(d, on(P) - .0065 - drape * folds(P, .002, (18, 18, 6)), .012)
        d = smax(d, hem - z, .004); hole = cone(P, (0, .020, 1.36), (0, -.004, 1.62), neckr * .9, neckr * 1.25); hole = smax(hole, 1.470 - .10 * (P[:, 1] + .03) - vneck * step(-.02, -.09, P[:, 1]) - z, .012)
        if vneck: hole = np.minimum(hole, smax(np.abs(P[:, 0]) * .93 - np.maximum(0, (z - 1.470 + vneck)) * .40, (P[:, 1] + .02), .004))
        d = smax(d, -hole, .006)
        if open: d = smax(d, -smax(np.abs(P[:, 0]) - .012 - open * step(1.0, 1.45, z), P[:, 1] + .02, .004), .006)
        return d
    return f
def band(f, c, w, h=.003):
    """A raised strip where the field c crosses zero: hems, cuffs, collars, belts."""
    return lambda P: smax(f(P) - h, np.abs(c(P)) - w, .003)
def over(f, region, h): return lambda P: smax(f(P) - h, region(P), .002)
def knit(P, N, base=.5, f=520., amp=.05, tone=(1, 1, 1)):
    w = np.sin(P[:, 0] * f + np.sin(P[:, 2] * f * .5) * .6) * np.sin(P[:, 2] * f); n = noise(P * 9) - .5; return base * (1 + amp * w[:, None] + .07 * n[:, None]) * V(*tone)
def weave(P, N, base=.5, var=.09, tone=(1, 1, 1)): return base * (1 + var * (noise(P * 14) - .5)[:, None] + .05 * (noise(P * 210) - .5)[:, None]) * V(*tone)
def around(P, s, legs, n, nl, na):
    """Which stripe a point of the cloth lies in: stripes run down the trunk (n of them), down each leg (nl) or along each sleeve (na), like the thread of the cloth does."""
    Q = flip(P); a = np.arctan2(P[:, 0], .010 - P[:, 1]) / (2 * np.pi) * n
    if legs: b = np.arctan2(Q[:, 0] - .096, .008 - Q[:, 1]) / (2 * np.pi) * nl; return np.where(P[:, 2] < .86, b, a)
    e = np.where((along(Q, s.S, s.E) < 1)[:, None], np.asarray(s.S), np.asarray(s.E)); d = np.asarray(s.E) - np.asarray(s.S); d = d / np.linalg.norm(d); q = Q - e; u = np.cross(d, (0, 1., 0)); u /= np.linalg.norm(u); v = np.cross(u, d); b = np.arctan2(q @ u, -(q @ v)) / (2 * np.pi) * na; return np.where((arm(Q, s) < torso(Q, s)) & (along(Q, s.S, s.E) > .12), b, a)
def line(c, d, w=.0016, k=.75): return c * (1 - (1 - k) * np.exp(-(d / w) ** 2))[:, None]
def boxline(a, b, x0, x1, y0, y1): q = np.maximum(np.abs(a - (x0 + x1) / 2) - (x1 - x0) / 2, np.abs(b - (y0 + y1) / 2) - (y1 - y0) / 2); return q
def denim(P, N):
    q = np.abs(P[:, 0]); z = P[:, 2]; c = weave(P, N, .5, .10); tw = np.sin((P[:, 0] + P[:, 1] + z) * 1500); c = c * (1 + .035 * tw)[:, None]; fade = np.exp(-((q - .096) / .035) ** 2) * (P[:, 1] < -.02) * (np.exp(-((z - .70) / .12) ** 2) * .9 + np.exp(-((z - .47) / .06) ** 2) * .8) + .5 * np.exp(-((q - .08) / .04) ** 2) * (P[:, 1] > .08) * np.exp(-((z - .90) / .06) ** 2); c = c * (1 + .30 * fade * (.6 + .8 * noise(P * 30)))[:, None]
    side = np.abs(N[:, 0]) > .85; c = line(c, np.where(side & (q > .1), P[:, 1] - .012, 1), .0022, .62); c = line(c, np.where(side & (q < .09), P[:, 1] - .012, 1), .002, .62); bk = P[:, 1] > .06; pk = np.abs(boxline(q, z, .036, .112, .862, .952)); c = np.where((bk & (pk < .0022))[:, None], V(.62, .47, .28), c); c = line(c, np.where(bk, pk - .0045, 1), .002, .8); fr = P[:, 1] < -.03; arc = np.hypot(q - .150, z - 1.0) - .075; c = np.where((fr & (np.abs(arc) < .0016) & (z < .985))[:, None], V(.62, .47, .28), c); fly = np.abs(np.where(P[:, 0] > 0, P[:, 0] - .020, 1)); c = np.where((fr & (fly < .0013) & (z > .885))[:, None], V(.62, .47, .28), c); c = line(c, np.where(fr & (z > .84), P[:, 0], 1), .0016, .55); hem = np.abs(z - .074); return np.where((hem < .0014)[:, None], V(.62, .47, .28), c)
def cloth_seams(col=(0, 0, 0), buttons=None, placket=0., pocket=None, back=None, rgb=None, tone=.5, var=.09, stripes=None, check=None):
    def f(P, N):
        c = weave(P, N, tone, var); q = np.abs(P[:, 0]); z = P[:, 2]; fr = P[:, 1] < -.01
        if stripes: a, w, k = stripes; c = c * np.where(np.abs((z + 1e-3) % a - a / 2) < w, k, 1.)[:, None]
        if check: a, w, k = check; c = c * np.where(np.abs(P[:, 0] % a - a / 2) < w, k, 1.)[:, None] * np.where(np.abs(z % a - a / 2) < w, k, 1.)[:, None]
        if placket: c = line(c, np.where(fr, P[:, 0] - placket, 1), .0014, .66); c = line(c, np.where(fr, P[:, 0] + placket * .9, 1), .0012, .84)
        if buttons:
            n, a, b, r, bc = buttons
            for i in range(n): d = np.hypot(P[:, 0], z - (a + (b - a) * i / max(1, n - 1))); c = np.where((fr & (d < r))[:, None], V(*bc) * (1 - .45 * (np.abs(d - r * .82) < r * .10) - .5 * (d < r * .22))[:, None], c); c = line(c, np.where(fr, d - r * 1.15, 1), .0012, .7)
        if pocket: x0, x1, y0, y1 = pocket; d = np.abs(boxline(P[:, 0], z, x0, x1, y0, y1)); c = line(c, np.where(fr, d, 1), .0013, .66)
        return c
    return f


# ---- shoes
def plan(Q, o=0.):
    """Outline of a shoe from above."""
    a = np.hypot(Q[:, 0] - .100, Q[:, 1] - .052) - .034; b = np.hypot((Q[:, 0] - .106) * 1., (Q[:, 1] + .098) * .72) - .0465; m = cone(np.stack([Q[:, 0], Q[:, 1], Q[:, 1] * 0], 1), (.100, .05, 0), (.106, -.10, 0), .034, .040); return smin(np.minimum(a, m), b, .03) - o
def shoes(kind='tenisz'):
    h = {'tenisz': .026, 'bakancs': .030, 'felcipo': .016, 'magas': .012, 'csizma': .018}[kind]
    def sole(P):
        Q = flip(P); z = P[:, 2]; hh = h + .010 * step(-.10, -.17, P[:, 1]) * (kind != 'magas') ; d = smax(plan(Q, .004), np.maximum(z - hh, .001 - z), .005)
        if kind in ('felcipo', 'magas', 'csizma'): d = smax(d, -box(Q, (.104, -.005, .0), (.08, .042, .0115), .004), .004)
        return d
    def upper(P):
        Q = flip(P); d = smin(ell(Q, (.100, .046, .050), (.037, .042, .056)), ell(Q, (.106, -.098, .034), (.045, .078, .034 if kind != 'magas' else .026)), .045); d = smin(d, cone(Q, (.100, .028, .085), (.105, -.060, .052), .036, .027), .035); d = smax(d, h * .6 - P[:, 2], .003); d = smax(d, plan(Q, .0015), .006); top = {'tenisz': .092, 'bakancs': .15, 'felcipo': .078, 'magas': .062, 'csizma': .33}[kind]
        if kind in ('bakancs', 'csizma'): sh = smin(cone(Q, (.100, .026, .06), (.099, .012, .36), .047, .064), ell(Q, (.100, .032, .33), (.062, .064, .12)), .03); d = smin(d, sh - folds(P, .004 * np.exp(-((P[:, 2] - .11) / .05) ** 2), (12, 12, 60)), .02)
        if kind == 'magas': d = smax(d, -ell(Q, (.104, -.020, .080), (.030, .062, .030)), .004)
        return smax(d, P[:, 2] - top - .10 * (P[:, 1] - .02) * (kind != 'csizma'), .005)
    def pu(P, N):
        c = weave(P, N, .5, .06); q = np.abs(P[:, 0]); lace = np.zeros(len(P), bool)
        if kind in ('tenisz', 'bakancs', 'felcipo'):
            up = (N[:, 1] < .2) & (N[:, 2] > .25) & (P[:, 1] < .015) & (P[:, 1] > -.085) & (np.abs(q - .104) < .019); st = np.abs((P[:, 1] - P[:, 2]) * 62 % 1 - .5) < .20; lace = up & st; c = np.where((up & ~st)[:, None], c * .62, c); c = line(c, np.where(N[:, 2] > .1, np.abs(np.abs(q - .104) - .021) + np.maximum(0, P[:, 1] - .02) + np.maximum(0, -.09 - P[:, 1]), 1), .0016, .6)
        if kind == 'tenisz': tc = P[:, 1] + .118 + .25 * (q - .105) ** 2 / .04; c = line(c, tc, .0014, .62); sw = (np.abs(N[:, 0]) > .55) & (np.abs(P[:, 2] - .050 - (P[:, 1] + .02) * .25) < .0065) & (P[:, 1] > -.075) & (P[:, 1] < .035); c = np.where(sw[:, None], V(.93, .93, .93) * .8, c)
        c = np.where(lace[:, None], c * 1.35 if kind == 'tenisz' else c * .75, c); return c
    return sole, upper, pu
def shoe_layers(kind, col, sole=(.90, .89, .87), tint=OWN):
    a, b, p = shoes(kind); C = np.array(col); return [Layer('talp', a, OWN, lambda P, N: V(*sole) * (1 - .25 * (np.abs(P[:, 2] * 400 % 2 - 1) < .25) * (np.abs(N[:, 2]) < .5))[:, None] * (.92 + .16 * noise(P * 60))[:, None], .7), Layer('cipo', b, tint, lambda P, N: p(P, N) * 2 * C if tint == OWN else p(P, N), .5)]
def sock(P): Q = flip(P); return smax(cone(Q, AN, (.098, .010, .32), .039, .050) - folds(P, .001, (8, 8, 90)), P[:, 2] - .155, .004)
def belt_paint(P, N): b = (P[:, 1] < -.05) & (np.abs(P[:, 0]) < .020); r = b & ((np.abs(np.abs(P[:, 0]) - .017) < .0032) | (np.abs(np.abs(P[:, 2] - .985) - .012) < .0032)); return np.where(r[:, None], V(.74, .72, .66), np.where(b[:, None], V(.14, .10, .08), V(.20, .13, .09) * (1 + .2 * (noise(P * 80) - .5))[:, None]))
def belt(tr): return Layer('ov', band(tr, lambda P: P[:, 2] - .985, .014, .004), OWN, belt_paint, .45)
def collar(s, r=.064, h0=.040, z=1.480, spread=.034, t=.0058):
    """Folded shirt collar with points."""
    def f(P):
        q = P - V(0, .012, 0); a = np.arctan2(P[:, 0], -(P[:, 1] - .012)); rr = np.hypot(q[:, 0], q[:, 1] * .96); back = step(-.06, .06, P[:, 1]); base = z + .010 * back; h = h0 + .012 * back; up = P[:, 2] - base; R = r + .013 * (1 - np.clip(up / h, 0, 1)) + .004; pt = np.exp(-((np.abs(a) - .42) / .22) ** 2) * spread; d = np.abs(rr - R) - t; d = smax(d, up - h, .003); d = smax(d, -up - pt, .003); return smax(d, .10 - np.abs(a), .02) * .9
    return f


OUTFIT = {}
def outfit(name, sex, tris=6000): 
    def g(fn): OUTFIT[name] = (fn, sex, tris); return fn
    return g
def cut_skin(s, feet=False, legs=False, sleeve=0., below=9.):
    """Skin that shows: hands, forearms, neck, legs; the rest is under cloth and gets hidden by it."""
    return Layer('bor', skin(s, feet, legs, sleeve, below), SK, flesh_paint, .55)
E_ = lambda s: s.E


def hood_down(s, o=.0, r=.017, soft=.004):
    a = [(0, .088, 1.548), (.055, .076, 1.543), (.088, .036, 1.526), (.086, -.018, 1.494), (.058, -.066, 1.466), (.020, -.092 - o * .5, 1.436)]
    def f(P):
        Q = flip(P); pouch = smin(ell(Q, (0, .098 + o, 1.455), (.122, .040, .098)), ell(Q, (0, .106 + o, 1.415), (.085, .040, .070)), .04); pouch = smax(pouch, P[:, 2] - 1.545, .02); pouch = pouch - folds(P, soft, (13, 13, 22)) - .004 * np.exp(-(P[:, 0] / .004) ** 2) * -.6
        roll = path(Q, a, [r * 1.25, r * 1.25, r * 1.15, r, r * .85, r * .6]); d = smin(pouch, roll - folds(P, soft * .6, (30, 30, 30)), .026); d = smax(d, -ell(Q, (0, .046, 1.560), (.066, .036, .052)), .012); return smax(d, -cone(P, (0, .012, 1.40), (0, .0, 1.64), s.neck + .004, s.neck + .010), .006)
    return f
RIM = lambda P: cone(P, (0, .020, 1.36), (0, -.004, 1.62), .0612, .085) - .006
def wrist(s, at, w=.022): return lambda P: np.maximum(np.abs(along(flip(P), s.E, s.W) - at) * .25 - w, .3 - np.abs(P[:, 0]))
def scarf(s, tail=None):
    def f(P):
        a = np.arctan2(P[:, 0], -(P[:, 1] - .012)); r = np.hypot(P[:, 0], (P[:, 1] - .012) * .95); z = P[:, 2] - 1.488 - .020 * step(-.08, .08, P[:, 1]) - .008 * np.sin(a * 2 + 1); d = np.hypot((r - s.neck - .030) * 1.0, np.maximum(0, np.abs(z) - .017)) - .025; d = d - folds(np.stack([a * .05, r, z + a * .010], 1), .005, (10, 20, 60))
        if tail: d = smin(d, over(tail, lambda P: np.maximum(np.maximum(np.abs(P[:, 0] - .034) - .031, np.abs(P[:, 2] - 1.385) - .115), P[:, 1] + .02), .015)(P) - folds(P, .002, (50, 10, 8)), .02)
        return d
    return f
def fringe_paint(P, N): c = weave(P, N, .5, .14); b = (np.abs(P[:, 2] * 1000 % 60 - 30) < 5) | (np.abs(P[:, 0] * 1000 % 34 - 17) < 2.5); return c * np.where(b, 1.28, 1)[:, None] * np.where(P[:, 2] < 1.295, .8 + .4 * (np.sin(P[:, 0] * 1400) > 0), 1)[:, None]
def skirt(s, hem, w, top=1.01, pleat=0., n=9, o=.012, on=None):
    """w: half width at the hem."""
    def f(P):
        z = P[:, 2]; t = np.clip((.93 - z) / (.93 - hem), 0, 1); a = np.arctan2(P[:, 0], P[:, 1] - .01); rx = s.hw + o + (w - s.hw - o) * t; ry = s.hd + o + (w * .80 - s.hd - o) * t; k = 1 + pleat * t * np.cos(a * n + 1.5 * noise(P * V(4, 4, 2)) * 3); r = np.hypot(P[:, 0] / rx, (P[:, 1] - .010) / ry) / k; d = (r - 1) * np.minimum(rx, ry) * .8
        d = np.where(z > .93, 1, d) if False else d; d = smin(smax(d, z - .93, .02), smin(ell(P, (0, .012, .965), (s.hw + o, s.hd + o, .135)), ell(P, (0, -.002, 1.07), (s.ww + o, s.wd + o, .14)), .05), .05); d = smin(d, ell(flip(P), (.070, .046, .930), (.078 + o * .3, .062 + o * .3, .095)), .06)
        d = smin(d, smax(leg(flip(P), s) - o * .8, z - .95, .02), .06); d = d - folds(P, .0016, (22, 22, 4)); d = smax(d, z - top, .005); return smax(d, hem - z, .004)
    return f
def coat(s, hem, w, o=.026, sleeve=1.93, sw=.012, vneck=.24, drape=.9, neckr=.078, vent=True, on=None):
    t = tube_top(s, o, .90, sleeve, sw, neckr, drape=drape, loose=.0, vneck=vneck); k0 = skirt(s, hem, w, 1.10, .05, 7, o + .004); k = lambda P: smin(k0(P), smax(on(P) - .010, hem - P[:, 2], .004), .03) if on else k0(P)
    def f(P): d = smin(t(P), k(P), .05); return smax(d, -np.maximum(np.abs(P[:, 0]) - .004 - .02 * np.clip((.8 - P[:, 2]) / .3, 0, 1), np.maximum(P[:, 1] + .02, P[:, 2] - .84)), .004) if vent else d
    return f
def tie_field(inn): return lambda P: smax(inn(P) - .010, np.maximum(np.abs(P[:, 0]) - (.010 + .016 * step(1.40, 1.16, P[:, 2]) + .011 * np.exp(-((P[:, 2] - 1.452) / .012) ** 2)), np.maximum(P[:, 1] + .03, P[:, 2] - 1.468)), .004)
def lapels(s, t, z0=1.12, w=.050, h=.006):
    def reg(P): q = np.abs(P[:, 0]); z = P[:, 2]; k = np.clip((z - z0) / (1.46 - z0), 0, 1); inn = .008 + .044 * k; out = inn + w * np.sin(np.clip(k * 1.12, 0, 1) * math.pi * .62) ** .8 - .016 * np.exp(-((z - 1.385) / .008) ** 2); return np.maximum(np.maximum(inn - q, q - out), np.maximum(P[:, 1] + .015, z0 - z))
    return over(t, reg, h)
def back_collar(s, t, h=.045, r=.074): return lambda P: smax(np.abs(np.hypot(P[:, 0], (P[:, 1] - .016)) - r - .012 * np.clip((1.535 - P[:, 2]) / h, 0, 1)) - .0065, np.maximum(np.abs(P[:, 2] - 1.505) - h * .5, -P[:, 1] - .030 - (1.53 - P[:, 2]) * .6), .004)
def flaps(t, x=.108, z=.965, w=.062, hh=.022, h=.0032): return over(t, lambda P: np.maximum(np.maximum(np.abs(np.abs(P[:, 0]) - x) - w, np.abs(P[:, 2] - z) - hh), P[:, 1] + .01), h)
def ribbed(s, t, hem, at=.86, n=130): return Layer('bord', lambda P: smax(np.minimum(np.abs(P[:, 2] - hem - .018) - .020, wrist(s, at, .020)(P)), t(P) - .001, .004), TO, lambda P, N: weave(P, N, .46) * (1 + .12 * np.sin(np.arctan2(P[:, 0], P[:, 1]) * n))[:, None])
def solid(rgb, var=.08): return lambda P, N: weave(P, N, 1, var) * V(*rgb)
def cable(s):
    def f(P, N): t = around(P, s, False, 40, 18, 14) * 2 * np.pi; return weave(P, N, .5) * (1 + .13 * np.sin(t) * np.abs(np.sin(P[:, 2] * 260 + 3 * np.sin(t * .5))) - .06 * (np.abs(np.sin(t * .25)) < .15))[:, None]
    return f
def tweed(P, N): return weave(P, N, .5, .06) * (.90 + .22 * noise(P * 420) + .05 * np.sin((P[:, 0] + P[:, 2]) * 900))[:, None]
def quilt(P): return .008 * np.abs(np.sin((P[:, 2] + .012 * np.abs(P[:, 0])) * math.pi / .062)) ** .55

@outfit('m_tee', M)
def _(s): tr = trousers(s); t = tube_top(s, .011, .90, .62, .006, .068, on=tr); return [cut_skin(s), Layer('nad', tr, BO, denim), Layer('polo', t, TO, lambda P, N: line(knit(P, N, amp=.03), np.where(np.abs(P[:, 0]) < .25, P[:, 2] - .918, 1), .002, .7)), Layer('nyak', band(t, RIM, .007, .0025), TO, lambda P, N: knit(P, N, .47, 900, .10)), *shoe_layers('tenisz', (.80, .80, .81))]
@outfit('m_shirt', M)
def _(s): t = tube_top(s, .012, .955, 1.92, .006, .060, loose=.006, drape=1.2); tr = trousers(s, .004, crease=.6, w1=.064); return [cut_skin(s, sleeve=1.92), Layer('nad', tr, BO, cloth_seams()), Layer('ing', t, TO, cloth_seams(buttons=(7, .985, 1.44, .0056, (.93, .92, .88)), placket=.016, pocket=(-.118, -.040, 1.285, 1.375))), Layer('gall', collar(s), TO, cloth_seams(tone=.52)), Layer('mandzs', lambda P: smax(t(P) - .0025, wrist(s, .885)(P), .003), TO, cloth_seams(tone=.52)), *shoe_layers('felcipo', (.24, .15, .10), (.10, .07, .06))]
@outfit('m_suit', M)
def _(s):
    inn = tube_top(s, .008, 1.0, 1.96, .0, .060, drape=.4); tr = trousers(s, .006, crease=1., w1=.066); t = tube_top(s, .019, .835, 1.88, .005, .070, loose=.010, drape=.7, vneck=.34, on=tr)
    return [cut_skin(s, sleeve=1.92), Layer('nad', tr, BO, cloth_seams()), Layer('ing', inn, TO, cloth_seams(placket=.014, var=.05)), Layer('gall', collar(s, .060, .038), TO, cloth_seams(tone=.53)), Layer('nyakk', tie_field(inn), AC, lambda P, N: weave(P, N, .5) * (1 + .25 * (np.sin((P[:, 0] + P[:, 2]) * 420) > .75))[:, None], .5), Layer('zako', t, BO, cloth_seams(buttons=(2, .985, 1.09, .0085, (.12, .11, .11)), placket=.004)), Layer('hajt', lapels(s, t), BO, cloth_seams(tone=.53)), Layer('hatgall', back_collar(s, t, .038, .070), BO, cloth_seams(tone=.52)), Layer('zseb', flaps(t), BO, cloth_seams(tone=.52)), *shoe_layers('felcipo', (.13, .10, .09), (.07, .06, .06))]
@outfit('m_hood', M)
def _(s):
    tr = trousers(s, .002); t = tube_top(s, .020, .90, 1.93, .012, .074, loose=.008, drape=1.3, on=tr); hood = hood_down(s)
    kp = lambda P: np.maximum(boxline(np.abs(P[:, 0]) + (P[:, 2] - .96) * .32 * (P[:, 2] > .99), P[:, 2], -.13, .122, .955, 1.085), P[:, 1] + .02); cord = lambda P: np.minimum(*[path(P, [(x * .030, -.100, 1.462), (x * .036, -.128, 1.40), (x * .035, -.134, 1.325 + .012 * x)], [.0038, .0038, .0042]) for x in (-1, 1)])
    return [cut_skin(s, sleeve=1.92), Layer('nad', tr, BO, denim), Layer('pul', t, TO, lambda P, N: knit(P, N, amp=.03)), Layer('zseb', over(t, kp, .005), TO, lambda P, N: line(knit(P, N, .5, amp=.03), kp(P) + .007, .0018, .7)), ribbed(s, t, .90), Layer('kapucni', hood, TO, lambda P, N: knit(P, N, .49, amp=.03)), Layer('zsin', cord, OWN, solid((.86, .85, .82))), *shoe_layers('tenisz', (.22, .23, .26))]
@outfit('m_coat', M)
def _(s):
    tr = trousers(s, .006, crease=.8, w1=.066); inn = tube_top(s, .012, 1.0, 1.0, .0, .062); t = coat(s, .52, .215, on=tr); bt = lambda P, N: cloth_seams(buttons=(3, .98, 1.18, .011, (.10, .08, .07)), placket=.032)(P, N) * tweed(P, N) * 2
    return [cut_skin(s, sleeve=1.92), Layer('nad', tr, BO, cloth_seams()), Layer('pul', inn, OWN, solid((.30, .31, .34))), Layer('kabat', t, TO, bt), Layer('hajt', lapels(s, t, 1.20, .062, .008), TO, tweed), Layer('zseb', flaps(t, .125, .93, .012, .075), TO, tweed), Layer('sal', scarf(s, lambda P: np.minimum(t(P), lapels(s, t, 1.20, .062, .008)(P))), AC, fringe_paint), *shoe_layers('bakancs', (.17, .11, .08), (.08, .06, .05))]
@outfit('m_old', Sex(0, .75, 1.))
def _(s):
    tr = trousers(s, .012, crease=.8, w1=.070); inn = tube_top(s, .010, 1.0, 1.96, .0, .060, drape=.7); t = tube_top(s, .022, .88, 1.88, .010, .076, loose=.012, drape=1.2, vneck=.24, on=tr)
    return [cut_skin(s, sleeve=1.92), Layer('nad', tr, BO, tweed), Layer('ing', inn, OWN, lambda P, N: cloth_seams(check=(.026, .0022, .72), rgb=1)(P, N) * V(1.62, 1.66, 1.74)), Layer('gall', collar(s, .060, .038), OWN, solid((.82, .84, .88))), Layer('kardi', t, TO, lambda P, N: cloth_seams(buttons=(4, .94, 1.16, .0085, (.30, .20, .12)), placket=.018)(P, N) * cable(s)(P, N) * 2), ribbed(s, t, .88), *shoe_layers('felcipo', (.30, .20, .13), (.12, .08, .06))]
def vest(P, N): z = P[:, 2]; q = np.abs(P[:, 0]); r = (np.abs(z - 1.02) < .024) | (np.abs(z - 1.16) < .024) | ((np.abs(q - .088) < .022) & (z > 1.16)); c = weave(P, N, .5, .07); c = np.where(r[:, None], V(.86, .88, .90) * (.93 + .12 * ((P[:, 0] + z) * 260 % 1 > .5))[:, None], c); return line(c, np.where(P[:, 1] < 0, P[:, 0], 1), .003, .4)
@outfit('m_work', M)
def _(s):
    tr = trousers(s, .010, w1=.070, cloth=1.3); t = tube_top(s, .011, .93, 1.92, .008, .066, on=tr); v = tube_top(s, .024, .90, .015, .0, .086, loose=.012, drape=.6, vneck=.10, on=lambda P: smax(t(P) - .003, np.abs(P[:, 0]) - .205, .01)); cg = lambda P: np.maximum(np.abs(np.abs(P[:, 0]) - .165) - .03, np.maximum(np.abs(P[:, 2] - .66) - .075, np.abs(P[:, 1]) - .055))
    return [cut_skin(s, sleeve=1.92), Layer('nad', tr, BO, denim), Layer('comb', over(tr, cg, .008), BO, lambda P, N: line(weave(P, N, .47), np.abs(cg(P) + .006), .0016, .7)), Layer('ing', t, TO, lambda P, N: knit(P, N)), Layer('melleny', v, AC, vest), *shoe_layers('bakancs', (.42, .27, .13), (.16, .13, .11))]
def shorts_paint(P, N): c = weave(P, N, .5); st = (np.abs(np.abs(P[:, 1] - .012) - .008) < .003) & (np.abs(P[:, 0]) > .12); return np.where(st[:, None], V(.88, .88, .88), line(c, P[:, 2] - .575, .0018, .7))
@outfit('m_shorts', M)
def _(s): tr = trousers(s, .016, end=.555, w1=.075); t = tube_top(s, .010, .92, .58, .006, .066, on=tr); return [cut_skin(s, legs=True), Layer('nad', tr, BO, shorts_paint), Layer('polo', t, TO, lambda P, N: knit(P, N)), Layer('nyak', band(t, RIM, .006, .0025), TO, lambda P, N: knit(P, N, .44)), Layer('zokni', sock, OWN, solid((.86, .86, .86))), *shoe_layers('tenisz', (.75, .28, .16))]
@outfit('m_puffer', M)
def _(s):
    tr = trousers(s, .002); t0 = tube_top(s, .034, .90, 1.93, .020, .076, loose=.010, drape=.3, on=tr); t = lambda P: t0(P) - np.where(np.abs(P[:, 0]) < .24, quilt(P), .008 * np.abs(np.sin(along(flip(P), s.S, s.E) * .285 * math.pi / .058)) ** .55); neck_ = lambda P: smax(np.abs(np.hypot(P[:, 0], (P[:, 1] - .014) * .97) - s.neck - .027 - .012 * np.clip((1.52 - P[:, 2]) / .05, 0, 1)) - .012 + .004 * np.abs(np.sin((P[:, 2] - 1.478) * math.pi / .034)) - .004, np.maximum(1.455 - P[:, 2], P[:, 2] - 1.545 - .10 * P[:, 1]), .008)
    return [cut_skin(s, sleeve=1.92), Layer('nad', tr, BO, denim), Layer('pulcsi', lambda P: cone(P, (0, .018, 1.42), (0, .010, 1.545), s.neck + .014, s.neck + .010), OWN, solid((.24, .25, .28))), Layer('dzseki', t, TO, lambda P, N: line(weave(P, N, .5, .05), np.where(P[:, 1] < 0, P[:, 0], 1), .0035, .35), .42), Layer('gall', neck_, TO, lambda P, N: line(weave(P, N, .49, .05), np.where(P[:, 1] < 0, P[:, 0], 1), .0035, .35), .42), *shoe_layers('bakancs', (.20, .17, .15), (.09, .08, .08))]

# women
@outfit('w_jeans', W)
def _(s): tr = trousers(s, -.003, w1=.050, cloth=.7); t = tube_top(s, .008, .955, 1.45, .002, .080, drape=.8, on=tr); return [cut_skin(s, sleeve=1.40), Layer('nad', tr, BO, denim), Layer('felso', t, TO, lambda P, N: knit(P, N)), Layer('nyak', band(t, lambda P: cone(P, (0, .020, 1.36), (0, -.004, 1.62), .072, .100) - .006, .006, .002), TO, lambda P, N: knit(P, N, .47)), *shoe_layers('tenisz', (.84, .83, .81))]
def petals(P, N):
    q = np.stack([np.arctan2(P[:, 0], P[:, 1] - .01) * .16, P[:, 2]], 1) / .052; c = weave(P, N, .5, .07); i = np.floor(q); best = np.full(len(P), 9., F); hue = np.zeros(len(P), F)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1): g = i + (a, b); h = np.modf(np.sin(g @ np.array((12.99, 78.23))) * 43758.5)[0]; h2 = np.modf(h * 57.3)[0]; o = g + .5 + .36 * np.stack([h, h2], 1); v = q - o; an = np.arctan2(v[:, 0], v[:, 1]); r = np.hypot(v[:, 0], v[:, 1]) / (.20 * (1 + .34 * np.cos(5 * an + h * 6))); m = r < best; best = np.where(m, r, best); hue = np.where(m, h2, hue)
    return np.where((best < 1)[:, None], np.where((best < .30)[:, None], V(.62, .50, .20), np.where((hue > 0)[:, None], V(.92, .88, .84), V(.72, .56, .60)) * .9), c)
@outfit('w_dress', W)
def _(s):
    k = skirt(s, .50, .245, 1.09, .085, 8, .009); t0 = tube_top(s, .008, 1.02, .30, .006, .094, drape=.5, vneck=.045); t = lambda P: smin(t0(P), smax(k(P), P[:, 2] - 1.10, .01), .02); bl = band(t, lambda P: P[:, 2] - 1.085, .012, .003)
    return [cut_skin(s, legs=True, feet=True, below=.54), Layer('ruha', t, TO, petals), Layer('ov', bl, AC, weave), Layer('szandal', lambda P: smax(smax(foot(flip(P), .004), np.minimum(np.abs(flip(P)[:, 1] + .115 - .15 * np.abs(flip(P)[:, 0] - .105)) - .010, np.minimum(np.abs(P[:, 1] + .045) - .008, np.abs(P[:, 2] - .080 - .2 * P[:, 1]) - .006)), .002), .012 - P[:, 2], .002), OWN, solid((.42, .26, .16))), Layer('talp', lambda P: smax(plan(flip(P), .003), np.maximum(P[:, 2] - .016 - .02 * step(-.03, .06, P[:, 1]), .001 - P[:, 2]), .004), OWN, solid((.62, .47, .33)))]
@outfit('w_coat', W)
def _(s):
    tr = trousers(s, -.004, w1=.050, end=.30, cloth=.5); inn = tube_top(s, .010, 1.0, 1.0, .0, .062); t = coat(s, .55, .205, .020, 1.92, .010, .22, neckr=.076, on=tr); bl = lambda P: smax(t(P) - .006, np.abs(P[:, 2] - 1.075) - .019, .003); kn = lambda P: np.minimum(box(P, (.012, -.148, 1.075), (.022, .012, .024), .008), path(P, [(.02, -.150, 1.07), (.040, -.160, .98), (.046, -.165, .86)], [.012, .014, .015]))
    return [cut_skin(s, sleeve=1.90), Layer('nad', tr, BO, denim), Layer('pul', inn, OWN, solid((.80, .77, .72))), Layer('kabat', t, TO, lambda P, N: cloth_seams(placket=.034, var=.06)(P, N) * tweed(P, N) * 2), Layer('hajt', lapels(s, t, 1.19, .064, .008), TO, tweed), Layer('ov', bl, TO, lambda P, N: weave(P, N, .46)), Layer('csomo', kn, TO, lambda P, N: weave(P, N, .46)), Layer('sal', scarf(s), AC, fringe_paint), *shoe_layers('csizma', (.16, .11, .09), (.07, .06, .05))]
@outfit('w_office', W)
def _(s):
    k = skirt(s, .52, .150, 1.03, .0, 4, .008); inn = tube_top(s, .008, 1.0, 1.0, .0, .070, drape=.5, vneck=.05); t = tube_top(s, .015, .915, 1.86, .003, .070, loose=.002, drape=.6, vneck=.27, on=k)
    return [cut_skin(s, legs=True, feet=True, sleeve=1.88, below=.56), Layer('szoknya', k, BO, cloth_seams(var=.05)), Layer('bluz', inn, TO, weave), Layer('blezer', t, BO, cloth_seams(buttons=(1, 1.10, 1.10, .0085, (.70, .58, .34)), placket=.004)), Layer('hajt', lapels(s, t, 1.16, .042, .005), BO, cloth_seams(tone=.53)), Layer('hatgall', back_collar(s, t, .034, .072), BO, cloth_seams(tone=.52)), Layer('zseb', flaps(t, .092, 1.0, .046, .013), BO, cloth_seams(tone=.53)), *shoe_layers('magas', (.10, .08, .08), (.06, .05, .05))]
@outfit('w_old', Sex(1., .75, 1.))
def _(s):
    k = skirt(s, .36, .205, 1.0, .05, 9, .014); inn = tube_top(s, .010, 1.0, 1.96, .0, .062, drape=.7); t = tube_top(s, .020, .90, 1.86, .008, .074, loose=.006, drape=1.1, vneck=.18, on=k)
    return [cut_skin(s, legs=True, feet=True, sleeve=1.92, below=.40), Layer('szoknya', k, BO, lambda P, N: weave(P, N, .5) * np.where(np.abs((P[:, 2] * 1000) % 74 - 37) < 3, 1.25, 1)[:, None]), Layer('bluz', inn, OWN, solid((.86, .84, .80))), Layer('gall', collar(s, .054, .034, spread=.026), OWN, solid((.90, .88, .85))), Layer('kardi', t, TO, lambda P, N: cloth_seams(buttons=(5, .93, 1.22, .0075, (.86, .84, .78)), placket=.016)(P, N) * cable(s)(P, N) * 2), ribbed(s, t, .90), *shoe_layers('felcipo', (.28, .19, .15), (.12, .09, .07))]
@outfit('w_sport', W)
def _(s):
    lg = lambda P: smax(smax(smin(torso(flip(P), s), leg(flip(P), s), .035) - .0045 - folds(P, .0018 * np.exp(-((P[:, 2] - .47) / .10) ** 2) + .0006, (12, 12, 40)), P[:, 2] - 1.045, .004), .10 - P[:, 2], .004); t = tube_top(s, .006, 1.035, .05, .0, .092, drape=.35, on=None)
    return [cut_skin(s, legs=True), Layer('leggings', lg, BO, lambda P, N: line(weave(P, N, .5, .05) * np.where((np.abs(P[:, 1] - .015) < .016) & (np.abs(P[:, 0]) > .07) & (P[:, 2] < .9), 1.55, 1)[:, None], P[:, 2] - 1.0, .002, .7), .6), Layer('top', t, TO, lambda P, N: knit(P, N, amp=.02), .7), Layer('zokni', sock, OWN, solid((.88, .88, .88))), *shoe_layers('tenisz', (.80, .24, .34))]
@outfit('w_knit', W)
def _(s):
    tr = trousers(s, .012, w1=.074, taper=0); t = tube_top(s, .024, .92, 1.94, .020, .058, loose=.020, drape=1.5, on=tr); rn = lambda P: smax(smin(cone(P, (0, .012, 1.47), (0, .008, 1.553), s.neck + .017, s.neck + .014), cone(P, (0, .022, 1.425), (0, .014, 1.475), s.neck + .050, s.neck + .018), .02) - folds(P, .002, (10, 10, 50)), P[:, 2] - 1.553, .006)
    return [cut_skin(s, sleeve=1.92), Layer('nad', tr, BO, denim), Layer('pulover', t, TO, cable(s)), Layer('garbo', rn, TO, lambda P, N: weave(P, N, .47) * (1 + .12 * np.sin(np.arctan2(P[:, 0], P[:, 1]) * 80))[:, None]), ribbed(s, t, .92, .90, 90), *shoe_layers('bakancs', (.34, .21, .14), (.16, .11, .08))]
KB, KG = Sex(.55), Sex(.75); KB.sh = KG.sh = .158
for _k in (KB, KG): _k.__dict__.update(kid=True, cw=.126, cd=.094, ww=.112, wd=.088, hw=.124, hd=.094, neck=.044, arm=.80, leg=.88, S=np.array((.158, .010, 1.432))); _k.E = _k.S + np.array((SN, 0, -CS)) * .285; _k.W = _k.E + _k.d * .25
@outfit('k_boy', KB)
def _(s): tr = trousers(s, .008, w1=.066, cloth=1.4); t = tube_top(s, .013, .89, .70, .010, .062, on=tr); return [cut_skin(s), Layer('nad', tr, BO, denim), Layer('polo', t, TO, lambda P, N: cloth_seams(stripes=(.074, .015, 1.55))(P, N)), Layer('nyak', band(t, RIM, .007, .0025), TO, lambda P, N: knit(P, N, .44)), *shoe_layers('tenisz', (.24, .36, .60))]
def star(P, N):
    v = np.stack([P[:, 0], P[:, 2] - 1.24], 1); a = np.arctan2(v[:, 0], v[:, 1]); r = np.hypot(v[:, 0], v[:, 1]); m = (P[:, 1] < 0) & (r < .052 / (1 + .62 * np.abs(((a / (2 * math.pi) * 5 + .5) % 1) - .5) * 2)); return np.where(m[:, None], V(.93, .78, .34), knit(P, N))
@outfit('k_girl', KG)
def _(s):
    lg = lambda P: smax(smax(smin(torso(flip(P), s), leg(flip(P), s) + .012 * step(.60, .68, P[:, 2]), .035) - .005 - folds(P, .002 * np.exp(-((P[:, 2] - .47) / .10) ** 2) + .0008, (12, 12, 40)), P[:, 2] - 1.0, .004), .095 - P[:, 2], .004); k = skirt(s, .62, .215, 1.03, .09, 9, .012); t = tube_top(s, .009, .985, 1.90, .006, .064, drape=1., on=k)
    return [cut_skin(s, sleeve=1.92), Layer('harisnya', lg, OWN, lambda P, N: weave(P, N, 1, .06) * np.where((np.abs(P[:, 2] * 1000 % 60 - 30) < 11)[:, None], V(.70, .72, .78), V(.86, .87, .90))), Layer('szoknya', k, BO, cloth_seams()), Layer('felso', t, TO, star), Layer('nyak', band(t, RIM, .006, .002), TO, lambda P, N: knit(P, N, .45)), *shoe_layers('tenisz', (.86, .42, .52))]
def pyjama(s, legs=False):
    def f(P, N): t = around(P, s, legs, 36, 18, 14); return cloth_seams(buttons=None if legs else (5, .96, 1.40, .006, (.92, .92, .90)), placket=0 if legs else .016, pocket=None if legs else (-.115, -.040, 1.27, 1.36))(P, N) * np.where(np.abs(t % 1 - .5) < .085, 1.30, 1)[:, None]
    return f
def slippers(): return [Layer('talp', lambda P: smax(plan(flip(P), .003), np.maximum(P[:, 2] - .016, .001 - P[:, 2]), .004), OWN, solid((.35, .30, .28))), Layer('papucs', lambda P: smax(smax(smin(ell(flip(P), (.106, -.098, .034), (.047, .076, .040)), ell(flip(P), (.102, -.03, .045), (.042, .05, .040)), .03), .008 - P[:, 2], .003), P[:, 1] + .015, .006), AC, tweed)]
for _n, _s in (('m_pizsi', M), ('w_pizsi', W)):
    @outfit(_n, _s)
    def _(s): tr = trousers(s, .012, w1=.074, cloth=1.3); t = tube_top(s, .016, .89, 1.90, .012, .064, loose=.008, drape=1.3, on=tr); return [cut_skin(s, sleeve=1.92, feet=True), Layer('nad', tr, TO, pyjama(s, True)), Layer('felso', t, TO, pyjama(s)), Layer('gall', collar(s, s.neck + .010, .036, spread=.040), TO, weave), *slippers()]


# ---- making and looking
OKAY = {'gall', 'nyakk', 'csomo', 'zsin', 'zseb', 'hajt', 'hatgall', 'ov', 'comb', 'gumi', 'bojt', 'gomb', 'szemoldok', 'szem', 'szemuveg', 'talp', 'szandal'}      # small on purpose
from flesh_out import *
def key_detail(P): q = np.abs(P[:, 0]); return np.clip(.34 + .66 * ((q > .42) | (P[:, 2] < .11) | ((P[:, 2] > 1.42) & (q < .12))), 0, 1)
def make_body(n, h=.0045, size=512, ss=int(os.environ.get('SS', 1))): fn, s, tris = OUTFIT[n]; return build(n, fn(s), (-.62, -.24, -.005), (.62, .24, 1.56), h, tris, size, focus=key_detail, mids=(.23, .05))
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); cmd, names = sys.argv[1], sys.argv[2:]; reset()
    if cmd == 'body':
        for n in names: t = time.time(); r = make_body(n, float(os.environ.get('H', .0045)), int(os.environ.get('SZ', 512))); save(r, f'{OUT}/{n}.npz'); print(n, 'uv', round(r['cover'], 2), round(time.time() - t, 1), 's', '| FOLT:', [i for i in r['isles'] if i[3] < 14 and i[0] not in OKAY], flush=True)
    if cmd == 'see':
        for i, n in enumerate(names): r = load(f'{OUT}/{n}.npz'); show(r, 0, i * 1.0, 22); show(r, 0, i * 1.0, 200).location.z = -1.62
        k = len(names); snap(f'{OUT}/see.png', 330 * k, 1040, ((k - 1) * .5, 0, -.02), 24, fov=math.degrees(2 * math.atan(max(1.0 * k, 1040 / 330 * 1.0) * .5 / 24)), pitch=4)
