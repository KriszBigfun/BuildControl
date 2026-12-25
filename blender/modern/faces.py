"""Heads and hair for the people of humans.py. A face is a set of numbers; hair is a field grown on the skull."""
from humans import *

from skulls import Skull
BASE = dict(f=0., kid=0., age=0., jaw=1., chin=1., nose=1., nw=1., brow=1., lip=1., eye=1., gap=1., cheek=1., long=1., wide=1., full=0., hook=0., tilt=0., beard=None, glass=None, iris=(.20, .13, .07), tone=0., mole=0)
FACES = {
 'm1': dict(jaw=1.03, iris=(.22, .15, .08), hook=.15), 'm2': dict(jaw=.95, nose=1.10, nw=.92, long=1.04, wide=.97, hook=.8, full=-.5, cheek=1.12, iris=(.16, .26, .36), brow=1.1), 'm3': dict(jaw=1.04, nw=1.26, lip=1.32, nose=.90, wide=1.02, chin=1.04, iris=(.10, .06, .04)), 'm4': dict(jaw=1.0, beard='teljes', iris=(.17, .22, .14), nose=1.04, brow=1.15, hook=.4), 'm5': dict(jaw=1.03, beard='bajusz', wide=1.03, full=.7, nose=1.05, nw=1.1, iris=(.20, .13, .07)), 'mo': dict(age=1., nose=1.10, jaw=1.0, nw=1.12, glass='kerek', iris=(.24, .32, .38), lip=.78, hook=.6),
 'w1': dict(f=1., iris=(.20, .13, .07)), 'w2': dict(f=1., jaw=1.05, nose=1.04, lip=1.12, long=1.02, cheek=1.14, full=-.3, hook=.3, iris=(.16, .28, .34), gap=1.02), 'w3': dict(f=1., nw=1.22, lip=1.32, nose=.92, full=.35, iris=(.09, .05, .035)), 'w4': dict(f=1., glass='szogletes', long=1.03, wide=.97, jaw=.95, nose=1.02, iris=(.18, .24, .13)), 'wo': dict(f=1., age=1., nose=1.08, nw=1.08, wide=1.01, lip=.80, hook=.3, glass='kerek', iris=(.24, .30, .34)),
 'k1': dict(kid=1., f=.3, iris=(.22, .15, .08)), 'k2': dict(kid=1., f=1., iris=(.16, .27, .33)),
}
class Face:
    """The head down to the collar bones, joined to the neck of the body."""
    def __init__(s, **k):
        s.__dict__.update(BASE, **k); s.ez = 1.6475; s.ex = .0315 * s.gap * (1 - .025 * s.f - .05 * s.kid); s.er = .0121; s.ey = -.0795; s.lids = (.0050 + .0008 * s.f + .0008 * s.kid - .0009 * s.age) * s.eye; s.neck = Sex(s.f).neck if not s.kid else .044
        s.skull = Skull(**{n: s.__dict__[n] for n in ('f', 'kid', 'jaw', 'chin', 'nose', 'nw', 'brow', 'cheek', 'long', 'wide', 'full', 'hook', 'age')}); s.k = s.long * (1 - .035 * s.f - .15 * s.kid); s.mz = s.low(-.0690); s.mw = .0245 * (1 - .05 * s.f - .12 * s.kid) * (.75 + .25 * s.nw)
        t = np.array([(0, -.13, s.low(-.0375))], F); y = np.linspace(-.150, -.085, 400, dtype=F); s.tip = float(y[np.argmax(s.skull(np.stack([y * 0, y, y * 0 + s.low(-.0350)], 1)) < 0)])     # where the ridge of the nose ends
    def low(s, dz): return s.ez + dz * s.k
    def mouth(s, x): return s.mz + .0010 * (x / .024) ** 2 - .0004
    def lips(s, Q):
        """Height over the mouth line in units of the upper and the lower lip; 0 to 1 is the red."""
        x, z = Q[:, 0], Q[:, 2] - s.mouth(Q[:, 0]); e = np.clip(1 - (x / s.mw) ** 2, 0, 1); li = s.lip * (1 + .16 * s.f + .04 * s.kid) * (1 - .10 * s.age); hu = (.0074 * li * e ** .72 - .0009 * np.exp(-(x / .0030) ** 2) * li) + 1e-5; hl = .0090 * li * e ** .60 + 1e-5; return z / hu, -z / hl, e, li
    def head(s, P):
        Q = flip(P); f, k, w = s.f, s.kid, s.wide; x, y, z = Q[:, 0], Q[:, 1], Q[:, 2]; low = s.low; d = s.skull(Q); fr = step(-.045, -.070, y)
        # nose: tip, wings, nostrils
        nl = s.nose * (1 - .10 * f - .26 * k); nz = low(-.0375); ty = s.tip; d = smin(d, ell(Q, (0, ty + .0098, nz + .0015), (.0090 * s.nw ** .35 * nl ** .5, .0106, .0088)), .009); d = smin(d, ell(Q, (.0118 * s.nw * (1 - .06 * f), ty + .0215 * nl, nz - .0030), (.0058, .0100 * nl, .0070)), .0055); d = smin(d, cone(Q, (0, ty + .0085, nz - .0060), (0, ty + .0200 * nl, nz - .0085), .0036, .0042), .005); d = smax(d, -ell(Q, (.0066 * s.nw, ty + .0155 * nl, nz - .0082), (.0030 * s.nw ** .5, .0058, .0034), rot('z', -16)), .0016)
        d = d + .0010 * np.exp(-((np.hypot(np.maximum(0, x - .0172 * s.nw * .98), z - nz - .002) - .0045) / .0018) ** 2) * step(.0128 * s.nw, .0165 * s.nw, x) * step(nz - .011, nz - .005, z) * step(nz + .012, nz + .004, z) * fr      # crease round the wing
        # lips: two rolls either side of the mouth line, a sharp border, the groove over them
        u, v, e, li = s.lips(Q); m = np.clip(e * 3.2, 0, 1); up = np.where((u > 0) & (u < 1.5), np.sqrt(np.clip(u, 0, 1)) * np.clip(1.32 - u * .62, 0, 2) * step(1.5, .92, u), 0); lo = np.where((v > 0) & (v < 1.5), np.sqrt(np.clip(v, 0, 1)) * np.clip(1.30 - .52 * v, 0, 2) * step(1.5, .80, v), 0); d = d - fr * m * (.0022 * li * up + .0029 * li * lo * (1 + .10 * np.exp(-((x - .006) / .005) ** 2)))
        zz = z - s.mouth(x); d = d + fr * (.0016 * np.exp(-(zz / .00085) ** 2) * step(s.mw + .0015, s.mw - .003, x) + .0013 * np.exp(-((x - s.mw - .0012) ** 2 + zz ** 2) / .0046 ** 2)); top = low(-.0475); ph = step(s.mz + .0070, s.mz + .0100, z) * step(top + .002, top - .002, z); d = d + fr * ph * (.0011 * np.exp(-(x / .0026) ** 2) - .0006 * np.exp(-((x - .0050) / .0017) ** 2))
        d = d + fr * .0009 * np.exp(-(x / .0030) ** 2) * np.exp(-((z - low(-.101)) / .006) ** 2) * (1 - f) * (1 - k)      # chin
        # fold from the wing of the nose to the corner of the mouth
        t = np.clip((nz + .004 - z) / (nz - s.mz + .006), 0, 1); q = x - (.0185 * s.nw ** .5 + .0125 * t ** 1.2); d = d + fr * (.0005 + .0015 * s.age + .0003 * max(s.full, 0)) * np.exp(-(q / .0022) ** 2) * step(0, .1, t) * step(1, .75, t) - fr * (.0004 + .0012 * s.age) * np.exp(-((q - .0055) / .005) ** 2) * step(0, .15, t) * step(1, .7, t)
        # eyes: lids are a shell over the eyeball, with a slit; the crease above follows it
        c = V(s.ex, s.ey, s.ez); lid = ball(Q, c, s.er + .0016); dx = (x - s.ex) / .0150; tl = .0013 + .0006 * f + s.tilt * .001; mid = s.ez + .0002 + tl * dx; g = np.clip(1 - np.abs(dx) ** 2.1, 0, 1) ** .78; hu, hl = s.lids * 1.12 * g * (1 + .10 * step(.5, -.5, dx)), s.lids * .92 * g * (1 + .08 * step(-.5, .5, dx)); slit = np.where(z > mid, z - mid - hu, mid - z - hl) + np.maximum(0, np.abs(dx) - .985) * .06; d = smin(d, lid, .0065); d = np.where(fr > 0, smax(d, np.minimum(-slit * .9, d + .003), .0010), d)
        cr = z - (mid + hu + (.0042 - .0014 * s.age) * np.clip(1 - .30 * dx * dx, 0, 1)); on = fr * step(1.18, .85, np.abs(dx)); d = d + on * (.0014 * np.exp(-(cr / .0010) ** 2) - .0007 * np.exp(-((cr - .0032) / .0026) ** 2) * (1 + s.age)); br = z - (mid - hl - .0062); d = d + on * (.0003 + .0008 * s.age) * np.exp(-(br / .0016) ** 2) - on * s.age * .0011 * np.exp(-((br - .0028) / .0028) ** 2); d = smin(d, ell(Q, (s.ex - .0143, s.ey - .0028, s.ez - .0014), (.0021, .0020, .0014)), .0012)
        # ear: a shell that leans back, with rim, hollow and lobe
        A = rot('z', 24) @ rot('x', -11); o = V(.0665 * w * (1 - .035 * f), .0100, s.ez - .0140); q = (Q - o) @ A.T; e1 = np.sqrt((q[:, 1] / .0170) ** 2 + ((q[:, 2] - .004) / .0265) ** 2); lob = np.sqrt((q[:, 1] + .0045) ** 2 / .0105 ** 2 + ((q[:, 2] + .0225) / .0110) ** 2); rad = smin((e1 - 1) * .0170, (lob - 1) * .0095, .010); sh = np.abs(q[:, 0] - .0085 - .0035 * np.clip(e1, 0, 1.2) ** 2) - .0017 - .0018 * np.exp(-((e1 - .93) / .10) ** 2) - .0014 * np.exp(-((e1 - .62) / .09) ** 2) * (q[:, 2] > -.012) - .0010 * np.exp(-(lob / .8) ** 2); shell = smax(rad, sh, .0025); root = ell(Q, (.0670 * w * (1 - .035 * f), .0060, s.ez - .0130), (.0105, .0110, .0230)); ear = smin(shell, root, .004); ear = smin(ear, ell(q, (.0100, -.0135, -.0060), (.0030, .0035, .0055)), .002); d = smin(d, ear, .0045)
        n = smin(cone(Q, (0, .0200, 1.440), (0, .0140, 1.575), s.neck * .985, s.neck * .92), cone(Q, (.048, .024, 1.600), (.013, -.032, 1.478), .0080, .0072), .018)
        if f < .5 and not k: n = smin(n, ball(Q, (0, -.0330, 1.505), .0095), .018)
        d = smin(d, n, .016)
        if s.age: a = s.age; d = d + a * (.00045 * np.exp(-((np.abs((P[:, 2] - 1.688 + .012 * noise(P * 24)) % .0095 - .00475)) / .0010) ** 2) * (P[:, 2] > 1.678) * (P[:, 2] < 1.712) * (Q[:, 1] < -.05) + .0006 * noise(P * V(70, 70, 130)) * step(-.02, -.05, Q[:, 1]) + .0007 * np.exp(-((np.hypot(Q[:, 0] - s.ex - .020, P[:, 2] - s.ez) - .008) / .009) ** 2) * ridge(np.stack([P[:, 2] * 300, P[:, 2] * 0, Q[:, 0] * 30], 1)) * (Q[:, 1] < -.04))
        return smax(d, 1.488 + .10 * (P[:, 1] + .03) - P[:, 2], .003)
    def eyeball(s, P): Q = flip(P); return smin(ball(Q, (s.ex, s.ey, s.ez), s.er), ball(Q, (s.ex, s.ey - .0053, s.ez), .0072), .002)
    def brow_at(s, P):
        Q = flip(P); t = np.clip((Q[:, 0] - .0105) / .040, 0, 1); z = 1.6655 + .0065 * np.sin(t * 2.6) - .0040 * t + .001 * s.f - .001 * s.age; w = (.0036 * (1 - .30 * s.f - .35 * s.kid) * s.brow) * (1.05 - .75 * t); st = noise(P * V(520, 100, 260)) * .0016; return np.maximum(np.maximum(np.abs(P[:, 2] - z) - w - st, np.abs(Q[:, 0] - .0305) - .0205), Q[:, 1] + .04)
    def paint(s, P, N):
        Q = flip(P); x, z = Q[:, 0], P[:, 2]; low = s.low; mz = s.mz; fr = step(-.045, -.070, P[:, 1]); c = np.full((len(P), 3), .5, F); c *= 1 + .040 * (noise(P * 55) - .5)[:, None] + .055 * (noise(P * 330) - .5)[:, None]; bl = lambda x, y, z, r: np.exp(-(((Q[:, 0] - x) ** 2 + (P[:, 1] - y) ** 2 + (P[:, 2] - z) ** 2) / r ** 2))
        red = .45 * bl(.044, -.076, low(-.028), .020) * (1 + .5 * s.kid + .3 * s.f) + .50 * bl(0, s.tip, low(-.036), .013) + .4 * bl(.080, .014, 1.633, .024) + .25 * bl(0, -.098, low(-.100), .014) + .3 * bl(.031, -.085, s.ez - .008, .012); c *= 1 + red[:, None] * V(.02, -.085, -.075)
        u, v, e, li = s.lips(Q); m = np.maximum((u > 0) * step(1.10, .92, u), (v >= 0) * step(1.06, .84, v)) * step(0, .10, e) * (P[:, 1] < -.07); tone = V(.97, .67, .67) if s.f > .5 and not s.kid else V(.92, .78, .76); c = c * (1 + (tone - 1) * m[:, None] * (1 - .35 * s.age) * (.90 + .25 * noise(P * V(900, 200, 160)))[:, None])
        c = line(c, np.where((P[:, 1] < -.07) & (x < s.mw - .001), z - s.mouth(x), 1), .0010, .42); dx = (x - s.ex) / .0150; tl = .0013 + .0006 * s.f + s.tilt * .001; mid = s.ez + .0002 + tl * dx; g = np.clip(1 - np.abs(dx) ** 2.1, 0, 1) ** .78; hu, hl = s.lids * 1.12 * g * (1 + .10 * step(.5, -.5, dx)), s.lids * .92 * g * (1 + .08 * step(-.5, .5, dx)); at = (P[:, 1] < -.055) & (np.abs(dx) < 1.10); c = line(c, np.where(at, z - (mid + hu + .0004), 1), .0011 + .0006 * s.f, .14); c = line(c, np.where(at, z - (mid - hl - .0003), 1), .0008, .55)
        ring = np.exp(-((np.hypot((x - s.ex) / 1.5, z - s.ez) - .0088) / .0060) ** 2) * (P[:, 1] < -.05); c *= 1 - ring[:, None] * V(.055, .075, .06) * (1 + s.age * 1.1); c = line(c, np.where(fr > 0, np.hypot((x - .0067 * s.nw) / 1.0, (P[:, 1] - s.tip - .0160) / 1.8) + np.maximum(0, z - low(-.0455)) + np.maximum(0, low(-.0455) - .0050 - z) - .0018, 1), .0016, .30)
        if s.age: c *= 1 - s.age * .12 * step(.74, .95, noise(P * 95))[:, None] * V(.5, 1, 1)
        if s.f < .5 and not s.kid: st = np.clip(step(low(-.036), low(-.060), z + .25 * np.minimum(0, P[:, 1] + .085)) * step(.0, -.03, P[:, 1]) * step(1.520, 1.538, z), 0, 1) * (1 - m); c *= 1 - st[:, None] * V(.15, .115, .085) * (.72 + .55 * noise(P * 700))[:, None]
        return c
    def iris_paint(s, P, N):
        r = np.hypot(np.abs(P[:, 0]) - s.ex, P[:, 2] - s.ez); c = V(.84, .82, .80) * (1 - .10 * step(.006, .012, r))[:, None] * V(1, .97, .96); a = np.arctan2(P[:, 2] - s.ez, np.abs(P[:, 0]) - s.ex); R = .0065; i = V(*s.iris) ** .75 * (.80 + .55 * noise(np.stack([a * 9, r * 500, a * 0], 1)))[:, None] * (1 + .35 * step(.003, .005, r) - .75 * step(R * .84, R, r))[:, None]; c = np.where((r < R)[:, None], i, c); c = np.where((r < .0025)[:, None], V(.02, .02, .02), c); g = np.hypot(np.abs(P[:, 0]) - s.ex + (np.sign(P[:, 0]) * .0019), P[:, 2] - s.ez - .0021) < .00115; c = np.where(g[:, None], V(1, 1, 1), c); mid = s.ez + s.lids; return c * (1 - .45 * step(mid - .0035, mid + .0005, P[:, 2]))[:, None]
    def layers(s):
        h = s.head; L = [Layer('szem', s.eyeball, OWN, s.iris_paint, .08), Layer('arc', h, SK, s.paint, .52), Layer('szemoldok', lambda P: smax(h(P) - .0008, s.brow_at(P), .0008), HA, lambda P, N: .44 * (1 + .35 * (noise(P * V(700, 200, 380)) - .5))[:, None] * V(1, 1, 1), .8)]
        if s.beard:
            def reg(P):
                Q = flip(P); x, y, z = Q[:, 0], Q[:, 1], Q[:, 2]; mz = s.mz; m = np.maximum(np.abs(z - mz - .0125 + .30 * np.maximum(0, x - .015)) - .0052, x - .031); u, v, e, li = s.lips(Q); lip = np.minimum(np.where(u > 0, (u - 1.05) * .0070, (v - 1.0) * .0085), 1) + np.maximum(0, x - s.mw)
                if s.beard == 'bajusz': return np.maximum(np.maximum(m, -lip), y + .05)
                b = np.maximum(z - (mz + .004 + .42 * (y + .090) + .30 * np.maximum(0, y + .036)), y + .004 - .30 * (z - 1.60)); b = np.maximum(b, 1.528 - z + .25 * np.maximum(0, y + .05)); return np.maximum(np.minimum(m, b), -lip)
            th = .0045 if s.beard == 'bajusz' else .0065; L.append(Layer('szakall', lambda P: smax(h(P) - th * (.12 + .88 * step(.0, .015 if s.beard != 'bajusz' else .004, -reg(P))) + DET[0] * .0022 * ridge(P * V(230, 230, 70)) + .0015 * noise(P * 40), reg(P) + .003 * (noise(P * V(300, 300, 60)) - .5), .003), HA, lambda P, N: .47 * (1 + .7 * (noise(P * V(480, 480, 100)) - .5))[:, None] * V(1, 1, 1), .75))
        return L


