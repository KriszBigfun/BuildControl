"""People: one body in proportion, dressed in a dozen ways. Everybody stands upright with the joints at the same heights (hip .93, knee .50, shoulder 1.41,
elbow 1.13), so the game can move all of them with one piece of shader code. Colours of skin, hair, trousers and the second garment are chosen per person in the game.
Bones: 0 trunk, 1/2 left and right leg, 3/4 left and right arm, 5 head, 6 skirt or coat tails (between both legs), 7 what the right hand holds."""
import math
from .forge import PI, rrect

SHOE = '#24262b'


def ring(cx, cy, z, rx, rf, rb=None, n=12, p=2.0, tilt=0.):
    """Oval with different depth in front (rf) and behind (rb); p > 2 makes it boxier."""
    rb = rf if rb is None else rb; R = []
    for k in range(n):
        a = 2 * PI * k / n; c, s = math.cos(a), math.sin(a); q = (abs(c) ** p + abs(s) ** p) ** (-1 / p); y = s * q * (rb if s > 0 else rf); R.append((cx + c * q * rx, cy + y, z + tilt * y))
    return R


# ---- head ----------------------------------------------------------------------------------------------------------------------------
HEAD = [(1.528, .018, .030, .020, -.036), (1.545, .044, .058, .044, -.022), (1.570, .058, .078, .066, -.008), (1.600, .066, .086, .083, 0), (1.632, .071, .087, .094, .002), (1.662, .0735, .088, .099, .004), (1.694, .073, .084, .099, .006), (1.722, .066, .072, .090, .008), (1.744, .048, .050, .066, .010), (1.757, .020, .021, .026, .012)]
def hr(z):
    """Half widths of the skull at a height: side, front, back, and the middle."""
    H = HEAD
    if z <= H[0][0]: return H[0][1:]
    for a, b in zip(H, H[1:]):
        if z <= b[0]: t = (z - a[0]) / (b[0] - a[0]); return tuple(p + (q - p) * t for p, q in zip(a[1:], b[1:]))
    return H[-1][1:]
def skull(a, z, off=0.):
    w, f, b, c = hr(z); s = math.sin(a); return (math.cos(a) * (w + off), c + s * ((b if s > 0 else f) + off))

def head(p, fem=False, beard=False, old=False, glasses=False, k=1.0):
    p.bone = 5; n = 7 if p.lod else 16; Z = [h[0] for h in HEAD]; Z = Z[::2] + Z[-1:] if p.lod else Z
    p.loft([ring(0, .012, z, r, r * 1.02, n=n) for z, r in ((1.46, .058), (1.50, .052), (1.56, .053))], 'skin', angle=70); jaw = .90 if fem else 1.0
    def rg(z): return [(x * (jaw if z < 1.60 else 1), y, z) for x, y in (skull(2 * PI * q / n, z) for q in range(n))]
    p.loft([rg(z) for z in Z], 'skin', angle=80)
    if p.lod: return
    p.loft([[(x, y, z) for x, y in q] for z, q in ((1.606, [(-.0135, -.088), (0, -.108), (.0135, -.088)]), (1.618, [(-.0125, -.088), (0, -.109), (.0125, -.088)]), (1.655, [(-.006, -.088), (0, -.093), (.006, -.088)]))], 'skin', angle=70)       # nose
    for s in (-1, 1):
        p.ball(s * .0745, .012, 1.632, .021, 'skin', sx=.42, sz=1.35, n=1); p.ball(s * .029, -.0800, 1.655, .0125, 'pvc', sy=.55, sz=.62, n=1); p.ball(s * .0285, -.0858, 1.655, .0066, '#2a1d14', sy=.5, n=1)
        p.tube([(s * .013, -.0865, 1.672), (s * .030, -.0865, 1.6765), (s * .044, -.0785, 1.672)], .0032 if fem else .0044, 'hair', 4)
        if glasses: p.tube([(s * .029 + math.cos(q) * .019, -.0965, 1.654 + math.sin(q) * .0155) for q in [2 * PI * i / 10 for i in range(10)]], .0024, '#20242a', 4, close=True); p.tube([(s * .048, -.095, 1.657), (s * .076, -.02, 1.655)], .0022, '#20242a', 3)
    if glasses: p.tube([(-.010, -.0975, 1.657), (.010, -.0975, 1.657)], .0022, '#20242a', 3)
    p.tube([(-.021, -.0835, 1.586), (0, -.0885, 1.5835), (.021, -.0835, 1.586)], .0042 if fem else .0034, '#a4443f' if fem else '#9a5a4c', 4)
    if beard: p.loft([[(x, y - .004, z + (.012 * (1 - abs(math.cos(q)))) * 0) for q in [PI + PI * i / 9 for i in range(10)] for x, y in [skull(q, z, o)]] + [(x, y, z) for q in [2 * PI - PI * i / 9 for i in range(10)] for x, y in [skull(q, z, -.012)]] for z, o in ((1.522, .004), (1.545, .007), (1.572, .007), (1.592, .003))], 'hair', angle=70)

