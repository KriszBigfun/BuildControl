"""What makes a wall, a yard or a roof look lived in: machines, pots, pipes, boxes, garage doors, and animals. Fronts face -y; pieces for walls have their back at y = 0."""
import math, random
import bmesh
from mathutils import Vector
from .forge import PI, rrect
D = {}
def d(f): D[f.__name__.rstrip('_')] = f; return f


def leaves(p, x, y, z, r, n, size, key='leaf', sz=1., seed=0, core='leaf'):
    """A bushy plant: folded leaves turned outwards round a small core. Far away only the core is left, full size."""
    if p.lod: p.ball(x, y, z, r * .92, core, sz=sz, n=1, rough=.3, seed=seed); return
    p.ball(x, y, z, r * .62, core, sz=sz, n=1, rough=.2, seed=seed); R = random.Random(seed * 31 + 7); bm = bmesh.new(); up = Vector((0, 0, 1))
    for i in range(n):
        t = 1 - 1.72 * (i + .5) / n; a = i * 2.39996 + R.uniform(-.3, .3); q = math.sqrt(max(0, 1 - t * t)); d = Vector((q * math.cos(a), q * math.sin(a), t)); side = d.cross(up).normalized() if abs(d.z) < .98 else Vector((1, 0, 0)); along = (side.cross(d) * R.uniform(-.9, -.1) + d * R.uniform(.25, .8) + side * R.uniform(-.4, .4)).normalized(); w = along.cross(d).normalized(); k = size * R.uniform(.75, 1.25); c = Vector((x, y, z)) + Vector((d.x * r, d.y * r, d.z * r * sz)) * R.uniform(.62, .86); m = c + along * k * .5 + d * k * .10; e = c + along * k - d * k * .06
        A, B, C, D_ = [bm.verts.new(v) for v in (c, m + w * k * .30 - d * k * .05, e, m - w * k * .30 - d * k * .05)]; M = bm.verts.new(m + d * k * .03); [bm.faces.new(f) for f in ((A, B, M), (B, C, M), (C, D_, M), (D_, A, M))]
    p.put(bm, key, 0, 0, 60)
def bloom(p, x, y, z, r, key='paint', seed=0, tilt=.5):
    """A flower with five petals and a yellow eye, leaning a little to one side."""
    if p.lod: p.ball(x, y, z, r * .9, key, sz=.6, n=1); return
    R = random.Random(seed * 17 + 3); a0 = R.uniform(0, 6.28); n = Vector((math.cos(a0) * tilt, math.sin(a0) * tilt, 1)).normalized(); u = n.cross(Vector((0, 1, 0))).normalized(); w = n.cross(u); c = Vector((x, y, z)); bm = bmesh.new(); O = bm.verts.new(c)
    for i in range(5):
        a = a0 + i * 2 * PI / 5; f = lambda t, q, h: bm.verts.new(c + (u * math.cos(t) + w * math.sin(t)) * r * q + n * r * h); bm.faces.new((O, f(a - .58, .78, .16), f(a, 1.06, .10), f(a + .58, .78, .16)))
    p.put(bm, key, 0, 0, 80); p.ball(x + n.x * r * .1, y + n.y * r * .1, z + n.z * r * .1, r * .26, '#e8b63a', sz=.6, n=1)


# ---- on walls ---------------------------------------------------------------------------------------------------------------------------------
@d
def ac(p):
    p.box(-.40, -.34, .06, .40, -.06, .62, 'pvc', .02); p.cyl((-.10, -.335, .34), (-.10, -.352, .34), .225, 'gloss', n=18); p.box(.21, -.348, .12, .36, -.335, .56, '#d3d7d8', .004)
    if not p.lod: [p.cyl((-.10, -.352, .34), (-.10, -.356 - .002 * i, .34), r, 'steel_dark', n=18) for i, r in enumerate((.19, .12, .05))]; [p.box(-.10 - .22, -.366, .34 + z, -.10 + .22, -.358, .345 + z, 'pvc', 0) for z in (-.12, -.04, .04, .12)]; p.tube([(.36, -.10, .16), (.46, -.05, .16), (.46, -.03, -.5), (.46, 0, -.55)], .018, 'pvc', 5)
    for x in (-.28, .28): p.box(x - .02, -.34, .02, x + .02, 0, .06, 'steel', .005); p.box(x - .02, -.03, -.16, x + .02, 0, .06, 'steel', .005)
