"""Cars and vans: a body skinned over cross-sections along its length, with open wheel arches, pillars, lamps that wrap round the corners, shut lines and spoked wheels."""
import math
import bmesh
from .forge import PI, rrect

def cv(t, P):
    """Smooth curve through points (t, v) that never swings past them."""
    n = len(P)
    if t <= P[0][0]: return P[0][1]
    if t >= P[-1][0]: return P[-1][1]
    D = [(P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]) for i in range(n - 1)]; M = [D[0]] + [0 if a * b <= 0 else 2 * a * b / (a + b) for a, b in zip(D, D[1:])] + [D[-1]]
    i = next(k for k in range(n - 1) if t <= P[k + 1][0]); h = P[i + 1][0] - P[i][0]; u = (t - P[i][0]) / h
    return P[i][1] * (1 + 2 * u) * (1 - u) ** 2 + h * M[i] * u * (1 - u) ** 2 + P[i + 1][1] * u * u * (3 - 2 * u) + h * M[i + 1] * u * u * (u - 1)
def sheet(p, G, m, out, angle=50):
    """Skin over a grid of points; `out` tells which way it faces; m: material or f(row, column)."""
    bm = bmesh.new(); V = [[bm.verts.new(q) for q in r] for r in G]; K = {}
    for i in range(len(V) - 1):
        for k in range(len(V[0]) - 1): K[bm.faces.new((V[i][k], V[i][k + 1], V[i + 1][k + 1], V[i + 1][k]))] = (i, k)
    bm.normal_update(); n = [sum(f.normal[c] * f.calc_area() for f in bm.faces) for c in range(3)]
    if n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    p.put(bm, (lambda f: m(*K[f])) if callable(m) else m, 0, 0, angle)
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
        n = 10 if p.lod else 26; X = lambda d: s * (x - d); P = lambda d, q, a: (X(d), y + math.cos(a) * q, r + math.sin(a) * q); ring = lambda d, q, c=n: [P(d, q, 2 * PI * k / c) for k in range(c)]
        R = [ring(d, q) for d, q in (((w, r * .62), (w - .012, r * .95), (w - .04, r), (.04, r), (.010, r * .95), (0, r * .86), (.012, r * .74)) if not p.lod else ((w, r * .62), (w - .03, r), (.03, r), (.0, r * .86), (.012, r * .74)))]
        p.loft(R if s > 0 else [q[::-1] for q in R], 'rubber', cap0=True, cap1=False, angle=60)
        if p.lod: p.cyl((X(.05), y, r), (X(.004), y, r), r * .76, rim, n=20); continue
        a = r * .745; p.loft([ring(d, q)[::s] for d, q in ((.012, a), (.003, a * .975), (.012, a * .925), (.085, a * .88))], rim, cap0=False, cap1=False, angle=50); p.cyl((X(.12), y, r), (X(.10), y, r), a * .92, 'gloss', n=14)
        if steel: p.loft([ring(d, q, 20)[::s] for d, q in ((.050, a * .90), (.030, a * .74), (.022, a * .52), (.030, a * .34), (.020, a * .28))], rim, cap0=False, cap1=True, angle=60); [p.cyl(P(.040, a * .74, q), P(.020, a * .74, q), a * .085, 'gloss', n=6) for q in [2 * PI * k / 9 for k in range(9)]]; continue
        p.cyl((X(.095), y, r), (X(.080), y, r), a * .66, 'steel', n=18); p.cyl((X(.098), y - a * .52, r + a * .10), (X(.055), y - a * .52, r + a * .10), a * .20, 'steel_dark', n=8)      # brake disc and caliper
        for k in range(spokes):
            q = 2 * PI * k / spokes + .3
            for o in ((-.13, .13) if spokes > 5 else (-.19, .19)):
                bm = bmesh.new(); V = []
                for d, rr, t, h in ((.022, .15, o * .55, .10), (.030, .52, o * .85, .070), (.012, .95, o * 1.05, .060)): c = q + t; V.append([bm.verts.new(P(d + e, a * rr, c + f * h / rr)) for f, e in ((-1, .020), (-.6, 0), (.6, 0), (1, .020))])
                for A, B_ in zip(V, V[1:]):
                    for m in range(3): bm.faces.new((A[m], A[m + 1], B_[m + 1], B_[m])[::-s])
                p.put(bm, rim, 0, 0, 40)
        p.loft([ring(d, q, 14)[::s] for d, q in ((.060, a * .24), (.016, a * .22), (.010, a * .17))], rim, cap0=False, cap1=True, angle=50); p.cyl((X(.012), y, r), (X(.007), y, r), a * .11, 'gloss', n=12)