def hair(p, front, side, back, t=.013, top=.018, fringe=0., n=None, key='hair', wave=0.):
    """A cap of hair over the skull; its lower edge runs at `front`, `side` and `back` height."""
    p.bone = 5; n = n or (8 if p.lod else 20); m = 2 if p.lod else 6; R = []
    def low(a):
        s = math.sin(a); e = front + (side - front) * min(1, (1 + s) / .62) ** 1.5 if s < -.38 else side + (back - side) * max(0, (s + .38) / 1.38) ** .8; return e + wave * math.sin(a * 7) * .008
    for j in range(m + 1):
        q = j / m; r = []
        for k in range(n):
            a = 2 * PI * k / n; z0 = low(a); z = z0 + (1.7565 - z0) * (1 - (1 - q) ** 1.55); o = t * min(1, .35 + q * 3) + (fringe * max(0, -math.sin(a)) * math.sin(PI * q) if fringe else 0); x, y = skull(a, min(z, 1.7565), o); r.append((x, y, z + top * q ** 2))
        R.append(r)
    p.loft(R, key, cap0=False, angle=80)
def curls(p, k=1.0):
    p.bone = 5
    for i, (x, y, z, r) in enumerate(((0, .02, 1.74, .085), (.055, .02, 1.70, .062), (-.055, .02, 1.70, .062), (0, .075, 1.69, .070), (.045, .06, 1.65, .055), (-.045, .06, 1.65, .055), (.03, -.035, 1.742, .048), (-.03, -.035, 1.742, .048))): p.ball(x * k, y, z, r, 'hair', n=2, rough=.30, seed=i * 2.3, freq=3.2)
def long(p, z1=1.36, w=.092, wave=.0):
    """Hair falling over the back and the shoulders."""
    p.bone = 5; n = 6 if p.lod else 12; Z = (1.70, 1.62, 1.54, (1.54 + z1) / 2, z1); R = []
    for i, z in enumerate(Z):
        q = i / 4; o = [(math.cos(a) * (w + .008 * math.sin(q * PI) + wave * math.sin(q * 9 + a * 3)), .040 + .030 * q + math.sin(a) * (.070 - .030 * q), z) for a in [2 * PI * k / n for k in range(n)]]; R.append(o)
    p.loft(R[::-1], 'hair', angle=75)
def tail(p): p.bone = 5; p.tube([(0, .105, 1.71), (0, .160, 1.70), (0, .185, 1.62), (0, .170, 1.50), (0, .160, 1.43)], [.026, .036, .036, .026, .008], 'hair', 9); p.cyl((0, .098, 1.712), (0, .118, 1.712), .026, 'accent', n=9)
def bun(p): p.bone = 5; p.ball(0, .115, 1.715, .047, 'hair', n=2, rough=.12, freq=3)


# ---- trunk, arms, legs -------------------------------------------------------------------------------------------------------------------
def leg(p, s, key='bottom', shoe=SHOE, sole='pvc', bare=0., slim=1.0, wide=0., boot=0.):
    """bare: height up to which the leg shows skin (shorts, skirts); wide: flare at the hem."""
    p.bone = 1 if s < 0 else 2; n = 5 if p.lod else 11; x = lambda z: s * (.086 + .002 * max(0, (z - .5) / .43)); k = slim
    if bare: p.loft([ring(x(z), y, z, r, r * f, r * b, n) for z, r, f, b, y in ((.07, .036, 1, 1.1, .012), (.16, .038, 1, 1.15, .012), (.33, .052, .95, 1.25, .014), (.46, .049, 1.05, 1, .004), (.52, .052, 1.05, 1, 0), (bare + .05, .064, 1.05, 1.05, 0))], 'skin', angle=75)
    L = [(.055, .058 + wide, 1.05, 1.1, .010), (.10, .056 + wide * .8, 1.02, 1.12, .012), (.33, .063 + wide * .3, .98, 1.2, .012), (.48, .061, 1.10, 1.0, .002), (.54, .064, 1.10, 1.02, 0), (.72, .079, 1.05, 1.08, .002), (.86, .085, 1.02, 1.12, .006), (.93, .072, 1.0, 1.10, .010)]
    if bare: L = [(bare - .01, .080, 1.05, 1.08, .002)] + [q for q in L if q[0] > bare + .03]
    if p.lod: L = [q for i, q in enumerate(L) if i in (0, 2, 4, 6, 7)] if not bare else L
    p.loft([ring(x(z), y, z, r * k, r * k * f, r * k * b, n) for z, r, f, b, y in L], key, angle=75)
    sx = s * .092
    if boot: p.loft([ring(sx, y, z, r, r * 1.05, r * 1.1, n) for z, r, y in ((.05, .057, .014), (.12, .060, .014), (boot * .6 + .04, .068, .013), (boot, .074, .012), (boot + .012, .060, .012))], shoe, angle=70)
    if p.lod: p.box(sx - .045, -.165, 0, sx + .045, .075, .085, shoe, 0); return
    o = lambda z, w, f, b: [(sx + a * w * (1.0 if c > -.6 else .92), c0 * b if c0 > 0 else c0 * f, z) for a, c, c0 in ((math.cos(q), math.sin(q), math.sin(q)) for q in [2 * PI * i / 12 for i in range(12)])]
    p.loft([o(0, .044, .165, .078), o(.024, .046, .168, .080)], sole, angle=60); p.loft([o(.022, .044, .164, .077), o(.050, .043, .155, .076), o(.078, .038, .085, .070), o(.105, .036, .042, .062)], shoe, angle=75)

