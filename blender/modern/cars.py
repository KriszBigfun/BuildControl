"""Cars and vans: a body skinned over cross-sections along its length, with open wheel arches, pillars, lamps that wrap round the corners, shut lines and spoked wheels."""
import math
import bmesh
from .forge import PI, rrect

def cv(t, P):
    """Smooth curve through points (t, v)."""
    if t <= P[0][0]: return P[0][1]
    for a, b in zip(P, P[1:]):
        if t <= b[0]: u = (t - a[0]) / (b[0] - a[0]); u = u * u * (3 - 2 * u); return a[1] + (b[1] - a[1]) * u
    return P[-1][1]
def strip(p, A, B, m, out, angle=50):
    """Skin between two equally long lines; `out` tells which way it faces."""
    bm = bmesh.new(); a = [bm.verts.new(q) for q in A]; b = [bm.verts.new(q) for q in B]
    for i in range(len(a) - 1): bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    bm.normal_update(); n = [sum(f.normal[k] * f.calc_area() for f in bm.faces) for k in range(3)]
    if n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    p.put(bm, m, 0, 0, angle)

def wheel(p, x, y, r=.33, w=.21, spokes=5, rim='alloy', steel=False):
    """A pair of wheels; x is the outside of the tyre."""
    for s in (-1, 1):
        n = 10 if p.lod else 20; X = lambda d: s * (x - d); R = [[(X(d), y + math.cos(2 * PI * k / n) * q, r + math.sin(2 * PI * k / n) * q) for k in range(n)] for d, q in ((w, r * .62), (w - .01, r * .93), (w - .045, r), (.045, r), (.012, r * .955), (0, r * .86), (.012, r * .72))]
        p.loft(R if s > 0 else [q[::-1] for q in R], 'rubber', cap0=True, cap1=False, angle=60)
        if p.lod: p.cyl((X(.05), y, r), (X(.004), y, r), r * .74, rim, n=20); continue
        a = r * .725; p.loft([[(X(d), y + math.cos(2 * PI * k / n) * q, r + math.sin(2 * PI * k / n) * q) for k in range(n)][::s] for d, q in ((.012, a), (.004, a * .97), (.016, a * .90), (.075, a * .86))], rim, cap0=False, cap1=False, angle=50); p.cyl((X(.09), y, r), (X(.078), y, r), a * .9, 'gloss', n=12)
        if steel: p.cyl((X(.07), y, r), (X(.028), y, r), a * .84, rim, r1=a * .5, n=18); p.cyl((X(.028), y, r), (X(.016), y, r), a * .42, rim, n=14); [p.cyl((X(.030), y + math.cos(q) * a * .62, r + math.sin(q) * a * .62), (X(.047), y + math.cos(q) * a * .62, r + math.sin(q) * a * .62), a * .10, 'gloss', n=6) for q in [2 * PI * k / 8 for k in range(8)]]; continue
        for k in range(spokes):
            q = 2 * PI * k / spokes + .3
            for o in (-.17, .17): c0, c1 = q + o * .55, q + o; p.tube([(X(.030), y + math.cos(c0) * a * .16, r + math.sin(c0) * a * .16), (X(.018), y + math.cos(c1) * a * .93, r + math.sin(c1) * a * .93)], [a * .085, a * .072], rim, 4)
        p.cyl((X(.05), y, r), (X(.014), y, r), a * .20, rim, n=12, bevel=.006); p.cyl((X(.014), y, r), (X(.010), y, r), a * .11, 'gloss', n=10)