@d
def flowerbox(p):
    """Under a window; grows with its width."""
    p.box(-.60, -.24, -.20, .60, -.02, -.02, '#7a5a44', .012); R = random.Random(4); n = 4 if p.lod else 6
    for i in range(n): x = -.52 + 1.04 * (i + .5) / n; leaves(p, x, -.15, .02, .14, 16, .11, sz=.75, seed=i)
    for i in range(5 if p.lod else 14): bloom(p, -.54 + 1.08 * (i + .5) / (5 if p.lod else 14) + R.uniform(-.02, .02), -.18 + R.uniform(-.09, .07), .12 + R.uniform(-.02, .06), .085 if p.lod else .052, seed=i)
@d
def pipe(p):
    """Downpipe one metre long, stretched to the height of the wall."""
    p.cyl((0, -.09, 0), (0, -.09, 1), .05, 'steel', n=8); [p.box(-.07, -.15, z, .07, 0, z + .006, 'steel_dark', 0) for z in (.12, .5, .88)] if not p.lod else None
@d
def garage(p):
    """Sectional door for an opening 2.6 wide and 2.3 high."""
    n = 1 if p.lod else 5
    for i in range(n): p.box(-1.30, -.05, 2.3 * i / n + .006, 1.30, .0, 2.3 * (i + 1) / n - .006, 'paint', .012)
    if not p.lod: [p.box(x - .24, -.062, 2.3 * i / 5 + .09, x + .24, -.048, 2.3 * (i + 1) / 5 - .09, 'paint', .012) for i in range(5) if i != 3 for x in (-.97, -.325, .325, .97)]; [p.box(x - .24, -.060, 1.47, x + .24, -.048, 1.75, 'gloss', .01) for x in (-.97, -.325, .325, .97)]; p.box(-.12, -.10, .30, .12, -.05, .325, 'steel', .008)
@d
def lantern(p): p.box(-.06, -.02, -.10, .06, 0, .10, 'gloss', .01); p.tube([(0, -.01, .02), (0, -.13, .06)], .012, 'gloss', 5); p.cyl((0, -.14, -.12), (0, -.14, .06), .055, 'glow_warm', r1=.075, n=8); p.cyl((0, -.14, .06), (0, -.14, .12), .10, 'gloss', r1=.02, n=8); p.cyl((0, -.14, -.14), (0, -.14, -.12), .06, 'gloss', n=8)
@d
def louvre(p): p.box(-.6, -.04, 0, .6, 0, .9, 'steel_dark', .01); p.box(-.66, -.06, -.04, .66, 0, .0, 'steel', 0); p.box(-.66, -.06, .9, .66, 0, .94, 'steel', 0); [p.box(s * .63 - .03, -.06, 0, s * .63 + .03, 0, .9, 'steel', 0) for s in (-1, 1)]; [p.quad([(-.6, -.055, .05 + i * .11), (.6, -.055, .05 + i * .11), (.6, -.02, .13 + i * .11), (-.6, -.02, .13 + i * .11)], 'steel') for i in range(7 if not p.lod else 0)]
@d
def ladder(p):
    """One metre of a caged ladder, stretched to the height of the wall in whole metres."""
    [p.box(x - .02, -.24, 0, x + .02, -.20, 1, 'paint_yellow', 0) for x in (-.22, .22)]; [p.cyl((-.22, -.22, .17 + i * .333), (.22, -.22, .17 + i * .333), .014, 'paint_yellow', n=5) for i in range(3)]; [p.box(x - .015, -.22, .5, x + .015, 0, .53, 'steel', 0) for x in (-.22, .22)]
    if not p.lod: p.tube([(-.22, -.22, .5), (-.36, -.5, .5), (-.22, -.84, .5), (.22, -.84, .5), (.36, -.5, .5), (.22, -.22, .5)], .013, 'paint_yellow', 4); [p.box(x - .012, y - .012, 0, x + .012, y + .012, 1, 'paint_yellow', 0) for x, y in ((-.34, -.5), (.34, -.5), (0, -.84))]
