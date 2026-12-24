"""Ten parametric buildings. Each function returns an MB centred on the origin, facing -Y."""
import math
from .core import (MB, balcony, cornice, door, flat_roof, gable_roof, hvac, ledge, railing, rect, sides, split, text,
                   wall_hole, window)


def shutters(mb, a, b, c, d, mat):
    w = (b - a) * .5
    for x in (a - w - .03, b + .03):
        mb.box(x, -.05, c, x + w, 0, d, mat, skip="k")
        n = int((d - c) / .11)
        for i in range(1, n):
            mb.box(x + .06, -.065, c + i * (d - c) / n, x + w - .06, -.05, c + i * (d - c) / n + .05, mat, skip="k")


def sill(mb, a, b, z, mat="stone", out=.12):
    mb.box(a - .08, -out, z - .08, b + .08, .1, z, mat)


def fence(mb, pts, h=1.1, mat="wood_warm"):
    for a, b in zip(pts, pts[1:]):
        L = math.dist(a, b)
        with mb.at(a[0], a[1], 0, math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))):
            for z in (.3, h - .25):
                mb.box(0, -.02, z, L, .02, z + .09, mat)
            for i in range(int(L / .16)):
                mb.box(i * .16, -.045, .06, i * .16 + .11, -.02, h, mat, skip="b")
            for x, _ in split(L, 2.2) + [(L, L)]:
                mb.box(x - .06, -.06, 0, x + .06, .06, h + .1, mat, skip="b")


def hedge(mb, x0, y0, x1, y1, h=1.2):
    """Clipped hedge: a core box covered with small leaf quads."""
    mb.box(x0 + .08, y0 + .08, 0, x1 - .08, y1 - .08, h - .08, "hedge")
    r = mb.r
    for _ in range(int(((x1 - x0) + (y1 - y0)) * 2 * h * 60 + (x1 - x0) * (y1 - y0) * 60)):
        x, y, z = r.uniform(x0, x1), r.uniform(y0, y1), r.uniform(.05, h)
        k = r.random() * ((x1 - x0) * (y1 - y0) + 2 * h * (x1 - x0 + y1 - y0))
        if k < (x1 - x0) * (y1 - y0):
            z = h + r.uniform(-.07, .03)
        elif k < (x1 - x0) * (y1 - y0 + 2 * h):
            y = r.choice((y0, y1)) + r.uniform(-.03, .03)
        else:
            x = r.choice((x0, x1)) + r.uniform(-.03, .03)
        leaf(mb, x, y, z, .10, r.choice(("hedge", "hedge", "leaf_c")))


def leaf(mb, x, y, z, s, mat):
    r = mb.r
    a, t = r.uniform(0, 6.283), r.uniform(-.9, .9)
    ux, uy, uz = math.cos(a) * s, math.sin(a) * s, t * s * .5
    vx, vy, vz = -math.sin(a) * s * .55 * math.cos(t), math.cos(a) * s * .55 * math.cos(t), math.sin(t) * s * .7
    mb.face([(x - ux, y - uy, z - uz), (x + vx, y + vy, z + vz), (x + ux, y + uy, z + uz), (x - vx, y - vy, z - vz)], mat, [(0, 0)] * 4)


def solar(mb, w, d, z, pitch, cx, cy_share, nx=3, ny=2, th=.2):
    """Solar panels on the front slope of a gable roof."""
    k = math.radians(pitch)
    for i in range(nx):
        for j in range(ny):
            x = cx + (i - nx / 2) * 1.12
            s0 = cy_share * d / 2 / math.cos(k) + j * 1.75
            P = lambda s, h: (-d / 2 + s * math.cos(k) - h * math.sin(k), z + s * math.sin(k) + h * math.cos(k))
            (y0, z0), (y1, z1) = P(s0, th + .06), P(s0 + 1.68, th + .06)
            mb.face([(x, y0, z0), (x + 1.05, y0, z0), (x + 1.05, y1, z1), (x, y1, z1)], "steel")
            (y0, z0), (y1, z1) = P(s0 + .04, th + .07), P(s0 + 1.64, th + .07)
            mb.face([(x + .04, y0, z0), (x + 1.01, y0, z0), (x + 1.01, y1, z1), (x + .04, y1, z1)], "car_blue")


# 1 ------------------------------------------------------------------------

def family_house(w=11, d=9, wall="plaster#ecdfc2", roof="tile_red", pitch=42, shutter="frame_green", garage=True,
                 dormers=2, panels=True, plot=True, seed=1):
    mb = MB("csaladi_haz", seed)
    h, base = 3.0, .45
    z = base
    mb.prism(rect(w + .12, d + .12), 0, base, "stone")
    for i, L, ctx in sides(mb, rect(w, d), z):
        with ctx:
            bays = split(L, 3.2)
            for j, (a, b) in enumerate(bays):
                m = (a + b) / 2
                if i == 0 and j == len(bays) // 2:
                    o = (m - .55, m + .55, 0, 2.45)
                    wall_hole(mb, a, b, 0, h, o, wall)
                    door(mb, *o, leaf=shutter or "frame_brown")
                elif i == 2 and j == 1:
                    o = (m - 1.1, m + 1.1, .02, 2.35)
                    wall_hole(mb, a, b, 0, h, o, wall)
                    window(mb, *o, cols=3)
                elif i == 1 and garage and j == 0:
                    mb.face([(a, 0, 0), (b, 0, 0), (b, 0, h), (a, 0, h)], wall)
                else:
                    o = (m - .62, m + .62, .85, 2.35)
                    wall_hole(mb, a, b, 0, h, o, wall)
                    window(mb, *o, cols=2, rows=2)
                    sill(mb, o[0], o[1], .85)
                    if shutter and i in (0, 2):
                        shutters(mb, *o, shutter)
    ze = z + h
    k = math.tan(math.radians(pitch))
    rz = gable_roof(mb, w, d, ze, pitch, roof)
    for i, sg in ((1, 1), (3, -1)):                                # gable walls with attic window
        with mb.at(sg * w / 2, -sg * d / 2, ze, 90 if sg > 0 else -90):
            t = d / 2 * k
            o = (d / 2 - .6, d / 2 + .6, .5, 1.8)
            q = lambda pts: mb.face([(x, 0, zz) for x, zz in pts], wall)
            hx = lambda zz: zz / k
            q([(0, 0), (d, 0), (d - hx(o[2]), o[2]), (hx(o[2]), o[2])])
            q([(hx(o[2]), o[2]), (o[0], o[2]), (o[0], o[3]), (hx(o[3]), o[3])])
            q([(o[1], o[2]), (d - hx(o[2]), o[2]), (d - hx(o[3]), o[3]), (o[1], o[3])])
            q([(hx(o[3]), o[3]), (d - hx(o[3]), o[3]), (d / 2, t)])
            for a, b in ((o[0], 1), (o[1], -1)):
                pts = [(a, 0, o[2]), (a, .2, o[2]), (a, .2, o[3]), (a, 0, o[3])]
                mb.face(pts if b > 0 else pts[::-1], wall)
            window(mb, *o, cols=2, rows=2)
            sill(mb, o[0], o[1], o[2])
    for n in range(dormers):
        x = (n - (dormers - 1) / 2) * w * .46
        dormer(mb, x, -d / 2 + 1.0, ze + 1.0 * k + .1, 1.7, 1.55, k, wall, roof)
    if panels:
        mb.stack.append(mb.stack[-1])
        with mb.at(rot=180):
            solar(mb, w, d, ze, pitch, 0, .18, 5, 2)
        mb.stack.pop()
    cx, cy = -w * .26, d * .16                                      # chimney
    mb.cbox(cx, cy, ze + 1, .7, .7, rz - ze + .1, "brick_red")
    mb.cbox(cx, cy, rz + 1.1, .86, .86, .12, "concrete")
    mb.cyl(cx, cy, rz + 1.2, rz + 1.5, .14, "tile_red", n=10)
    with mb.at(0, -d / 2):                                          # porch
        for i in range(3):
            mb.box(-1.3 - .3 * (2 - i), -1.7 - .3 * (2 - i), 0, 1.3 + .3 * (2 - i), 0, base * (i + 1) / 3, "stone", skip="bk")
        for x in (-1.15, 1.15):
            mb.box(x - .08, -1.6, base, x + .08, -1.44, base + 2.6, "white", skip="b")
            mb.tube((x, -1.5, base + 2.1), (x * .55, -1.5, base + 2.6), .04, "white", n=6)
        with mb.at(0, -.85, rot=90):
            gable_small(mb, 1.9, 2.7, base + 2.6, 30, roof)
    if garage:
        gw, gd = 3.6, 6.4
        with mb.at(w / 2 + gw / 2, -d / 2 + gd / 2 + 1.2):
            for i, L, ctx in sides(mb, rect(gw, gd)):
                with ctx:
                    if i == 0:
                        o = (.4, L - .4, .02, 2.3)
                        wall_hole(mb, 0, L, 0, 2.75, o, wall)
                        for r in range(5):
                            zz = .02 + r * .456
                            mb.box(o[0], .14, zz + .015, o[1], .2, zz + .44, "white", skip="k")
                            for c in range(4):
                                xx = o[0] + .1 + c * (o[1] - o[0] - .1) / 4
                                mb.box(xx, .125, zz + .09, xx + .56, .14, zz + .36, "white", skip="k")
                    elif i == 2:
                        o = (L / 2 - .5, L / 2 + .5, 1.2, 2.1)
                        wall_hole(mb, 0, L, 0, 2.75, o, wall)
                        window(mb, *o)
                    elif i == 1:
                        mb.face([(0, 0, 0), (L, 0, 0), (L, 0, 2.75), (0, 0, 2.75)], wall)
            flat_roof(mb, rect(gw + .3, gd + .3), 2.75, .22, wall="white", floor="gravel")
    if plot:
        plot_ground(mb, 22, 24, 0, [(-.7, -12, .7, -d / 2 - 2.2)] + ([(w / 2 + .2, -12, w / 2 + 3.4, -d / 2 + 1.2)] if garage else []))
        fence(mb, [(-11, -11.8), (-.8, -11.8)])
        fence(mb, [(.8, -11.8), (w / 2 + .1, -11.8)])
        hedge(mb, -11, -11.4, -10.3, 11.8), hedge(mb, -10.3, 11.1, 11, 11.8), hedge(mb, 10.3, -11.4, 11, 11.1)
        mb.box(-4.5, d / 2, 0, 4, d / 2 + 3.2, .14, "wood_warm", skip="b")
        for x in (-4.1, 4.1):
            flowerbed(mb, x - 1.2, -d / 2 - .9, x + 1.2, -d / 2 - .2)
    return mb