class Body:
    """L half length, w half width, S sill, B belt line, R roof line, f0/f1 foot and top of the windscreen, b1/b0 top and foot of the rear window, W wheel positions, r wheel radius."""
    def __init__(s, **k):
        s.L, s.w, s.sill, s.wr, s.nose, s.tail, s.r, s.arch, s.boxy = 2.3, .92, .20, .60, .20, .12, .33, .055, 0.
        for a, b in k.items(): setattr(s, a, b)
    def W(s, y): L = s.L; a = max(0, 1 - (y + L) / .62); b = max(0, 1 - (L - y) / .50); return s.w * (1 - s.nose * a ** 2.6 - s.tail * b ** 2.6)
    def zb(s, y): return cv(y, s.B)
    def low(s, y):
        z = s.sill + .10 * max(0, 1 - (y + s.L) / .30) + .12 * max(0, 1 - (s.L - y) / .34); R = s.r + s.arch
        for q in s.wheels:
            if abs(y - q) < R: z = max(z, s.r + math.sqrt(R * R - (y - q) ** 2) * .985)
        return z
    def g(s, y): return 0 if y <= s.f0 or y >= s.b0 else (y - s.f0) / (s.f1 - s.f0) if y < s.f1 else (s.b0 - y) / (s.b0 - s.b1) if y > s.b1 else 1
    def half(s, y):
        """The right half of the cross-section, from the sill up to the middle of the roof."""
        W, zl, zb, g = s.W(y), s.low(y), s.zb(y), s.g(y); zr = cv(y, s.R); e = s.boxy; h = zb - zl; ease = math.sin(g * PI / 2) ** 1.05 if 0 < g < 1 else g; mix = lambda a, b: (a[0] + (b[0] - a[0]) * ease, a[1] + (b[1] - a[1]) * ease)
        lo = [(W - .055, zl), (W - .010, zl + min(.075, h * .22)), (W, zl + h * .48), (W - .010, zb - min(.13, h * .3)), (W - .026 + .01 * e, zb - min(.035, h * .1)), (W - .072 + .03 * e, zb)]
        up = [mix((W * .80, zb + .016), (s.wr + .012, zr - .055)), mix((W * .66, zb + .026), (s.wr - .045, zr - .012)), mix((W * .36, zb + .036), (s.wr * .52, zr + .010)), mix((0, zb + .040), (0, zr + .018))]; return lo + up
    def ring(s, y, k=1., inset=0.):
        H = s.half(y); H = [(x - inset if x > inset else x, z + (inset if j < 2 else -inset if j > 3 else 0)) for j, (x, z) in enumerate(H)]; return [(-x, y, z) for x, z in H] + [(x, y, z) for x, z in H[-2::-1]]
    def X(s, y, z):
        """Half width of the side of the body at a height."""
        H = s.half(y)[:6]
        for a, b in zip(H, H[1:]):
            if a[1] <= z <= b[1]: t = (z - a[1]) / max(1e-6, b[1] - a[1]); return a[0] + (b[0] - a[0]) * t
        return H[0][0] if z < H[0][1] else H[-1][0]

