"""Road tiles, street furniture, vegetation and vehicles.

Road tiles are 20 x 20 m: 12 m carriageway (two lanes plus parking) and 4 m
pavements, so any two neighbouring tiles line up. Straight tiles run along Y.
"""
import math
import random
from .buildings import leaf
from .core import MB, Vector, railing, text

T, C, K = 10.0, 6.0, .15                                             # half tile, half carriageway, kerb height


def mark(mb, x0, y0, x1, y1, mat="paint_white", z=.006):
    mb.face([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], mat)


def pavement(mb, x0, y0, x1, y1, kerb=""):
    """Paved area; kerb lists the edges that carry a kerbstone (l r f k)."""
    w = .16
    a0, a1 = x0 + w * ("l" in kerb), x1 - w * ("r" in kerb)
    b0, b1 = y0 + w * ("f" in kerb), y1 - w * ("k" in kerb)
    mb.face([(a0, b0, K - .005), (a1, b0, K - .005), (a1, b1, K - .005), (a0, b1, K - .005)], "pavers")
    for e, q in dict(l=(x0, y0, a0, y1), r=(a1, y0, x1, y1), f=(x0, y0, x1, b0), k=(x0, b1, x1, y1)).items():
        if e in kerb:
            horizontal = e in "fk"
            L = (x1 - x0) if horizontal else (y1 - y0)
            n = max(1, round(L))
            for i in range(n):
                g = .006
                if horizontal:
                    mb.box(q[0] + L * i / n + g, q[1], -.05, q[0] + L * (i + 1) / n - g, q[3], K, "concrete", skip="b")
                else:
                    mb.box(q[0], q[1] + L * i / n + g, -.05, q[2], q[1] + L * (i + 1) / n - g, K, "concrete", skip="b")


def drain(mb, x, y):
    mb.box(x - .2, y - .3, 0, x + .2, y + .3, .008, "manhole", skip="b")
    for i in range(6):
        mark(mb, x - .15, y - .25 + i * .09, x + .15, y - .21 + i * .09, "black", .01)


def manhole(mb, x, y, r=.34):
    mb.cyl(x, y, 0, .008, r, "manhole", n=24)
    mb.cyl(x, y, .008, .010, r * .82, "steel_dark", n=24)


def base(mb):
    mb.face([(-T, -T, 0), (T, -T, 0), (T, T, 0), (-T, T, 0)], "asphalt")


def zebra(mb, y, half=C, depth=3.0):
    n = int(2 * half / 1.0)
    for i in range(n):
        x = -half + (i + .5) * 2 * half / n
        mark(mb, x - .25, y - depth / 2, x + .25, y + depth / 2)
    for s in (-1, 1):                                                # tactile strip on the pavement
        mb.box(s * (half + .45) - .2, y - depth / 2, K - .01, s * (half + .45) + .2, y + depth / 2, K + .006, "tactile", skip="b")


def road_straight(crossing=False, parking=True, seed=0):
    mb = MB("ut_atkelo" if crossing else "ut_egyenes", seed)
    base(mb)
    pavement(mb, -T, -T, -C, T, "r"), pavement(mb, C, -T, T, T, "l")
    for i in range(5):
        y = -T + 1 + i * 4
        if not (crossing and abs(y + 1) < 3.2):
            mark(mb, -.06, y, .06, y + 2)
    if parking:
        for s in (-1, 1):
            x = s * (C - 2.3)
            for y in (-T, -T + 5, 0, 5, T - .1):
                if not (crossing and abs(y) < 5):
                    mark(mb, min(x, s * C), y, max(x, s * C), y + .1)
            if not crossing:
                for i in range(10):
                    mark(mb, x - .05, -T + i * 2, x + .05, -T + i * 2 + 1)
    drain(mb, C - .25, 6), drain(mb, -C + .25, -4), manhole(mb, 1.8, -5.2)
    if crossing:
        zebra(mb, 0)
        for s in (-1, 1):
            mark(mb, min(0, -s * C) + (0.1 if s < 0 else 0), s * 2.6 - .2, max(0, -s * C), s * 2.6 + .2) if False else None
            mark(mb, 0 if s < 0 else -C + 2.3, s * 2.5 - .2, C - 2.3 if s < 0 else 0, s * 2.5 + .2)
    return mb