@d
def satdish(p): p.tube([(0, 0, 0), (0, -.25, 0), (0, -.25, .15)], .018, 'steel', 5); p.at(0, -.32, .25, rx=65, rz=20, fn=lambda: (p.cyl((0, 0, 0), (0, 0, .09), .10, 'pvc', r1=.36, n=18, caps=True), p.tube([(0, .30, .06), (0, .06, .42)], .010, 'steel', 4), p.cyl((0, .06, .38), (0, .04, .46), .035, 'gloss', n=8)))


# ---- balconies, terraces, entrances -----------------------------------------------------------------------------------------------------------
def chair(p, x, y, rz, key='graphite'):
    def f():
        p.box(-.20, -.20, .42, .20, .20, .45, key, .012); p.box(-.20, .17, .45, .20, .20, .84, key, .012); [p.cyl((a, b, 0), (a, b, .42), .014, key, n=5) for a in (-.17, .17) for b in (-.17, .17)]
    p.at(x, y, 0, rz=rz, fn=f)
@d
def balkonset(p):
    p.cyl((0, 0, .68), (0, 0, .71), .30, 'wood_warm', n=16); p.cyl((0, 0, 0), (0, 0, .68), .025, 'graphite', n=6); p.cyl((0, 0, 0), (0, 0, .02), .19, 'graphite', n=12); chair(p, -.62, .05, 90); chair(p, .62, .0, -80)
    if not p.lod: p.cyl((.08, -.05, .71), (.08, -.05, .80), .04, 'pvc', n=8); p.cyl((-.1, .08, .71), (-.1, .08, .79), .05, '#b5613f', n=8); p.ball(-.1, .08, .86, .09, 'leaf', n=1, rough=.3)
@d
def pot(p):
    p.cyl((0, 0, 0), (0, 0, .42), .16, 'paint', r1=.23, n=14, bevel=.02); p.cyl((0, 0, .40), (0, 0, .41), .20, 'soil', n=12); leaves(p, 0, 0, .66, .27, 46, .20, sz=1.12, seed=3)
@d
def flowers(p):
    """A square metre of a flower bed."""
    R = random.Random(11); N = [(-.33, -.31), (.02, -.36), (.35, -.28), (-.38, .03), (.0, .0), (.37, .06), (-.29, .36), (.06, .33), (.36, .37)][::2 if p.lod else 1]
    for i, (x, y) in enumerate(N):
        x += R.uniform(-.05, .05); y += R.uniform(-.05, .05); h = R.uniform(.16, .30); leaves(p, x, y, h * .45, .15 if not p.lod else .22, 13, .15, sz=.85, seed=i)
        for k in range(1 if p.lod else 3): a = i * 1.7 + k * 2.1; q = .03 + .07 * (k > 0); X, Y, H = x + math.cos(a) * q, y + math.sin(a) * q, h + .09 + R.uniform(0, .08); bloom(p, X, Y, H, .062 if not p.lod else .13, seed=i * 5 + k); (None if p.lod else p.tube([(x, y, h * .5), (X, Y, H)], .006, 'leaf', 3))
@d
def rack(p):
    """Washing on a folding rack."""
    [p.tube([(x, -.3, 0), (x, .1, .95)], .012, 'steel', 4) for x in (-.5, .5)]; [p.tube([(x, .3, 0), (x, -.1, .95)], .012, 'steel', 4) for x in (-.5, .5)]; [p.tube([(-.5, y, .95), (.5, y, .95)], .006, 'steel', 3) for y in (-.3, -.1, .1, .3)]; [p.box(x - w / 2, y - .008, .95 - h, x + w / 2, y + .008, .955, c, 0) for x, y, w, h, c in ((-.28, -.3, .34, .55, '#d8dde0'), (.16, -.3, .40, .42, '#b8473f'), (-.2, .1, .5, .5, '#4d6f94'), (.3, .1, .3, .38, '#e6d9b8'), (.05, .3, .6, .62, '#f1efe8'))]