def car(p, B, key='paint', roof=None, pillars=(), panel=(), quarter=.62, spokes=5, steel=False, grille='wide', lamps='slim', chrome=False, doors=(), rack=False, spoiler=0., cladding=False, plate=True):
    """pillars: (from, to, material) along the side windows; panel: stretches of the side without glass; doors: shut lines."""
    glass = f'cab#{B.zb(0) * 100:.0f},{max(z for _, z in B.R) * 100:.0f},1'; L = B.L; Y = {-L + d for d in (0, .025, .09, .20, .36, .62)} | {L - d for d in (0, .025, .08, .18, .34)} | {B.f0, B.f1, B.b1, B.b0, (B.f0 + B.f1) / 2, (B.b0 + B.b1) / 2}
    for q in B.wheels:
        R = B.r + B.arch; Y |= {q + math.cos(a * PI / (4 if p.lod else 10)) * R * (.9995 if 0 < a < (4 if p.lod else 10) else 1.0) for a in range(5 if p.lod else 11)} | {q - R - .004, q + R + .004}
    if not p.lod:
        Y |= {B.f0 * (1 - t) + B.f1 * t for t in (.25, .75)} | {B.b0 * (1 - t) + B.b1 * t for t in (.25, .75)}; a = B.f1
        while a < B.b1: Y.add(a); a += .30
    for a, b, *_ in (*pillars, *panel): Y |= {a, b}
    Y = sorted(y for y in Y if -L <= y <= L); T = [Y[0]]
    for y in Y[1:]:
        if y - T[-1] > .0035: T.append(y)
    rings = [B.ring(y, inset=.035 if i in (0, len(T) - 1) else .008 if i in (1, len(T) - 2) else 0) for i, y in enumerate(T)]; N = len(rings[0]); J = 9; roof = roof or key
    def mat(i, k, c):
        if i < 0 or i >= len(T) - 1: return key
        j = k if k < J else 2 * J - 1 - k if k < 2 * J else -1; y = c.y; q = B.g(y)
        if j < 0: return 'gloss'
        if j == 0: return 'gloss'
        if j == 1 and cladding: return 'gloss'
        if j < 5: return key
        front, back = B.f0 < y < B.f1, B.b1 < y < B.b0
        if j == 5:
            if q <= 0: return key
            for a, b, m in pillars:
                if a - .001 < y < b + .001: return m
            for a, b in panel:
                if a - .001 < y < b + .001: return key
            return glass if (q > quarter or not (front or back)) else key
        if j >= 7 and (front or back) and q > .02: return glass
        if j == 6: return key if front or back or q <= 0 else roof
        return roof if q >= 1 else key
    p.loft(rings, mat, angle=34); w = B.w
    # front and rear faces
    z0, z1 = B.low(-L) + .03, B.zb(-L); xf = B.W(-L) - .05; f = -L - .003
    if not p.lod or True:
        if grille == 'wide': p.box(-xf * .62, f - .012, z1 - .235, xf * .62, f + .03, z1 - .10, 'gloss', .012); p.box(-xf * .86, f - .010, z0 + .005, xf * .86, f + .03, z0 + .115, 'gloss', .012)
        elif grille == 'tall': p.box(-xf * .46, f - .016, z0 + .10, xf * .46, f + .03, z1 - .07, 'gloss', .02); p.box(-xf * .90, f - .010, z0 + .005, xf * .90, f + .03, z0 + .10, 'gloss', .012)
        elif grille == 'old': p.box(-xf * .66, f - .012, z1 - .22, xf * .66, f + .03, z1 - .06, 'gloss', .008); p.box(-w * .98, -L - .06, z0 + .01, w * .98, -L + .14, z0 + .11, 'chrome', .02); p.box(-w * .97, L - .14, z0 + .03, w * .97, L + .06, z0 + .13, 'chrome', .02)
        elif grille == 'none': p.box(-xf * .80, f - .010, z0 + .005, xf * .80, f + .03, z0 + .12, 'gloss', .012)
    if not p.lod:
        gz = {'wide': (z1 - .225, z1 - .11, .60), 'tall': (z0 + .12, z1 - .09, .44), 'old': (z1 - .21, z1 - .07, .64)}.get(grille)
        if gz: n = 3 if gz[1] - gz[0] < .15 else 6; [p.box(-xf * gz[2], f - .017, z, xf * gz[2], f - .008, z + .006, 'chrome' if chrome else 'steel_dark', 0) for z in [gz[0] + (gz[1] - gz[0]) * (i + .5) / n for i in range(n)]]; p.cyl((0, f - .022, z1 - .16 if grille != 'tall' else z1 - .13), (0, f - .008, z1 - .16 if grille != 'tall' else z1 - .13), .040, 'chrome', n=14, bevel=.004)
        for s in (-1, 1): p.cyl((s * xf * .80, f - .018, z0 + .06), (s * xf * .80, f, z0 + .06), .034, 'head', n=10)
    def wrap(front, za, zb_, inner, reach, m, dz=0.):
        """A lamp that starts beside the middle and runs round the corner."""
        s0 = -1 if front else 1; e = L + .004
        for s in (-1, 1):
            P = [(inner, s0 * e, 0)] + [((B.W(s0 * L) - .040) * 1.0, s0 * e, .25)]; n = 3 if p.lod else 6
            for i in range(1, n + 1): d = reach * (i / n) ** 1.3; P.append((None, s0 * (L - d), .25 + .75 * i / n))
            up, dn = [], []
            for x, y, t in P:
                hi, lo_ = zb_ + dz * t, za + (zb_ - za) * .55 * t ** 2 + dz * t
                for z, Q in ((hi, up), (lo_, dn)): Q.append((s * (x if x is not None else B.X(y, z) + .005), y, z))
            strip(p, dn, up, m, (s * .3, s0, 0))
    hz = B.zb(-L)
    if lamps == 'round':
        for s in (-1, 1): p.cyl((s * xf * .82, f - .022, hz - .13), (s * xf * .82, f + .02, hz - .13), .088, 'chrome', n=18, bevel=.006); p.cyl((s * xf * .82, f - .030, hz - .13), (s * xf * .82, f - .018, hz - .13), .072, 'head', n=16, bevel=.006)
        for s in (-1, 1): p.box(s * w * .74 - .07, L - .02, B.zb(L) - .28, s * w * .74 + .07, L + .012, B.zb(L) - .10, 'tail', .01)
    else:
        a, b = (.150, .035) if lamps == 'slim' else (.20, .035); wrap(True, hz - a, hz - b, xf * (.60 if grille == 'wide' else .52), .34 if lamps == 'slim' else .30, 'head', .035); rz = B.zb(L); wrap(False, rz - .185, rz - .055, w * .34, .26, 'tail', .0)
        if not p.lod: p.box(-w * .34, L - .01, rz - .105, w * .34, L + .006, rz - .085, 'tail', 0)
    w = B.W(0) - .12; p.quad([(-w, -L + .12, .19), (-w, L - .12, .19), (w, L - .12, .19), (w, -L + .12, .19)], 'gloss')      # underside, needed for the shadow
    rz = B.zb(L); r0 = B.low(L); p.box(-w * .70, L - .06, r0 - .01, w * .70, L + .008, r0 + .12, 'gloss', .015)
    if plate: p.box(-.26, f - .022, z0 + .13, .26, f, z0 + .235, 'pvc', .004); p.box(-.26, L - .02, r0 + .17, .26, L + .012, r0 + .275, 'pvc', .004)
    if plate and not p.lod: p.box(-.262, f - .0235, z0 + .13, -.225, f - .02, z0 + .235, '#2459c9', 0); p.box(.225, L, r0 + .17, .262, L + .0135, r0 + .275, '#2459c9', 0)
    # wheels
    for y in B.wheels: wheel(p, B.W(y) - .012, y, B.r, .215, spokes, 'alloy' if not steel else 'steel', steel)
    # sides
    mz = B.zb(B.f0 + .3)
    for s in (-1, 1):
        y = B.f0 + (B.f1 - B.f0) * .62; x = B.X(y, B.zb(y) - .001); p.loft([[(s * (x + .055 + a * .5), y + q * .055 + .02, mz + .075 + b * .5) for a, b in ((-.10, -.055), (.13, -.07), (.15, .05), (-.08, .085))][::s] for q in (1, .3, -.8)] , key, angle=70); p.box(s * (x + .06) - .075, y + .074, mz + .045, s * (x + .06) + .075, y + .080, mz + .12, 'carglass', 0)
        if p.lod: continue
        p.tube([(s * (x - .02), y + .03, mz + .01), (s * (x + .02), y + .03, mz + .055)], .012, 'gloss', 5)
        for d in doors:
            yy = d; Z = [B.low(yy) + .02 + (B.zb(yy) - B.low(yy) - .02) * i / 5 for i in range(6)]; p.tube([(s * (B.X(yy, z) + .0005), yy, z) for z in Z], .0045, 'gloss', 4)
        for a, b in zip(doors, doors[1:]):
            z = B.zb(b - .2) - .105; p.box(s * (B.X(b - .16, z) + .010) - .012, b - .24, z - .011, s * (B.X(b - .16, z) + .010) + .012, b - .08, z + .011, 'chrome' if chrome else key, .006); p.tube([(s * (B.X(a, B.low(a) + .03) + .0005), a, B.low(a) + .03), (s * (B.X(b, B.low(b) + .03) + .0005), b, B.low(b) + .03)], .004, 'gloss', 4) if B.low(a) < B.sill + .05 and B.low(b) < B.sill + .05 else None
        E = [B.f0 + .10 + (B.b0 - B.f0 - .16) * i / 12 for i in range(13)]; p.tube([(s * (B.half(q)[5][0] + .002), q, B.zb(q) + .003) for q in E], .0075, 'chrome' if chrome else 'gloss', 4)
        for a, b in ((B.f1 - .02, B.b1 + .02),): p.tube([(s * (B.half(q)[6][0] + .003), q, B.half(q)[6][1]) for q in [a + (b - a) * i / 8 for i in range(9)]], .007, 'gloss', 4)
        p.tube([(s * .10, B.f0 + .02, B.zb(B.f0) + .050), (s * .52 * B.w, B.f0 + .10, B.zb(B.f0) + .085)], .007, 'gloss', 4)
        if rack: p.tube([(s * (B.wr - .03), B.f1 + .10, B.half(B.f1 + .1)[7][1] + .005), (s * (B.wr - .03), B.f1 + .16, B.half(B.f1 + .2)[7][1] + .055), (s * (B.wr - .03), B.b1 - .16, B.half(B.b1 - .2)[7][1] + .055), (s * (B.wr - .03), B.b1 - .06, B.half(B.b1 - .06)[7][1] + .005)], .013, 'steel', 5)
        p.tube([(s * B.w * .55, L - .12, r0 + .01), (s * B.w * .55, L + .03, r0 + .01)], .026, 'chrome', 8)
    if spoiler: y = B.b1; z = cv(y, B.R); p.loft([[(x, y + a, z + b + (.012 if abs(x) < .3 else 0)) for a, b in ((-.02, .012), (spoiler, -.004), (spoiler, -.024), (0, -.02))] for x in (-B.wr * .96, -.3, .3, B.wr * .96)], key, angle=50)
    if not p.lod: q = B.b1 - .16; z = B.half(q)[9][1]; p.side([(q - .05, z - .01), (q + .10, z - .01), (q + .09, z + .035), (q + .05, z + .045)], -.018, .018, 'gloss', .008)