# ---- hair
def crown(P, c=(0, .040, 1.752)): q = P - V(*c); return np.arctan2(q[:, 0], q[:, 1]), np.hypot(q[:, 0], q[:, 1]), q
def strands(P, amp, n=34, seed=0., wave=0., c=(0, .040, 1.752)): a, r, q = crown(P, c); a = a + wave * np.sin(P[:, 2] * 60 + a * 3); u = np.stack([np.sin(a) * n * .16 + seed, np.cos(a) * n * .16, r * 6 + P[:, 2] * 5], 1); return DET[0] * amp * (ridge(u * 1.0) * .34 + ridge(u * 2.7) * .36 + ridge(u * 6.1) * .30 - .35) + amp * .9 * (noise(P * 34 + seed) - .5)
def hair_paint(n=74, wave=0., c=(0, .040, 1.752), tone=.5):
    def f(P, N): a, r, q = crown(P, c); a = a + wave * np.sin(P[:, 2] * 60 + a * 3); u = np.stack([np.sin(a) * n * .5, np.cos(a) * n * .5, r * 9 + P[:, 2] * 7], 1); k = .66 + .30 * noise(u) + .32 * noise(u * 2.7) + .34 * noise(u * 6.3) - .08; return tone * k[:, None] * (1 + .10 * step(1.60, 1.75, P[:, 2]))[:, None] * V(1, 1, 1)
    return f
