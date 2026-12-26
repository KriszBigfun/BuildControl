"""The game's vehicles and street objects. Each function models one piece; `build(names)` returns meshes for both detail levels."""
import math
import sys
from .forge import Piece, rrect, PI

M = {}
def model(name, *a, **k):
    def d(f): M[name] = (f, a, k); return f
    return d
def also(name, f, *a, **k): M[name] = (f, a, k)


# ---- cars ------------------------------------------------------------------------------------------------------------------------
def wheel(p, x, y, r=.33, w=.22, rim='alloy'):
    for s in (-1, 1):
        p.cyl((s * (x - w), y, r), (s * x, y, r), r, 'rubber', n=20, bevel=.045)
        p.cyl((s * (x - .05), y, r), (s * (x + .008), y, r), r * .66, rim, n=16, bevel=.02)
        if not p.lod:
            for k in range(5): a = 2 * PI * k / 5; p.cyl((s * (x + .008), y + math.cos(a) * r * .38, r + math.sin(a) * r * .38), (s * (x + .012), y + math.cos(a) * r * .38, r + math.sin(a) * r * .38), r * .15, 'gloss', n=6)
def arch(p, hw, y, r):
    for s in (-1, 1): p.cyl((s * (hw - .2), y, r * .98), (s * (hw + .004), y, r * .98), r + .075, 'gloss', n=20)

from . import cars
for _n, _f in cars.CARS.items(): also(_n, _f)

also('ambulance', cars.van, '#f4f5f3', '#d5562b', True)
from . import rolling
for _n, _f in rolling.ROLL.items(): also(_n, _f)
@model('ship')
def ship(p):
    H = [(2.5, 9), (2.8, 4), (2.9, 0), (2.8, -4), (2.0, -8), (.9, -10.4), (0, -11.2), (-.9, -10.4), (-2.0, -8), (-2.8, -4), (-2.9, 0), (-2.8, 4), (-2.5, 9)][::-1]; k = lambda z, s: [(x * s, y * (s * .5 + .5), z) for x, y in H]
    p.loft([k(-.5, .82), k(.4, .97), k(1.25, 1.0), k(1.4, 1.0)], lambda i, _, c: 'paint' if i in (0, 1) else 'roofwhite' if i == 2 else 'deck', angle=50); 
    for z0, z1, a, b, w in ((1.4, 3.5, -5.2, 6.6, 2.3), (3.5, 5.3, -4.4, -1.2, 1.6)):
        rr = lambda z, d: [(x, y, z) for x, y in rrect(w - d, a + d + (z - z0) * .22, b - d, .5, 5, 4)]; p.loft([rr(z0, 0), rr(z0 + .55, 0), rr(z0 + .57, .03), rr(z1 - .45, .06), rr(z1 - .43, .0), rr(z1 - .05, .02), rr(z1, .15)], lambda i, _, c: 'carglass' if i == 2 else 'roofwhite', angle=45)
    p.box(-2.0, .6, 3.5, 2.0, 6.2, 3.56, 'deck', .02); [p.box(-1.7, y, 3.56, 1.7, y + .35, 4.0, 'wood_warm', .03) for y in (1.4, 2.8, 4.2)]; [p.tube([(s * 2.05, .4, 4.4), (s * 2.05, 6.3, 4.4)], .03, 'steel', 6) for s in (-1, 1)]
    p.cyl((0, -3, 5.3), (0, -3, 7.4), .05, 'steel', n=6); [p.cyl((s * 2.86, y, .55), (s * 2.98, y, .55), .28, 'rubber', n=12, bevel=.04) for s in (-1, 1) for y in (-3, 0, 3)]
@model('gondola')
def gondola(p):
    rr = lambda z, d: [(x, y, z) for x, y in rrect(1.12 - d, -1.42 + d, 1.42 - d, .5, 5)]; p.loft([rr(-4.45, .3), rr(-4.3, .08), rr(-3.5, 0), rr(-3.48, .02), rr(-2.45, .08), rr(-2.42, .05), rr(-2.15, .14), rr(-2.05, .45)], lambda i, _, c: 'carglass' if i == 3 else 'paint', angle=50); p.tube([(0, 0, -2.05), (0, .3, -1.0), (0, 0, .1)], .06, 'steel_dark', 8); p.box(-.12, -.5, -.05, .12, .5, .2, 'steel_dark', .05)