@d
def post_(p): p.cyl((0, 0, 0), (0, 0, 1.0), .03, 'graphite', n=6); p.box(-.17, -.12, .95, .17, .12, 1.28, 'paint', .02); p.box(-.12, -.128, 1.16, .12, -.118, 1.18, 'gloss', 0)
@d
def bikerack(p):
    [p.tube([(x, -.3, 0), (x, -.3, .72), (x, .3, .72), (x, .3, 0)], .024, 'steel', 6) for x in (-1.2, -.4, .4, 1.2)]
@d
def board(p): p.at(0, -.18, 0, rx=-12, fn=lambda: p.box(-.30, -.015, .05, .30, .015, .95, 'wood_warm', .01)); p.at(0, -.18, 0, rx=-12, fn=lambda: p.box(-.25, -.022, .12, .25, -.014, .90, 'gloss', 0)); p.at(0, .18, 0, rx=12, fn=lambda: p.box(-.30, -.015, .05, .30, .015, .95, 'wood_warm', .01)); [p.at(0, -.18, 0, rx=-12, fn=lambda z=z, w=w: p.box(-w, -.025, z, w, -.021, z + .035, '#f2ead2', 0)) for z, w in ((.76, .18), (.64, .12), (.54, .16), (.44, .10), (.30, .15))] if not p.lod else None
@d
def fruit(p):
    """A stall of crates in front of a grocer's."""
    p.at(0, 0, .55, rx=24, fn=lambda: [p.box(x - .24, -.36 + r * .40, 0, x + .24, .0 + r * .40, .16, 'wood_warm', .008) for x in (-.78, -.26, .26, .78) for r in (0, 1)]); [p.box(x - .03, y - .03, 0, x + .03, y + .03, .55 + (y + .3) * .45, 'wood_grey', 0) for x in (-1, 1) for y in (-.3, .4)]; R = random.Random(3); c = ['#c8352b', '#e39a2d', '#7fa63a', '#e8cf45', '#6e2f56', '#d8663c', '#4c8a3b', '#c9b13a']
    def goods():
        for i, x in enumerate((-.78, -.26, .26, .78)):
            for r in (0, 1): [p.ball(x + R.uniform(-.17, .17), -.18 + r * .40 + R.uniform(-.12, .12), .17, .058, c[i * 2 + r], n=1) for _ in range(12)] if not p.lod else p.box(x - .2, -.33 + r * .4, .14, x + .2, -.03 + r * .4, .2, c[i * 2 + r], 0)
    p.at(0, 0, .55, rx=24, fn=goods)


# ---- yards --------------------------------------------------------------------------------------------------------------------------------------
@d
def dumpster(p):
    p.loft([[(x * k, y * k, z) for x, y in ((-.95, -.55), (.95, -.55), (.95, .55), (-.95, .55))] for z, k in ((.16, .86), (1.05, 1.0))], 'paint'); [p.box(x - .47, -.58, 1.05, x + .47, .58, 1.12, 'gloss', .03) for x in (-.48, .48)]; [p.cyl((x - .03, y, .08), (x + .03, y, .08), .08, 'rubber', n=10) for x in (-.7, .7) for y in (-.35, .35)]; [p.box(s * .98 - .04, -.3, .7, s * .98 + .04, .3, .78, 'steel_dark', .01) for s in (-1, 1)]
@d
def bins(p):
    for i, c in enumerate(('#2c4f36', '#2f5f9a', '#d0b02f')):
        x = (i - 1) * .66; p.loft([[(x + a * k, b * k, z) for a, b in ((-.27, -.30), (.27, -.30), (.27, .30), (-.27, .30))] for z, k in ((.06, .82), (.94, 1.0))], '#30363a' if i == 0 else c); p.box(x - .29, -.33, .94, x + .29, .33, 1.0, c, .02); p.cyl((x - .24, .27, .10), (x + .24, .27, .10), .10, 'rubber', n=10)