def cap(face, t, top=0., front=1.722, side=1.632, back=1.572, amp=.0035, n=34, seed=0., wave=0., swell=0., part=None, c=(0, .030, 1.755), fringe=0., taper=1., rec=1., crop=None, soft=.024):
    """Hair over the skull: t thickness, front/side/back where it ends, taper: how thin it is round the ears, rec: how far the temples recede, crop: bald above this height."""
    def f(P):
        Q = flip(P); x, y, z = Q[:, 0], Q[:, 1], Q[:, 2]; d = smin(face.skull(Q), ell(Q, (0, .022, 1.615), (.050, .046, .060)), .02); k = t * (taper + (1 - taper) * step(1.650, 1.712, z)) + top * step(1.695, 1.755, z) + swell * step(1.712, 1.745, z) * step(.010, -.060, y)
        fz = front + rec * .0070 * np.exp(-((x - .038) / .014) ** 2) - .0025 * np.exp(-(x / .011) ** 2) - fringe * (.6 + .4 * np.cos(x * 60 + seed)) - .012 * noise(P * V(110, 20, 20) + seed) + .004; e1 = fz - 1.5 * np.maximum(0, x - .051); tt = step(-.056, -.014, y); u = step(.018, .052, y); z0 = e1 * (1 - tt) + side * tt; z0 = z0 * (1 - u) + back * u; z0 = z0 + .005 * (noise(P * V(130, 130, 30)) - .5); g = step(-.003, soft, z - z0); k = k * (.10 + .90 * g)
        if crop: k = k * (.0 + 1. * step(crop + .006, crop - .030, z - .12 * (y - .05)))
        d = d - k - strands(P, amp, n, seed, wave, c) * (.20 + .80 * g) * np.minimum(1, k / t); d = smax(d, (z0 - z) * .75, .003)
        if crop: d = smax(d, (z - .12 * (y - .05) - crop) * .8, .002)
        if part is not None: d = d + .0040 * np.exp(-((P[:, 0] - part) / .0030) ** 2) * step(.045, .0, y) * step(1.70, 1.72, z)
        ear = ell(Q, (.080, .014, 1.634), (.016, .020, .034)); return smax(d, -ear, .006)
    return f