SPEC = {
    'hatch': dict(L=2.0, w=.89, wheels=(-1.24, 1.26), f0=-.98, f1=-.30, b1=1.30, b0=1.86, wr=.585, B=[(-2.0, .74), (-1.88, .82), (-1.0, .925), (0, .925), (1.3, .985), (1.9, .99), (2.0, .95)], R=[(-.98, .92), (-.30, 1.415), (.35, 1.475), (1.30, 1.415), (1.86, 1.02)], tail=.10),
    'city': dict(L=1.78, w=.83, wheels=(-1.13, 1.17), f0=-.98, f1=-.42, b1=1.30, b0=1.72, wr=.55, r=.30, B=[(-1.78, .76), (-1.67, .85), (-1.0, .94), (0, .95), (1.4, .99), (1.78, .95)], R=[(-.98, .94), (-.42, 1.43), (.3, 1.51), (1.30, 1.47), (1.72, 1.05)], tail=.10),
    'sedan': dict(L=2.32, w=.915, wheels=(-1.42, 1.38), f0=-.98, f1=-.24, b1=.92, b0=1.62, wr=.575, B=[(-2.32, .72), (-2.19, .80), (-1.0, .905), (0, .915), (1.6, .975), (2.2, .985), (2.32, .94)], R=[(-.98, .90), (-.24, 1.385), (.30, 1.44), (.92, 1.385), (1.62, 1.0)]),
    'kombi': dict(L=2.32, w=.915, wheels=(-1.42, 1.38), f0=-.98, f1=-.26, b1=1.72, b0=2.18, wr=.585, B=[(-2.32, .72), (-2.19, .80), (-1.0, .905), (0, .915), (1.6, .97), (2.2, .975), (2.32, .94)], R=[(-.98, .90), (-.26, 1.395), (.35, 1.455), (1.72, 1.41), (2.18, 1.02)], tail=.09),
    'suv': dict(L=2.30, w=.955, wheels=(-1.40, 1.40), f0=-1.02, f1=-.38, b1=1.68, b0=2.12, wr=.635, r=.375, sill=.27, arch=.065, B=[(-2.30, .90), (-2.18, .985), (-1.05, 1.07), (0, 1.075), (1.6, 1.13), (2.2, 1.13), (2.30, 1.08)], R=[(-1.02, 1.07), (-.38, 1.60), (.30, 1.675), (1.68, 1.61), (2.12, 1.18)], tail=.08),
    'mpv': dict(L=2.35, w=.94, wheels=(-1.46, 1.46), f0=-1.36, f1=-.62, b1=1.98, b0=2.27, wr=.655, r=.34, B=[(-2.35, .82), (-2.22, .91), (-1.4, 1.0), (0, 1.02), (1.8, 1.05), (2.35, 1.0)], R=[(-1.36, 1.02), (-.62, 1.64), (.2, 1.74), (1.98, 1.69), (2.27, 1.12)], tail=.07),
    'coupe': dict(L=2.22, w=.93, wheels=(-1.36, 1.32), f0=-.78, f1=-.08, b1=.62, b0=1.72, wr=.54, r=.345, B=[(-2.22, .63), (-2.08, .71), (-1.0, .83), (0, .845), (1.4, .93), (2.1, .92), (2.22, .88)], R=[(-.78, .84), (-.08, 1.25), (.25, 1.285), (.62, 1.255), (1.72, .95)], nose=.24, tail=.14),
    'oldie': dict(L=2.0, w=.80, wheels=(-1.22, 1.20), f0=-.80, f1=-.42, b1=.98, b0=1.36, wr=.60, r=.295, arch=.05, nose=.05, tail=.05, boxy=1., sill=.24, B=[(-2.0, .80), (-1.9, .85), (-.8, .885), (0, .895), (1.4, .895), (1.9, .87), (2.0, .82)], R=[(-.80, .90), (-.42, 1.385), (.2, 1.42), (.98, 1.385), (1.36, .92)]),
    'van': dict(L=2.68, w=1.0, wheels=(-1.70, 1.62), f0=-2.02, f1=-1.18, b1=2.56, b0=2.66, wr=.90, r=.345, sill=.24, nose=.10, tail=.03, boxy=1., B=[(-2.68, .92), (-2.55, 1.03), (-2.0, 1.16), (-1.2, 1.18), (2.68, 1.18)], R=[(-2.02, 1.18), (-1.18, 2.18), (-.5, 2.33), (2.56, 2.33), (2.66, 1.4)]),
    'pickup': dict(L=2.62, w=.95, wheels=(-1.62, 1.55), f0=-1.18, f1=-.58, b1=.60, b0=.76, wr=.635, r=.385, sill=.30, arch=.065, B=[(-2.62, .96), (-2.5, 1.04), (-1.2, 1.09), (0, 1.10), (.76, 1.10), (2.5, 1.09), (2.62, 1.05)], R=[(-1.18, 1.10), (-.58, 1.67), (0, 1.735), (.60, 1.70), (.76, 1.14)], tail=.04),
}
def B(k): return Body(**SPEC[k])
def hatch(p): car(p, B('hatch'), pillars=((.28, .36, 'gloss'), (1.16, 1.34, 'paint')), doors=(-.80, .32, 1.02), spoiler=.10)
def city(p): car(p, B('city'), pillars=((.40, .50, 'gloss'), (1.10, 1.34, 'paint')), doors=(-.84, .44), spokes=4, steel=True, grille='none', lamps='big')
def sedan(p): car(p, B('sedan'), pillars=((.24, .32, 'gloss'), (1.10, 1.5, 'paint')), doors=(-.82, .28, 1.10), chrome=True, spokes=6)
def kombi(p): car(p, B('kombi'), pillars=((.24, .32, 'gloss'), (1.18, 1.27, 'gloss'), (1.86, 2.1, 'paint')), doors=(-.82, .28, 1.12), rack=True, spokes=7, chrome=True)
def suv(p): car(p, B('suv'), pillars=((.26, .34, 'gloss'), (1.16, 1.25, 'gloss'), (1.78, 2.0, 'paint')), doors=(-.86, .30, 1.10), grille='tall', cladding=True, rack=True, spokes=6, spoiler=.12)
def mpv(p): car(p, B('mpv'), pillars=((-.10, -.02, 'gloss'), (1.02, 1.12, 'gloss'), (1.94, 2.1, 'paint')), doors=(-1.12, -.06, 1.06), grille='wide', spokes=5)
def coupe(p): car(p, B('coupe'), pillars=((.62, .86, 'paint'),), doors=(-.62, .66), grille='none', spokes=7, quarter=.5)
def oldie(p): car(p, B('oldie'), pillars=((.24, .32, 'paint'), (.96, 1.2, 'paint')), doors=(-.62, .28, 1.02), grille='old', lamps='round', chrome=True, steel=True)
def pickup(p):
    q = B('pickup'); car(p, q, pillars=((.02, .10, 'gloss'),), doors=(-1.0, .06, .74), grille='tall', cladding=True, spokes=6)
    p.box(-.70, .84, 1.075, .70, 2.50, 1.150, 'gloss', .01); [p.tube([(s * .66, .84, 1.17), (s * .60, 1.0, 1.52), (s * .60, 1.02, 1.55)], .030, 'gloss', 6) for s in (-1, 1)]; p.tube([(-.60, 1.02, 1.55), (.60, 1.02, 1.55)], .030, 'gloss', 6)