def corner(mb, sx, sy, r=2.6):
    """Pavement corner at (sx*T, sy*T) with a rounded kerb."""
    n, cx, cy = 10, sx * (C + r), sy * (C + r)
    arc = [(cx - sx * r * math.cos(t), cy - sy * r * math.sin(t)) for t in [math.pi / 2 * i / n for i in range(n + 1)]]
    poly = [(sx * C, sy * T)] + arc + [(sx * T, sy * C), (sx * T, sy * T)]
    if sx * sy > 0:
        pass
    z = K - .005
    pts = [(*p, z) for p in poly]
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(poly, poly[1:] + poly[:1]))
    mb.face(pts if area > 0 else pts[::-1], "pavers")
    edge = [(sx * C, sy * T)] + arc + [(sx * T, sy * C)]
    for a, b in zip(edge, edge[1:]):
        if math.dist(a, b) < .01:
            continue
        ins = lambda p: (p[0] + (cx - p[0]) * .16 / r, p[1] + (cy - p[1]) * .16 / r) if p in arc else None
        ia = ins(a) or (a[0] + (sx * .16 if a[0] == sx * C else 0), a[1] + (sy * .16 if a[1] == sy * C else 0))
        ib = ins(b) or (b[0] + (sx * .16 if b[0] == sx * C else 0), b[1] + (sy * .16 if b[1] == sy * C else 0))
        q = [(*a, -.02), (*b, -.02), (*b, K), (*a, K)]
        t = [(*a, K), (*b, K), (*ib, K), (*ia, K)]
        flip = sx * sy > 0
        mb.face(q if flip else q[::-1], "concrete"), mb.face(t if flip else t[::-1], "concrete")


def road_cross(arms="NESW", seed=0):
    """Junction. arms lists the open sides; a missing one becomes a T junction."""
    mb = MB("ut_keresztezodes" if len(arms) == 4 else "ut_t_csomopont", seed)
    base(mb)
    for sx in (-1, 1):
        for sy in (-1, 1):
            corner(mb, sx, sy)
    for k, rot in dict(S=0, E=90, N=180, W=270).items():
        with mb.at(rot=rot):
            if k in arms:
                zebra(mb, -T + 1.7, C, 2.4)
                mark(mb, .1, -T + .05, C - .2, -T + .35)
            else:
                pavement(mb, -C, -T, C, -C, "k")
    manhole(mb, 1.5, 1.2), drain(mb, 5.7, 5.2) if False else None
    return mb


def road_curve(seed=0):
    """90 degree bend joining the -Y and -X sides."""
    mb = MB("ut_kanyar", seed)
    n, z = 24, K - .005
    P = lambda r, t: (-T + r * math.cos(t), -T + r * math.sin(t))
    ts = [math.pi / 2 * i / n for i in range(n + 1)]

    def ring(r0, r1, h, mat, t0=0, t1=n):
        for a, b in zip(ts[t0:t1], ts[t0 + 1:t1 + 1]):
            q = [(*P(r0, a), h), (*P(r1, a), h), (*P(r1, b), h), (*P(r0, b), h)]
            mb.face(q if r0 > 0 else q[1:], mat)
    mb.face([(-T, -T, -.03), (T, -T, -.03), (T, T, -.03), (-T, T, -.03)], "asphalt")
    ring(4, 16, 0, "asphalt"), ring(0, 3.84, z, "pavers"), ring(3.84, 4, K, "concrete"), ring(16, 16.16, K, "concrete"), ring(16.16, 20, z, "pavers")
    for r, out in ((4, 1), (16, -1)):
        for a, b in zip(ts, ts[1:]):
            q = [(*P(r, a), -.02), (*P(r, b), -.02), (*P(r, b), K), (*P(r, a), K)]
            mb.face(q if out > 0 else q[::-1], "concrete")
    out = [P(20, t) for t in ts]
    mb.face([(T, -T, z)] + [(*p, z) for p in []] + [(T, T, z)] + [(*p, z) for p in out[::-1]], "grass")
    for i in range(0, n, 4):
        for a, b in zip(ts[i:i + 2], ts[i + 1:i + 3]):
            mb.face([(*P(9.94, a), .006), (*P(10.06, a), .006), (*P(10.06, b), .006), (*P(9.94, b), .006)], "paint_white")
    return mb