def gable_small(mb, w, d, z, pitch, mat, wall="white", th=.1, over=.15):
    """Small ridge-along-x roof with closed gables (porches, dormers)."""
    k = math.tan(math.radians(pitch))
    X, Y, ez, rz = w / 2 + over, d / 2 + over, z - over * k, z + d / 2 * k
    for s in (-1, 1):
        q = [(-X, s * Y, ez + th), (X, s * Y, ez + th), (X, 0, rz + th), (-X, 0, rz + th)]
        mb.face(q if s < 0 else q[::-1], mat)
        q = [(-X, s * Y, ez), (X, s * Y, ez), (X, s * Y, ez + th), (-X, s * Y, ez + th)]
        mb.face(q if s < 0 else q[::-1], "white")
        q = [(-X, s * Y, ez), (X, s * Y, ez), (X, 0, rz), (-X, 0, rz)]
        mb.face(q[::-1] if s < 0 else q, "white")
        for x, sg in ((X, 1), (-X, -1)):
            q = [(x, s * Y, ez), (x, 0, rz), (x, 0, rz + th), (x, s * Y, ez + th)]
            mb.face(q if s * sg < 0 else q[::-1], "white")
    for x, sg in ((w / 2, 1), (-w / 2, -1)):
        q = [(x, -d / 2, z), (x, d / 2, z), (x, 0, rz)]
        mb.face(q if sg > 0 else q[::-1], wall)


def dormer(mb, x, y, z, w, h, k, wall, roof, frame="white"):
    """Dormer on the front (-y) slope; its front face stands at y."""
    dl = (h + w / 2 * .7) / k + .4
    with mb.at(x - w / 2, y, z - .1):
        o = (.28, w - .28, .3, h - .1)
        wall_hole(mb, 0, w, -.2, h, o, wall, .14)
        window(mb, *o, y=.12, frame=frame, rows=2)
        sill(mb, o[0], o[1], o[2], "white", .07)
        for xx, s in ((0, -1), (w, 1)):
            q = [(xx, 0, -.2), (xx, h / k + .3, h), (xx, 0, h)]
            mb.face(q[::-1] if s > 0 else q, wall)
    with mb.at(x, y + dl / 2 - .1, rot=90):
        gable_small(mb, dl, w, z + h - .1, 35, roof, wall)


def flowerbed(mb, x0, y0, x1, y1):
    mb.box(x0, y0, 0, x1, y1, .16, "soil", skip="b")
    r = mb.r
    for _ in range(int((x1 - x0) * (y1 - y0) * 70)):
        x, y = r.uniform(x0 + .05, x1 - .05), r.uniform(y0 + .05, y1 - .05)
        z = .2 + r.random() * .28
        leaf(mb, x, y, z - .08, .1, "leaf_b")
        if r.random() < .45:
            leaf(mb, x, y, z + .06, .055, r.choice(("canvas_red", "paint_yellow", "white", "car_yellow")))


def plot_ground(mb, w, d, cy, paths=(), ground="grass", path="pavers"):
    mb.box(-w / 2, cy - d / 2, -.3, w / 2, cy + d / 2, .02, ground, skip="b")
    for x0, y0, x1, y1 in paths:
        mb.box(x0, y0, 0, x1, y1, .05, path, skip="b")


# 2 ------------------------------------------------------------------------

def villa(render="plaster#f3f0ea", clad="wood_warm", frame="frame_dark", pool=True, seed=2):
    mb = MB("modern_villa", seed)
    gw, gd, gh = 17, 9, 3.3
    zb = .25
    mb.prism(rect(gw + 5, gd + 7, 0, -.5), 0, zb, "concrete", top="pavers")
    for i, L, ctx in sides(mb, rect(gw, gd), zb):
        with ctx:
            if i == 0:
                cells = [(0, 4.4, None), (4.4, 6.2, "d"), (6.2, 16.6, "g"), (16.6, 17, None)]
            elif i == 1:
                cells = [(0, 5.2, "g"), (5.2, 9, None)]
            elif i == 2:
                cells = [(0, 3, None), (3, 5, "w"), (5, 8, None), (8, 14, "g"), (14, 17, None)]
            else:
                cells = [(0, 3, None), (3, 5.4, "w"), (5.4, 9, None)]
            for a, b, t in cells:
                if t is None:
                    m = clad if i == 0 and a == 0 else render
                    mb.face([(a, 0, 0), (b, 0, 0), (b, 0, gh), (a, 0, gh)], m)
                    continue
                o = {"g": (a + .05, b - .05, .02, 2.95), "w": (a + .1, b - .1, 1, 2.4), "d": (a + .2, b - .2, .02, 2.7)}[t]
                wall_hole(mb, a, b, 0, gh, o, render, .28)
                if t == "d":
                    window(mb, o[0], o[0] + .4, o[2], o[3], .22, frame, cols=1)
                    mb.box(o[0] + .4, .18, o[2], o[1], .26, o[3], "wood_grey")
                    mb.tube((o[0] + .55, .1, .5), (o[0] + .55, .1, 2.2), .02, "steel")
                else:
                    window(mb, *o, y=.22, frame=frame, cols=max(1, round((b - a) / 2.1)), t=.05)
    z1 = zb + gh
    flat_roof(mb, rect(gw + .5, gd + .5), z1, .35, wall=render, floor="gravel")
    # upper volume cantilevers over the terrace
    uw, ud, uh, ux, uy = 11, 8.6, 3.2, 2.6, -1.7
    z2 = z1 + .3
    mb.prism(rect(uw, ud, ux, uy), z2 - .3, z2, render, bottom=True)
    for i, L, ctx in sides(mb, rect(uw, ud, ux, uy), z2):
        with ctx:
            if i in (0, 2):
                cells = [(0, 1.2, None), (1.2, 6.4 if i == 0 else 4, "g"), (6.4 if i == 0 else 4, 7.4, None), (7.4, 9.8, "w"), (9.8, L, None)]
            else:
                cells = [(0, 2.2, None), (2.2, 5, "w"), (5, L, None)]
            for a, b, t in cells:
                if t is None:
                    mb.face([(a, 0, 0), (b, 0, 0), (b, 0, uh), (a, 0, uh)], clad)
                    continue
                o = (a, b, .1 if t == "g" else .9, 2.75)
                wall_hole(mb, a, b, 0, uh, o, clad, .5 if i == 0 else .25, reveal=render)
                window(mb, *o, y=.45 if i == 0 else .2, frame=frame, cols=max(1, round((b - a) / 1.7)), t=.05)
                if t == "g" and i == 0:
                    railing(mb, [(a, .03), (b, .03)], .1, .95, glass=True)
    flat_roof(mb, rect(uw + .3, ud + .3, ux, uy), z2 + uh, .45, wall=render)
    hvac(mb, 5.5, 0, z2 + uh, 1.6, 1.0, .8)
    for i in range(4):                                              # rooftop solar, tilted south
        x = -.8 + i * 1.3
        mb.face([(x, -2.6, z2 + uh + .25), (x + 1.15, -2.6, z2 + uh + .25), (x + 1.15, -1, z2 + uh + .9), (x, -1, z2 + uh + .9)], "car_blue")
        mb.face([(x, -1, z2 + uh + .9), (x + 1.15, -1, z2 + uh + .9), (x + 1.15, -1, z2 + uh), (x, -1, z2 + uh)], "steel_dark")
    for x in (-2.2, 7.6):
        mb.box(x - .07, -5.7, zb, x + .07, -5.56, z1, "steel_dark")
    for i in range(12):                                             # timber screen
        mb.box(-8.4 + i * .3, -gd / 2 - .3, zb, -8.4 + i * .3 + .08, -gd / 2 - .12, z1, clad)
    # terrace furniture
    for x in (1, 3.2):
        mb.cbox(x, -6.6, zb, 1.7, .8, .4, "wood_grey"), mb.cbox(x, -6.6, zb + .4, 1.6, .75, .16, "offwhite")
        mb.cbox(x, -6.28, zb + .5, 1.6, .16, .4, "offwhite")
    mb.cbox(2.1, -7.5, zb, 1.1, .6, .35, "wood_warm")
    mb.box(-14, -16, -.3, 14, 10, .02, "grass", skip="b")
    if pool:
        px0, py0, px1, py1 = -3, -13.5, 8, -9.4
        mb.box(px0 - 1, py0 - 1, 0, px1 + 1, py0, .2, "wood_grey"), mb.box(px0 - 1, py1, 0, px1 + 1, py1 + 1, .2, "wood_grey")
        mb.box(px0 - 1, py0, 0, px0, py1, .2, "wood_grey"), mb.box(px1, py0, 0, px1 + 1, py1, .2, "wood_grey")
        mb.face([(px0, py0, .13), (px1, py0, .13), (px1, py1, .13), (px0, py1, .13)], "water")
        for x in (-2.2, -.6):
            with mb.at(x, -8.5 + .1):
                mb.cbox(0, 0, .3, .65, 1.2, .1, "offwhite")
                mb.face([(-.32, .6, .4), (.32, .6, .4), (.32, 1.1, .95), (-.32, 1.1, .95)], "offwhite")
    for i in range(8):
        mb.box(-7.2, -15.6 + i * 1.12, 0, -5.4, -14.8 + i * 1.12, .06, "concrete", skip="b")
    hedge(mb, -14, 9.2, 14, 10, 1.6), hedge(mb, 13.2, -16, 14, 9.2, 1.6), hedge(mb, -14, -16, -13.2, 9.2, 1.6)
    return mb