def arm(p, s, sleeve='paint', cut=0., slim=1.0, hand=True, cuff=None):
    """cut: height down to which the sleeve reaches (0 = long sleeve)."""
    p.bone = 3 if s < 0 else 4; n = 4 if p.lod else 9; A = [(1.436, .172, .002, .040), (1.405, .188, .002, .050), (1.36, .201, .002, .053), (1.28, .220, .006, .048), (1.17, .236, .010, .042), (1.12, .245, .008, .041), (1.02, .251, -.004, .040), (.90, .256, -.022, .031), (.875, .257, -.026, .029)]
    rg = lambda q, o=0.: ring(s * q[1], q[2], q[0], (q[3] + o) * slim, (q[3] + o) * slim * 1.06, n=n)
    if cut:
        B = [q for q in A if q[0] < cut + .09]; p.loft([rg(q, -.006) for q in B[::-1]], 'skin', angle=75); T = [q for q in A if q[0] > cut + .02]; a, b = next((u, v) for u, v in zip(A, A[1:]) if v[0] <= cut <= u[0]); t = (a[0] - cut) / (a[0] - b[0]); e = tuple(u + (v - u) * t for u, v in zip(a, b)); p.loft([rg(q, .006 if q[0] < 1.4 else 0) for q in [e] + T[::-1]], sleeve, angle=75)
    else:
        p.loft([rg(q, .004) for q in A[::-1]], sleeve, angle=75)
        if cuff and not p.lod: p.loft([ring(s * .257, -.026, z, .0335, .0355, n=n) for z in (.858, .888)], cuff, angle=60)
    p.ball(s * .180, .002, 1.408, .050 * min(slim, 1.12), sleeve, n=1, sy=1.05, sz=.92) if not p.lod else 0
    if not hand: return
    if p.lod: p.box(s * .259 - .018, -.066, .765, s * .259 + .018, -.004, .885, 'skin', 0); return
    p.loft([ring(s * x, y, z, w, d, n=8) for z, x, y, w, d in ((.735, .257, -.052, .008, .016), (.765, .258, -.050, .013, .031), (.805, .259, -.042, .0165, .038), (.840, .259, -.034, .017, .034), (.880, .257, -.026, .020, .024))], 'skin', angle=75); p.tube([(s * .252, -.058, .835), (s * .246, -.082, .805), (s * .245, -.088, .780)], [.012, .011, .007], 'skin', 6)

def trunk(p, fem=False, key='paint', hem=.90, flare=0., loose=0., neck=None, belly=0.):
    """hem: lower edge of the top."""
    p.bone = 0; n = 8 if p.lod else 16; f = fem; l = loose
    p.loft([ring(0, .004, z, w, a, b, n, 2.3) for z, w, a, b in ((.79, .105, .078, .090), (.85, .158 + .006 * f, .096, .114 + .008 * f), (.94, .163 + .004 * f, .099, .114), (1.02, .150 - .012 * f, .098, .100))], 'bottom', angle=75)
    T = [(.93, .168 + .006 * f, .108, .118), (1.02, .158 - .020 * f, .106, .106), (1.10, .152 - .020 * f, .106, .102), (1.20, .168 - .018 * f, .114 + .004 * f, .112), (1.30, .183 - .020 * f, .122 + .020 * f, .118), (1.37, .190 - .020 * f, .112 + .012 * f, .116), (1.415, .186 - .018 * f, .088, .102), (1.445, .150 - .014 * f, .070, .084), (1.468, .096 - .006 * f, .058, .068), (1.488, .064, .053, .058)]
    if hem < .93: T = [(hem, .172 + .006 * f + flare, .112 + flare, .122 + flare)] + T
    else: T = [(hem, .162 - .012 * f, .108, .110)] + [q for q in T if q[0] > hem + .03]
    bl = lambda z: belly * max(0, 1 - ((z - 1.06) / .17) ** 2)
    p.loft([ring(0, .002 - .006 * (z > 1.35), z, w + l + bl(z) * .4, a + l + bl(z), b + l, n, 2.35 if z < 1.4 else 2.1) for z, w, a, b in T], key, angle=75)
    if neck and not p.lod: p.tube([(math.cos(a) * .062, .006 + math.sin(a) * .058 - .010 * (math.sin(a) < 0), 1.486 + .012 * math.sin(a)) for a in [2 * PI * k / 14 for k in range(14)]], .010, neck, 5, close=True)