@model('rotor')
def rotor(p):
    p.ball(0, -.3, 0, 1, 'roofwhite', sy=1.5, n=3)
    for i in range(3):
        a = 120 * i
        p.at(ry=a, fn=lambda: p.loft([[(x * w, y * t - .1, z) for x, y in ((1, 0), (.3, 1), (-1, .5), (-1, -.5), (.3, -1))] for z, w, t in ((.8, .55, .4), (3, 1.0, .32), (7, 1.05, .2), (16, .6, .1), (23.4, .2, .04), (24, .05, .02))], 'roofwhite', angle=60))


# ---- people, bikes -----------------------------------------------------------------------------------------------------------------
from . import bikes
also('bike', bikes.bike); also('bike2', bikes.bike, True); also('umbrella', bikes.umbrella)


# ---- street objects ----------------------------------------------------------------------------------------------------------------
@model('stop')
def stop(p):
    p.box(-1.75, .15, 0, 1.75, 1.45, .06, 'concrete', .02)
    for x in (-1.55, 0, 1.55): p.box(x - .035, 1.24, .05, x + .035, 1.31, 2.42, 'graphite', .012)
    for a, b in ((-1.5, -.05), (.05, 1.5)): p.box(a, 1.262, .28, b, 1.282, 2.2, 'glass', .006)
    p.box(1.53, .45, .28, 1.55, 1.25, 2.2, 'glass', .006); p.box(-1.85, .0, 2.40, 1.85, 1.5, 2.50, 'graphite', .045); p.box(-1.75, .06, 2.385, 1.75, .12, 2.405, 'strip', 0)
    for i in range(3): p.box(-1.2, .82 + i * .11, .46, .7, .91 + i * .11, .50, 'wood_warm', .015)
    for x in (-1.0, .5): p.box(x - .03, .85, .06, x + .03, 1.10, .46, 'graphite', .01)
    p.cyl((2.35, .35, 0), (2.35, .35, 2.75), .04, 'graphite', n=10); p.box(2.12, .325, 2.2, 2.58, .375, 2.68, 'paint', .05); p.box(2.2, .318, 2.3, 2.5, .322, 2.58, 'roofwhite', 0); p.box(2.17, .33, 1.2, 2.53, .37, 1.75, 'roofwhite', .02)
@model('bench')
def bench(p):
    for i in range(4): p.box(-.95, -.24 + i * .125, .43, .95, -.135 + i * .125, .475, 'wood_warm', .014)
    for i in range(3): p.at(0, .27, .56 + i * .125, rx=-12, fn=lambda: p.box(-.95, -.018, 0, .95, .018, .10, 'wood_warm', .012))
    for x in (-.72, .72): p.tube([(x, -.2, 0), (x, -.2, .42), (x, .22, .42), (x, .33, .92)], .024, 'graphite', 6); p.tube([(x, .22, .42), (x, .26, 0)], .024, 'graphite', 6)
@model('bin')
def bin_(p): p.cyl((0, 0, .06), (0, 0, .82), .20, 'graphite', r1=.23, n=18, bevel=.02); p.cyl((0, 0, .82), (0, 0, .93), .245, 'wood_warm', n=18, bevel=.03); p.cyl((0, 0, .93), (0, 0, .935), .13, 'gloss', n=14)
def lamp(p, h, arm, two=False):
    p.cyl((0, 0, 0), (0, 0, .35), .13, 'graphite', r1=.10, n=12, bevel=.02); p.cyl((0, 0, .3), (0, 0, h - .5), .068, 'graphite', r1=.045, n=10)
    for s in ((1, -1) if two else (1,)):
        p.tube([(0, 0, h - .55), (0, -s * .10, h - .16), (0, -s * .38, h), (0, -s * arm, h + .04)], [.045, .042, .038, .034], 'graphite', 8); p.box(-.14, -s * (arm + .30) - .42, h - .02, .14, -s * (arm + .30) + .34, h + .06, 'graphite', .03); p.box(-.10, -s * (arm + .30) - .36, h - .035, .10, -s * (arm + .30) + .26, h - .018, 'lamp', 0)