@d
def pallet(p):
    for z in (0, .55): [p.box(-.6, y - .05, z, .6, y + .05, z + .10, 'wood_warm', 0) for y in (-.35, 0, .35)]; [p.box(x - .06, -.4, z + .10, x + .06, .4, z + .13, 'wood_warm', 0) for x in ([-.54 + .216 * i for i in range(6)] if not p.lod else (-.4, 0, .4))]
    p.box(-.57, -.38, .13, .57, .38, .55, '#b98d59', .01); [p.box(-.57 + .385 * i, -.38, .68, -.57 + .385 * i + .37, .38, 1.06 - .10 * (i % 2), ('#b98d59', '#c79c66', '#a97d4c')[i], .01) for i in range(3)]
@d
def drums(p): [(p.cyl((x, y, 0), (x, y, .88), .29, c, n=16, bevel=.015), [p.cyl((x, y, z), (x, y, z + .03), .305, c, n=16) for z in (.28, .58)] if not p.lod else None, p.cyl((x + .12, y, .88), (x + .12, y, .90), .035, 'steel_dark', n=8)) for x, y, c in ((-.33, -.3, '#2459a8'), (.31, -.28, '#2459a8'), (0, .28, '#b5432f'))]
@d
def forklift(p):
    p.box(-.52, -.55, .22, .52, .95, .80, 'paint', .06); p.box(-.50, .55, .75, .50, 1.05, 1.15, 'graphite', .08); p.box(-.24, .10, .80, .24, .50, .95, 'gloss', .04); p.box(-.24, .42, .90, .24, .54, 1.40, 'gloss', .04)
    for x in (-.46, .46): p.tube([(x, -.42, .8), (x, -.25, 2.05), (x, .72, 2.08), (x, .80, 1.1)], .03, 'graphite', 5); p.box(x * .72 - .04, -.78, .06, x * .72 + .04, -.68, 2.2, 'steel_dark', .01); p.box(x * .6 - .06, -1.85, .08, x * .6 + .06, -.72, .13, 'steel', .008)
    p.box(-.5, -.74, .45, .5, -.70, .55, 'steel_dark', 0); p.box(-.5, -.74, .85, .5, -.70, .95, 'steel_dark', 0); [p.cyl((s * .42, y, r), (s * .60, y, r), r, 'rubber', n=16, bevel=.02) for s in (-1, 1) for y, r in ((-.45, .27), (.75, .22))]; [p.cyl((s * .605, y, r), (s * .61, y, r), r * .55, 'steel', n=10) for s in (-1, 1) for y, r in ((-.45, .27), (.75, .22))]; p.tube([(0, -.32, .8), (0, -.18, 1.15)], .02, 'gloss', 5); p.cyl((0, -.20, 1.14), (0, -.16, 1.17), .15, 'gloss', n=14)