def lock(pts, r, flat=.62, amp=.004, n=26, wave=0., seed=0.):
    P0 = np.array(pts, F)
    def f(P):
        best = None; T = 0
        for i in range(len(P0) - 1):
            a, b = P0[i], P0[i + 1]; d = b - a; q = P - a; t = np.clip(q @ d / (d @ d), 0, 1); v = q - t[:, None] * d; rr = r[i] + (r[i + 1] - r[i]) * t; dist = np.sqrt((v[:, 0] * 1.0) ** 2 + (v[:, 1] / flat) ** 2 + v[:, 2] ** 2) - rr; best = dist if best is None else smin(best, dist, .015)
        u = np.stack([P[:, 0] * n * 1.6 + wave * 1.6 * np.sin(P[:, 2] * 48), P[:, 1] * n * 1.6 + wave * np.cos(P[:, 2] * 48), P[:, 2] * 1.6 + seed], 1); return best * flat ** .5 - DET[0] * amp * (ridge(u) * .16 + ridge(u * 2.7) * .42 + ridge(u * 6.1) * .42 - .35)
    return f
TUFTS = {}
def curls(P, size=.0105, seed=0):
    """Hair in tight curls: how far a point stands out of the crevices between them, and the strands winding round in each (both 0 to 1)."""
    if (size, seed) not in TUFTS:
        from scipy.spatial import cKDTree
        g = np.random.default_rng(31 + seed); n = [int(w / size) + 1 for w in (.26, .30, .30)]; C = np.stack(np.meshgrid(*[np.arange(i) for i in n], indexing='ij'), -1).reshape(-1, 3).astype(float); C[:, 0] += .5 * (C[:, 1] % 2); C = (C + g.uniform(-.40, .40, C.shape)) * size + V(-.13, -.13, 1.52); TUFTS[size, seed] = cKDTree(C), C.astype(F), g.uniform(0, 1, (len(C), 3)).astype(F)
    tree, C, R = TUFTS[size, seed]; w = np.stack([noise(P * 60 + seed), noise(P * 60 + 9 + seed), noise(P * 60 + 17 + seed)], 1) - .5; D, I = tree.query(P + w * size * .9, k=2, workers=1); D = D.astype(F) / size; I = I[:, 0]
    out = np.clip((D[:, 1] - D[:, 0]) * 1.5, 0, 1) ** .7; v = (P - C[I]) / size; up = C[I] - V(0, .02, 1.62); up /= np.linalg.norm(up, axis=1)[:, None] + 1e-6; t = np.cross(up, V(.3, .2, .93)); t /= np.linalg.norm(t, axis=1)[:, None] + 1e-6; b = np.cross(up, t); x = (v * t).sum(1) + (R[I, 0] - .5) * .5; y = (v * b).sum(1) + (R[I, 1] - .5) * .5; r = np.hypot(x, y); a = np.arctan2(y, x) * np.where(R[I, 2] > .5, 1, -1)
    return out, .5 + .32 * np.sin(a * 2 + r * 13 + R[I, 2] * 40) + .18 * np.sin(a * 3 + r * 31 + R[I, 0] * 40)
