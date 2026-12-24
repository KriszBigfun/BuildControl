"""Sample district assembled only from kit parts (80 m street grid, 60 m blocks)."""
import math
import random
import bpy
from . import buildings as B, street as R
from .core import MB

XS, YS = (-160, -80, 0, 80, 160), (-80, 0, 80, 160)


class City:
    def __init__(self, seed=7):
        self.r, self.mesh = random.Random(seed), {}

    def put(self, key, make, x, y, rot=0, z=0, s=1):
        """Place an instance; geometry is generated once per key and then shared."""
        if key not in self.mesh:
            o = make().obj()
            self.mesh[key] = o.data
            bpy.data.objects.remove(o)
        o = bpy.data.objects.new(key, self.mesh[key])
        o.location, o.rotation_euler.z, o.scale = (x, y, z), math.radians(rot), (s, s, s)
        bpy.context.scene.collection.objects.link(o)
        return o


def terrain():
    mb = MB("terep", 1)
    n, size = 60, 9000
    h = lambda x, y: -.32 + max(0, math.hypot(x, y) - 900) ** 1.2 * .010 * (1 + .55 * math.sin(x * .0021 + 1) + .5 * math.sin(y * .0027) + .3 * math.sin((x + y) * .0053))
    g = [size * (abs(t) ** 1.8) * (1 if t > 0 else -1) for t in [2 * i / n - 1 for i in range(n + 1)]]
    for a, b in zip(g, g[1:]):
        for c, d in zip(g, g[1:]):
            mb.face([(a, c, h(a, c)), (b, c, h(b, c)), (b, d, h(b, d)), (a, d, h(a, d))], "grass", smooth=True)
    return mb, h


def park():
    mb = MB("park", 3)
    mb.box(-30, -30, -.3, 30, 30, .15, "grass", skip="b")
    for a in (45, -45):
        with mb.at(rot=a):
            mb.box(-39, -1.5, .1, 39, 1.5, .17 + (a > 0) * .004, "gravel", skip="b")
    mb.cyl(0, 0, .1, .185, 9, "pavers", n=48), mb.cyl(0, 0, .185, .65, 4.4, "stone", n=40), mb.cyl(0, 0, .65, .652, 4.0, "water", n=40)
    mb.cyl(0, 0, .6, 1.5, .5, "stone", r1=.3, n=20), mb.cyl(0, 0, 1.5, 1.8, .4, "stone", r1=1.5, n=28), mb.cyl(0, 0, 1.8, 1.81, 1.35, "water", n=28)
    mb.cyl(0, 0, 1.8, 2.6, .22, "stone", n=14), mb.sphere(0, 0, 2.75, .3, "stone")
    for k in range(4):
        with mb.at(rot=45 + 90 * k):
            B.flowerbed(mb, 10.5, 2.2, 15, 3.6), B.flowerbed(mb, 10.5, -3.6, 15, -2.2)
    for x0, y0, x1, y1 in ((-29.6, -29.6, -5, -28.9), (5, -29.6, 29.6, -28.9), (-29.6, 28.9, -5, 29.6), (5, 28.9, 29.6, 29.6), (-29.6, -28.9, -28.9, -5), (-29.6, 5, -28.9, 28.9), (28.9, -28.9, 29.6, -5), (28.9, 5, 29.6, 28.9)):
        with mb.at(z=.15):
            B.hedge(mb, x0, y0, x1, y1, .8)
    return mb


def plaza():
    mb = MB("ter", 4)
    mb.box(-30, -30, -.3, 30, 30, .15, "pavers", skip="b")
    return mb


def yard():
    mb = MB("udvar", 5)
    mb.box(-30, -30, -.3, 30, 30, .015, "grass", skip="b")
    return mb