# 3 ------------------------------------------------------------------------

ROW_STYLES = [("brick_red", "slate", "stone", "frame_green", "bay"), ("plaster#e9d9b0", "tile_red", "white", "blue", "flat"),
              ("brick_yellow", "slate", "white", "red", "bay"), ("plaster#a9bfc4", "tile_brown", "white", "frame_dark", "flat"),
              ("plaster#d99a7c", "tile_red", "stone", "frame_brown", "bay"), ("brick_dark", "slate", "offwhite", "orange", "flat")]


def row_houses(units=4, styles=None, floors=2, uw=6.4, d=10, seed=3):
    mb = MB("sorhaz", seed)
    styles = styles or ROW_STYLES[:units]
    for n in range(units):
        wall, roof, trim, leaf_m, kind = styles[n % len(styles)]
        fl = floors + (1 if n % 3 == 2 else 0)
        fh, base = 3.05, .6
        H = base + fl * fh
        with mb.at((n - (units - 1) / 2) * uw):
            mb.prism(rect(uw, d + .08), 0, base, "stone")
            for i, L, ctx in sides(mb, rect(uw, d)):
                with ctx:
                    for f in range(fl):
                        z = base + f * fh
                        if i in (1, 3):
                            mb.face([(0, 0, z), (L, 0, z), (L, 0, z + fh), (0, 0, z + fh)], wall)
                            continue
                        for j, (a, b) in enumerate([(0, L * .4), (L * .4, L)]):
                            m, hw = (a + b) / 2, .5 if j == 0 else 1.0
                            if i == 0 and f == 0 and j == 0:
                                o = (m - .52, m + .52, z, z + 2.6)
                                wall_hole(mb, a, b, z, z + fh, o, wall)
                                door(mb, *o, leaf=leaf_m)
                                mb.box(o[0] - .2, -.1, o[3], o[1] + .2, 0, o[3] + .25, trim, skip="k")
                                for s in (o[0] - .2, o[1]):
                                    mb.box(s, -.07, z, s + .2, 0, o[3], trim, skip="k")
                            elif i == 0 and kind == "bay" and j == 1 and f < 2:
                                bay_window(mb, m, z, fh, wall, trim, f == 1)
                            else:
                                o = (m - hw, m + hw, z + .85, z + 2.45)
                                wall_hole(mb, a, b, z, z + fh, o, wall)
                                window(mb, *o, cols=2 if j else 1, rows=2)
                                sill(mb, o[0], o[1], o[2], trim)
                                mb.box(o[0] - .1, -.06, o[3], o[1] + .1, 0, o[3] + .22, trim, skip="k")
                    if i in (0, 2):
                        for f in range(1, fl):
                            ledge(mb, L, base + f * fh - .12, .06, .16, trim)
                        cornice(mb, L, H - .35, [(.08, .15), (.2, .12), (.3, .1)], trim) if False else ledge(mb, L, H - .3, .14, .3, trim)
            k = math.tan(math.radians(44))
            rz = gable_roof(mb, uw, d, H, 44, roof, over=.0 if False else .02, gable=wall, fascia=trim)
            dormer(mb, 0, -d / 2 + 1.0, H + 1.0 * k + .1, 1.8, 1.5, k, trim, roof)
            for sx in (-1, 1):                                      # raised party walls
                x = sx * uw / 2
                for s in (-1, 1):
                    a, b = (x, s * (d / 2 + .1), H + .1), (x, 0, rz + .16)
                    y0, y1 = sorted((a[1], b[1]))
                    za, zb = (a[2], b[2]) if s < 0 else (b[2], a[2])
                    for xx, sg in ((x - .14, -1), (x + .14, 1)):
                        q = [(xx, y0, za - .5), (xx, y1, zb - .5), (xx, y1, zb + .12), (xx, y0, za + .12)]
                        mb.face(q if sg > 0 else q[::-1], wall)
                    mb.face([(x - .17, y0, za + .12), (x + .17, y0, za + .12), (x + .17, y1, zb + .12), (x - .17, y1, zb + .12)], "stone")
            mb.cbox(uw / 2 - .05, .9, H + 2, .75, 1.3, rz - H - .9, "brick_red")
            mb.cbox(uw / 2 - .05, .9, rz + 1.1, .9, 1.45, .12, "concrete")
            for q in (-.35, .35):
                mb.cyl(uw / 2 - .05, .9 + q, rz + 1.2, rz + 1.65, .13, "tile_red", n=10)
            with mb.at(-uw * .3, -d / 2):                           # stoop
                for s in range(4):
                    mb.box(-.75, -.45 - .3 * (3 - s), 0, .75, 0, base * (s + 1) / 4, "stone", skip="bk")
                for x in (-.72, .72):
                    mb.tube((x, -1.35, .15 + .95), (x, -.1, base + .95), .022, "steel_dark")
                    for yy in (-1.35, -.75, -.1):
                        mb.tube((x, yy, 0), (x, yy, base + .95 + (yy + .1) * .36), .016, "steel_dark", n=6)
            mb.box(-uw / 2 + .1, -d / 2 - 3, -.3, uw / 2 - .1, -d / 2, .03, "grass", skip="b")
            mb.box(-uw * .3 - .6, -d / 2 - 3, 0, -uw * .3 + .6, -d / 2 - 1.3, .05, "pavers", skip="b")
            hedge(mb, -.8, -d / 2 - 2.95, uw / 2 - .15, -d / 2 - 2.5, .85)
            flowerbed(mb, .2, -d / 2 - 2.2, uw / 2 - .3, -d / 2 - 1.5)
            for yy in (-d / 2 - 2.8,):
                mb.cbox(-uw / 2 + .45, yy + 1.5, 0, .5, .6, 1.0, "green" if n % 2 else "steel_dark")
            mb.box(-uw / 2, d / 2, -.3, uw / 2, d / 2 + 7, .02, "grass", skip="b")
            mb.box(-uw / 2 + .2, d / 2, 0, uw / 2 - .2, d / 2 + 2.4, .1, "pavers", skip="b")
            fence(mb, [(-uw / 2, d / 2 + .1), (-uw / 2, d / 2 + 7)], 1.7, "wood_grey")
    return mb


def bay_window(mb, m, z, fh, wall, trim, roofed):
    p = [(m - 1.5, 0), (m - .95, -.75), (m + .95, -.75), (m + 1.5, 0)]
    for a, b in zip(p, p[1:]):
        L = math.dist(a, b)
        with mb.at(a[0], a[1], 0, math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))):
            o = (.12, L - .12, z + .75, z + 2.55)
            wall_hole(mb, 0, L, z - (.6 if z < 1 else 0), z + fh, o, wall, .14)
            window(mb, *o, y=.1, cols=2 if L > 1.2 else 1, rows=2)
            sill(mb, .06, L - .06, o[2], trim, .06)
            mb.box(-.02, -.05, z + 2.6, L + .02, 0, z + 2.85, trim, skip="k")
    # wall panel behind the bay on both sides
    x0, x1 = 6.4 * .4, 6.4
    mb.face([(x0, 0, z), (p[0][0], 0, z), (p[0][0], 0, z + fh), (x0, 0, z + fh)], wall)
    mb.face([(p[3][0], 0, z), (x1, 0, z), (x1, 0, z + fh), (p[3][0], 0, z + fh)], wall)
    if roofed:
        t = z + fh
        q = [(m - 1.62, 0), (m - 1.02, -.87), (m + 1.02, -.87), (m + 1.62, 0)]
        for a, b in zip(q, q[1:]):
            mb.face([(*a, t - .1), (*b, t - .1), (*b, t + .08), (*a, t + .08)], trim)
            mb.face([(*a, t + .08), (*b, t + .08), ((b[0] - m) * .5 + m, 0, t + .75), ((a[0] - m) * .5 + m, 0, t + .75)], "copper")