def skirt(p, z1, key, w1, top=.98, w0=.150, pleat=0., n=None):
    """From the waist down to z1; moves with both legs."""
    p.bone = 6; n = n or (8 if p.lod else 22); R = []
    for i, q in enumerate((0, .16, .45, .75, 1)): z = top + (z1 - top) * q; w = w0 + .026 * min(1, q * 4) + (w1 - w0 - .026) * q; R.append([(math.cos(a) * w * (1 + pleat * q * math.cos(a * 9)), .004 + math.sin(a) * w * .78 * (1 + pleat * q * math.cos(a * 9)), z) for a in [2 * PI * k / n for k in range(n)]])
    p.loft(R[::-1], key, cap0=False, cap1=False, angle=70)
def front(p, z0, z1, w0, w1, key, d=.004, bone=0):
    """A flat piece lying on the chest: shirt front, zip, tie."""
    p.bone = bone; y = lambda z: -(.128 if z > 1.36 else .126 if z > 1.24 else .118) - d if z < 1.40 else -.088 - d
    Z = [z0 + (z1 - z0) * i / 5 for i in range(6)]
    p.loft([[(-w0 - (w1 - w0) * i / 5, y(z) + .012, z), (0, y(z) - .003, z), (w0 + (w1 - w0) * i / 5, y(z) + .012, z), (0, y(z) + .02, z)][::1] for i, z in enumerate(Z)], key, angle=60)


# ---- whole people ------------------------------------------------------------------------------------------------------------------------
def base(p, fem=False, **k):
    [leg(p, s, **k) for s in (-1, 1)]
def m_tee(p): base(p, shoe='#e8e9ea'); trunk(p, neck='paint'); [arm(p, s, cut=1.20) for s in (-1, 1)]; head(p); hair(p, 1.708, 1.655, 1.585, top=.022, fringe=.010)
def m_shirt(p): base(p); trunk(p, neck='pvc', belly=.02); front(p, .93, 1.44, .005, .005, 'pvc'); [arm(p, s, cuff='pvc') for s in (-1, 1)]; p.bone = 0; p.box(-.17, -.112, .925, .17, .126, .955, '#3a2a1e', .01) if not p.lod else 0; head(p, beard=True); hair(p, 1.712, 1.66, 1.58)
def m_suit(p):
    base(p, shoe='#1c1a19', sole='#1c1a19'); trunk(p, key='bottom', hem=.80, flare=.010, loose=.008)
    if not p.lod:
        front(p, 1.10, 1.455, .004, .052, 'pvc', .012); front(p, 1.13, 1.44, .016, .011, 'accent', .016); p.bone = 0
        for s in (-1, 1): p.loft([[(s * x0, y, z), (s * x1, y + .004, z), (s * x1, y + .016, z), (s * x0, y + .016, z)][::s] for z, x0, x1, y in ((1.09, .002, .012, -.136), (1.22, .024, .062, -.144), (1.36, .046, .092, -.139), (1.44, .052, .074, -.108))], 'bottom', angle=40)
        p.ball(0, -.136, 1.04, .008, SHOE, n=1)
    [arm(p, s, 'bottom', cuff='pvc', slim=1.06) for s in (-1, 1)]; head(p, glasses=True); hair(p, 1.716, 1.665, 1.59, top=.016, fringe=.012)
    p.bone = 7; p.box(.236, -.20, .47, .286, .14, .72, '#4a3222', .018); p.tube([(.26, -.08, .72), (.26, -.075, .765), (.26, -.015, .765), (.26, -.01, .72)], .008, '#2b1d14', 5)