also('lamp1', lamp, 6., 1.0); also('lamp2', lamp, 8.5, 1.7); also('lamp3', lamp, 10., 2.2)
@model('lampP')
def lampp(p): p.cyl((0, 0, 0), (0, 0, .25), .11, 'graphite', n=12, bevel=.02); p.cyl((0, 0, .2), (0, 0, 3.75), .05, 'graphite', r1=.04, n=10); p.cyl((0, 0, 3.72), (0, 0, 4.18), .10, 'lamp', r1=.16, n=14); p.cyl((0, 0, 4.18), (0, 0, 4.26), .26, 'graphite', r1=.06, n=16, bevel=.015)
@model('signal')
def signal(p):
    p.box(-.15, -.13, -.52, .15, .13, .52, 'gloss', .05); p.box(-.24, .10, -.62, .24, .13, .62, 'gloss', .04)
    for z in (-.32, 0, .32): p.tube([(.13 * math.cos(a), -.13 - (.10 if True else 0) * 0, z + .13 * math.sin(a)) for a in [PI * k / 8 for k in range(9)]], .012, 'gloss', 4); p.cyl((0, -.128, z), (0, -.14, z), .10, 'graphite', n=14)
@model('planter')
def planter(p): p.slab(rrect(.75, -.32, .32, .12, 4), 0, .5, 'concrete#d9d5cc', .03); [p.ball(x, y, .62, .24, 'leaf' if i % 2 else 'hedge', n=2, rough=.35, seed=i) for i, (x, y) in enumerate(((-.5, 0), (-.18, .05), (.16, -.04), (.5, .03)))]; [p.ball(-.55 + i * .16, (-1) ** i * .1 - .05, .78 + (i % 3) * .04, .05, ('#e8597a', '#f6c344', '#f4f1ea')[i % 3], n=1) for i in range(8)]
@model('cafe')
def cafe(p):
    p.cyl((0, 0, 0), (0, 0, .04), .28, 'graphite', n=16, bevel=.01); p.cyl((0, 0, 0), (0, 0, 2.5), .028, 'graphite', n=8); p.cyl((0, 0, .70), (0, 0, .74), .45, 'wood_warm', n=22, bevel=.012); n = 8
    p.loft([[(1.45 * math.cos(2 * PI * k / n), 1.45 * math.sin(2 * PI * k / n), z) for k in range(n)] for z in (1.98, 2.12)] + [[(.9 * math.cos(2 * PI * k / n), .9 * math.sin(2 * PI * k / n), 2.36) for k in range(n)], [(.05 * math.cos(2 * PI * k / n), .05 * math.sin(2 * PI * k / n), 2.62) for k in range(n)]], 'paint', cap0=False, angle=12)
    for a in (35, 155, 275): p.at(rz=a, fn=lambda: p.at(0, -.85, 0, fn=lambda: (p.box(-.21, -.20, .42, .21, .20, .46, 'wood_warm', .02), p.box(-.21, -.23, .50, .21, -.19, .84, 'wood_warm', .02), [p.cyl((x, y, 0), (x * .9, y * .9, .43), .015, 'graphite', n=5) for x in (-.18, .18) for y in (-.17, .17)])))
@model('hvac')
def hvac(p):
    p.box(-1.1, -.7, .12, 1.1, .7, 1.25, '#d3d7da', .05); p.box(-1.12, -.5, .3, -1.09, .5, 1.05, 'graphite', .01)
    for x in (-.52, .52): p.cyl((x, 0, 1.24), (x, 0, 1.36), .42, '#c2c7cb', n=20, bevel=.02); p.cyl((x, 0, 1.355), (x, 0, 1.365), .36, 'graphite', n=20); [p.at(x, 0, 1.37, rz=60 * i, fn=lambda: p.box(-.34, -.05, 0, .34, .05, .012, 'steel', 0)) for i in range(3)]
    [p.box(x - .1, -.7, 0, x + .1, .7, .13, 'steel_dark', .01) for x in (-.85, .85)]