def curly(b, size, deep, fuzz, seed=0):
    def f(P): o, w = curls(P, size, seed); return b(P) - DET[0] ** .8 * (deep * (o - .5) + .0011 * (w - .5)) - fuzz * noise(P * 26)
    return f
def curl_paint(size, seed=0):
    def f(P, N): o, w = curls(P, size, seed); return .5 * (.60 + .26 * o + .30 * (w - .5) + .24 * noise(P * 420) + .14 * noise(P * 40))[:, None] * V(1, 1, 1)
    return f
def curtain(rx, ry, t, z1, zs, front, amp=.0045, n=40, wave=0., seed=0., push=0.):
    """Long hair round the back of the head. z1: where it ends at the back, zs: over the shoulders; front: half the opening, in degrees, at the brow and at the bottom."""
    zz = np.array([1.30, 1.40, 1.48, 1.56, 1.64, 1.70, 1.76]); from scipy.interpolate import PchipInterpolator as Pc; CX, CY = Pc(zz, rx), Pc(zz, ry)      # no kinks: they would catch the light
    def f(P):
        z = P[:, 2]; X, Y = CX(np.clip(z, 1.30, 1.76)).astype(F), CY(np.clip(z, 1.30, 1.76)).astype(F); y0 = .006 + .018 * step(1.60, 1.47, z); a = np.abs(np.arctan2(P[:, 0], -(P[:, 1] - y0))); q = np.hypot(P[:, 0] / X, (P[:, 1] - y0) / Y); d = np.abs((q - 1) * np.minimum(X, Y)) - t * step(z1 - .01, z1 + .10, z) - .002
        an = np.arctan2(P[:, 0], P[:, 1] - y0) + wave * np.sin(z * 46 + 2 * noise(P * 14)); u = np.stack([np.sin(an) * n * .16 + seed, np.cos(an) * n * .16, z * 3.4], 1); d = d - DET[0] * amp * (ridge(u) * .34 + ridge(u * 2.7) * .36 + ridge(u * 6.1) * .30 - .35) - amp * 1.4 * (noise(np.stack([an * 4, z * 3, an * 0 + seed], 1)) - .5) - wave * .012 * np.sin(z * 46 + 2 * noise(P * 14))
        o = np.radians(front[1] + (front[0] - front[1]) * step(1.40, 1.70, z)); d = smax(d, (o - a) * .075, .012); side = np.exp(-((a - 1.75) / .55) ** 2); e = z1 + (zs - z1) * side + .022 * (noise(np.stack([an * 9, an * 0 + seed, an * 0], 1)) - .5); d = smax(d, e - z, .016); return smax(d, z - 1.735, .02)
    return f