def road_avenue(seed=0):
    """32 m wide boulevard with tram tracks in a planted median."""
    mb = MB("ut_sugarut", seed)
    W = 16
    mb.face([(-W, -T, 0), (W, -T, 0), (W, T, 0), (-W, T, 0)], "asphalt")
    pavement(mb, -W, -T, -W + 4, T, "r"), pavement(mb, W - 4, -T, W, T, "l"), pavement(mb, -3.6, -T, 3.6, T, "lr")
    mb.face([(-3.4, -T, K + .002), (3.4, -T, K + .002), (3.4, T, K + .002), (-3.4, T, K + .002)], "grass")
    for c in (-1.7, 1.7):
        for s in (-.72, .72):
            mb.box(c + s - .04, -T, K, c + s + .04, T, K + .03, "steel", skip="b"), mb.box(c + s - .16, -T, K, c + s + .16, T, K + .012, "concrete", skip="b")
    for s in (-1, 1):
        for i in range(5):
            mark(mb, s * 7.8 - .06, -T + 1 + i * 4, s * 7.8 + .06, -T + 3 + i * 4)
        mark(mb, s * 3.9 - .06, -T, s * 3.9 + .06, T), mark(mb, s * 11.75 - .06, -T, s * 11.75 + .06, T)
        drain(mb, s * 11.7, 4), arrow(mb, s * 5.9, -s * 6, 0 if s > 0 else 180)
    return mb


def arrow(mb, x, y, rot):
    with mb.at(x, y, 0, rot):
        mark(mb, -.08, -1.5, .08, .6)
        mb.face([(-.35, .5, .006), (.35, .5, .006), (0, 1.5, .006)], "paint_white")


# --- street furniture -----------------------------------------------------

def lamp(h=8.0, arms=1, seed=0):
    mb = MB("utcai_lampa", seed)
    mb.cyl(0, 0, 0, .9, .13, "steel_dark", r1=.10, n=12), mb.cyl(0, 0, .9, h, .075, "steel_dark", r1=.05, n=12)
    for s in ((1,) if arms == 1 else (1, -1)):
        pts = [(0, 0, h - .1), (s * .35, 0, h + .28), (s * .95, 0, h + .42), (s * 1.6, 0, h + .44)]
        for a, b in zip(pts, pts[1:]):
            mb.tube(a, b, .04, "steel_dark", n=8)
        x0, x1 = sorted((s * 1.4, s * 2.2))
        mb.box(x0, -.15, h + .40, x1, .15, h + .50, "steel_dark"), mb.box(x0 + .06, -.11, h + .385, x1 - .06, .11, h + .40, "lamp")
    return mb


def lamp_classic(seed=0):
    mb = MB("kandelaber", seed)
    for r0, r1, a, b in ((.24, .22, 0, .3), (.16, .11, .3, 1.1), (.13, .13, 1.1, 1.2), (.065, .05, 1.2, 3.7), (.10, .10, 3.65, 3.75)):
        mb.cyl(0, 0, a, b, r0, "frame_green", r1=r1, n=14)
    mb.tube((-.6, 0, 3.4), (.6, 0, 3.4), .025, "frame_green")
    for x in (-.6, .6, 0):
        z = 3.45 if x else 3.8
        mb.cyl(x, 0, z, z + .06, .09, "frame_green", n=10), mb.sphere(x, 0, z + .22, .17, "lamp"), mb.cyl(x, 0, z + .37, z + .48, .07, "frame_green", r1=.01, n=10)
    return mb


def traffic_light(green=True, seed=0):
    mb = MB("kozlekedesi_lampa", seed)
    mb.cyl(0, 0, 0, 5.6, .08, "steel_dark", r1=.06, n=12), mb.tube((0, 0, 5.45), (-4.2, 0, 5.75), .05, "steel_dark")

    def head(x, z):
        mb.box(x - .17, -.16, z, x + .17, .10, z + 1.0, "black")
        for i, m in enumerate(("tl_green" if green else "frame_green", "tl_amber", "steel_dark" if green else "tl_red")):
            zz = z + .19 + i * .31
            mb.stack.append(mb.stack[-1])
            mb.tube((x, -.15, zz), (x, -.172, zz), .105, m, n=16), mb.tube((x, -.16, zz + .06), (x, -.32, zz + .05), .11, "black", n=10) if False else mb.box(x - .13, -.32, zz + .10, x + .13, -.16, zz + .125, "black")
            mb.stack.pop()
    head(0, 2.6), head(-3.9, 5.0)
    return mb