class Body:
    """L half length, w half width, B belt line and bonnet, R roof line, f0/f1 foot and top of the windscreen, b1/b0 top and foot of the rear window, wheels, r wheel radius,
    bow: how far the front corners sit back, rake: how far the top of the front does."""
    def __init__(s, **k):
        s.L, s.w, s.sill, s.wr, s.nose, s.tail, s.r, s.arch, s.boxy, s.bow, s.rake, s.stern, s.lean, s.round = 2.3, .92, .20, .60, .13, .08, .345, .050, 0., .15, .10, .10, .05, .085
        for a, b in k.items(): setattr(s, a, b)
    def W(s, y): L = s.L; a = max(0, 1 - (y + L) / .95); b = max(0, 1 - (L - y) / .85); return s.w * (1 - s.nose * a ** 2.2 - s.tail * b ** 2.2)
    def zb(s, y): return cv(y, s.B)
    def bend(s, v):
        """Bows the flat ends in plan and leans them in side view."""
        x, y, z = v
        for e, bow, rake, top in ((-1, s.bow, s.rake, s.zb(-s.L + .1)), (1, s.stern, s.lean, s.zb(s.L - .1))):
            d = (y + s.L) if e < 0 else (s.L - y); f = max(0, 1 - d / .62) ** 2 * (1 + 2 * d / .62) if d > 0 else 1.
            if f <= 0: continue
            t = max(0, (z - .46) / max(.2, top - .46)); u = max(0, (.42 - z) / .22); y += -e * f * (bow * min(1.2, abs(x) / s.w) ** 2.5 + rake * t * t + .05 * u * u)
        return (x, y, z)
    def low(s, y):
        z = s.sill + .07 * max(0, 1 - (y + s.L) / .45) + .10 * max(0, 1 - (s.L - y) / .45); R = s.r + s.arch
        for q in s.wheels:
            if abs(y - q) < R: z = max(z, s.r + math.sqrt(R * R - (y - q) ** 2) * .985)
        return z
    def g(s, y): return 0 if y <= s.f0 or y >= s.b0 else (y - s.f0) / (s.f1 - s.f0) if y < s.f1 else (s.b0 - y) / (s.b0 - s.b1) if y > s.b1 else 1
    def half(s, y):
        """The right half of the cross-section, from the sill up to the middle of the roof: eight points of the flank, two of the side window, the roof rail and the roof."""
        W, zl, zb, g = s.W(y), s.low(y), s.zb(y), s.g(y); e = s.boxy; H = zb - s.sill; q = 1 - e * .6; N = 7
        F = [(.070 * q, 0), (.020 * q, .035), (.004, .20), (.019 * q, .40), (0, .655), (.007, .83), (.030, .955), (.066 - .03 * e, 1)]; lo = []
        for i, (d, f) in enumerate(F): lo.append((W - d, min(zb - .004 * (N - i), max(s.sill + H * f, zl + (0, .018, .030, .042, .054, .066, .078, .09)[i])) if i < N else zb))
        yr = min(max(y, s.f1), s.b1); zr = cv(yr, s.R); t = g + .30 * g * (1 - g) if 0 < g < 1 else g; X0 = W - F[7][0]; wr = s.wr
        hood = [(X0 - .010, zb + .010), (X0 * .86, zb + .026), (X0 * .73, zb + .036), (X0 * .50, zb + .043), (X0 * .25, zb + .047), (0, zb + .048)]
        cab = [((X0 + wr) / 2 + .020, zb + (zr - .06 - zb) * .5), (wr + .016, zr - .062), (wr - .032, zr - .016), (wr * .72, zr + .002), (wr * .38, zr + .012), (0, zr + .016)]
        return lo + [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) for a, b in zip(hood, cab)]
    def inset(s, y):
        d = min(y + s.L, s.L - y); r = s.round; return r * (1 - math.sqrt(max(0, 1 - (1 - d / r) ** 2))) if d < r else 0.
    def ring(s, y):
        k = s.inset(y); H = s.half(y); mid = (H[0][1] + H[7][1]) / 2; h = max(.05, H[7][1] - H[0][1]); return [(max(0, x - k * min(1, x / .3)), z - k * max(-1, min(1, (z - mid) / h * 2.2)) * .8) for x, z in H]
    def X(s, y, z):
        """Half width of the side of the body at a height."""
        H = s.ring(y)[:8]
        for a, b in zip(H, H[1:]):
            if a[1] <= z <= b[1]: t = (z - a[1]) / max(1e-6, b[1] - a[1]); return a[0] + (b[0] - a[0]) * t
        return H[0][0] if z < H[0][1] else H[-1][0]
    def at(s, x, y, z): return s.bend((x, y, z))