def van(p, key='paint', stripe=None, beacon=False):
    b = B('van'); car(p, b, key, pillars=((-.42, -.34, 'gloss'),), panel=((-.34, 2.66),), doors=(-1.62, -.36, .86), grille='wide', lamps='big', steel=True, cladding=False)
    for s in (-1, 1):
        x = lambda y, z: s * (b.X(y, z) + .004)
        if not p.lod: p.box(s * 1.0 - .008, -.30, 1.095, s * 1.0 + .008, 2.52, 1.115, 'gloss', 0); p.box(s * .955 - .006, -.22, 1.30, s * .955 + .006, .80, 1.31, 'gloss', 0)
        if stripe: Y = [-1.2 + i * .47 for i in range(9)]; strip(p, [(x(y, .72), y, .72) for y in Y], [(x(y, .92), y, .92) for y in Y], stripe, (s, 0, 0))
    if not p.lod: p.box(-.004, 2.64, .45, .004, 2.69, 2.2, 'gloss', 0); p.box(-.30, 2.655, 1.45, -.06, 2.695, 1.95, 'carglass', .01); p.box(.06, 2.655, 1.45, .30, 2.695, 1.95, 'carglass', .01)
    if beacon: p.box(-.70, -.95, 2.32, .70, -.70, 2.36, 'gloss', .02); [p.box(q * .40 - .28, -.94, 2.355, q * .40 + .28, -.71, 2.47, 'glow_cool', .035) for q in (-1, 1)]