# 4 ------------------------------------------------------------------------

SHOPS = [("KÁVÉHÁZ", "canvas_green", "sign_warm"), ("PATIKA", "canvas_cream", "sign_cool"), ("KÖNYVESBOLT", "canvas_red", "sign_warm"),
         ("PÉKSÉG", "canvas_cream", "sign_warm"), ("VIRÁGBOLT", "canvas_green", "sign_warm"), ("CUKRÁSZDA", "canvas_red", "sign_warm")]


def pediment(mb, a, b, z, mat, kind):
    w, m = b - a, (a + b) / 2
    mb.box(a - .22, -.22, z, b + .22, 0, z + .12, mat, skip="k")
    if kind == "tri":
        q = [(a - .22, z + .12), (b + .22, z + .12), (m, z + .55)]
        mb.face([(x, -.16, zz) for x, zz in q], mat)
        for (x0, z0), (x1, z1) in ((q[1], q[2]), (q[2], q[0])):
            mb.face([(x0, -.24, z0), (x0, 0, z0), (x1, 0, z1), (x1, -.24, z1)], mat)
            mb.face([(x0, -.24, z0), (x1, -.24, z1), (x1, -.24, z1 - .1), (x0, -.24, z0 - .02)][::-1], mat)
    elif kind == "arc":
        n = 10
        pts = [(m - (w / 2 + .22) * math.cos(math.pi * i / n), z + .12 + .4 * math.sin(math.pi * i / n)) for i in range(n + 1)]
        mb.face([(x, -.15, zz) for x, zz in pts[::-1]], mat)
        for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
            mb.face([(x0, -.22, z0), (x1, -.22, z1), (x1, 0, z1), (x0, 0, z0)], mat)


def surround(mb, o, mat, w=.16, out=.08):
    a, b, c, d = o
    mb.box(a - w, -out, c, a, 0, d, mat, skip="k"), mb.box(b, -out, c, b + w, 0, d, mat, skip="k")
    mb.box(a - w, -out, d, b + w, 0, d + w, mat, skip="k")
    mb.cbox((a + b) / 2, -out - .02, d - .02, .22, .14, w + .1, mat)


def shopfront(mb, a, b, h, shop, wall="stone", awn=True, frame="frame_dark"):
    name, canvas, sign = shop
    o = (a + .35, b - .35, .25, h - 1.15)
    wall_hole(mb, a, b, 0, h, o, wall, .4)
    dw = 1.05
    window(mb, o[0], o[1] - dw, o[2], o[3], .3, frame, "win_office", cols=max(1, round((b - a) / 2)), transom=.2)
    door(mb, o[1] - dw, o[1], .02 + .2, o[3], .34, leaf=frame, frame=frame, glass="win_office", light=.75)
    mb.box(a + .3, -.12, h - .95, b - .3, 0, h - .25, frame, skip="k")
    text(mb, name, (a + b) / 2, -.12, h - .77, min(.46, (b - a - .8) / len(name) * 1.35), sign)
    if awn:
        n = max(4, round((o[1] - o[0]) / .32))
        for i in range(n):
            x0, x1 = o[0] + (o[1] - o[0]) * i / n, o[0] + (o[1] - o[0]) * (i + 1) / n
            m = canvas if i % 2 else "canvas_cream" if canvas != "canvas_cream" else "white"
            zt, zb = o[3] + .02, o[3] - .62
            mb.face([(x0, -1.35, zb), (x1, -1.35, zb), (x1, -.02, zt), (x0, -.02, zt)], m)
            mb.face([(x0, -1.35, zb - .2), (x1, -1.35, zb - .2), (x1, -1.35, zb), (x0, -1.35, zb)], m)


def tenement(w=26, d=20, floors=4, wall="plaster#e6c98f", trim="plaster#f4ecda", roof="slate", dome="copper",
             chamfer=4.2, shops=True, seed=4):
    mb = MB("sarki_berhaz", seed)
    X, Y, c = w / 2, d / 2, chamfer
    poly = [(-X, -Y), (X - c, -Y), (X, -Y + c), (X, Y), (-X, Y)]
    g, fh = 4.6, 3.7
    H = g + (floors - 1) * fh
    k = 0
    for i, L, ctx in sides(mb, poly):
        with ctx:
            corner, back = i == 1, i in (3, 4)
            mb.box(0, -.12, 0, L, 0, .5, "stone", skip="k") if back else None
            bays = [(0, L)] if corner else split(L, 4.4 if not back else 3.4)
            for j, (a, b) in enumerate(bays):
                if back:
                    o = ((a + b) / 2 - .6, (a + b) / 2 + .6, 1.4, 3.4)
                    wall_hole(mb, a, b, 0, g, o, wall), window(mb, *o, rows=3), sill(mb, *o[:3])
                elif corner or not (i == 0 and j == 2):
                    if shops:
                        shopfront(mb, a, b, g, SHOPS[k % len(SHOPS)], awn=not corner)
                        k += 1
                    else:
                        o = ((a + b) / 2 - .75, (a + b) / 2 + .75, 1.2, 3.5)
                        wall_hole(mb, a, b, 0, g, o, "stone"), window(mb, *o, rows=3)
                else:                                              # arched-look main gate
                    m = (a + b) / 2
                    o = (m - 1.35, m + 1.35, 0, 3.7)
                    wall_hole(mb, a, b, 0, g, o, "stone", .6)
                    window(mb, o[0], o[1], 2.9, 3.7, .5, "frame_brown", cols=4)
                    for s in (0, 1):
                        x = o[0] + s * 1.35
                        mb.box(x + .02, .46, .05, x + 1.33, .54, 2.9, "frame_brown")
                        for zz in (.25, 1.15, 2.05):
                            mb.box(x + .18, .42, zz, x + 1.17, .46, zz + .72, "frame_brown", skip="k")
                    surround(mb, (o[0], o[1], 0, o[3]), "stone", .3, .16)
            cornice(mb, L, g - .2, [(.14, .14), (.26, .12)], trim)
            for f in range(1, floors):
                z = g + (f - 1) * fh
                for j, (a, b) in enumerate([(0, L)] if corner else split(L, 3.0 if not back else 3.4)):
                    m, hw, top = (a + b) / 2, .62, 2.95
                    french = (not back) and f == 1 and (corner or j % 3 == 1)
                    if corner:
                        hw = .85
                    o = (m - hw, m + hw, z + (.1 if french else .85), z + top)
                    wall_hole(mb, a, b, z, z + fh, o, wall, .26)
                    window(mb, *o, y=.2, cols=2, transom=.28)
                    if back:
                        sill(mb, *o[:3], trim)
                        continue
                    surround(mb, o, trim)
                    pediment(mb, o[0], o[1], o[3] + .22, trim, ("tri" if j % 2 else "arc") if f == 1 else ("" if f == 2 else None)) if f < 3 else None
                    if french:
                        balcony(mb, m - 1.3, m + 1.3, z + .06, 1.0, trim)
                        for s in (-1, 1):
                            mb.box(m + s * .95 - .12, -.75, z - .5, m + s * .95 + .12, 0, z - .1, trim, skip="k")
                    else:
                        sill(mb, *o[:3], trim)
                        if f < 3:
                            mb.box(o[0], -.05, z + .12, o[1], 0, z + .68, trim, skip="k")
                if not back and f < floors - 1:
                    ledge(mb, L, z + fh - .14, .1, .16, trim)
                for xx in ((0, L - .55) if not corner else ()):      # quoins
                    for q in range(6):
                        ww = .55 if q % 2 else .4
                        x0 = xx if xx == 0 else L - ww
                        mb.box(x0, -.06, z + q * fh / 6 + .03, x0 + ww, 0, z + (q + 1) * fh / 6 - .03, trim, skip="k")
            z = cornice(mb, L, H - .55, [(.1, .25), (.22, .12), (.5, .16), (.62, .14)], trim)
            if not back:
                for xx, _ in split(L, .7):
                    mb.box(xx + .2, -.44, H - .36, xx + .42, 0, H - .18, trim, skip="kt")
    # mansard: lower steep slope, then a flat top
    mh, ins = 3.4, 1.5
    from .core import Vector
    inner = []
    for i in range(len(poly)):
        p, a, b = Vector(poly[i]), Vector(poly[i - 1]), Vector(poly[(i + 1) % len(poly)])
        e0, e1 = (p - a).normalized(), (b - p).normalized()
        n0, n1 = Vector((-e0.y, e0.x)), Vector((-e1.y, e1.x))
        inner.append(tuple(p + (n0 + n1) * ins / (1 + n0.dot(n1))))
    zr = H + .12
    for i in range(len(poly)):
        a, b, e, f = poly[i], poly[(i + 1) % 5], inner[(i + 1) % 5], inner[i]
        mb.face([(*a, zr), (*b, zr), (*e, zr + mh), (*f, zr + mh)], roof)
    mb.face([(*p, zr + mh) for p in inner], "seam#b9bcc0")
    for a, b in zip(inner, inner[1:] + inner[:1]):
        mb.tube((*a, zr + mh), (*b, zr + mh), .1, "copper", n=6)
    for i, L, ctx in sides(mb, poly, zr):
        with ctx:
            if i == 1:
                continue
            for a, b in split(L, 4.4 if i in (0, 2) else 5):
                m = (a + b) / 2
                if i in (0, 2) or True:
                    dormer(mb, m, .35, .55, 1.5, 1.75, mh / ins, trim, roof)
    # corner tower
    with mb.at(X - c / 2 - .55, -Y + c / 2 + .55):
        R, z0 = 2.75, H + .1
        oc = [(R * math.cos(math.pi / 8 + i * math.pi / 4), R * math.sin(math.pi / 8 + i * math.pi / 4)) for i in range(8)]
        for i, L, ctx in sides(mb, oc, z0):
            with ctx:
                o = (.45, L - .45, 1.1, 3.0)
                wall_hole(mb, 0, L, 0, 3.8, o, wall, .2)
                window(mb, *o, y=.15, rows=2, transom=.25), surround(mb, o, trim, .13)
                cornice(mb, L, 3.5, [(.1, .15), (.28, .14), (.36, .1)], trim)
        for (r0, a), (r1, b) in zip(((.5, -2.9), (1.5, -2.2), (2.3, -1.2), (2.9, -.35), (2.9, 0)), ((1.5, -2.2), (2.3, -1.2), (2.9, -.35), (2.9, .06))):
            mb.cyl(0, 0, z0 + a, z0 + b, r0, trim, r1=r1, n=24)       # corbelled base closing the underside
        prof = [(2.95, 0), (2.9, .5), (2.65, 1.2), (2.2, 1.9), (1.5, 2.5), (.8, 2.85), (.75, 3.5), (.95, 3.55), (.5, 4.1), (.12, 4.7), (.05, 7.2)]
        for (r0, a), (r1, b) in zip(prof, prof[1:]):
            mb.cyl(0, 0, z0 + 3.9 + a, z0 + 3.9 + b, r0, dome, r1=r1, n=24 if r0 > 1 else 12, cap=False)
        mb.sphere(0, 0, z0 + 9.0, .22, "gold")
    for x, y in ((-8, 4), (2, 5), (-3, -3)):
        mb.cbox(x, y, zr + mh, 1.6, .8, 1.5, "brick_red"), mb.cbox(x, y, zr + mh + 1.5, 1.8, 1, .12, "concrete")
        for q in (-.5, 0, .5):
            mb.cyl(x + q, y, zr + mh + 1.6, zr + mh + 2.0, .13, "tile_red", n=8)
    mb.tube((-6, 0, zr + mh), (-6, 0, zr + mh + 3), .03, "steel")
    for q in range(5):
        mb.tube((-6.5 + .05 * q, 0, zr + mh + 1.9 + q * .22), (-5.5 - .05 * q, 0, zr + mh + 1.9 + q * .22), .012, "steel", n=4)
    return mb