def car(p, B, key='paint', roof=None, pillars=(), panel=(), quarter=.55, spokes=5, steel=False, grille='wide', lamps='slim', chrome=False, doors=(), rack=False, spoiler=0., cladding=False, plate=True):
    """pillars: (from, to, material) along the side windows; panel: stretches of the side without glass; doors: shut lines."""
    glass = f'cab#{B.zb(0) * 100:.0f},{max(z for _, z in B.R) * 100:.0f},1'; L = B.L; lod = p.lod; e = B.round; J = 13; roof = roof or key
    D = (0, .06, .22, .5, 1.) if not lod else (0, .25, 1.); Y = {-L + e * d for d in D} | {L - e * d for d in D} | {B.f0, B.f1, B.b1, B.b0}; na = 4 if lod else 12
    for q in B.wheels: R = B.r + B.arch; Y |= {q + math.cos(a * PI / na) * R * (.9995 if 0 < a < na else 1.) for a in range(na + 1)} | {q - R - .004, q + R + .004}
    n = 2 if lod else 5; Y |= {B.f0 + (B.f1 - B.f0) * i / n for i in range(n)} | {B.b0 + (B.b1 - B.b0) * i / n for i in range(n)}; a = -L + .2
    while a < L - .15: Y.add(a); a += .45 if lod else .17
    for a, b, *_ in (*pillars, *panel): Y |= {a, b}
    keep = {B.f0, B.f1, B.b1, B.b0, -L, L} | {q for a in (*pillars, *panel) for q in a[:2]} | {q + d for q in B.wheels for d in (-B.r - B.arch - .004, B.r + B.arch + .004, -B.r - B.arch, B.r + B.arch)}; T = []
    for y in sorted(y for y in Y if -L <= y <= L):
        if not T or y - T[-1] > .012: T.append(y)
        elif y in keep and T[-1] not in keep: T[-1] = y
        elif y in keep and y - T[-1] > .0035: T.append(y)
    pick = (0, 2, 4, 6, 7, 9, 10, 11, 13) if lod else tuple(range(J + 1))
    def mat(i, j):
        y = (T[i] + T[i + 1]) / 2; k = pick[j]; q = B.g(y); front, back = B.f0 < y < B.f1, B.b1 < y < B.b0
        if k < 2: return 'gloss' if k == 0 or cladding else key
        if k < 4 and cladding: return 'gloss'
        if k < 7: return key
        if k < 9:
            if q <= 0: return key
            for a, b, m in pillars:
                if a - .001 < y < b + .001: return m
            for a, b in panel:
                if a - .001 < y < b + .001: return key
            return glass if (q > quarter or not (front or back)) else ('gloss' if front and q > .02 else key)
        if k == 9: return key
        if back and any(a - .001 < y < b + .02 for a, b in panel): return key
        if (front or back) and q > .02: return glass
        return roof if q >= 1 else key
    H = [B.ring(y) for y in T]
    for s in (-1, 1): sheet(p, [[B.at(s * h[k][0], y, h[k][1]) for k in pick] for y, h in zip(T, H)], mat, (s, 0, .4), 34)
    for y, h, o in ((T[0], H[0], -1), (T[-1], H[-1], 1)): sheet(p, [[B.at(h[k][0] * c, y, h[k][1]) for c in ((-1, -.75, -.4, 0, .4, .75, 1) if not lod else (-1, -.5, 0, .5, 1))] for k in pick], key, (0, o, 0), 50)
    # the ends: grille, intakes, number plates
    def pane(e_, x0, x1, z0, z1, m, up=.004, n=6, mid=None, rows=1, angle=50):
        """A patch lying on the front (-1) or the back (1); up: how far it stands off."""
        n = max(1, n // 2) if lod else n; mid = (z0 + z1) / 2 if mid is None else mid; G = []
        for r in range(rows + 1): z = z0 + (z1 - z0) * r / rows; G.append([(lambda q: (q[0], q[1] + e_ * up, q[2]))(B.at(x0 + (x1 - x0) * i / n, e_ * L, z)) for i in range(n + 1)])
        sheet(p, G, m, (0, e_, 0), angle)
    zf, zr_ = H[0][7][1], H[-1][7][1]; fl, rl = H[0][0][1], H[-1][0][1]; xf, xr = H[0][4][0], H[-1][4][0]
    G = {'wide': (-xf * .60, xf * .60, zf - .150, zf - .045), 'tall': (-xf * .50, xf * .50, fl + .20, zf - .050), 'old': (-xf * .66, xf * .66, zf - .19, zf - .035)}.get(grille)
    if G:
        x0, x1, z0, z1 = G; pane(-1, x0, x1, z0, z1, 'gloss', .006)
        if not lod:
            k = 3 if z1 - z0 < .16 else 6; [pane(-1, x0 + .02, x1 - .02, z0 + (z1 - z0) * (i + .72) / (k + .4), z0 + (z1 - z0) * (i + .72) / (k + .4) + .008, 'chrome' if chrome else 'steel_dark', .011) for i in range(k)]
            for a, b, c, d in ((x0 - .008, x1 + .008, z1 - .003, z1 + .010), (x0 - .008, x1 + .008, z0 - .010, z0 + .003)): pane(-1, a, b, c, d, 'chrome' if chrome or grille == 'old' else 'gloss', .012)
            zc = (z0 + z1) / 2 if grille != 'tall' else z1 - .08; q = B.at(0, -L, zc); p.cyl((0, q[1] - .022, zc), (0, q[1] - .004, zc), .042, 'chrome', n=16, bevel=.005)
    if grille != 'old':
        pane(-1, -xf * .66, xf * .66, fl + .035, fl + .125, 'gloss', .006); pane(1, -xr * .82, xr * .82, rl + .005, rl + .105, 'gloss', .006)
        if not lod:
            for s in (-1, 1): a, b = sorted((s * xf * .70, s * xf * .93)); pane(-1, a, b, fl + .045, fl + .150, 'gloss', .007, 2); q = B.at(s * xf * .81, -L, fl + .10); (p.cyl((q[0], q[1] - .016, q[2]), (q[0], q[1], q[2]), .032, 'head', n=12) if zf - fl > .40 else None)
            [pane(-1, -xf * .64, xf * .64, fl + .06 + .03 * i, fl + .066 + .03 * i, 'steel_dark', .010) for i in range(2)]
    else:
        for e_, z, w in ((-1, fl + .10, B.W(-L) + .02), (1, rl + .10, B.W(L) + .02)): p.tube([(-w, e_ * (L - .34), z), (-w, e_ * (L - .10), z), (-w * .90, e_ * (L + .015), z), (0, e_ * (L + .045), z), (w * .90, e_ * (L + .015), z), (w, e_ * (L - .10), z), (w, e_ * (L - .34), z)], .055, 'chrome', 8)
    def wrap(e_, za, zb_, inner, reach, m, up=.005, rise=0., taper=.45, part=(0., 1.)):
        """A patch that starts beside the middle and runs round the corner; part: which stretch of it."""
        k = B.round; W = [H[0], H[-1]][e_ > 0][4][0]; line = [(inner + (W - inner) * t, 0.) for t in (0, .35, .7, 1)] + [(None, k * d) for d in (.10, .30, .62, 1.)] + [(None, k + (reach - k) * t) for t in (.25, .5, .75, 1)]; Q = [(None, None)]
        cum = [0.]
        for a, b in zip(line, line[1:]): cum.append(cum[-1] + (math.hypot((b[0] or W) - (a[0] or W), b[1] - a[1]) if a[0] is not None and b[0] is not None else max(.01, b[1] - a[1])))
        S = cum[-1]; n = len(line); keep_ = [i for i in range(n) if part[0] - 1e-6 <= cum[i] / S <= part[1] + 1e-6]
        if lod: keep_ = keep_[::2] + ([keep_[-1]] if len(keep_) % 2 == 0 else [])
        for s in (-1, 1):
            G = []
            for h in (0, 1):
                row = []
                for i in keep_:
                    x, d = line[i]; t = cum[i] / S; z = (za + (zb_ - za) * taper * t ** 1.6 if h == 0 else zb_) + rise * t; y = e_ * (L - d); X = x if x is not None else B.X(y, z); q = B.at(X, y, z); c = min(1, max(0, (cum[i] - (W - inner) * .75) / (k * 2))); row.append((s * (q[0] + up * c), q[1] + e_ * up * (1 - c * .8), q[2]))
                G.append(row)
            sheet(p, G, m, (s * .5, e_, 0), 60)
    if lamps == 'round':
        for s in (-1, 1):
            q = B.at(s * xf * .80, -L, zf - .12); p.cyl((q[0], q[1] - .030, q[2]), (q[0], q[1] + .02, q[2]), .092, 'chrome', n=20, bevel=.010); p.cyl((q[0], q[1] - .038, q[2]), (q[0], q[1] - .026, q[2]), .074, 'head', n=18, bevel=.006); q = B.at(s * xr * .80, L, zr_ - .14); p.box(q[0] - .07, q[1] - .02, q[2] - .09, q[0] + .07, q[1] + .014, q[2] + .09, 'tail', .012)
            if not lod: p.box(q[0] - .06, q[1] + .010, q[2] - .02, q[0] + .06, q[1] + .017, q[2] + .012, '#e8892b', .004)
    else:
        h = .098 if lamps == 'slim' else .135; za, zb_ = zf - .035 - h, zf - .032; inner = xf * (.63 if grille == 'wide' else .54); reach = .40 if lamps == 'slim' else .34
        if lod: wrap(-1, za, zb_, inner, reach, 'head', .006, .035)
        else:
            wrap(-1, za, zb_, inner, reach, 'gloss', .005, .035); wrap(-1, zb_ - .022, zb_ - .006, inner + .01, reach - .04, 'head', .010, .035, 1.)      # dark glass with a bright line and two lenses
            for i, x in enumerate((.70, .84)):
                for s in (-1, 1): q = B.at(s * xf * x, -L, za + h * .42 + .010 * i); p.cyl((q[0], q[1] - .014 , q[2]), (q[0], q[1] + .01, q[2]), h * .27, 'chrome', n=14); p.cyl((q[0], q[1] - .018, q[2]), (q[0], q[1] - .010, q[2]), h * .21, 'head', n=12)
        z1 = zr_ - .050; z0 = z1 - (.115 if lamps == 'slim' else .17); wrap(1, z0, z1, xr * .40, .30, 'tail' if lod else '#4d0a0e', .006, .0, .30)
        if not lod: wrap(1, z1 - .034, z1 - .010, xr * .42, .27, 'tail', .009, 0, 1.); [pane(1, *sorted((s * xr * a, s * xr * b)), z0 + .016, z1 - .046, m, .010, 2) for s in (-1, 1) for a, b, m in ((.45, .60, 'pvc'), (.63, .90, 'tail'))]; pane(1, -xr * .40, xr * .40, z1 - .030, z1 - .012, 'tail', .007)
    w = B.W(0) - .12; p.quad([(-w, -L + .20, .19), (-w, L - .20, .19), (w, L - .20, .19), (w, -L + .20, .19)], 'gloss')      # underside, needed for the shadow
    if plate:
        for e_, z in ((-1, fl + (.105 if grille == 'wide' else .13)), (1, (rl + .16) if lamps == 'round' or B.boxy else rl + .20)):
            y = B.at(0, e_ * L, z + .055)[1]; a, b = sorted((y + e_ * .016, y - e_ * .02)); p.box(-.26, a, z, .26, b, z + .108, 'pvc', .004)
            if not lod: x = .262 * e_; a, b = sorted((x, x - e_ * .038)); c, d = sorted((y + e_ * .0175, y)); p.box(a, c, z, b, d, z + .108, '#2459c9', 0); [p.box(-.16 + .055 * i, c, z + .025, -.125 + .055 * i, d, z + .082, '#20242a', 0) for i in range(7) if i != 3]
    for y in B.wheels: wheel(p, B.W(y) - .010, y, B.r, .225, spokes, 'alloy' if not steel else 'steel', steel)
    # wheel houses and lips
    for y in B.wheels:
        R = B.r + B.arch; A = [PI * i / na for i in range(na + 1)]; f = math.asin(min(.9, max(0, (B.r - B.sill) / R))); A = [-f + (PI + 2 * f) * i / na for i in range(na + 1)]
        for s in (-1, 1):
            P = lambda x, q, a: (s * x, y + math.cos(a) * q, B.r + math.sin(a) * q); xo = [B.X(y + math.cos(a) * R * .9995, max(B.sill, B.r + math.sin(a) * R) + .012) for a in A]
            sheet(p, [[P(x - .006, R, a) for x, a in zip(xo, A)], [P(B.W(y) - .30, R, a) for a in A]], 'rubber', (0, 0, -1), 60)
            if lod: continue
            sheet(p, [[P(B.W(y) - .30, R, a) for a in A], [P(B.W(y) - .30, .02, a) for a in A]], 'rubber', (s, 0, 0)); b = .062 if cladding else .026; o = .016 if cladding else .009
            sheet(p, [[P(x - .012, R - .004, a) for x, a in zip(xo, A)], [P(x + o, R + .004, a) for x, a in zip(xo, A)], [P(B.X(y + math.cos(a) * (R + b), max(B.sill, B.r + math.sin(a) * (R + b))) + (o if cladding else .001), R + b, a) for a in A]] + ([[P(B.X(y + math.cos(a) * (R + b), max(B.sill, B.r + math.sin(a) * (R + b))) - .004, R + b + .006, a) for a in A]] if cladding else []), 'gloss' if cladding else key, (s, 0, .3), 60)
    # sides
    mz = B.zb(B.f0 + .3); my = B.f0 + (B.f1 - B.f0) * .62; mx = B.X(my, B.zb(my) - .001)
    for s in (-1, 1):
        p.loft([[(s * (mx + .060 + a * .5), my + q * .055 + .02, mz + .078 + b * .5) for a, b in ((-.10, -.060), (.06, -.085), (.15, -.045), (.15, .045), (.06, .080), (-.09, .070))][::s] for q in (1, .55, -.35, -.9)], key, angle=60); p.box(s * (mx + .064) - .078, my + .074, mz + .042, s * (mx + .064) + .078, my + .080, mz + .118, 'chrome', 0)
        if lod: continue
        p.tube([(s * (mx - .02), my + .03, mz + .01), (s * (mx + .03), my + .03, mz + .050)], .014, 'gloss', 5); O = lambda y, z, u=.0006: B.at(s * (B.X(y, z) + u), y, z)
        for d in doors: Z = [B.low(d) + .02 + (B.zb(d) - B.low(d) - .02) * i / 7 for i in range(8)]; p.tube([O(d, z) for z in Z], .0042, 'gloss', 4)
        for a, b in zip(doors, doors[1:]):
            z = B.zb(b - .2) - .115; p.box(s * (B.X(b - .16, z) + .012) - .011, b - .25, z - .012, s * (B.X(b - .16, z) + .012) + .011, b - .07, z + .012, 'chrome' if chrome else key, .007); p.box(s * B.X(b - .16, z) - .004, b - .23, z - .022, s * B.X(b - .16, z) + .004, b - .09, z + .014, 'gloss', 0)
            if B.low(a) < B.sill + .05 and B.low(b) < B.sill + .05: p.tube([O(a + (b - a) * i / 4, B.sill + .05) for i in range(5)], .004, 'gloss', 4)
        E = [B.f0 + .12 + (B.b0 - B.f0 - .20) * i / 16 for i in range(17)]; p.tube([(s * (B.half(q)[7][0] + .002), q, B.zb(q) + .003) for q in E], .0075, 'chrome' if chrome else 'gloss', 4)
        a, b = B.f1 - .02, B.b1 + .02; p.tube([(s * (B.half(q)[9][0] + .003), q, B.half(q)[9][1]) for q in [a + (b - a) * i / 10 for i in range(11)]], .007, 'chrome' if chrome else 'gloss', 4)
        h = lambda y, x: B.half(y)[8][1] - .002 + .036 * (1 - x / B.w) if False else None
        def hood(y, f): H_ = B.half(y); X_ = H_[7][0] * f; return next(((a_[0] + (b_[0] - a_[0]) * ((X_ - a_[0]) / (b_[0] - a_[0] or 1)), a_[1] + (b_[1] - a_[1]) * ((X_ - a_[0]) / (b_[0] - a_[0] or 1))) for a_, b_ in zip(H_[7:], H_[8:]) if b_[0] <= X_ <= a_[0]), (X_, H_[8][1]))
        if B.f0 + L > .5: p.tube([B.at(s * hood(q, .88)[0], q, hood(q, .88)[1] + .0006) for q in [B.f0 - .03 + (-L + .16 - B.f0 + .03) * i / 7 for i in range(8)]], .004, 'gloss', 4)
        if L - B.b0 > .3: p.tube([B.at(s * hood(q, .90)[0], q, hood(q, .90)[1] + .0006) for q in [B.b0 + .02 + (L - .06 - B.b0 - .02) * i / 4 for i in range(5)]], .004, 'gloss', 4)
        y = B.f0 + .035; z = B.half(y)[13][1]; p.tube([(s * .08 + .06, y - .02, z + .006), (s * .30 + .06, y + .055, B.half(y + .055)[12][1] + .010), (s * .56 * B.w + .02, y + .11, B.half(y + .11)[11][1] + .008)], .008, 'gloss', 4)      # wipers
        if rack: x = B.wr - .06; p.tube([(s * x, B.f1 + .10, B.half(B.f1 + .1)[10][1] + .002), (s * x, B.f1 + .18, B.half(B.f1 + .2)[10][1] + .050), (s * x, B.b1 - .20, B.half(B.b1 - .2)[10][1] + .050), (s * x, B.b1 - .08, B.half(B.b1 - .08)[10][1] + .002)], .014, 'steel', 6)
        q = B.at(s * B.w * .55, L, rl + .03); p.tube([(q[0], q[1] - .14, q[2]), (q[0], q[1] + .012, q[2])], .028, 'chrome', 10)
    if spoiler: y = B.b1; z = cv(y, B.R); p.loft([[(x, y + a, z + b + (.012 if abs(x) < .3 else 0)) for a, b in ((-.02, .012), (spoiler, -.004), (spoiler, -.024), (0, -.02))] for x in (-B.wr * .94, -.3, .3, B.wr * .94)], key, angle=50)
    if not lod: q = B.b1 - .16; z = B.half(q)[13][1]; p.side([(q - .05, z - .01), (q + .10, z - .01), (q + .09, z + .035), (q + .05, z + .045)], -.018, .018, 'gloss', .008)

SPEC = {
    'hatch': dict(L=2.0, w=.89, wheels=(-1.24, 1.26), f0=-.98, f1=-.30, b1=1.30, b0=1.86, wr=.585, B=[(-2.0, .74), (-1.88, .82), (-1.0, .925), (0, .925), (1.3, .985), (1.9, .99), (2.0, .95)], R=[(-.98, .92), (-.30, 1.415), (.35, 1.475), (1.30, 1.415), (1.86, 1.02)], tail=.10),
    'city': dict(L=1.78, w=.83, wheels=(-1.13, 1.17), f0=-.98, f1=-.42, b1=1.30, b0=1.72, wr=.55, r=.30, B=[(-1.78, .76), (-1.67, .85), (-1.0, .94), (0, .95), (1.4, .99), (1.78, .95)], R=[(-.98, .94), (-.42, 1.43), (.3, 1.51), (1.30, 1.47), (1.72, 1.05)], tail=.10),
    'sedan': dict(L=2.32, w=.915, wheels=(-1.42, 1.38), f0=-.98, f1=-.24, b1=.92, b0=1.62, wr=.575, B=[(-2.32, .72), (-2.19, .80), (-1.0, .905), (0, .915), (1.6, .975), (2.2, .985), (2.32, .94)], R=[(-.98, .90), (-.24, 1.385), (.30, 1.44), (.92, 1.385), (1.62, 1.0)]),
    'kombi': dict(L=2.32, w=.915, wheels=(-1.42, 1.38), f0=-.98, f1=-.26, b1=1.72, b0=2.18, wr=.585, B=[(-2.32, .72), (-2.19, .80), (-1.0, .905), (0, .915), (1.6, .97), (2.2, .975), (2.32, .94)], R=[(-.98, .90), (-.26, 1.395), (.35, 1.455), (1.72, 1.41), (2.18, 1.02)], tail=.09),
    'suv': dict(L=2.30, w=.955, wheels=(-1.40, 1.40), f0=-1.02, f1=-.38, b1=1.68, b0=2.12, wr=.635, r=.375, sill=.27, arch=.065, B=[(-2.30, .90), (-2.18, .985), (-1.05, 1.07), (0, 1.075), (1.6, 1.13), (2.2, 1.13), (2.30, 1.08)], R=[(-1.02, 1.07), (-.38, 1.60), (.30, 1.675), (1.68, 1.61), (2.12, 1.18)], tail=.08),
    'mpv': dict(L=2.35, w=.94, wheels=(-1.46, 1.46), f0=-1.36, f1=-.62, b1=1.98, b0=2.27, wr=.655, r=.34, B=[(-2.35, .82), (-2.22, .91), (-1.4, 1.0), (0, 1.02), (1.8, 1.05), (2.35, 1.0)], R=[(-1.36, 1.02), (-.62, 1.64), (.2, 1.74), (1.98, 1.69), (2.27, 1.12)], tail=.07),
    'coupe': dict(L=2.22, w=.93, wheels=(-1.36, 1.32), f0=-.78, f1=-.08, b1=.62, b0=1.72, wr=.54, r=.345, B=[(-2.22, .63), (-2.08, .71), (-1.0, .83), (0, .845), (1.4, .93), (2.1, .92), (2.22, .88)], R=[(-.78, .84), (-.08, 1.25), (.25, 1.285), (.62, 1.255), (1.72, .95)], nose=.24, tail=.14),
    'oldie': dict(L=2.0, w=.80, wheels=(-1.22, 1.20), f0=-.80, f1=-.42, b1=.98, b0=1.36, wr=.60, r=.295, arch=.05, nose=.05, tail=.05, boxy=1., sill=.24, B=[(-2.0, .80), (-1.9, .85), (-.8, .885), (0, .895), (1.4, .895), (1.9, .87), (2.0, .82)], R=[(-.80, .90), (-.42, 1.385), (.2, 1.42), (.98, 1.385), (1.36, .92)]),
    'van': dict(L=2.68, w=1.0, wheels=(-1.70, 1.62), f0=-2.02, f1=-1.18, b1=2.56, b0=2.66, wr=.90, r=.345, sill=.24, nose=.10, tail=.02, boxy=1., stern=.0, lean=.0, round=.05, B=[(-2.68, .92), (-2.55, 1.03), (-2.0, 1.16), (-1.2, 1.18), (2.68, 1.18)], R=[(-2.02, 1.18), (-1.18, 2.18), (-.5, 2.33), (2.56, 2.33), (2.66, 1.4)]),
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