def m_hood(p):
    base(p, shoe='#d9dcdf', wide=.006); trunk(p, hem=.87, loose=.014); [arm(p, s, slim=1.18) for s in (-1, 1)]; p.bone = 0
    p.tube([(-.075, -.066, 1.462), (-.098, .010, 1.478), (-.070, .078, 1.485), (0, .108, 1.482), (.070, .078, 1.485), (.098, .010, 1.478), (.075, -.066, 1.462)], [.016, .026, .036, .042, .036, .026, .016], 'paint', 8)
    if not p.lod: [p.tube([(s * .030, -.098, 1.445), (s * .034, -.140, 1.36), (s * .032, -.142, 1.30)], .0035, 'pvc', 4) for s in (-1, 1)]; p.box(-.095, -.142, 1.00, .095, -.08, 1.12, 'paint', .02)
    p.slab([(x, y) for x, y in rrect(.145, .118, .262, .055, 3)], 1.03, 1.45, 'accent', .035); p.box(-.10, .24, 1.07, .10, .29, 1.24, 'accent', .025); [p.tube([(s * .115, .13, 1.43), (s * .118, .02, 1.487), (s * .120, -.110, 1.40), (s * .135, -.095, 1.22), (s * .150, .05, 1.10)], .016, 'accent', 5) for s in (-1, 1)]
    head(p); curls(p, .95)
def m_coat(p, hatted=True):
    base(p); trunk(p, key='paint', hem=.86, loose=.020); skirt(p, .60, 'paint', .218, top=.98, w0=.176); [arm(p, s, slim=1.2) for s in (-1, 1)]; p.bone = 0
    p.tube([(math.cos(a) * .080, .008 + math.sin(a) * .076, 1.480 + .010 * math.sin(a)) for a in [2 * PI * k / 12 for k in range(12)]], .030, 'accent', 6, close=True); front(p, 1.16, 1.45, .030, .036, 'accent', .024)
    if not p.lod: [p.ball(.03, -.146, z, .010, SHOE, n=1) for z in (.98, 1.08, 1.18)]
    head(p, beard=not hatted, glasses=not hatted); hair(p, 1.71, 1.66, 1.60)
    if hatted: p.bone = 5; p.loft([ring(0, -.006, z, w, d, d * .96, 10 if p.lod else 18) for z, w, d in ((1.698, .128, .150), (1.706, .130, .152), (1.710, .090, .104), (1.775, .082, .098), (1.800, .070, .086), (1.794, .030, .04))], 'bottom', angle=50)
def m_old(p):
    base(p, wide=.006); trunk(p, key='paint', hem=.88, loose=.012, belly=.05); front(p, 1.16, 1.455, .003, .045, 'pvc', .010); [arm(p, s, slim=1.08) for s in (-1, 1)]; head(p, glasses=True); hair(p, 1.71, 1.65, 1.59, t=.010)
    p.bone = 5; p.loft([ring(0, -.004, z, w, d, d2, 10 if p.lod else 16) for z, w, d, d2 in ((1.695, .086, .100, .104), (1.720, .092, .108, .110), (1.755, .084, .098, .100), (1.772, .04, .05, .05))], 'accent', angle=60); p.box(-.060, -.150, 1.695, .060, -.07, 1.709, 'accent', .006)
    p.bone = 7; p.tube([(.262, -.09, .0), (.262, -.055, .79), (.262, -.03, .825), (.262, .03, .815)], .0095, '#5a3b22', 6)
def m_work(p):
    base(p, shoe='#6b4a2c', sole='#2a2522', wide=.008); trunk(p, key='#f08a1c', hem=.88, loose=.012); [arm(p, s, 'bottom') for s in (-1, 1)]; p.bone = 0; n = 10 if p.lod else 16
    for z in (1.00, 1.16): p.loft([ring(0, .002, z + d, .176 + .004 * (z > 1.1) - .002, .128, .130, n, 2.35) for d in (0, .045)], '#eef2c4', angle=60, cap0=False, cap1=False)
    [p.tube([(s * .085, -.142, 1.02), (s * .088, -.146, 1.32), (s * .095, -.088, 1.452), (s * .090, .085, 1.45), (s * .085, .135, 1.30), (s * .085, .130, 1.02)], .012, '#eef2c4', 4) for s in (-1, 1) if not p.lod]; head(p, beard=True); hair(p, 1.70, 1.655, 1.60)
    p.bone = 5; p.loft([ring(0, -.002, z, w, d, d * .96, 10 if p.lod else 18) for z, w, d in ((1.692, .108, .140), (1.700, .108, .138), (1.704, .092, .110), (1.745, .088, .104), (1.785, .064, .078), (1.800, .022, .03))], 'accent', angle=50)