def bench(seed=0):
    mb = MB("pad", seed)
    for x in (-.75, .75):
        mb.box(x - .03, -.25, 0, x + .03, .25, .06, "steel_dark"), mb.box(x - .03, -.05, 0, x + .03, .05, .42, "steel_dark"), mb.box(x - .03, -.25, .38, x + .03, .25, .43, "steel_dark")
        mb.tube((x, .22, .42), (x, .36, .88), .028, "steel_dark")
    for i in range(5):
        mb.box(-.95, -.25 + i * .10, .43, .95, -.17 + i * .10, .47, "wood_warm")
    for i in range(3):
        mb.box(-.95, .245 + i * .04, .55 + i * .12, .95, .275 + i * .04, .64 + i * .12, "wood_warm")
    return mb


def bin_(seed=0):
    mb = MB("szemetes", seed)
    mb.cyl(0, 0, .05, .85, .24, "steel_dark", n=18), mb.cyl(0, 0, .85, .92, .27, "frame_green", n=18), mb.cyl(0, 0, .92, 1.05, .2, "frame_green", r1=.05, n=18)
    return mb


def hydrant(seed=0):
    mb = MB("tuzcsap", seed)
    mb.cyl(0, 0, 0, .08, .16, "red", n=14), mb.cyl(0, 0, .08, .6, .10, "red", n=14), mb.sphere(0, 0, .6, .115, "red", n=12, m=6)
    mb.tube((-.19, 0, .45), (.19, 0, .45), .055, "red", n=10), mb.tube((0, 0, .42), (0, -.18, .42), .065, "steel", n=10), mb.cyl(0, 0, .7, .77, .03, "steel", n=6)
    return mb


def bollard(seed=0):
    mb = MB("pollerek", seed)
    mb.cyl(0, 0, 0, .9, .06, "steel_dark", n=12), mb.cyl(0, 0, .74, .82, .063, "paint_white", n=12, cap=False), mb.sphere(0, 0, .9, .06, "steel_dark", n=10, m=6)
    return mb


def bus_stop(seed=0):
    mb = MB("buszmegallo", seed)
    for x in (-2, 0, 2):
        mb.box(x - .04, .62, 0, x + .04, .70, 2.5, "steel_dark")
    for x in (-2, 2):
        mb.box(x - .04, -.70, 0, x + .04, -.62, 2.5, "steel_dark") if x > 0 else None
    for a, b in ((-1.94, -.06), (.06, 1.94)):
        mb.face([(a, .66, .25), (b, .66, .25), (b, .66, 2.35), (a, .66, 2.35)], "glass_rail")
    mb.face([(2, -.6, .25), (2, .6, .25), (2, .6, 2.35), (2, -.6, 2.35)], "glass_rail")
    mb.box(-2.25, -.95, 2.5, 2.25, .85, 2.6, "steel_dark"), mb.box(-1.8, -.5, 2.485, 1.8, -.4, 2.5, "strip")
    mb.box(-1.5, .25, .45, 1.2, .55, .5, "wood_warm")
    for x in (-1.3, 1):
        mb.box(x - .03, .3, 0, x + .03, .5, .45, "steel_dark")
    mb.box(1.45, -.62, .5, 2.6, -.52, 2.2, "steel_dark") if False else mb.box(1.93, -.55, .4, 2.07, .55, 2.0, "steel_dark")
    for s in (1.925, 2.075):
        mb.box(s - .003, -.48, .5, s + .003, .48, 1.9, "sign_warm")
    mb.cyl(-2.9, -.5, 0, 2.9, .04, "steel_dark", n=10), mb.box(-3.2, -.52, 2.35, -2.6, -.48, 2.9, "blue"), text(mb, "BUSZ", -2.9, -.52, 2.55, .2, "white", .01)
    return mb


def bike_rack(seed=0):
    mb = MB("biciklitarolo", seed)
    for i in range(5):
        x = -1.6 + i * .8
        pts = [(x, -.35, 0), (x, -.35, .7), (x, -.2, .85), (x, .2, .85), (x, .35, .7), (x, .35, 0)]
        for a, b in zip(pts, pts[1:]):
            mb.tube(a, b, .025, "steel", n=8)
    return mb


# --- vegetation -----------------------------------------------------------