@model('vent')
def vent(p): p.cyl((0, 0, 0), (0, 0, .6), .14, '#c2c7cb', n=14); p.cyl((0, 0, .58), (0, 0, .74), .24, '#c2c7cb', r1=.05, n=14, bevel=.01)
@model('solar')
def solar(p):
    p.at(0, 0, .55, rx=24, fn=lambda: (p.box(-.52, -.86, -.02, .52, .86, .03, 'steel', .01), p.box(-.49, -.83, .028, .49, .83, .036, 'solar', 0)))
    for x in (-.4, .4): p.cyl((x, .62, 0), (x, .62, .84), .02, 'steel', n=5); p.cyl((x, -.62, 0), (x, -.62, .28), .02, 'steel', n=5)
@model('dish')
def dish(p): p.cyl((0, 0, 0), (0, 0, .9), .035, 'steel_dark', n=8); p.at(0, -.1, .95, rx=60, fn=lambda: (p.loft([[(r * math.cos(2 * PI * k / 16), r * math.sin(2 * PI * k / 16), z) for k in range(16)] for r, z in ((.05, 0), (.28, .05), (.45, .16), (.46, .17), (.28, .075), (.05, .03))], 'roofwhite', angle=60), p.cyl((0, 0, .02), (0, 0, .4), .012, 'steel', n=5)))
@model('door')
def door(p):
    """Frame and step of a house door; the leaf is a piece of its own and swings on its hinge."""
    for s in (-1, 1): p.box(s * .515 - .045, -.03, 0, s * .515 + .045, .14, 2.28, 'roofwhite', .012)
    p.box(-.56, -.03, 2.17, .56, .14, 2.28, 'roofwhite', .012); p.box(-.47, -.02, -.01, .47, .14, .02, 'steel', 0); p.box(-.75, -.62, -.12, .75, .02, 0, 'concrete#d9d5cc', .025)
@model('leaf')
def leaf(p):
    """Hinge at x = 0, .94 wide; handles on both sides."""
    p.box(.005, -.05, .02, .935, .0, 2.165, 'paint', .012); [p.box(.14, y, z0, .80, y + .017, z1, 'paint', .02) for z0, z1 in ((.18, .85), (.98, 1.4)) for y in (-.062, -.005)]; [p.box(.14, y, 1.52, .80, y + .013, 2.0, 'carglass', .01) for y in (-.058, -.005)]
    for s, y in ((-1, -.05), (1, 0)): p.cyl((.83, y, 1.04), (.83, y + s * .07, 1.04), .018, 'chrome', n=8); p.box(.71, y + s * .07 - .01, 1.025, .845, y + s * .07 + .01, 1.055, 'chrome', .008)
def hallway(p, w, h, floor, wall, back, lamp):
    """A room seen through an opening of half width w, drawn as a flat picture: floor, walls and ceiling run to a smaller far wall."""
    a, b, c = w * .52, h * .20, h * .80; y = -.008
    p.quad([(-w, y, .01), (w, y, .01), (a, y, b), (-a, y, b)], floor); p.quad([(-a, y, c), (a, y, c), (w, y, h), (-w, y, h)], '#d8d5cd'); p.quad([(-w, y, .01), (-a, y, b), (-a, y, c), (-w, y, h)], wall); p.quad([(a, y, b), (w, y, .01), (w, y, h), (a, y, c)], wall); p.quad([(-a, y, b), (a, y, b), (a, y, c), (-a, y, c)], back)
    for k in (0, 1): t = .25 + k * .42; q = w * (1 - .48 * t); z = h - (h - c) * t; p.quad([(-q * .42, y - .003, z - h * .022), (q * .42, y - .003, z - h * .022), (q * .45, y - .003, z + h * .012), (-q * .45, y - .003, z + h * .012)], lamp)