def m_shorts(p): base(p, bare=.50, shoe='#e8e9ea'); trunk(p, neck='pvc', loose=.004); [arm(p, s, cut=1.22) for s in (-1, 1)]; head(p); hair(p, 1.70, 1.66, 1.59, top=.012); p.bone = 5; p.loft([ring(0, .002, z, w, d, d2, 10 if p.lod else 16) for z, w, d, d2 in ((1.692, .087, .102, .108), (1.735, .084, .096, .104), (1.768, .058, .066, .072), (1.777, .02, .02, .02))], 'accent', angle=60); p.box(-.058, -.190, 1.690, .058, -.08, 1.702, 'accent', .006)
def m_puffer(p):
    base(p, shoe='#3a3f46', boot=.17); p.bone = 0; n = 10 if p.lod else 16; Z = [.88 + .0825 * i for i in range(8)]; trunk(p, hem=.90)
    if p.lod: p.loft([ring(0, .002, z, w, d, n=n) for z, w, d in ((.87, .188, .142), (1.1, .192, .146), (1.35, .206, .148), (1.47, .10, .085))], 'paint', angle=75)
    else: p.loft([ring(0, .002, z + dz, (w + o) * 1.0, d + o, d + o - .004, n, 2.3) for i, z in enumerate(Z[:-1]) for w, d in [((.180, .134), (.176, .132), (.180, .136), (.188, .142), (.196, .144), (.196, .138), (.168, .116))[i]] for dz, o in ((0, -.010), (.022, .006), (.058, .006))] + [ring(0, .004, 1.468, .10, .080, .088, n), ring(0, .004, 1.515, .078, .074, .076, n)], 'paint', angle=62)
    [arm(p, s, slim=1.38) for s in (-1, 1)]; head(p, beard=True); hair(p, 1.70, 1.65, 1.59); p.bone = 5; p.loft([ring(0, .006, z, w, d, d * 1.05, 10 if p.lod else 16) for z, w, d in ((1.676, .087, .100), (1.712, .090, .102), (1.716, .085, .097), (1.750, .080, .090), (1.785, .050, .056), (1.797, .015, .015))], 'accent', angle=50); p.ball(0, .006, 1.815, .026, 'accent', n=1, rough=.2)