def tree(h=9, spread=3.4, leaves=9500, mats=("leaf_a", "leaf_b", "leaf_c"), grate=False, seed=0, name="fa"):
    mb = MB(f"{name}_{seed}", seed)
    r, tips = mb.r, []

    def grow(p, d, L, rad, lvl):
        n = 3 if lvl else 4
        for i in range(n):
            q = p + d * (L / n)
            r2 = rad * (.88 if lvl else .92)
            mb.tube(p, q, rad, "bark", r1=r2, n=max(4, 9 - 2 * lvl))
            p, rad = q, r2
            d = (d + Vector((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-.1, .5))) * (.10 + .05 * lvl)).normalized()
            if lvl >= 2:
                tips.append(p.copy())
        if lvl == 3 or rad < .012:
            return
        k = 5 if lvl == 0 else 4
        off = r.uniform(0, 6.28)
        for i in range(k):
            a = off + i * 6.283 / k + r.uniform(-.35, .35)
            tilt = r.uniform(.55, 1.05) if lvl == 0 else r.uniform(.4, .95)
            t = d.orthogonal().normalized()
            s = d.cross(t)
            nd = (d * math.cos(tilt) + (t * math.cos(a) + s * math.sin(a)) * math.sin(tilt) + Vector((0, 0, .12))).normalized()
            grow(p, nd, L * r.uniform(.55, .78) * (spread / 3.4 if lvl == 0 else 1), rad * .62, lvl + 1)
        if lvl == 0:
            grow(p, d, L * .75, rad * .75, 1)
    grow(Vector((0, 0, 0)), Vector((0, 0, 1)), h * .36, h * .022, 0)
    mb.cyl(0, 0, 0, .3, h * .034, "bark", r1=h * .022, n=10, cap=False)
    zs = [p.z for p in tips]
    lo, hi = min(zs), max(zs)
    for _ in range(leaves):
        p = r.choice(tips)
        g = lambda: max(-.8, min(.8, r.gauss(0, .36)))
        z = p.z + g() * .8
        t = (z - lo) / (hi - lo + .01)
        m = mats[1] if r.random() < t * .75 else mats[0] if r.random() < .6 else mats[2]
        leaf(mb, p.x + g(), p.y + g(), z, r.uniform(.13, .22), m)
    if grate:
        mb.box(-.8, -.8, 0, .8, .8, .02, "soil", skip="b")
        for i in range(10):
            mb.box(-.8, -.8 + i * .165, .02, .8, -.74 + i * .165, .045, "steel_dark", skip="b")
    return mb


def conifer(h=11, seed=0):
    mb = MB(f"fenyo_{seed}", seed)
    r = mb.r
    mb.cyl(0, 0, 0, h * .95, h * .018, "bark", r1=.02, n=8)
    layers = int(h * 3.2)
    for i in range(layers):
        t = i / layers
        z, R = h * (.10 + .88 * t), h * .22 * (1 - t) ** .85 + .12
        for k in range(int(6 + 7 * (1 - t))):
            a = r.uniform(0, 6.283)
            L = R * r.uniform(.8, 1.1)
            dx, dy = math.cos(a), math.sin(a)
            for q in range(int(4 + L * 5)):
                s = (q + .6) / (4 + L * 5) * L
                leaf(mb, dx * s + r.uniform(-.1, .1), dy * s + r.uniform(-.1, .1), z - s * .30 + r.uniform(-.06, .06), r.uniform(.14, .22), "pine" if r.random() < .8 else "leaf_c")
    return mb


# --- vehicles -------------------------------------------------------------

CARS = {   # length, half width, (y, hood height) profile from front to rear, cabin (y0,y1 bottom; y0,y1 top), roof height
    "sedan": (4.6, .90, [(-2.3, .50), (-2.22, .66), (-1.9, .75), (-.95, .88), (0, .92), (1.1, .94), (2.0, .90), (2.25, .82), (2.3, .55)], (-1.0, 1.55, -.22, .85), 1.44),
    "hatch": (4.1, .89, [(-2.05, .50), (-1.98, .68), (-1.7, .79), (-.95, .92), (0, .96), (1.2, .98), (1.85, .97), (2.0, .85), (2.05, .55)], (-1.05, 1.95, -.35, 1.5), 1.50),
    "suv": (4.6, .95, [(-2.3, .55), (-2.24, .82), (-1.95, .93), (-.95, 1.04), (0, 1.07), (1.2, 1.09), (2.1, 1.08), (2.26, .95), (2.3, .6)], (-1.05, 2.18, -.42, 1.75), 1.70),
    "van": (5.3, 1.0, [(-2.65, .55), (-2.58, .86), (-2.3, 1.02), (-1.75, 1.18), (0, 1.22), (1.5, 1.22), (2.5, 1.22), (2.62, 1.18), (2.65, .6)], (-1.95, 2.60, -1.15, 2.5), 2.15),
}