def joined(*fs, k=.012):
    def f(P):
        d = fs[0](P)
        for g in fs[1:]: d = smin(d, g(P), k)
        return d
    return f
def both(g): return lambda P: g(flip(P))
def HL(f, **k): return [Layer('haj', f, HA, hair_paint(**k), .48)]
def felt(P, N): return weave(P, N, .5, .08)
MF, WF, KF = Face(), Face(f=1.), Face(kid=1., f=.4)
def no_face(f, g=(0, -.148, 1.612), r=(.066, .070, .092)): return lambda P: smax(f(P), -ell(flip(P), g, r), .010)
HAIR = {}
def hairdo(n, tris=1500, face=None):
    def g(fn): HAIR[n] = (fn, tris); return fn
    return g
@hairdo('rovid')
def _(): return HL(cap(MF, .0085, .010, 1.722, 1.634, 1.576, .0050, 46, swell=.009, c=(.012, .044, 1.757), taper=.24))
@hairdo('oldalt')
def _(): return HL(cap(MF, .0095, .011, 1.721, 1.634, 1.574, .0042, 40, 3, swell=.013, part=.034, c=(.036, .016, 1.777), taper=.30), n=50, c=(.032, .016, 1.777))
@hairdo('nyirt', 1100)
def _(): return [Layer('haj', cap(MF, .0036, .0020, 1.722, 1.634, 1.576, .0008, 60, taper=.35, rec=1.3), HA, lambda P, N: .47 * (1 + .35 * (noise(P * 420) - .5))[:, None] * V(1, 1, 1), .75)]
@hairdo('kopasz', 1000)
def _(): return HL(cap(MF, .0065, .0, 1.722, 1.632, 1.574, .0026, 40, taper=.55, crop=1.708), n=70)
@hairdo('gondor')
def _(): b = cap(MF, .0125, .015, 1.718, 1.632, 1.580, .0, 30, taper=.42); return [Layer('haj', curly(b, .0082, .0062, .005), HA, curl_paint(.0082), .6)]
@hairdo('felhosszu', 1700)
def _(): return HL(joined(cap(MF, .0095, .009, 1.724, 1.602, 1.560, .0042, 40, 5, part=0., wave=.12, rec=.6, soft=.045), curtain([.07, .07, .068, .074, .083, .078, .05], [.07, .07, .074, .086, .098, .094, .06], .0085, 1.505, 1.515, (74, 78), wave=.12), k=.014), wave=.12)
@hairdo('hosszu', 2000)
def _(): return HL(joined(cap(WF, .0085, .009, 1.724, 1.612, 1.562, .0040, 42, 1, part=0., rec=.4, soft=.055), curtain([.088, .088, .084, .080, .085, .080, .05], [.105, .100, .084, .088, .098, .094, .06], .0085, 1.335, 1.455, (56, 50)), k=.016))
@hairdo('hullam', 2200)
def _(): return HL(joined(cap(WF, .012, .011, 1.724, 1.612, 1.562, .0048, 34, 2, part=.022, wave=.14, rec=.4, soft=.055), curtain([.100, .102, .098, .092, .090, .084, .05], [.112, .108, .096, .098, .102, .096, .06], .0120, 1.375, 1.450, (58, 46), .0055, 40, .20, 2.), k=.018), wave=.16)
@hairdo('bubi', 1700)
def _(): return HL(joined(cap(WF, .0100, .010, 1.704, 1.612, 1.562, .0036, 42, 6, fringe=.010, rec=0.), curtain([.07, .07, .072, .082, .088, .082, .05], [.07, .07, .076, .092, .102, .096, .06], .0110, 1.525, 1.530, (60, 44), .0035), k=.016))
def tie_ring(c, r): return Layer('gumi', lambda P: cone(P, V(*c) - V(0, .006, 0), V(*c) + V(0, .006, 0), r, r), AC, felt)
@hairdo('lofarok', 1900)
def _(): return HL(joined(cap(WF, .0065, .004, 1.722, 1.640, 1.582, .0028, 40, 4, rec=.6, c=(0, .078, 1.715)), lock([(0, .078, 1.716), (0, .112, 1.722), (0, .138, 1.684), (0, .140, 1.590), (0, .134, 1.505), (0, .132, 1.450)], [.016, .026, .031, .029, .022, .006], .9, .005, 22), k=.006), c=(0, .078, 1.715)) + [tie_ring((0, .092, 1.719), .0215)]
@hairdo('konty', 1700)
def _(): return HL(joined(cap(WF, .0070, .005, 1.722, 1.638, 1.582, .0028, 40, 4, rec=.6, c=(0, .074, 1.735)), lambda P: ball(P, (0, .078, 1.752), .036) - .0045 * ridge(np.stack([np.arctan2(P[:, 0], P[:, 2] - 1.752) * 3 + P[:, 1] * 40, P[:, 1] * 60, P[:, 0] * 0], 1)), k=.006), c=(0, .074, 1.735)) + [tie_ring((0, .058, 1.739), .027)]
@hairdo('fiusrovid', 1500)
def _(): return HL(cap(WF, .0105, .013, 1.708, 1.622, 1.566, .0046, 26, 8, fringe=.012, c=(.020, .024, 1.770), taper=.42, rec=.2, swell=.004), n=46, c=(.018, .030, 1.765))
@hairdo('dauer', 1800)
def _(): b = cap(WF, .019, .013, 1.716, 1.606, 1.562, .0, 30, taper=.85); return [Layer('haj', no_face(curly(b, .0135, .0085, .005, 5)), HA, curl_paint(.0135, 5), .6)]
@hairdo('kisfiu', 1300)
def _(): return HL(cap(KF, .0095, .009, 1.706, 1.622, 1.568, .0042, 28, 9, fringe=.010, taper=.55, rec=.1), n=46)
@hairdo('copfok', 1900)
def _(): return HL(joined(cap(KF, .0080, .005, 1.714, 1.630, 1.576, .0030, 38, 2, part=0., rec=.3, c=(0, -.02, 1.76)), both(lock([(.074, .030, 1.690), (.104, .036, 1.690), (.120, .034, 1.640), (.112, .026, 1.565), (.104, .022, 1.520)], [.012, .021, .024, .019, .006], 1., .005, 22)), k=.006), c=(0, -.02, 1.76)) + [Layer('gumi', both(lambda P: ball(P, (.088, .033, 1.692), .0165)), AC, felt)]
def brim(P, c, r, t=.0035): return smax(np.abs(P[:, 2] - c - .30 * np.maximum(0, -P[:, 1] - .05) * -.6 - .0) - t, np.hypot(P[:, 0] / r[0], (P[:, 1] + r[2]) / r[1]) * min(r[:2]) - min(r[:2]), .003)
@hairdo('sapka', 1300)
def _():
    hc = cap(MF, .0055, .0, 1.722, 1.630, 1.574, .0026, 40, taper=.5); h = lambda P: smax(hc(P), P[:, 2] - 1.698, .003)
    def beanie(P): Q = flip(P); d = ell(Q, (0, -.003, 1.690), (.0865, .1060, .0930)); d = d - DET[0] * .0022 * np.sin(np.arctan2(P[:, 0], P[:, 1] + .003) * 46); return smax(d, 1.672 + .10 * (-P[:, 1] - .02) * .4 - P[:, 2], .006)
    cuff = lambda P: smax(ell(flip(P), (0, -.003, 1.690), (.0915, .1110, .0980)) - DET[0] * .0022 * np.sin(np.arctan2(P[:, 0], P[:, 1] + .003) * 46), np.abs(P[:, 2] - 1.690 - .04 * (-P[:, 1] - .02)) - .020, .006)
    return [Layer('haj', h, HA, hair_paint(), .5), Layer('sapka', beanie, AC, felt), Layer('szegely', cuff, AC, lambda P, N: weave(P, N, .46)), Layer('bojt', lambda P: ball(P, (0, .004, 1.798), .022) - DET[0] * .005 * ridge(P * 160), AC, lambda P, N: weave(P, N, .54))]