@d
def transformer(p): p.box(-1.1, -.8, 0, 1.1, .8, .15, 'concrete', .02); p.box(-1.0, -.7, .15, 1.0, .7, 1.75, '#56695a', .03); p.box(-1.06, -.76, 1.75, 1.06, .76, 1.86, '#4a5b4e', .03); [p.box(x - .46, -.715, .25, x + .46, -.70, 1.65, '#607464', .01) for x in (-.49, .49)]; [p.quad([(x - .3, -.72, .4 + i * .08), (x + .3, -.72, .4 + i * .08), (x + .3, -.717, .44 + i * .08), (x - .3, -.717, .44 + i * .08)], 'gloss') for x in (-.49, .49) for i in range(5 if not p.lod else 0)]; p.quad([(-.12, -.722, 1.2), (.12, -.722, 1.2), (.0, -.722, 1.42)], 'paint_yellow')
@d
def grill(p): p.ball(0, 0, .72, .30, 'gloss', sz=.75, n=2); p.cyl((0, 0, .73), (0, 0, .75), .305, 'steel', n=18); [p.tube([(math.cos(a) * .12, math.sin(a) * .12, .55), (math.cos(a) * .30, math.sin(a) * .30, 0)], .014, 'steel', 5) for a in (.5, 2.6, 4.7)]; p.tube([(-.08, 0, .94), (-.08, 0, 1.0), (.08, 0, 1.0), (.08, 0, .94)], .012, 'wood_warm', 5)
@d
def antenna(p): p.cyl((0, 0, 0), (0, 0, 2.6), .022, 'steel', n=6); p.tube([(0, -.55, 2.3), (0, .55, 2.3)], .012, 'steel', 4); [p.tube([(-w, y, 2.3), (w, y, 2.3)], .007, 'steel', 3) for y, w in ((-.5, .22), (-.3, .25), (-.1, .28), (.1, .32), (.3, .36), (.5, .42))]; p.tube([(-.3, 0, 1.75), (.3, 0, 1.75)], .010, 'steel', 4); p.tube([(0, 0, 1.6), (.5, .5, 0)], .005, 'steel_dark', 3)
@d
def skylight(p): p.box(-.55, -.75, 0, .55, .75, .25, 'steel', .02); p.loft([[(x * k, y * k, z) for x, y in ((-.53, -.73), (.53, -.73), (.53, .73), (-.53, .73))] for z, k in ((.25, 1), (.38, .82), (.42, .55))], 'glass', angle=70)
@d
def tank(p):
    """Water tank on a roof."""
    p.cyl((0, 0, .7), (0, 0, 2.5), .95, 'wood_grey', n=22); [p.cyl((0, 0, z), (0, 0, z + .04), .965, 'steel_dark', n=22) for z in (.85, 1.3, 1.75, 2.2)]; p.cyl((0, 0, 2.5), (0, 0, 3.05), 1.05, 'steel_dark', r1=.04, n=22); [p.box(x - .05, y - .05, 0, x + .05, y + .05, .7, 'steel_dark', 0) for x in (-.6, .6) for y in (-.6, .6)]; p.box(-.75, -.75, .6, .75, .75, .7, 'steel_dark', .01)


# ---- animals ----------------------------------------------------------------------------------------------------------------------------------
# ---- in people's hands: upright round the origin, what is looked at faces -y ----------------------------------------------------------------------
@d
def phone(p): p.box(-.037, -.0042, -.075, .037, .0042, .075, 'paint', .0035); p.quad([(-.0345, -.0046, -.0715), (.0345, -.0046, -.0715), (.0345, -.0046, .0715), (-.0345, -.0046, .0715)], 'gloss'); [p.quad([(x0, -.0050, z0), (x1, -.0050, z0), (x1, -.0050, z1), (x0, -.0050, z1)], c) for x0, x1, z0, z1, c in ((-.031, .031, -.050, .050, '#dfeaf2'), (-.027, .027, .006, .044, '#6fa9d8'), (-.027, .010, -.008, -.002, '#8b98a3'), (-.027, .020, -.021, -.015, '#a9b4bd'), (-.027, -.002, -.042, -.030, '#e0574a'))]; p.box(-.031, .0042, .040, -.006, .0060, .068, 'gloss', .002)
@d
def mug(p):
    p.loft([[(r * math.cos(a), r * math.sin(a), z) for a in (i * PI / 10 for i in range(20))] for r, z in ((.030, -.045), (.038, -.040), (.041, .0), (.041, .048), (.037, .048), (.036, .034))], 'paint', True, False); p.cyl((0, 0, .030), (0, 0, .034), .0365, '#5a3a26', n=20); p.tube([(.038, 0, .030), (.066, 0, .024), (.068, 0, -.016), (.038, 0, -.024)], .0062, 'paint', 7)
@d
def book_(p):
    for s in (-1, 1):
        p.at(0, 0, 0, rz=s * 14, fn=lambda: (p.box(0, -.002, -.105, .150, .002, .105, 'paint', .001) if s > 0 else p.box(-.150, -.002, -.105, 0, .002, .105, 'paint', .001), p.loft([[(s * x, -.002, z), (s * x, y, z)] [::s] + [(s * (x + .0001), y, -z), (s * (x + .0001), -.002, -z)][::s] for x, y, z in ((.002, -.010, .100), (.030, -.017, .100), (.080, -.014, .100), (.143, -.006, .100))], '#f1ead9', True, True)))
        if not p.lod: [p.at(0, 0, 0, rz=s * 14, fn=lambda: p.quad([(s * .040, -.0172 + .0004, z), (s * .132, -.0088, z), (s * .132, -.0088, z + .0035), (s * .040, -.0172 + .0004, z + .0035)][::s], '#8d877c')) for z in (-.080 + i * .0135 for i in range(13))]