def build():
    c = City()
    r, put = c.r, c.put
    mb, h = terrain()
    mb.obj()
    # --- streets
    for x in XS:
        for y in YS:
            put("X", R.road_cross, x, y)
            if y < YS[-1]:
                for k in (20, 40, 60):
                    mid = k == 40 and (x + y) % 160 == 0
                    put("Z" if mid else "S", lambda m=mid: R.road_straight(m), x, y + k)
            if x < XS[-1]:
                for k in (20, 40, 60):
                    mid = k == 40 and (x + y) % 160 != 0
                    put("Z" if mid else "S", lambda m=mid: R.road_straight(m), x + k, y, 90)
    # --- blocks: (x, y) is the block centre
    for x in (-120, -40, 40, 120):
        for y in (-120, -40, 40, 120, 200):
            ground = plaza if (x, y) in ((40, 120), (-40, 120)) else yard
            if (x, y) != (-40, -40):
                put(ground.__name__, ground, x, y)
    put("park", park, -40, -40)
    # north-west: historic corner, loft and office tower behind
    put("berhaz", B.tenement, -23, 20)
    put("loft", B.brick_loft, -48, 18)
    put("berhaz2", lambda: B.tenement(w=24, d=18, wall="plaster#d8a58c", roof="tile_brown", dome="steel_dark", floors=5, seed=14), -20, 57, 90)
    put("loft2", lambda: B.brick_loft(w=18, d=14, floors=6, wall="brick_yellow", tank=False, escape=False, seed=15), -61, 50, -90)
    # north-east
    put("tarsas", B.modern_apartment, 24.5, 20)
    put("tuzolto", B.fire_station, 54.5, 27)
    put("tarsas2", lambda: B.modern_apartment(w=22, floors=9, wall="plaster#c9d2d4", accent="wood_grey", seed=16), 60, 55, 90)
    put("berhaz3", lambda: B.tenement(w=30, d=18, wall="plaster#dfe0d2", trim="plaster#ffffff", floors=4, seed=17), 30, 60, 180)
    # south-east: homes
    put("villa", B.villa, 25, -54)
    put("haz", B.family_house, 53, -58)
    put("sor", B.row_houses, 60, -24, 90)
    put("sor2", lambda: B.row_houses(5, B.ROW_STYLES[1:6], seed=18), 27, -18, 180)
    # downtown to the north
    put("felho", lambda: B.skyscraper(floors=(10, 8, 6, 4)), 38, 118)
    put("iroda", B.office_tower, -38, 108)
    put("iroda2", lambda: B.office_tower(w=24, d=22, floors=24, glass="win_green", frame="white", fins=.25, podium=False, seed=19), -120, 112)
    put("iroda3", lambda: B.office_tower(w=30, d=18, floors=18, glass="win_bronze", frame="gold", fins=.6, podium=False, seed=20), 118, 120)
    put("felho2", lambda: B.skyscraper(w=30, floors=(11, 8, 6), glass="win_office", frame="steel", seed=21), -30, 196)
    put("iroda4", lambda: B.office_tower(w=26, d=26, floors=20, glass="win_office", frame="steel_dark", fins=.3, seed=22), 60, 195)
    # west and east
    put("tarsas3", lambda: B.modern_apartment(w=30, floors=6, wall="brick_red", accent="plaster#efece4", roof_garden=False, seed=23), -115, 20)
    put("loft3", lambda: B.brick_loft(w=26, d=16, floors=7, wall="brick_dark", tank=True, escape=False, seed=24), -120, 54, 0)
    put("sor", B.row_houses, -100, -40, 90), put("sor2", None, -132, -22, 180)
    put("gyar", B.factory, 118, -38)
    put("tarsas4", lambda: B.modern_apartment(w=26, floors=8, wall="plaster#e2c9a8", accent="wood_warm", seed=25), 107, 20)
    put("berhaz2", None, 138, 21), put("loft", None, 120, 56)
    styles = [dict(), dict(wall="plaster#c7d3cf", roof="tile_brown", shutter="blue", garage=False, seed=31), dict(wall="brick_yellow", roof="slate", shutter=None, dormers=1, seed=32),
              dict(wall="plaster#e3b98e", roof="tile_red", shutter="frame_brown", pitch=36, seed=33)]
    for i, x in enumerate((-139, -115, -57, -33, 21, 45, 69, 103, 127)):
        k = i % 4
        put(f"haz{k}", lambda k=k: B.family_house(**styles[k]), x - 2, -102, 180)
    # --- street life
    trees = [("fa1", lambda: R.tree(seed=1)), ("fa2", lambda: R.tree(h=8, spread=3.2, seed=2)), ("fa3", lambda: R.tree(h=10.5, spread=3.8, leaves=11000, seed=5))]
    grated = ("fa_racs", lambda: R.tree(h=8, spread=2.9, leaves=8000, grate=True, seed=4))
    pines = ("fenyo", lambda: R.conifer(seed=3))
    paints = [k for k in ("car_red", "car_blue", "car_white", "car_grey", "car_black", "car_yellow", "car_white", "car_grey")]

    def vehicle(x, y, rot):
        k, p = r.choice(("sedan", "sedan", "hatch", "suv", "suv", "van")), r.choice(paints)
        put(f"{k}_{p}", lambda: R.car(k, p), x, y, rot)

    def along(vertical, fixed, start):
        """Furnish one 60 m street segment between two junctions."""
        def at(u, side, d, key, make, rot=0, **kw):                 # u along the street, d from its axis
            a = rot + (0 if side > 0 else 180)
            if vertical:
                put(key, make, fixed + side * d, start + u, a, **kw)
            else:
                put(key, make, start + u, fixed - side * d, a - 90, **kw)
        for side in (-1, 1):
            for i in range(3):
                at(20 + i * 20 - (6 if side > 0 else -4), side, 6.9, "lampa", R.lamp, 180, z=.15)
            for i in range(6):
                if abs(14 + i * 10 - 40) > 5 and r.random() < .8:
                    at(14.5 + i * 10, side, 7.6, *grated, r.uniform(0, 360), z=.15, s=r.uniform(.8, 1.05))
            for i in range(9):
                u = 14 + i * 5.05 + (5 if i > 4 else 0)
                if abs(u - 40) > 6.5 and r.random() < .62:
                    k, p = r.choice(("sedan", "hatch", "suv", "van", "sedan")), r.choice(paints)
                    at(u + r.uniform(-.2, .2), side, 4.85, f"{k}_{p}", lambda k=k, p=p: R.car(k, p), 180 + r.uniform(-1.5, 1.5))
            for u in (r.uniform(14, 30), r.uniform(48, 66)):
                if r.random() < .55:
                    k, p = r.choice(("sedan", "hatch", "suv")), r.choice(paints)
                    at(u, side, 1.75, f"{k}_{p}", lambda k=k, p=p: R.car(k, p), 180)
            at(27, side, 9.0, "pad", R.bench, 90, z=.15), at(28.6, side, 9.0, "kuka", R.bin_, z=.15)
            if r.random() < .4:
                at(50, side, 7, "csap", R.hydrant, 90, z=.15)
            if r.random() < .3:
                at(56, side, 8.6, "bicikli", R.bike_rack, 90, z=.15)
    for x in XS:
        for y in YS[:-1]:
            along(True, x, y)
    for y in YS:
        for x in XS[:-1]:
            along(False, y, x)
    for x in XS[1:4]:
        for y in YS[:3]:
            for k in range(4):
                a = math.radians(90 * k)
                px, py = 7.2, -9.4                                  # kerb corner facing oncoming traffic
                put("jelzo_z" if k % 2 == 0 else "jelzo_p", lambda g=(k % 2 == 0): R.traffic_light(g), x + px * math.cos(a) - py * math.sin(a), y + px * math.sin(a) + py * math.cos(a), 90 * k, z=.15)
    put("busz", R.bus, 1.95, -27, 180), put("busz", None, -36, 1.95 - 3.9, 90), put("busz", None, 33, 81.9, -90)
    put("megallo", R.bus_stop, 8.6, -34, 90 + 180, z=.15), put("megallo", None, -30, -8.6, 180, z=.15)
    for _ in range(120):                                            # park and garden trees
        x, y = r.uniform(-67, -13), r.uniform(-67, -13)
        dx, dy = x + 40, y + 40
        if math.hypot(dx, dy) < 12 or min(abs(dx - dy), abs(dx + dy)) < 4.2 or r.random() < .45:
            continue
        put(*(pines if r.random() < .16 else r.choice(trees)), x, y, r.uniform(0, 360), z=.15, s=r.uniform(.8, 1.25))
    for k in range(12):
        a = math.radians(30 * k + 15)
        put("pad", R.bench, -40 + 7.6 * math.cos(a), -40 + 7.6 * math.sin(a), 30 * k + 15 - 90, z=.18)
        if k % 3 == 0:
            put("kandelaber", R.lamp_classic, -40 + 9.6 * math.cos(a), -40 + 9.6 * math.sin(a), 0, z=.15)
    for x, y in ((14, -36), (13.5, -30), (38, -33), (43, -45), (66, -46), (44, -34), (-14, 34), (-60, 32), (-30, 34), (16, 38), (12.5, 34), (-150, -60), (-120, -62), (-128, -55), (-92, -64), (-146, 60), (-95, 35), (146, 40), (100, 38), (95, 62), (33, -36)):
        put(*r.choice(trees), x, y, r.uniform(0, 360), s=r.uniform(.7, 1.0))
    for x in (14, 20, 62, 66):
        for y in range(92, 150, 9):
            put(*trees[1], x, y, r.uniform(0, 360), z=.15, s=.8)
    for x in range(-150, 156, 11):
        for y in (-114, -124, -135):
            if r.random() < .8:
                put(*(pines if r.random() < .25 else r.choice(trees)), x + r.uniform(-4, 4), y + r.uniform(-4, 4), r.uniform(0, 360), s=r.uniform(.85, 1.3))
    for _ in range(11000):                                           # woodland belt around the district
        a, d = r.uniform(0, 6.283), 215 + 900 * r.random() ** 1.6
        x, y = d * math.cos(a), d * math.sin(a)
        grove = math.sin(x * .016 + 2) + math.sin(y * .019) + math.sin((x - y) * .011 + 1) + r.uniform(-.7, .7)
        if (abs(x) < 172 and -150 < y < 235) or grove < .35:
            continue
        put(*(pines if r.random() < .4 else r.choice(trees)), x, y, r.uniform(0, 360), z=h(x, y), s=r.uniform(.9, 1.6))
    return c