# 5 ------------------------------------------------------------------------

def brick_loft(w=22, d=16, floors=5, wall="brick_red", trim="concrete", frame="frame_dark", escape=True, tank=True, seed=5):
    mb = MB("tegla_loft", seed)
    g, fh = 4.4, 3.8
    H = g + (floors - 1) * fh
    poly = rect(w, d)
    for i, L, ctx in sides(mb, poly):
        with ctx:
            bays = split(L, 4.4)
            for j, (a, b) in enumerate(bays):
                if i == 0:
                    if j == len(bays) // 2:
                        o = (a + .9, b - .9, .02, 3.3)
                        wall_hole(mb, a, b, 0, g, o, wall, .5)
                        window(mb, o[0], o[1], o[2], o[3], .4, frame, "win_office", cols=4, transom=.25)
                        mb.box(o[0] - .5, -1.6, 3.45, o[1] + .5, 0, 3.62, "steel_dark")
                        for s in (o[0] - .4, o[1] + .4):
                            mb.tube((s, -1.5, 3.6), (s, 0, 4.5), .02, "steel_dark")
                    else:
                        shopfront(mb, a, b, g, (["GALÉRIA", "STÚDIÓ", "BISTRO", "KERÉKPÁR", "LOFT"][j % 5], "canvas_red", "sign_warm"), wall, False)
                else:
                    o = (a + .7, b - .7, 1.2, 3.6)
                    wall_hole(mb, a, b, 0, g, o, wall, .25), window(mb, *o, y=.2, frame=frame, cols=4, rows=3, t=.05), sill(mb, *o[:3], trim)
                for f in range(1, floors):
                    z = g + (f - 1) * fh
                    o = (a + .65, b - .65, z + .75, z + 3.15)
                    wall_hole(mb, a, b, z, z + fh, o, wall, .3)
                    window(mb, *o, y=.24, frame=frame, cols=4, rows=4, t=.05)
                    sill(mb, *o[:3], trim)
                    mb.box(o[0] - .2, -.04, o[3], o[1] + .2, 0, o[3] + .34, trim, skip="k")
                    mb.box(a + .75, -.05, z - .32, b - .75, 0, z + .5, wall, skip="k") if False else None
            for x in [a for a, _ in bays] + [L]:                     # brick piers
                x0, x1 = max(-.16, x - .34), min(L + .16, x + .34)
                mb.box(x0, -.18, 0, x1, 0, H + .25, wall, skip="kb")
                mb.box(x0 - .05, -.24, 0, x1 + .05, 0, .6, trim, skip="kb")
            ledge(mb, L, g - .3, .24, .34, trim, .2)
            n = int(L / .5)                                         # corbel table
            for q in range(n):
                mb.box((q + .2) * L / n, -.26, H - .15, (q + .7) * L / n, 0, H + .2, wall, skip="k")
            ledge(mb, L, H + .2, .34, .28, trim, .32)
    flat_roof(mb, poly, H + .3, 1.0, wall=wall, floor="gravel", cap=trim, th=.4)
    zr = H + .3
    if tank:
        x, y = -6, 2.5
        for a in range(4):
            sx, sy = (1 if a in (0, 3) else -1), (1 if a < 2 else -1)
            mb.box(x + sx * 1.15 - .1, y + sy * 1.15 - .1, zr, x + sx * 1.15 + .1, y + sy * 1.15 + .1, zr + 3.2, "steel_dark")
        for s in (-1, 1):
            mb.tube((x - 1.15, y + s * 1.15, zr + .2), (x + 1.15, y + s * 1.15, zr + 3), .035, "steel_dark")
            mb.tube((x + s * 1.15, y - 1.15, zr + .2), (x + s * 1.15, y + 1.15, zr + 3), .035, "steel_dark")
        mb.cbox(x, y, zr + 3.2, 3.2, 3.2, .16, "wood_grey")
        mb.cyl(x, y, zr + 3.36, zr + 6.4, 1.6, "wood_warm", n=28)
        for q in (3.7, 4.4, 5.1, 5.8):
            mb.cyl(x, y, zr + q, zr + q + .07, 1.625, "steel_dark", n=28, cap=False)
        mb.cyl(x, y, zr + 6.4, zr + 7.6, 1.8, "steel_dark", r1=.05, n=28)
    mb.cbox(5, 3, zr, 3.4, 4, 2.7, wall), mb.cbox(5, 3, zr + 2.7, 3.7, 4.3, .15, trim)
    hvac(mb, 1, 2, zr, 2.6, 1.6), hvac(mb, 1, 5, zr, 2.6, 1.6), hvac(mb, 8.4, -4, zr, 1.4, 1.4, 1)
    for q in range(3):
        mb.cyl(-1.5 + q * 1.2, -4, zr, zr + 1.1, .16, "steel", n=10), mb.cyl(-1.5 + q * 1.2, -4, zr + 1.15, zr + 1.3, .28, "steel", n=10)
    if escape:
        with mb.at(-w / 2, -d / 2):
            a, b = 4.75, 8.4
            for f in range(1, floors):
                z = g + (f - 1) * fh + .55
                mb.box(a, -1.35, z - .06, b, -.2, z, "steel_dark")
                railing(mb, [(a, -.2), (a, -1.35), (b, -1.35), (b, -.2)], z, .95, "steel_dark", .2)
                if f < floors - 1:
                    x0, x1 = (a + .5, b - .5) if f % 2 else (b - .5, a + .5)
                    for yy in (-1.2, -.65):
                        mb.tube((x0, yy, z), (x1, yy, z + fh), .035, "steel_dark", n=6)
                    for s in range(1, 15):
                        t = s / 15
                        mb.box(x0 + (x1 - x0) * t - .11, -1.2, z + fh * t, x0 + (x1 - x0) * t + .11, -.65, z + fh * t + .02, "steel_dark")
            for yy in (-1.2, -.8):
                mb.tube((b - .3, yy, 2.3), (b - .3, yy, g + .55), .02, "steel_dark", n=6)
    return mb


# 6 ------------------------------------------------------------------------