def taxi(p): car(p, B('sedan'), '#f5b81c', pillars=((.24, .32, 'gloss'), (1.10, 1.5, '#f5b81c')), doors=(-.82, .28, 1.10), spokes=6); p.box(-.26, .22, 1.455, .26, .40, 1.60, 'glow_warm', .035); [p.box(s * .918 - .004, -.62 + .17 * i, .60 + .055 * (i % 2), s * .918 + .004, -.45 + .17 * i, .655 + .055 * (i % 2), '#1d2024', 0) for s in (-1, 1) for i in range(9) if not p.lod]
def police(p):
    b = B('kombi'); car(p, b, '#f1f3f5', pillars=((.24, .32, 'gloss'), (1.18, 1.27, 'gloss'), (1.86, 2.1, '#f1f3f5')), doors=(-.82, .28, 1.12), spokes=5, steel=True)
    for s in (-1, 1): Y = [-.92 + i * .235 for i in range(9)]; strip(p, [(s * (b.X(y, .52) + .004), y, .52) for y in Y], [(s * (b.X(y, .70) + .004), y, .70) for y in Y], '#2459c9', (s, 0, 0)); p.box(s * .58 - .1, -2.05, .895, s * .58 + .1, -1.2, .899, '#2459c9', 0) if False else None
    p.box(-.54, .02, 1.45, .54, .22, 1.50, 'gloss', .02); [p.box(s * .32 - .20, .025, 1.495, s * .32 + .20, .215, 1.58, 'glow_cool', .03) for s in (-1, 1)]
CARS = {'hatch': hatch, 'city': city, 'sedan': sedan, 'kombi': kombi, 'suv': suv, 'mpv': mpv, 'coupe': coupe, 'oldie': oldie, 'pickup': pickup, 'taxi': taxi, 'police': police, 'van': van}