@hairdo('baseball', 1300)
def _():
    hc = cap(MF, .0055, .0, 1.722, 1.630, 1.574, .0026, 40, taper=.5); h = lambda P: smax(hc(P), P[:, 2] - 1.698, .003); dome = lambda P: smax(ell(flip(P), (0, -.005, 1.684), (.0845, .1045, .0905)), 1.690 - P[:, 2], .004); vis = lambda P: smax(np.abs(P[:, 2] - 1.6945 + 2.9 * P[:, 0] ** 2 - .24 * (P[:, 1] + .10)) - .0021, np.maximum(np.hypot(P[:, 0] / .072, (P[:, 1] + .098) / .082) * .072 - .072, P[:, 1] + .082), .003)
    return [Layer('haj', h, HA, hair_paint(), .5), Layer('sapka', dome, AC, lambda P, N: line(weave(P, N, .5, .06), np.minimum(np.abs(np.sin(np.arctan2(P[:, 0], P[:, 1] + .005) * 3)) * .06, 1), .0022, .72)), Layer('siltje', vis, AC, lambda P, N: weave(P, N, .45, .06)), Layer('gomb', lambda P: ball(P, (0, -.005, 1.7745), .0065), AC, felt)]
@hairdo('sisak', 1200)
def _():
    hc = cap(MF, .0050, .0, 1.722, 1.630, 1.574, .0026, 40, taper=.5); h = lambda P: smax(hc(P), P[:, 2] - 1.702, .003); dome = lambda P: np.minimum(smax(ell(flip(P), (0, -.004, 1.694), (.0960, .1180, .0960)), 1.700 - P[:, 2], .006), smax(ell(flip(P), (0, -.004, 1.694), (.0180, .1230, .1020)), 1.710 - P[:, 2], .006)); vis = lambda P: smax(np.abs(P[:, 2] - 1.7000 + .16 * np.maximum(0, -P[:, 1] - .092)) - .0035, np.hypot(P[:, 0] / .106, (P[:, 1] + .018) / .146) * .106 - .106, .004)
    return [Layer('haj', h, HA, hair_paint(), .5), Layer('sisak', dome, OWN, solid((.95, .74, .12), .03), .3), Layer('karima', vis, OWN, solid((.92, .70, .11), .03), .3)]