@model('hall')
def hall(p): hallway(p, .47, 2.17, 'wood_warm', '#8d8577', '#5e5a55', 'glow_warm')
@model('gdoor')
def gdoor(p):
    """Glass entrance 2.4 wide with two leaves that slide apart; stands proud of the wall and closes whatever is behind it."""
    for s in (-1, 1): p.box(s * 1.17 - .04, -.14, 0, s * 1.17 + .04, .5, 2.46, 'graphite', .008); p.box(s * .60 - .025, -.13, 0, s * .60 + .025, .0, 2.24, 'graphite', .006); q = sorted((s * .625, s * 1.13)); p.box(q[0], -.09, .04, q[1], -.07, 2.22, 'glass', 0); p.box(q[0], -.10, 0, q[1], -.06, .05, 'graphite', 0)
    p.box(-1.21, -.16, 2.24, 1.21, .5, 2.48, 'graphite', .012); p.box(-1.16, -.165, 2.30, 1.16, -.155, 2.33, 'strip', 0); p.box(-1.13, -.42, -.10, 1.13, .1, .012, 'rubber', 0); p.at(0, 0, 0, fn=lambda: hallway(p, 1.13, 2.24, '#a9a49a', '#8f959a', '#6b7378', 'glow_warm'))
@model('gleaf')
def gleaf(p):
    """One sliding leaf, .60 wide, its middle at x = 0."""
    p.box(-.30, -.055, .03, .30, -.035, 2.22, 'glass', 0)
    for x in (-.285, .285): p.box(x - .018, -.065, .02, x + .018, -.025, 2.23, 'steel', .004)
    for z in (.02, 2.17): p.box(-.30, -.065, z, .30, -.025, z + .06, 'steel', .004)
    if not p.lod: p.box(-.27, -.068, 1.02, .27, -.062, 1.06, 'roofwhite', 0)
@model('chimney')
def chimney(p): p.box(-.38, -.38, 0, .38, .38, 1.0, 'brick_red', .02); p.box(-.46, -.46, 1.0, .46, .46, 1.12, 'concrete#d9d5cc', .025); [p.cyl((x, 0, 1.1), (x, 0, 1.45), .10, '#b5613f', r1=.115, n=10) for x in (-.18, .18)]
@model('hedge')
def hedge(p):
    """One metre of clipped hedge, one metre high and .7 deep; ends overlap."""
    import bmesh; from mathutils import noise, Vector
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=1 if p.lod else 4, use_grid_fill=True)
    for v in bm.verts:
        c = v.co; k = Vector((c.x * 1.12, c.y * .72, c.z)); q = Vector((c.x * 1.3, c.y * 1.0, max(c.z, -.2) * 1.0)); r = max(0, q.length - .52); k -= Vector((0, c.y, max(0, c.z))) * r * .42; k += noise.noise_vector(Vector((k.x * 5.3, k.y * 5.3 + 7, k.z * 5.3))) * (.05 if not p.lod else 0); k.z += .5; v.co = Vector((k.x, k.y, max(0, k.z)))
    p.put(bm, 'hedge', 0, 0, 70)
@model('shrub')
def shrub(p): [p.ball(x, y, z, r, 'hedge' if i % 2 else 'leaf', n=2, rough=.45, seed=i * 3.1) for i, (x, y, z, r) in enumerate(((0, 0, .42, .45), (.34, .1, .3, .32), (-.3, .16, .32, .34), (.05, -.28, .28, .3)))]
@model('swing')
def swing(p):
    for x in (-1.5, 1.5): p.tube([(x, -.9, 0), (x, 0, 2.3), (x, .9, 0)], .045, 'paint', 8)
    p.cyl((-1.55, 0, 2.3), (1.55, 0, 2.3), .05, 'paint', n=10)
    for x, a in ((-.7, .35), (.7, -.2)): p.tube([(x - .2, 0, 2.28), (x - .2, a, .52)], .01, 'steel', 4); p.tube([(x + .2, 0, 2.28), (x + .2, a, .52)], .01, 'steel', 4); p.box(x - .24, a - .1, .48, x + .24, a + .1, .53, 'gloss', .02)