def car(kind="sedan", paint="car_grey", seed=0):
    L, W, prof, (b0, b1, t0, t1), H = CARS[kind]
    mb = MB(f"auto_{kind}_{paint[4:]}", seed)
    zb = .20
    rings = []
    for i, (y, z) in enumerate(prof):
        e = min(1, .80 + .20 * min(i, len(prof) - 1 - i) / 1.6)
        w = W * e
        rings.append([(0, y, zb), (w * .86, y, zb), (w * .97, y, zb + .10), (w, y, zb + (z - zb) * .45), (w * .985, y, zb + (z - zb) * .78), (w * .90, y, z - .025), (w * .72, y, z), (0, y, z + .035)])
    for a, b in zip(rings, rings[1:]):
        for i in range(7):
            m = "black" if i < 2 else paint
            mb.face([a[i], a[i + 1], b[i + 1], b[i]][::-1], m, smooth=True)
            f = lambda p: (-p[0], p[1], p[2])
            mb.face([f(a[i]), f(a[i + 1]), f(b[i + 1]), f(b[i])], m, smooth=True)
    for rg, fl in ((rings[0], 0), (rings[-1], 1)):
        pts = rg + [(-p[0], p[1], p[2]) for p in rg[1:-1]][::-1]
        mb.face(pts[::-1] if fl else pts, paint)
    # cabin
    hood = lambda y: next((z0 + (z1 - z0) * (y - y0) / (y1 - y0) for (y0, z0), (y1, z1) in zip(prof, prof[1:]) if y0 <= y <= y1), prof[-1][1])
    wb, wt, n = W * .885, W * .70, 6
    st = []
    for i in range(n + 1):
        u = i / n
        yb, yt = b0 + (b1 - b0) * u, t0 + (t1 - t0) * u
        crown = .035 * math.sin(math.pi * u)
        st.append((yb, hood(yb) - .02, yt, H - .03 + crown))
    for s in (-1, 1):
        for (ya, za, yta, zta), (yb, zb2, ytb, ztb) in zip(st, st[1:]):
            q = [(s * wb, ya, za), (s * wb, yb, zb2), (s * wt, ytb, ztb), (s * wt, yta, zta)]
            mb.face(q if s > 0 else q[::-1], "car_glass", smooth=True)
        glassless = kind == "van"
        for u0, u1 in [(0, .03), (.42, .47), (.97, 1)] + ([(.47, 1)] if glassless else [(.80, .84)] if kind != "sedan" else []):   # pillars
            pt = lambda u, k: (s * ((wb + (wt - wb) * k) + .006), (b0 + (b1 - b0) * u) * (1 - k) + (t0 + (t1 - t0) * u) * k, (hood(b0 + (b1 - b0) * u) - .02) * (1 - k) + (H - .02) * k)
            q = [pt(u0, 0), pt(u1, 0), pt(u1, 1), pt(u0, 1)]
            mb.face(q if s > 0 else q[::-1], paint)
    for i, sg in ((0, -1), (-1, 1)):
        y, z, yt, zt = st[i]
        q = [(-wb, y, z), (wb, y, z), (wt, yt, zt), (-wt, yt, zt)]
        mb.face(q if sg < 0 else q[::-1], "car_glass" if not (kind == "van" and sg > 0) else paint)
    for (ya, za, yta, zta), (yb, zb2, ytb, ztb) in zip(st, st[1:]):
        for x0, x1, dz0, dz1 in ((-wt - .012, -wt * .6, 0, .035), (-wt * .6, wt * .6, .035, .035), (wt * .6, wt + .012, .035, 0)):
            mb.face([(x0, yta, zta + dz0), (x1, yta, zta + dz1), (x1, ytb, ztb + dz1), (x0, ytb, ztb + dz0)], paint, smooth=True)
    # wheels, arches, lights, trim
    R = .33 if kind in ("sedan", "hatch") else .37
    for y in (-L * .30, L * .295):
        for s in (-1, 1):
            mb.tube((s * (W - .25), y, R), (s * (W + .004), y, R), R + .055, "black", n=22)
            mb.tube((s * (W - .22), y, R), (s * (W + .014), y, R), R, "tire", n=22)
            mb.tube((s * (W - .1), y, R), (s * (W + .020), y, R), R * .66, "steel", n=18)
            mb.tube((s * (W - .1), y, R), (s * (W + .024), y, R), R * .16, "steel_dark", n=8)
            for k in range(5):
                a = k * 1.2566 + .3
                p = (s * (W + .022), y + math.cos(a) * R * .42, R + math.sin(a) * R * .42)
                mb.tube(p, (p[0] + s * .003, p[1], p[2]), R * .13, "steel_dark", n=8)
    zf, zr = prof[1][1], prof[-2][1]
    for s in (-1, 1):
        x0, x1 = sorted((s * W * .42, s * W * .80))
        mb.box(x0, -L / 2 - .012, zf - .13, x1, -L / 2 + .25, zf - .02, "head"), mb.box(x0, L / 2 - .25, zr - .16, x1, L / 2 + .012, zr - .04, "tail")
        mb.box(min(s * W * .93, s * (W + .14)), b0 + .30, hood(b0) + .02, max(s * W * .93, s * (W + .14)), b0 + .42, hood(b0) + .17, paint)
        for y in (-.02, (b0 + b1) / 2 + .55):
            mb.box(min(s * W, s * (W + .02)), y, hood(0) - .17, max(s * W, s * (W + .02)), y + .16, hood(0) - .14, "chrome")
    mb.box(-W * .38, -L / 2 - .015, .42, W * .38, -L / 2 + .1, .60, "black"), mb.box(-.26, -L / 2 - .025, .34, .26, -L / 2, .44, "white"), mb.box(-.26, L / 2, .55, .26, L / 2 + .02, .65, "white")
    return mb