def glasses(sq):
    ex, ez = .0325, 1.6460
    def f(P):
        Q = flip(P); y0 = -.1055 + .9 * np.maximum(0, Q[:, 0] - .010) ** 2 * 6; a, b = Q[:, 0] - ex, P[:, 2] - ez; r = (smax(np.abs(a) / 1.18, np.abs(b) * 1.22, .008) if sq else np.hypot(a, b * 1.05)) - .0190; t = .0019 if sq else .0011; ring = np.hypot(r, P[:, 1] - y0) - t; br = cone(Q, (0, -.1085, ez + .0045), (.0145, -.1050, ez + .003), t, t); arm = path(Q, [(.0530, -.0985, ez + .004), (.0645, -.082, ez + .006), (.0765, .0020, ez + .013), (.0755, .0190, ez + .001)], [t, t * .9, t * .9, t * .8]); return np.minimum(np.minimum(ring, br), arm)
    return f
GLASS = {'szogletes': (True, (.07, .06, .06)), 'kerek': (False, (.46, .37, .20))}


def head_uv(o):
    """Round-the-head unwrapping with more room for the face; the ears get their own patches."""
    me = o.data; uv = (me.uv_layers.new() if not me.uv_layers else me.uv_layers.active).data; P = np.empty(len(me.vertices) * 3, F); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3)
    g = lambda a: np.sign(a) * (1 - (1 - np.abs(a) / math.pi) ** 1.75)
    for p in me.polygons:
        q = P[list(p.vertices)]; c = q.mean(0); ear = abs(c[0]) > .0725 + .12 * (c[2] - 1.6475) and -.012 < c[1] < .040 and 1.598 < c[2] < 1.672
        if ear:
            s = 1 if c[0] > 0 else 0; out = p.normal[0] * (1 if s else -1) > -.05
            for l, v in zip(p.loop_indices, q): uv[l].uv = (.010 + (v[1] + .014) / .054 * .105 + (0 if out else .125) + s * .75, .010 + (v[2] - 1.598) / .080 * .150)
            continue
        a = np.arctan2(q[:, 0], -(q[:, 1] - .012))
        if a.max() - a.min() > math.pi: a = np.where(a < 0, a + 2 * math.pi, a)
        for l, v, t in zip(p.loop_indices, q, a):
            tt = g(t) if t <= math.pi else 2 - g(2 * math.pi - t); z = (v[2] - 1.485) / .285; z = np.clip(z, 0, 1); w = 1.; uv[l].uv = (.5 + tt * .494 * .5 * 2 * .5 * 1.0, .175 + z * .82)
def face_detail(P): return np.clip(.12 + .88 * ((P[:, 1] < -.055) & (P[:, 2] > 1.565) & (P[:, 2] < 1.675)) + .35 * (np.abs(P[:, 0]) > .073), 0, 1)
def make_face(n, h=.0022, size=512):
    f = Face(**FACES[n]); L = f.layers()
    return build(n, L, (-.10, -.135, 1.470), (.10, .125, 1.775), h, 2600, size, uv=head_uv, focus=face_detail, mids=(.28, .05), coarse=.3)
def make_hair(n, h=.0030, size=512):
    if n in GLASS: sq, c = GLASS[n]; return build(n, [Layer('szemuveg', glasses(sq), OWN, solid(c, .0), .3)], (-.09, -.115, 1.618), (.09, .025, 1.672), .00085, 620, 128, mids=(.35, .12))
    fn, tris = HAIR[n]; return build(n, fn(), (-.155, -.185, 1.30), (.155, .215, 1.830), h, tris, size, mids=(.30, .06), coarse=.25)
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); cmd, names = sys.argv[1], sys.argv[2:]; reset(); hq = float(os.environ.get('H', 1))
    for n in names if cmd in ('face', 'hair') else []: t = time.time(); r = make_face(n, .0022 * hq) if cmd == 'face' else make_hair(n, .0030 * hq); save(r, f'{OUT}/{n}.npz'); print(n, [len(l[3]) for l in r['lods']], [len(l[0]) for l in r['lods']], 'uv', round(r['cover'], 2), round(time.time() - t, 1), 's', '| FOLT:', [i for i in r['isles'] if i[3] < 14 and i[0] not in OKAY], flush=True)
    if cmd == 'see':      # face:hair pairs
        for i, p in enumerate(names):
            for j, rz in enumerate((18, 90) if not os.environ.get('BACK') else (150, 215)):
                for q in p.split(':'): show(load(f'{OUT}/{q}.npz'), 0, i * .34, rz).location.z = -j * .42
        k = len(names); snap(f'{OUT}/face.png', 420 * k, 1000, ((k - 1) * .17, 0, 1.63 - .21), 9, fov=math.degrees(2 * math.atan(max(.34 * k, .84) * .5 / 9)), pitch=2)