def w_jeans(p): base(p, slim=.90, shoe='#e8e9ea'); trunk(p, True); [arm(p, s, slim=.86, cut=1.14) for s in (-1, 1)]; head(p, True); hair(p, 1.722, 1.60, 1.54, t=.014, top=.016); long(p); p.bone = 7; bag(p)
def bag(p, key='accent'): p.box(.268, -.12, .52, .325, .13, .72, key, .022); p.tube([(.296, -.07, .72), (.285, -.05, .83), (.285, .05, .83), (.296, .08, .72)], .007, key, 5)
def w_dress(p): base(p, bare=.60, slim=.86, shoe='#b5533f', sole='#7a3527'); trunk(p, True, hem=.94); skirt(p, .50, 'paint', .250, top=1.03, w0=.138, pleat=.045); [arm(p, s, slim=.84, cut=1.30) for s in (-1, 1)]; p.bone = 0; p.loft([ring(0, .003, z, .143, .110, .108, 10 if p.lod else 16, 2.3) for z in (1.035, 1.075)], 'accent', angle=60, cap0=False, cap1=False); head(p, True); hair(p, 1.726, 1.62, 1.57, top=.014); tail(p)
def w_coat(p): base(p, slim=.88, shoe='#2b2320', sole='#2b2320', boot=.34); trunk(p, True, hem=.90, loose=.014); skirt(p, .56, 'paint', .225, top=1.05, w0=.154); [arm(p, s, slim=1.04) for s in (-1, 1)]; p.bone = 0; p.tube([(math.cos(a) * .078, .008 + math.sin(a) * .074, 1.488 + .012 * math.sin(a)) for a in [2 * PI * k / 12 for k in range(12)]], .032, 'accent', 6, close=True); p.loft([ring(0, .003, z, .162, .128, .122, 10 if p.lod else 16, 2.3) for z in (1.05, 1.085)], SHOE, angle=60, cap0=False, cap1=False); head(p, True); hair(p, 1.704, 1.565, 1.54, t=.018, top=.018, fringe=.008); p.bone = 7; bag(p, '#6a4028')
def w_office(p): base(p, bare=.56, slim=.84, shoe='#1f1c1d', sole='#1f1c1d'); trunk(p, True, key='bottom', hem=.88, loose=.004); skirt(p, .52, 'bottom', .158, top=.99, w0=.140); front(p, 1.14, 1.455, .004, .050, 'pvc', .022); [arm(p, s, 'bottom', slim=.92, cuff='pvc') for s in (-1, 1)]; head(p, True, glasses=True); hair(p, 1.724, 1.63, 1.58, top=.012); bun(p); p.bone = 7; p.box(.262, -.16, .50, .302, .15, .74, SHOE, .012); p.tube([(.282, -.06, .74), (.280, -.045, .80), (.280, .035, .80), (.282, .05, .74)], .007, SHOE, 5)
def w_old(p): base(p, bare=.40, slim=.98, shoe='#4a3830', sole='#4a3830'); trunk(p, True, hem=.88, loose=.022, belly=.03); skirt(p, .40, 'bottom', .215, top=.99, w0=.165); [arm(p, s, slim=1.0) for s in (-1, 1)]; front(p, .92, 1.455, .012, .030, 'pvc', .026); head(p, True, glasses=True); curls(p, .88); p.bone = 7; bag(p, '#7a5236')
def w_sport(p): base(p, slim=.86, shoe='#ef5a6b'); trunk(p, True, hem=1.00); [arm(p, s, slim=.84, cut=1.33) for s in (-1, 1)]; head(p, True); hair(p, 1.726, 1.63, 1.58, top=.012); tail(p); p.bone = 5; p.loft([ring(0, .004, z, .082, .096, .108, 10 if p.lod else 18) for z in (1.700, 1.716)], 'accent', angle=50, cap0=False, cap1=False)
def w_knit(p): base(p, slim=.96, wide=.022, shoe='#8a5a3a', sole='#3a2a20'); trunk(p, True, hem=.90, loose=.018); [arm(p, s, slim=1.12) for s in (-1, 1)]; p.bone = 0; p.loft([ring(0, .006, z, r, r, n=12) for z, r in ((1.462, .078), (1.50, .066), (1.535, .064))], 'paint', angle=60); head(p, True); hair(p, 1.706, 1.555, 1.53, t=.020, top=.020, fringe=.012); p.bone = 0; p.tube([(-.16, .09, 1.02), (-.08, .128, 1.25), (.10, .10, 1.45), (.13, -.06, 1.44), (0, -.156, 1.25), (-.18, -.09, 1.0)], .009, 'accent', 5); p.box(-.235, -.10, .86, -.175, .12, 1.04, 'accent', .025)
def kid(p, girl=False):
    """Children stand as tall as everyone here and are scaled down in the game: a larger head and a slighter body do the rest."""
    k = 1.30; grow = lambda fn: p.at(0, 0, 1.50 * (1 - k), k=k, fn=fn)
    if girl: base(p, bare=.58, slim=.92, shoe='#e98aa8'); trunk(p, True, hem=.94, loose=.012); skirt(p, .58, 'paint', .240, top=1.06, w0=.158, pleat=.04)
    else: base(p, bare=.52, slim=1.02, shoe='#3f7fc4'); trunk(p, hem=.89, loose=.010)
    [arm(p, s, slim=1.0, cut=1.22) for s in (-1, 1)]; grow(lambda: (head(p, girl), hair(p, 1.70 if girl else 1.704, 1.60 if girl else 1.65, 1.55 if girl else 1.585, top=.018, fringe=.010)))
    if girl:
        p.bone = 5; [p.tube([(s * .105, .05, 1.715), (s * .165, .07, 1.71), (s * .180, .07, 1.60), (s * .165, .06, 1.50)], [.020, .034, .030, .008], 'hair', 7) for s in (-1, 1)]; [p.ball(s * .112, .05, 1.716, .026, 'accent', n=1) for s in (-1, 1)]
    p.bone = 0; p.slab([(x, y) for x, y in rrect(.140, .125, .285, .05, 3)], 1.02, 1.42, 'accent', .035); p.box(-.10, .265, 1.05, .10, .31, 1.20, 'accent', .02); [p.tube([(s * .110, .13, 1.40), (s * .112, .02, 1.475), (s * .115, -.120, 1.38), (s * .135, -.100, 1.20), (s * .150, .06, 1.09)], .016, 'accent', 5) for s in (-1, 1)]

PEOPLE = {'m_tee': m_tee, 'm_shirt': m_shirt, 'm_suit': m_suit, 'm_hood': m_hood, 'm_coat': m_coat, 'm_old': m_old, 'm_work': m_work, 'm_shorts': m_shorts, 'm_puffer': m_puffer, 'w_jeans': w_jeans, 'w_dress': w_dress, 'w_coat': w_coat, 'w_office': w_office, 'w_old': w_old, 'w_sport': w_sport, 'w_knit': w_knit, 'k_boy': kid, 'k_girl': lambda p: kid(p, True)}

# Joint positions for the game: hip, knee, shoulder, elbow (height, depth).