@d
def fork(p): p.box(-.0045, -.0015, -.075, .0045, .0015, .070, 'chrome', .001); p.box(-.011, -.0015, .070, .011, .0015, .082, 'chrome', .001); [p.box(x - .0018, -.0013, .082, x + .0018, .0013, .115, 'chrome', .0005) for x in (-.0088, -.0030, .0030, .0088)]
@d
def meal(p):
    n = 28; p.loft([[(r * math.cos(a), r * math.sin(a), z) for a in (i * 2 * PI / n for i in range(n))] for r, z in ((.070, 0), (.085, .004), (.132, .017), (.134, .020), (.128, .0205), (.088, .0085))], '#f4f2ed', True, True, 30); R = random.Random(4)
    p.ball(-.030, .022, .014, .052, '#e6c987', sz=.42, n=3, rough=.25, seed=2, freq=9); p.at(.036, -.006, .020, rz=35, fn=lambda: p.ball(0, 0, 0, .040, '#8a5430', sx=1.15, sy=.75, sz=.34, n=3, rough=.14, seed=5, freq=5))
    [p.ball(-.020 + R.uniform(-.034, .034), -.050 + R.uniform(-.013, .015), .016 + R.uniform(0, .008), .013, ('#5f8f3a', '#7aa84a', '#4d7a34')[i % 3], sz=.55, n=1, rough=.4, seed=i) for i in range(4 if p.lod else 11)]; [p.ball(x, y, .019, .0135, '#c8402f', sz=.8, n=2) for x, y in ((.030, -.054), (.052, -.040))]
    p.cyl((.13, .13, 0), (.13, .13, .105), .028, '#cfe3ea', r1=.033, n=18); p.cyl((.13, .13, .1045), (.13, .13, .1055), .0315, '#e8d79a', n=18); p.at(-.165, 0, .002, fn=lambda: p.box(-.030, -.10, 0, .030, .10, .003, '#7f93a3', .001))
@d
def sandwich(p): p.box(-.052, -.020, -.05, .052, -.008, .05, '#d9a768', .006); p.box(-.054, -.008, -.052, .054, -.003, .052, '#7aa84a', .002); p.box(-.050, -.003, -.049, .050, .003, .049, '#e58f84', .002); p.box(-.053, .003, -.051, .053, .006, .051, '#efc75e', .001); p.box(-.052, .006, -.05, .052, .018, .05, '#d9a768', .006)
@d
def ladle(p): p.tube([(0, 0, -.08), (0, 0, .16)], .0065, '#b98a55', 7); p.ball(0, 0, .185, .030, '#b98a55', sx=.85, sy=.35, n=2)
@d
def duck(p):
    p.ball(0, .02, .07, .13, 'paint', sy=1.55, sz=.75, n=2); p.tube([(0, -.13, .10), (0, -.17, .20), (0, -.18, .25)], [.05, .035, .045], '#2f5a3c', 7); p.ball(0, -.19, .265, .05, '#2f5a3c', n=2); p.box(-.022, -.29, .245, .022, -.22, .262, '#e0a02f', .006); p.tube([(0, .18, .10), (0, .27, .15)], [.05, .015], 'paint', 5)