def modern_apartment(w=26, d=14, floors=7, wall="plaster#efece4", accent="wood_warm", base="concrete", frame="frame_dark",
                     balconies=True, roof_garden=True, seed=6):
    mb = MB("modern_tarsashaz", seed)
    g, fh = 3.9, 3.05
    H = g + (floors - 1) * fh
    poly = rect(w, d)
    for i, L, ctx in sides(mb, poly):
        with ctx:
            bays = split(L, 4.3)
            n = len(bays)
            for j, (a, b) in enumerate(bays):
                if i == 0 and j == n // 2:
                    o = (a + .25, b - .25, .02, 3.2)
                    wall_hole(mb, a, b, 0, g, o, base, .9)
                    window(mb, *o, y=.8, frame=frame, glass="win_office", cols=4, transom=.2)
                    mb.box(a - .3, -2, 3.35, b + .3, 0, 3.6, accent)
                    text(mb, "12", b + .7, 0, 1.8, .7, "steel_dark")
                elif i == 0:
                    o = (a + .3, b - .3, .3, 3.1)
                    wall_hole(mb, a, b, 0, g, o, base, .3), window(mb, *o, y=.25, frame=frame, glass="win_office", cols=3)
                else:
                    o = (a + 1, b - 1, 1.9, 3)
                    wall_hole(mb, a, b, 0, g, o, base, .3), window(mb, *o, y=.25, frame=frame, cols=2)
                for f in range(1, floors):
                    z = g + (f - 1) * fh
                    alt = (j + f) % 2 == 0
                    acc = ((j * 7 + f * 3 + i) % 5 == 0) or (i == 0 and j == n // 2)
                    m = accent if acc else wall
                    if i in (0, 2) and balconies and alt:
                        o = (a + .35, b - .35, z + .05, z + 2.55)
                        wall_hole(mb, a, b, z, z + fh, o, m, .3)
                        window(mb, *o, y=.25, frame=frame, cols=3, t=.05)
                        balcony(mb, a - .1, b + .1, z, 1.6, wall if not acc else "concrete", glass=True, th=.22)
                        if mb.r.random() < .7:
                            x = mb.r.uniform(a + .6, b - .6)
                            mb.cbox(x, -1.15, z, .7, .35, .4, mb.r.choice(("steel_dark", "tile_red", "white")))
                            for _ in range(60):
                                leaf(mb, x + mb.r.uniform(-.4, .4), -1.15 + mb.r.uniform(-.25, .25), z + .4 + mb.r.random() * .7, .1, "leaf_b")
                    else:
                        s = .25 if (j + f) % 3 else 0
                        o = (a + .9 + s, b - .9 + s, z + .8, z + 2.55) if i in (0, 2) else (a + 1.3, b - 1.3, z + .5, z + 2.55)
                        wall_hole(mb, a, b, z, z + fh, o, m, .3)
                        window(mb, *o, y=.25, frame=frame, cols=2, t=.05)
                        sill(mb, *o[:3], "steel_dark", .05)
            ledge(mb, L, g - .12, .06, .2, "steel_dark", .05)
    flat_roof(mb, poly, H, 1.0, wall=wall, floor="pavers" if roof_garden else "gravel")
    # set-back penthouse
    pw, pd, ph = w * .56, d * .55, 3.1
    for i, L, ctx in sides(mb, rect(pw, pd, -w * .12, d * .12), H):
        with ctx:
            for a, b in split(L, 3.6):
                o = (a + .2, b - .2, .1, 2.6)
                wall_hole(mb, a, b, 0, ph, o, accent, .2), window(mb, *o, y=.15, frame=frame, cols=2, t=.05)
    mb.prism(rect(pw + 1.6, pd + 1.8, -w * .12, d * .12 - .3), H + ph, H + ph + .25, wall, top="gravel", bottom=True)
    if roof_garden:
        for x in (-w * .42, -w * .1, w * .24):
            planter(mb, x, -d / 2 + 1.1, H, 2.6, .8)
        with mb.at(w * .33, 0, H):                                   # pergola
            for sx in (-1.8, 1.8):
                for sy in (-2.2, 2.2):
                    mb.box(sx - .07, sy - .07, 0, sx + .07, sy + .07, 2.5, accent)
            for q in range(14):
                mb.box(-2.1, -2.5 + q * .38, 2.5, 2.1, -2.42 + q * .38, 2.66, accent)
            mb.cbox(0, 0, 0, 1.8, .8, .7, accent)
        planter(mb, w * .33, d / 2 - 1.2, H, 4, .9)
    hvac(mb, -w * .2, d * .12, H + ph + .25, 2.4, 1.4), mb.cbox(-w * .02, d * .12, H + ph + .25, 2.2, 2.2, 1.6, "seam#a0a4a8")
    return mb


def planter(mb, x, y, z, w, d, h=.6, n=260):
    with mb.at(x, y, z):
        mb.cbox(0, 0, 0, w, d, h, "concrete"), mb.cbox(0, 0, h - .02, w - .12, d - .12, .04, "soil")
        for _ in range(int(n * w * d / 2)):
            px, py = mb.r.uniform(-w / 2, w / 2) * .95, mb.r.uniform(-d / 2, d / 2) * .95
            leaf(mb, px, py, h + mb.r.random() ** 1.5 * .9, .13, mb.r.choice(("leaf_a", "leaf_b", "leaf_c")))


# 7-8 ----------------------------------------------------------------------

def curtain(mb, poly, z, floors, fh, panel, glass, mull="steel_dark", fins=0.0, spandrel=.9, span_mat="steel_dark", every=1, wob=.006):
    """Curtain wall over a CCW footprint: panes, spandrels, mullions and optional fins."""
    top = z + floors * fh
    for i, L, ctx in sides(mb, poly):
        with ctx:
            ps = split(L, panel)
            for f in range(floors):
                a0 = z + f * fh
                mb.box(0, -.05, a0, L, 0, a0 + spandrel * .35, span_mat, skip="klr")
                mb.box(0, -.02, a0 + spandrel * .35, L, .02, a0 + spandrel, span_mat, skip="klrb")
                for a, b in ps:
                    mb.pane(a, b, a0 + spandrel, a0 + fh, .06, glass, wob)
            for n, (a, _) in enumerate(ps + [(L, L)]):
                o = fins if fins and n % every == 0 else .09
                mb.box(a - .04, -o, z, a + .04, .06, top, mull, skip="kb")
    return top


def office_tower(w=28, d=20, floors=14, glass="win_office", fins=.45, frame="steel", podium=True, seed=7):
    mb = MB("irodahaz", seed)
    pw, pd = w + 7, d + 6
    z = 0
    if podium:
        for i, L, ctx in sides(mb, rect(pw, pd)):
            with ctx:
                for j, (a, b) in enumerate(split(L, 4)):
                    o = (a + .3, b - .3, .15, 7.0)
                    wall_hole(mb, a, b, 0, 8, o, "stone", .7)
                    window(mb, *o, y=.6, frame="frame_dark", glass=glass, cols=2, rows=1, transom=.45, t=.08)
                ledge(mb, L, 7.4, .3, .5, "stone", .3)
        z = 8
        inner = flat_roof(mb, rect(pw, pd), z, 1.0, wall="stone", floor="pavers", cap="steel_dark")
        for x in (-pw / 2 + 2.2, pw / 2 - 2.2):
            for y in (-8, -2, 4, 9):
                planter(mb, x, y, z, 1.2, 3.4, .5, 200)
        mb.box(-5, -pd / 2 - 4, 4.1, 5, -pd / 2, 4.4, "steel_dark"), mb.box(-4.8, -pd / 2 - 3.8, 4.05, 4.8, -pd / 2, 4.1, "strip")
        for x in (-4.6, 4.6):
            mb.cyl(x, -pd / 2 - 3.6, 0, 4.1, .14, "steel", n=14)
        text(mb, "KÖZPONT", 0, -pd / 2 - 4, 4.5, .9, "sign_cool", .12)
    fh = 3.8
    top = curtain(mb, rect(w, d), z, floors, fh, 1.5, glass, frame, fins, span_mat="steel_dark", every=1)
    # recessed sky-lobby band
    for i, L, ctx in sides(mb, rect(w, d)):
        with ctx:
            mb.box(-.5, -.55, top, L + .5, .3, top + .45, frame)
            zf = z + (floors // 2) * fh
            mb.box(-.5, -.6, zf - .1, L + .5, .05, zf + .35, frame, skip="k")
    flat_roof(mb, rect(w, d), top + .4, 1.4, wall="steel_dark", floor="gravel", cap=frame)
    zr = top + .4
    for i, L, ctx in sides(mb, rect(w * .55, d * .5), zr):           # louvred plant room
        with ctx:
            for q in range(16):
                mb.box(0, -.1, q * .24, L, .05, q * .24 + .13, "steel")
            mb.face([(0, .06, 0), (L, .06, 0), (L, .06, 4), (0, .06, 4)], "black")
    mb.prism(rect(w * .55, d * .5), zr + 3.85, zr + 4, "steel_dark")
    for x in (-10.5, 10.5):
        hvac(mb, x, 3, zr, 3, 2, 1.6), hvac(mb, x, -3, zr, 3, 2, 1.6)
    mb.tube((3, 0, zr + 4), (3, 0, zr + 12), .09, "steel", r1=.03), mb.sphere(3, 0, zr + 12, .14, "beacon", n=8, m=6)
    return mb


def chamfered(w, d, c):
    X, Y = w / 2, d / 2
    return [(-X + c, -Y), (X - c, -Y), (X, -Y + c), (X, Y - c), (X - c, Y), (-X + c, Y), (-X, Y - c), (-X, -Y + c)]


def skyscraper(w=36, floors=(14, 12, 9, 5), glass="win_bronze", frame="gold", fh=3.9, spire=True, seed=8):
    mb = MB("felhokarcolo", seed)
    z = 0
    P = chamfered(w + 3, w + 3, 5)
    for i, L, ctx in sides(mb, P):
        with ctx:
            for a, b in split(L, 5):
                o = (a + .5, b - .5, .2, 9.4)
                wall_hole(mb, a, b, 0, 11, o, "stone", .9)
                window(mb, *o, y=.8, frame="frame_dark", glass=glass, cols=3, rows=2, transom=.2, t=.09)
                mb.box(a - .3, -.35, 0, a + .3, 0, 11, "stone", skip="kb")
                mb.box(a - .1, -.42, 1, a + .1, -.35, 10, frame, skip="k")
            cornice(mb, L, 10.4, [(.45, .35), (.7, .3)], "stone")
    mb.face([(*p, 11.02) for p in P], "pavers")
    z = 11
    size = w
    for n, fl in enumerate(floors):
        poly = chamfered(size, size, 4.6 - n * .4)
        z1 = curtain(mb, poly, z, fl, fh, 1.6, glass, "steel_dark", .5, .8, every=4, span_mat="steel_dark", wob=.004)
        for i, L, ctx in sides(mb, poly):
            with ctx:
                for a, b in split(L, 6.4) if L > 8 else [(0, L)]:
                    mb.box(a - .2, -.62, z, a + .2, 0, z1 + 1.2, frame, skip="kb")
                mb.box(-.2, -.7, z1 - .3, L + .2, 0, z1 + 1.3, frame, skip="k")
        mb.face([(*p, z1 + .6) for p in poly], "gravel")
        z, size = z1 + .3, size - 5.2
    size += 5.2
    zc = z + .3
    for q in range(5):                                              # crown rings
        s = size - 2.4 - q * 1.9
        for i, L, ctx in sides(mb, chamfered(s, s, 2.6), zc):
            with ctx:
                for a, b in split(L, 1.2):
                    mb.box(a - .06, -.05, 0, a + .06, .1, 3.0, frame, skip="b")
                mb.box(0, -.1, 2.8, L, .15, 3.05, frame), mb.face([(0, .3, 0), (L, .3, 0), (L, .3, 3), (0, .3, 3)], "steel_dark"), mb.box(0, .05, .1, L, .2, .28, "strip")
        mb.face([(*p, zc + 2.9) for p in chamfered(s, s, 2.6)], "steel_dark")
        zc += 3.0
    if spire:
        mb.cyl(0, 0, zc, zc + 9, .7, "steel", r1=.35, n=12), mb.cyl(0, 0, zc + 9, zc + 24, .3, "steel", r1=.05, n=8)
        mb.sphere(0, 0, zc + 24, .3, "beacon", n=8, m=6)
    return mb


# 9 ------------------------------------------------------------------------

def factory(w=40, d=24, saw=5, wall="brick_red", roof="seam#b4b9bd", stack=True, silos=3, yard=True, seed=9):
    mb = MB("gyar", seed)
    H = 7.2
    poly = rect(w, d)
    for i, L, ctx in sides(mb, poly):
        with ctx:
            bays = split(L, 5)
            for j, (a, b) in enumerate(bays):
                dock = i == 0 and 1 <= j <= 3
                if dock:
                    o = (a + .7, b - .7, 1.1, 4.4)
                    wall_hole(mb, a, b, 0, H, o, wall, .35)
                    for q in range(11):
                        mb.box(o[0], .28, 1.1 + q * .3, o[1], .33, 1.1 + q * .3 + .27, "steel" if j != 2 else "blue", skip="k")
                    mb.box(o[0] - .2, -.25, 4.45, o[1] + .2, 0, 4.75, "rubber"), mb.box(o[0] - .22, -.22, 1.1, o[0], 0, 4.45, "rubber")
                    mb.box(o[1], -.22, 1.1, o[1] + .22, 0, 4.45, "rubber")
                    mb.box(a + .3, -1.4, 0, b - .3, 0, 1.08, "concrete", skip="bk")
                    for s in (a + .9, b - 1.2):
                        mb.box(s, -1.5, .5, s + .3, -1.4, 1.0, "rubber")
                    text(mb, str(j), (a + b) / 2, 0, 5.3, .8, "paint_white")
                else:
                    o = (a + .8, b - .8, 1.3, 5.6)
                    wall_hole(mb, a, b, 0, H, o, wall, .3)
                    window(mb, *o, y=.24, frame="frame_green", glass="win_office", cols=5, rows=6, t=.05)
                    sill(mb, *o[:3], "concrete")
                    mb.box(o[0] - .2, -.05, o[3], o[1] + .2, 0, o[3] + .4, "concrete", skip="k")
            for x in [a for a, _ in bays] + [L]:
                mb.box(max(-.2, x - .35), -.22, 0, min(L + .2, x + .35), 0, H + .1, wall, skip="kb")
            ledge(mb, L, H - .1, .3, .3, "concrete", .28)
    sw = w / saw                                                    # sawtooth roof, glazing to the left
    for n in range(saw):
        x0, x1 = -w / 2 + n * sw, -w / 2 + (n + 1) * sw
        zt = H + 3.2
        mb.face([(x1, -d / 2 - .1, H + .15), (x1, d / 2 + .1, H + .15), (x0, d / 2 + .1, zt), (x0, -d / 2 - .1, zt)], roof)
        for s in (-1, 1):
            q = [(x0, s * d / 2, H + .1), (x1, s * d / 2, H + .1), (x0, s * d / 2, zt - .05)]
            mb.face(q if s < 0 else q[::-1], wall)
        with mb.at(x0 - .02, d / 2, H + .15, -90):
            mb.box(0, -.05, 0, d, .1, .5, "steel_dark"), mb.box(0, -.12, 2.85, d, .1, 3.1, "steel_dark")
            for a, b in split(d, 1.5):
                mb.pane(a, b, .5, 2.9, 0, "win_green"), mb.box(a - .04, -.06, .5, a + .04, .02, 2.9, "white", skip="k")
        for y in (-d * .25, d * .25):
            xm = x0 + sw * .55
            zz = zt - (zt - H) * .55
            mb.cyl(xm, y, zz - .2, zz + .9, .35, "steel", n=14), mb.cyl(xm, y, zz + 1.0, zz + 1.35, .55, "steel", r1=.15, n=14)
    if stack:
        x, y = -w / 2 + 4, d / 2 + 5
        mb.cbox(x, y, 0, 4.4, 4.4, 3, wall), mb.cbox(x, y, 3, 4.7, 4.7, .3, "concrete")
        r = lambda q: 1.75 - .8 * q / 33
        mb.cyl(x, y, 3.3, 24, r(3), wall, r1=r(24), n=28)
        for q in range(4):
            mb.cyl(x, y, 24 + q * 2.6, 26.6 + q * 2.6, r(24 + q * 2.6) + .01, "red" if q % 2 == 0 else "paint_white", r1=r(26.6 + q * 2.6) + .01, n=28)
        mb.cyl(x, y, 34.4, 34.9, 1.15, "concrete", n=28), mb.cyl(x, y, 34.91, 34.92, .75, "black", n=20)
        for zz in (12, 23):
            mb.cyl(x, y, zz, zz + .15, r(zz) + .7, "steel_dark", n=24)
            pts = [(x + (r(zz) + .68) * math.cos(t * math.pi / 8), y + (r(zz) + .68) * math.sin(t * math.pi / 8)) for t in range(17)]
            railing(mb, pts, zz + .15, 1.0, "steel_dark", .5)
        for a in range(2):
            mb.tube((x - .2 + a * .4, y - 1.9, 3.3), (x - .2 + a * .4, y - 1.4, 34), .02, "steel_dark", n=5)
    for n in range(silos):
        x, y = w / 2 + 4.5, -d / 2 + 4 + n * 6.2
        for a in range(6):
            t = a * math.pi / 3
            mb.box(x + 2.3 * math.cos(t) - .12, y + 2.3 * math.sin(t) - .12, 0, x + 2.3 * math.cos(t) + .12, y + 2.3 * math.sin(t) + .12, 3, "steel_dark")
        mb.cyl(x, y, 1.3, 3, .4, "steel", r1=2.5, n=28), mb.cyl(x, y, 3, 12.5, 2.5, "corrugated", n=36), mb.cyl(x, y, 12.5, 13.8, 2.6, "steel", r1=.5, n=28)
        mb.tube((x - 2.6, y, 3), (x - 2.6, y, 13), .02, "steel_dark"), mb.tube((x - 2.6, y + .4, 3), (x - 2.6, y + .4, 13), .02, "steel_dark")
        for s in range(24):
            mb.tube((x - 2.6, y, 3 + s * .42), (x - 2.6, y + .4, 3 + s * .42), .012, "steel_dark", n=4)
    if silos:
        yy = -d / 2 + 4
        mb.box(w / 2 + 3.9, yy - 1, 14, w / 2 + 5.1, yy + 6.2 * (silos - 1) + 1, 14.15, "steel_dark")
        railing(mb, [(w / 2 + 3.9, yy - 1), (w / 2 + 3.9, yy + 6.2 * (silos - 1) + 1)], 14.15, 1, "paint_yellow", .8)
        railing(mb, [(w / 2 + 5.1, yy - 1), (w / 2 + 5.1, yy + 6.2 * (silos - 1) + 1)], 14.15, 1, "paint_yellow", .8)
        for q, (m, rr) in enumerate((("steel", .22), ("copper", .16), ("paint_yellow", .12))):
            zq = 6.2 + q * .55
            mb.tube((w / 2 - .5, d / 2 - 1.5, zq), (w / 2 + 4.5, d / 2 - 1.5, zq), rr, m, n=12), mb.tube((w / 2 + 4.5, d / 2 - 1.5, zq), (w / 2 + 4.5, d / 2 - 5, zq), rr, m, n=12)
    if yard:
        mb.box(-w / 2 - 5, -d / 2 - 13, -.3, w / 2 + 10, d / 2 + 10, .02, "asphalt", skip="b")
        for j in range(4):
            x = -w / 2 + 5 + j * 5
            mb.box(x - .07, -d / 2 - 11, .02, x + .07, -d / 2 - 1.5, .03, "paint_yellow", skip="b")
        r = mb.r
        for n, (cx, cy, rot, m) in enumerate(((13, -d / 2 - 5, 8, "blue"), (13.4, -d / 2 - 8.5, 2, "orange"), (13.2, -d / 2 - 6.6, 5, "green"))):
            with mb.at(cx, cy, 0 if n < 2 else 2.6, rot):
                container(mb, m)
        for q in range(10):
            pallet(mb, r.uniform(-19, -16.5), -d / 2 - 2 - q * .95 % 7, r.uniform(-8, 8), r.randrange(1, 4))
        text(mb, "BUILDCONTROL MŰVEK", 0, -d / 2 - .02, 6.15, .75, "paint_white")
    return mb


def container(mb, mat, L=6.06, W=2.44, H=2.59):
    mb.box(-L / 2, -W / 2, .1, L / 2, W / 2, H, mat)
    for s in (-1, 1):
        for i in range(24):
            x = -L / 2 + .2 + i * (L - .4) / 24
            y = s * W / 2
            mb.box(x, min(y, y + s * .045), .22, x + .13, max(y, y + s * .045), H - .12, mat, skip="tb")
        for x in (-L / 2, L / 2):
            mb.cbox(x * .985, s * W / 2 * .985, 0, .18, .18, H + .02, "steel_dark")


def pallet(mb, x, y, rot, n):
    with mb.at(x, y, 0, rot):
        for q in range(n):
            z = q * .95
            mb.cbox(0, 0, z, 1.2, .8, .14, "wood_warm")
            mb.cbox(0, 0, z + .14, 1.1, .74, .78, mb.r.choice(("wood_warm", "offwhite", "blue", "pvc")))


# 10 -----------------------------------------------------------------------

def fire_station(bays=3, wall="brick_red", accent="concrete", gate="red", seed=10):
    mb = MB("tuzoltosag", seed)
    bw = 5.2
    w, d, H1, H2 = bays * bw + 7, 15, 5.4, 3.5
    X = -w / 2
    for i, L, ctx in sides(mb, rect(w, d)):
        with ctx:
            if i == 0:
                for j in range(bays):
                    a, b = j * bw, (j + 1) * bw
                    o = (a + .55, b - .55, .02, 4.4)
                    wall_hole(mb, a, b, 0, H1, o, accent, .45)
                    for q in range(6):
                        zz = o[2] + q * .73
                        mb.box(o[0], .34, zz + .01, o[1], .4, zz + .71, gate, skip="k")
                        for c in range(4):
                            xx = o[0] + .12 + c * (o[1] - o[0] - .1) / 4
                            if q in (3, 4):
                                mb.box(xx, .31, zz + .08, xx + .86, .34, zz + .63, "white", skip="k"), mb.pane(xx + .05, xx + .81, zz + .13, zz + .58, .305, "win_office")
                            else:
                                mb.box(xx, .32, zz + .1, xx + .86, .34, zz + .61, gate, skip="k")
                    text(mb, str(j + 1), (a + b) / 2, 0, 4.62, .55, "red")
                    for s in (a + .3, b - .3):
                        mb.cyl(s, -.5, 0, 1, .1, "paint_yellow", n=12), mb.cyl(s, -.5, .4, .62, .105, "black", n=12, cap=False)
                a = bays * bw
                o = (a + 1.2, a + 3.4, .02, 3)
                wall_hole(mb, a, a + 4.6, 0, H1, o, wall, .5), window(mb, *o, y=.4, frame="frame_dark", glass="win_office", cols=2, transom=.22)
                mb.box(a + .7, -1.8, 3.2, a + 3.9, 0, 3.4, gate)
                o = (a + 5, L - .5, 1.1, 3)
                wall_hole(mb, a + 4.6, L, 0, H1, o, wall, .3), window(mb, *o, y=.24, frame="frame_dark", cols=2)
            else:
                for a, b in split(L, 5):
                    o = (a + 1, b - 1, 1.4, 3.4)
                    wall_hole(mb, a, b, 0, H1, o, wall, .3), window(mb, *o, y=.24, frame="frame_dark", cols=3), sill(mb, *o[:3], accent)
            ledge(mb, L, H1 - .15, .12, .45, accent, .1)
            z = H1 + .3
            for a, b in split(L, 2.6):                              # ribbon windows upstairs
                o = (a + .08, b - .08, z + 1, z + 2.6)
                wall_hole(mb, a, b, z, z + H2, o, wall, .25), window(mb, *o, y=.2, frame="frame_dark", cols=2)
            ledge(mb, L, z + .8, .08, .18, accent), ledge(mb, L, z + 2.62, .08, .18, accent)
    zr = H1 + .3 + H2
    flat_roof(mb, rect(w, d), zr, .8, wall=wall, cap=accent)
    with mb.at(X + bays * bw / 2, -d / 2):
        text(mb, "TŰZOLTÓSÁG", 0, -.02, zr + .06, .62, "sign_red", .1)
    # hose tower
    tx, ty, tw, th = w / 2 - 2.4, d / 2 - 3.2, 4.2, 17
    for i, L, ctx in sides(mb, rect(tw, tw, tx, ty), zr - .5):
        with ctx:
            h = th - zr
            o = (L / 2 - .5, L / 2 + .5, 1, h - 1.8)
            wall_hole(mb, 0, L, 0, h, o, wall, .35), window(mb, *o, y=.28, frame="frame_dark", cols=1, rows=6)
            o = (.35, L - .35, h + .5, h + 2.1)
            wall_hole(mb, 0, L, h, h + 2.6, o, accent, .4)
            for q in range(9):
                mb.box(o[0], .12, o[2] + q * .18, o[1], .3, o[2] + q * .18 + .07, "steel_dark")
            ledge(mb, L, h - .1, .1, .22, accent, .1), ledge(mb, L, h + 2.5, .25, .25, accent, .25)
    zt = th - .5 + 2.75
    mb.face([(*p, zt) for p in rect(tw, tw, tx, ty)], "gravel")
    mb.tube((tx, ty, zt), (tx, ty, zt + 5), .06, "steel", r1=.02), mb.sphere(tx, ty, zt + 5, .1, "beacon", n=8, m=6)
    mb.cyl(tx + 1, ty + 1, zt, zt + .6, .25, "red", n=14), mb.cyl(tx + 1, ty + 1, zt + .6, zt + 1.0, .5, "red", r1=.2, n=14)
    hvac(mb, -4, 2, zr, 3, 2, 1.4), hvac(mb, 1, 3, zr, 2, 1.4, 1.2)
    mb.box(-w / 2 - 1, -d / 2 - 9, -.3, w / 2 + 1, d / 2 + 2, .02, "concrete", skip="b")
    for j in range(bays):
        a = X + j * bw
        mb.box(a + .6, -d / 2 - 8.6, .02, a + .75, -d / 2 - .8, .03, "paint_yellow", skip="b"), mb.box(a + bw - .75, -d / 2 - 8.6, .02, a + bw - .6, -d / 2 - .8, .03, "paint_yellow", skip="b")
    fx = w / 2 - 1.2
    mb.cyl(fx, -d / 2 - 5, 0, 9, .07, "steel", r1=.04, n=10)
    for q, m in enumerate(("green", "paint_white", "red")):          # Hungarian flag, bottom to top
        for s in range(6):
            wv = lambda t: math.sin(t * 1.1) * .16
            x0, x1, z0 = fx + .05 + s * .38, fx + .05 + (s + 1) * .38, 7.3 + q * .5
            mb.face([(x0, -d / 2 - 5 + wv(s), z0), (x1, -d / 2 - 5 + wv(s + 1), z0), (x1, -d / 2 - 5 + wv(s + 1), z0 + .5), (x0, -d / 2 - 5 + wv(s), z0 + .5)], m)
    return mb


ALL = dict(csaladi_haz=family_house, modern_villa=villa, sorhaz=row_houses, sarki_berhaz=tenement, tegla_loft=brick_loft,
           modern_tarsashaz=modern_apartment, irodahaz=office_tower, felhokarcolo=skyscraper, gyar=factory, tuzoltosag=fire_station)