def bus(paint="bus_blue", seed=0):
    mb = MB("busz", seed)
    L, W, H = 12, 1.27, 3.05
    mb.box(-W, -L / 2, .30, W, L / 2, 1.15, paint, skip="b"), mb.box(-W, -L / 2, 2.55, W, L / 2, H, paint)
    mb.box(-W + .02, -L / 2 + .02, 1.15, W - .02, L / 2 - .02, 2.55, "car_glass", skip="tb"), mb.box(-W - .005, -L / 2 - .005, 1.10, W + .005, L / 2 + .005, 1.16, "white")
    for s in (-1, 1):
        for i in range(8):
            y = -L / 2 + i * L / 7
            y0, y1 = max(-L / 2, y - .05), min(L / 2, y + .05)
            mb.box(min(s * W, s * (W - .03)), y0, 1.15, max(s * W, s * (W - .03)), y1, 2.55, "black")
        for y in (-L * .29, L * .24):
            mb.tube((s * (W - .3), y, .48), (s * (W + .005), y, .48), .58, "black", n=24), mb.tube((s * (W - .28), y, .48), (s * (W + .015), y, .48), .48, "tire", n=24)
            mb.tube((s * (W - .1), y, .48), (s * (W + .022), y, .48), .28, "steel", n=18)
        x0, x1 = sorted((s * .75, s * 1.15))
        mb.box(x0, -L / 2 - .02, .62, x1, -L / 2, .85, "head"), mb.box(x0, L / 2, .7, x1, L / 2 + .02, 1.0, "tail")
    for y in (-L / 2 + .45, -.3, L / 2 - 3.2):                       # doors on the kerb side
        mb.box(-W - .012, y, .38, -W + .02, y + 1.25, 2.5, "car_glass"), mb.box(-W - .02, y + .6, .38, -W, y + .65, 2.5, "black")
    mb.box(-1.0, -L / 2 - .015, 2.62, 1.0, -L / 2, 2.95, "black"), text(mb, "7  FŐ TÉR", 0, -L / 2 - .015, 2.69, .22, "tl_amber" if False else "sign_warm", .01)
    mb.cbox(0, -1.5, H, 1.8, 2.6, .25, "white"), mb.cbox(0, 3, H, 1.7, 1.8, .22, "white")
    return mb