@d
def veg(p):
    """A row of vegetables 2.6 m long: cabbages between tomato canes."""
    R = random.Random(6); n = 5
    for i in range(n):
        x = -1.3 + 2.6 * (i + .5) / n
        if i % 2: 
            p.cyl((x, .02, 0), (x, .02, .86), .009, 'wood_warm', n=5)
            if p.lod: leaves(p, x, 0, .36, .19, 34, .16, sz=1.8, seed=i)
            else: [leaves(p, x + math.cos(q) * .055, math.sin(q) * .055, .14 + .12 * j, .125 - .009 * j, 26, .085, sz=.9, seed=i * 9 + j) for j, q in enumerate((.3, 2.6, 4.6, 1.2, 3.5, 5.6))]
            if not p.lod: [p.ball(x + math.cos(a) * .15, math.sin(a) * .15, R.uniform(.18, .55), .038, '#c8352b', n=1) for a in (.4, 1.6, 2.9, 4.1, 5.3)]
        else:
            if p.lod: p.ball(x, 0, .09, .17, '#6f9442', sz=.7, n=1); continue
            p.ball(x, 0, .10, .085, '#9dbb66', sz=.95, n=2, rough=.12, seed=i)      # the head, and round it three rings of cupped leaves with a wavy rim
            for q, m, L, up, key in ((0, 6, .105, .95, '#8fb05a'), (.5, 7, .145, .62, '#76993f'), (.2, 8, .185, .30, '#587d33')):
                for k in range(m):
                    a = 2 * PI * (k + q) / m + R.uniform(-.12, .12); c, s = math.cos(a), math.sin(a); G = []
                    for f, w in ((0, .25), (.45, .82), (.8, .95), (1., .55)):
                        o = .045 + L * f * (1 - .28 * up * f); z = .015 + L * up * f * (1.35 - .55 * f) + (.012 if f == 1 else 0); G.append([(x + c * (o - .010 * abs(t)) - s * t * w * L * .46, s * (o - .010 * abs(t)) + c * t * w * L * .46, z + abs(t) * .020 + (R.uniform(-.008, .008) if f > .5 else 0)) for t in (-1, 0, 1)])
                    bm = bmesh.new(); V = [[bm.verts.new(v) for v in r_] for r_ in G]; [bm.faces.new((V[i_][j], V[i_][j + 1], V[i_ + 1][j + 1], V[i_ + 1][j])) for i_ in range(3) for j in range(2)]; p.put(bm, key, 0, 0, 60)
@d
def dockdoor(p):
    """Loading bay: slatted shutter 3.6 x 3.3 with rubber bumpers and a guide rail."""
    n = 2 if p.lod else 11
    for i in range(n): p.box(-1.62, -.10, 3.3 * i / n, 1.62, -.02, 3.3 * (i + 1) / n - .015, 'paint', .02)
    for s in (-1, 1): p.box(s * 1.71 - .09, -.22, 0, s * 1.71 + .09, 0, 3.4, 'gloss', .02); p.box(s * 1.25 - .14, -.34, -.45, s * 1.25 + .14, -.1, -.05, 'rubber', .03); p.box(s * 1.71 - .03, -.235, .1, s * 1.71 + .03, -.215, 1.3, 'paint_yellow', 0)
    p.box(-1.9, -.34, 3.3, 1.9, 0, 3.75, 'steel', .03); p.box(-.5, -.13, .14, .5, -.10, .2, 'steel_dark', 0)
@d
def hoops(p):
    """Frame of a plastic tunnel, 8 wide and 4 high, one bay of 4 m; the skin itself is drawn by the building."""
    A = [(-4.03 * math.cos(PI * i / 12), 4.03 * math.sin(PI * i / 12)) for i in range(0, 13, 2 if p.lod else 1)]
    p.tube([(x, 0, z) for x, z in A], .06, 'pvc', 5)
    for x, z in A[2:-2:2] if not p.lod else A[2:-2:2]: p.tube([(x, 0, z), (x, 4, z)], .035, 'pvc', 4)
@d
def tunnelend(p):
    p.slab([(0, 0)] * 0 or [(-4, -.02), (4, -.02), (4, .02), (-4, .02)], 0, .5, '#c9d6d2', 0); A = [(-4 * math.cos(PI * i / 12), 4 * math.sin(PI * i / 12)) for i in range(13)]
    p.quad([(x, 0, z) for x, z in A][::-1], '#bccfd0'); [p.box(x - .04, -.06, 0, x + .04, .02, h, 'pvc', 0) for x, h in ((-2.4, 3.2), (-1.1, 3.82), (1.1, 3.82), (2.4, 3.2))]; p.box(-1.1, -.07, 2.35, 1.1, .02, 2.45, 'pvc', 0); [p.box(x - .5, -.09, .05, x + .5, -.03, 2.32, 'pvc', .01) for x in (-.53, .53)]; [p.box(x - .42, -.10, .6, x + .42, -.085, 2.2, 'gloss', 0) for x in (-.53, .53)]