def bike(p, basket=False):
    """A bicycle; the rider is any of the people in the riding pose."""
    n = 12 if p.lod else 26; r = .34
    for y in (-.53, .53):
        p.tube([(0, y + math.cos(2 * PI * k / n) * r, .355 + math.sin(2 * PI * k / n) * r) for k in range(n)], .019, 'rubber', 7, close=True); p.cyl((-.035, y, .355), (.035, y, .355), .022, 'chrome', n=8)
        if not p.lod: p.tube([(0, y + math.cos(2 * PI * k / n) * (r - .022), .355 + math.sin(2 * PI * k / n) * (r - .022)) for k in range(n)], .008, 'chrome', 4, close=True); [p.tube([(sx * .018, y, .355), (0, y + math.cos(a) * (r - .02), .355 + math.sin(a) * (r - .02))], .0022, 'chrome', 3) for k in range(12) for a, sx in [(2 * PI * k / 12, 1 if k % 2 else -1)]]
        a0, a1 = (20, 150) if y > 0 else (45, 150); p.tube([(0, y + math.cos(math.radians(a)) * (r + .035), .355 + math.sin(math.radians(a)) * (r + .035)) for a in range(a0, a1 + 1, 13 if not p.lod else 43)], .013, 'paint', 5)
    P = lambda *q: [(0, *v) for v in q]; hub = (.53, .355); bb = (.06, .315); st = (.20, .80); hd = (-.36, .84); hl = (-.395, .72)
    for a, b, w in ((bb, st, .017), (bb, hl, .020), (hd, (st[0] - .012, st[1] - .04), .016), (hl, hd, .020)): p.tube(P(a, b), w, 'paint', 8)
    for s in (-1, 1): p.tube([(s * .012, *bb), (s * .045, *hub)], .009, 'paint', 5); p.tube([(s * .012, st[0] - .01, st[1] - .05), (s * .045, *hub)], .008, 'paint', 5); p.tube([(s * .03, -.415, .68), (s * .045, -.53, .355)], .010, 'paint', 5)
    p.tube(P(st, (.222, .905)), .012, 'chrome', 6); p.loft([[(x * w, y, z) for x, y in ((1, .30), (0, .335), (-1, .30), (-.28, .12), (0, .06), (.28, .12))] for z, w in ((.905, .055), (.925, .078), (.945, .062))], 'gloss', angle=60); p.tube(P(hd, (-.345, .98)), .012, 'chrome', 6); p.tube([(-.27, -.26, 1.02), (-.23, -.31, 1.035), (-.10, -.35, 1.0), (.10, -.35, 1.0), (.23, -.31, 1.035), (.27, -.26, 1.02)], .012, 'chrome', 6); [p.tube([(s * .27, -.26, 1.02), (s * .275, -.16, 1.005)], .017, 'gloss', 6) for s in (-1, 1)]
    p.cyl((.02, *bb), (.032, *bb), .085, 'steel_dark', n=16); p.ball(0, -.42, .90, .035, 'head', n=1); p.box(-.02, .62, .72, .02, .65, .76, 'tail', .008)
    if not p.lod: p.tube([(.026, bb[0], bb[1] + .085), (.026, hub[0], hub[1] + .035)], .005, 'gloss', 3); p.tube([(.026, bb[0], bb[1] - .085), (.026, hub[0], hub[1] - .035)], .005, 'gloss', 3)
    p.box(-.07, .30, .735, .07, .74, .75, 'steel_dark', .006)
    if basket: p.slab([(x, y) for x, y in rrect(.17, -.68, -.44, .05, 3)], .80, 1.0, 'wood_warm', .015)

def umbrella(p):
    """Held in the raised right hand."""
    n = 8; p.tube([(0, 0, .0), (0, 0, .86)], .010, 'steel_dark', 5); p.tube([(0, 0, .0), (0, .02, -.05), (0, .05, -.05), (0, .06, -.02)], .012, 'wood_warm', 5); R = [[(math.cos(2 * PI * (k + .5) / 16) * r * (1 - .045 * (k % 2 == 1) * q), math.sin(2 * PI * (k + .5) / 16) * r * (1 - .045 * (k % 2 == 1) * q), z - .02 * (k % 2 == 1) * q) for k in range(16)] for r, z, q in ((.56, .62, 1), (.545, .665, 1), (.44, .755, .7), (.27, .82, .4), (.02, .855, 0))]
    p.loft(R, 'paint', cap0=False, angle=50); p.loft([[(x * .985, y * .985, z - .012) for x, y, z in r][::-1] for r in R[:4]], 'paint', cap0=False, cap1=False, angle=50); p.tube([(0, 0, .85), (0, 0, .92)], .007, 'steel_dark', 4)