@model('slide')
def slide(p):
    p.box(-.5, .3, 1.35, .5, 1.3, 1.43, 'wood_warm', .02); [p.cyl((x, y, 0), (x, y, 2.3), .05, '#4aa3df', n=8) for x in (-.5, .5) for y in (.3, 1.3)]; p.at(0, .8, 2.3, fn=lambda: p.loft([[(x, y, 0) for x, y in rrect(.65, -.65, .65, .1, 2)], [(x, y, .55) for x, y in rrect(.04, -.04, .04, .01, 2)]], '#f2a33a', angle=20))
    p.loft([[(-.3, .3 - t * 2.5, 1.43 - (t ** .85) * 1.3), (-.3, .3 - t * 2.5, 1.70 - (t ** .85) * 1.3), (-.26, .3 - t * 2.5, 1.70 - (t ** .85) * 1.3), (-.24, .3 - t * 2.5, 1.47 - (t ** .85) * 1.3), (.24, .3 - t * 2.5, 1.47 - (t ** .85) * 1.3), (.26, .3 - t * 2.5, 1.70 - (t ** .85) * 1.3), (.3, .3 - t * 2.5, 1.70 - (t ** .85) * 1.3), (.3, .3 - t * 2.5, 1.43 - (t ** .85) * 1.3)] for t in (0, .2, .45, .7, .88, 1.05)], '#e8503a', angle=50); [p.box(-.4, 1.35 + i * .16, i * -.27 + 1.08, .4, 1.5 + i * .16, i * -.27 + 1.13, 'wood_warm', .01) for i in range(5)]
@model('container')
def container(p):
    p.box(-3, -1.2, .02, 3, 1.2, 2.58, 'paint', .03)
    if not p.lod:
        for i in range(23): x = -2.75 + i * .25; [p.box(x - .06, s * 1.2 - .025, .22, x + .06, s * 1.2 + .025, 2.4, 'paint', 0) for s in (-1, 1)]
    [p.cyl((3.0, y, .15), (3.04, y, 2.45), .025, 'steel', n=5) for y in (-.7, -.3, .3, .7)]
@model('fountain')
def fountain(p):
    C = lambda r, z, n=36: [(r * math.cos(2 * PI * k / n), r * math.sin(2 * PI * k / n), z) for k in range(n)]
    p.loft([C(1, 0), C(1, .16), C(.97, .18), C(.90, .18), C(.88, .17), C(.88, .05)], 'stone', cap1=False, angle=35); p.loft([C(.88, .13), C(.875, .135)], 'water', cap0=False); p.loft([C(.12, .05, 16), C(.07, .3, 16), C(.09, .42, 16), C(.36, .52, 16), C(.38, .55, 16), C(.33, .55, 16), C(.31, .53, 16)], 'stone', angle=45); p.loft([C(.31, .535, 16), C(.30, .54, 16)], 'water', cap0=False); p.loft([C(.05, .54, 12), C(.03, .74, 12), C(.12, .80, 12), C(.12, .82, 12)], 'stone', angle=45)
@model('flag')
def flag(p):
    p.cyl((0, 0, 0), (0, 0, 9), .06, 'roofwhite', r1=.035, n=10); p.ball(0, 0, 9.05, .08, 'gold', n=2)
    for i, c in enumerate(('#3f7a4d', '#f2f0ea', '#c23b40')): p.loft([[(.05 + t * 2.2, .16 * math.sin(t * 6) * t + d, 7.4 + i * .46 + q - .10 * t) for q, d in ((0, -.01), (0, .01), (.46, .01), (.46, -.01))] for t in (0, .2, .4, .6, .8, 1)], c, angle=60)


from . import details
for _n, _f in details.D.items(): also(_n, _f)
from . import beasts
for _n, _f in beasts.B.items(): also(_n, _f)
NOLOD = {'rotor'}
def build(names=None, lods=(0, 1)):
    out = {}
    for n in names or M:
        f, a, k = M[n]
        for l in lods: p = Piece(n, l); f(p, *a, **k); big = n.startswith(('t', 'b', 'c', 'v', 's')) ; out[n + ('' if not l else '~')] = p.mesh(rays=40 if not l else 24)
    return out
