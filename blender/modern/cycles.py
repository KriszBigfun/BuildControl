"""Bicycles and umbrellas: what people ride and carry."""
import math
from .forge import PI, rrect


def bike(p, basket=False):
    """A bicycle; the rider is put on it by the game."""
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
