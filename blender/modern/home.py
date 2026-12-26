"""Furniture for the player's home: every piece in three levels.   python -m modern.home [names...]  writes game/public/art/otthon.bin
Origin: middle of the footprint on the floor; the back stands against the wall (+y)."""
import json, math, os, sys, time
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from scipy import ndimage
from .forge import Piece, rrect, PI
import bmesh
from mathutils import Vector, noise

H = {}
def thing(*names):
    def d(f):
        for i, n in enumerate(names): H[n] = (f, i + 1 if len(names) > 1 else 0)
        return f
    return d
OAK, WAL, WHT, CLOTH, DARK = 'veneer', 'veneer#8f6b4e', '#ecebe6', 'canvas_cream', 'graphite'
fab = lambda h: 'linen' + h
rnd = lambda i, k=1.: (math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1


# ---- soft things: a box blown up a little, with creases
def soft(p, x, y, z, w, d, h, m, puff=.5, rough=.012, seed=0, n=7, crown=0., pinch=0.):
    """Cushion or mattress; z is its underside, `crown` raises the middle, `pinch` pulls in the corners."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=2); c = 2 if p.lod else n; bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=c, use_grid_fill=True)
    for v in bm.verts:
        a, b, e = v.co; q = max(abs(a), abs(b), abs(e)); L = Vector((a, b, e)).length; s = q / L if L else 1; k = 1 - puff * (1 - s) * 1.15; k2 = Vector((a * k, b * k, e * k)); r = (a * a * b * b) * pinch; k2.x *= 1 - r; k2.y *= 1 - r
        t = Vector((x + k2.x * w / 2, y + k2.y * d / 2, z + h / 2 + k2.z * h / 2)); up = max(0, e); t.z += crown * up * (1 - a * a) * (1 - b * b); f = Vector((t.x * 6 + seed, t.y * 6 - seed, t.z * 6)); t += Vector((a * .4, b * .4, e)) * (noise.noise(f) + .5 * noise.noise(f * 2.3)) * rough; v.co = t
    p.put(bm, m, 0, 0, 75)
def sleeper():
    """How high a sleeping person is over the mattress, measured in the game (tests/bed.test.ts, SLEEPER=1): dilated and evened out like a duvet, never lower than the body."""
    d = json.load(open(os.path.join(os.path.dirname(__file__), 'sleeper.json'))); H = np.array(d['h'], float).reshape(d['nz'], d['nx']) / 1000; yy, xx = np.mgrid[-3:4, -3:4]; M = ndimage.maximum_filter(H, footprint=xx * xx + yy * yy <= 10); S = ndimage.gaussian_filter(M, 2.2); up = np.maximum(S, ndimage.gaussian_filter(np.maximum(M - S, 0), 1.2) * 1.5 + S); return d, np.maximum(ndimage.gaussian_filter(np.maximum(up, M), 1.0), ndimage.maximum_filter(H, 3) + .004)
SHAPE = []
def height(a, z):
    """Height of the sleeper; a: to the side of the middle of the body, z: from the middle of the head towards the feet."""
    if not SHAPE: SHAPE.extend(sleeper())
    d, H = SHAPE; u, v = (a - d['x0']) / d['d'], z / d['d']
    return float(ndimage.map_coordinates(H, [[v], [u]], order=1, mode='constant')[0])
def drape(p, x0, x1, y0, y1, z, drop, m, seed=0, amp=.012, side=True, front=True, n=16, body=None, lift=0., rows=None, floor=0.):
    """A blanket lying on a bed and hanging over its edges. `lift` keeps a second layer clear of the one below; body: (middle of the sleeper, middle of the head, height of the mattress)."""
    nx, ny = n, rows or n; bm = bmesh.new(); X = [x0 - (drop if side else 0) + i * (x1 - x0 + 2 * (drop if side else 0)) / nx for i in range(nx + 1)]; Y = [y0 - (drop if front else 0) + j * (y1 - y0 + (drop if front else 0)) / ny for j in range(ny + 1)]; G = []
    for t in (0, .012):
        R = []
        for a in X:
            C = []
            for b in Y:
                ox, oy = max(0, x0 - a, a - x1), max(0, y0 - b); q = min(1, math.hypot(ox, oy) / .05); f = noise.noise(Vector((a * 5, b * 5, seed))) + .6 * noise.noise(Vector((a * 11, b * 11, seed + 3))); fall = max(ox, oy); cx, cy = min(max(a, x0), x1), max(b, y0); s = 1 if a > x1 else -1 if a < x0 else 0
                bump = 0 if body is None else max(0, body[2] - .02 + height(cx - body[0], body[1] - cy) + .014 - (z - lift)); wave = .022 * q + .012 * math.sin((b if ox else a) * 21 + seed) * min(1, fall * 5) + lift * q + t * (1 if ox or oy else 0)
                C.append(bm.verts.new((cx + s * wave, cy - (wave if oy else 0), z - fall * (1 + bump / drop) + bump + amp * (f * (1 - q * .7) if body is None else abs(f)) + (t if not (ox or oy) else t * .3))))
            R.append(C)
        G.append(R)
    A, B = G
    for i in range(nx):
        for j in range(ny): bm.faces.new((B[i][j], B[i + 1][j], B[i + 1][j + 1], B[i][j + 1])); bm.faces.new((A[i][j], A[i][j + 1], A[i + 1][j + 1], A[i + 1][j]))
    for i in range(nx): bm.faces.new((A[i][0], A[i + 1][0], B[i + 1][0], B[i][0])); bm.faces.new((A[i + 1][ny], A[i][ny], B[i][ny], B[i + 1][ny]))
    for i in range(ny): bm.faces.new((A[0][i + 1], A[0][i], B[0][i], B[0][i + 1])); bm.faces.new((A[nx][i], A[nx][i + 1], B[nx][i + 1], B[nx][i]))
    p.put(bm, m, 0, 0, 80)
def legs(p, w, d, h, m=OAK, r=.022, splay=.03, y=0): [p.cyl((sx * (w / 2 + splay), y + sy * (d / 2 + splay), 0), (sx * w / 2, y + sy * d / 2, h), r * .62, m, r1=r, n=10) for sx in (-1, 1) for sy in (-1, 1)]
def books(p, x0, x1, y, z, seed=0, hmax=.27, lean=True):
    x, i = x0, 0; C = ['#8d3f35', '#2f4e63', '#d8c9a6', '#3f5f4c', '#c08a3e', '#5b4a66', '#e4e0d6', '#25323d', '#a65a44', '#6f8791']
    while x < x1 - .03:
        w = .018 + .026 * rnd(i, seed); h = hmax * (.68 + .32 * rnd(i, seed + 2)); d = .15 + .05 * rnd(i, seed + 3); c = C[int(rnd(i, seed + 4) * 10) % 10]; t = 9 if lean and rnd(i, seed + 5) > .9 else 0
        if rnd(i, seed + 6) > .93: x += .06; i += 1; continue
        p.at(x + w / 2 + (h * .08 if t else 0), y, z, ry=t, fn=lambda: (p.box(-w / 2, -d / 2, 0, w / 2, d / 2, h, c, .004), p.lod or p.box(-w / 2 - .0004, -d / 2 - .0008, h * .72, w / 2 + .0004, -d / 2 + .003, h * .78, 'gold', 0))); x += w + .002 + (h * .15 if t else 0); i += 1
def handle(p, x, y, z, l, up=True, m='steel'): (p.cyl((x, y - .028, z), (x, y - .028, z + l), .006, m, n=8), [p.cyl((x, y - .028, z + q), (x, y, z + q), .005, m, n=6) for q in (.02, l - .02)]) if up else (p.cyl((x, y - .028, z), (x + l, y - .028, z), .006, m, n=8), [p.cyl((x + q, y - .028, z), (x + q, y, z), .005, m, n=6) for q in (.02, l - .02)])
def leafy(p, x, y, z, l, w, a, up, m, bend=.5, n=5):
    """One broad leaf, bent under its own weight; a is its compass direction in degrees."""
    R = []; ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
    for i in range(n + 1):
        t = i / n; r = l * (t - .12 * t * t); h = up * l * t - bend * l * t * t; q = w * math.sin(PI * min(1, t * .92 + .06)) ** .75 / 2 + .002; P = []
        for s, dz in ((-1, .12), (0, 0), (1, .12), (1, .114), (0, -.004), (-1, .114)): P.append((x + ca * r - sa * s * q, y + sa * r + ca * s * q, z + h + dz * q * abs(s)))
        R.append(P[::-1])
    p.loft(R, m, angle=80)
def pot(p, x, y, r, h, m='#d9cfc0', z=0): p.cyl((x, y, z), (x, y, z + h), r * .78, m, r1=r, n=20, bevel=.012); p.cyl((x, y, z + h - .006), (x, y, z + h + .002), r * .9, 'soil', n=16)
def lampshade(p, x, y, z, r=.13, h=.17, m='glow_warm'): p.cyl((x, y, z), (x, y, z + h), r, m, r1=r * .74, n=20); p.cyl((x, y, z - .003), (x, y, z + .004), r * 1.01, 'roofwhite', n=20)


# ---- bedroom
# length and width of the beds; where a sleeper's body and head are (src/render/home.ts has the same numbers)
SIZE = {1: (.95, 2.10), 2: (1.5, 2.16), 3: (1.82, 2.18)}; SLEEP = {1: 0., 2: -.33, 3: -.42}; LIE = {1: -.81, 2: -.79, 3: -.80}
@thing('agy1', 'agy2', 'agy3')
def bed(p, k):
    w, l = SIZE[k]; y0, y1 = -l / 2, l / 2; hw = w / 2
    if k == 1: p.box(-hw, y0, .16, hw, y1, .27, OAK, .012); legs(p, w - .12, l - .14, .17, OAK, .028, 0); p.box(-hw, y1 - .03, .16, hw, y1 + .01, .62, OAK, .014); top = .43; soft(p, 0, 0, .25, w - .04, l - .06, .19, '#e9e5dc', .16, .004, 1)
    elif k == 2: p.box(-hw - .04, y0 - .03, .12, hw + .04, y1, .32, fab('#8d9a96'), .03); legs(p, w - .1, l - .14, .13, WAL, .024, 0); p.box(-hw - .06, y1 - .02, .12, hw + .06, y1 + .08, 1.05, fab('#8d9a96'), .045); [p.box(x - .004, y1 - .026, .38, x + .004, y1 - .016, 1.0, fab('#76827e'), 0) for x in (-.38, 0, .38)]; top = .52; soft(p, 0, 0, .30, w - .02, l - .04, .23, '#eeebe4', .14, .004, 2)
    else:
        p.box(-hw - .02, y0, .06, hw + .02, y1, .34, fab('#4d5a68'), .035); [p.box(s * hw - .06, y, 0, s * hw + .02 * -s + .04, y + .07, .07, DARK, .01) for s in (-1, 1) for y in (y0 + .05, y1 - .14)]; soft(p, 0, 0, .33, w, l - .02, .22, fab('#e4ded1'), .12, .003, 3); soft(p, 0, 0, .53, w - .02, l - .04, .08, '#f1eee8', .2, .004, 4); top = .60
        for i in range(6):
            for j in range(3): soft(p, -hw - .04 + (i + .5) * (w + .08) / 6, y1 + .05, .36 + j * .29, (w + .08) / 6, .13, .29, fab('#4d5a68'), .30, .002, i + j * 7, 4)
        p.box(-hw - .10, y1 + .07, .1, hw + .10, y1 + .13, 1.28, fab('#465260'), .03)
def pillow(p, x, y, top, k, i, dent):
    """A pillow; `dent`: a head lies in it."""
    w, d = (.68 if k > 1 else .72), .46
    if not dent: p.at(x, y, top + .015, rx=16, rz=(-3, 4)[i % 2], fn=lambda: soft(p, 0, 0, 0, w, .44, .15, '#f6f4ef', .62, .010, i + 5, 8, .02, .10)); return
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=2); bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=17, use_grid_fill=True)
    for v in bm.verts:
        a, b, e = v.co; q = max(abs(a), abs(b), abs(e)); L = Vector((a, b, e)).length; s = q / L if L else 1; g = 1 - .60 * (1 - s) * 1.15; a2, b2, e2 = a * g * (1 - .10 * a * a * b * b), b * g, e * g; X, Y = x + a2 * w / 2, y + b2 * d / 2; f = Vector((X * 9 + i, Y * 9, e)); z = .068 + e2 * .068
        if e > 0: z = z * (1 - .62 * math.exp(-((X - x) / .115) ** 2 - ((Y - y) / .15) ** 2)) + .05 * math.exp(-((abs(X - x) - .185) / .07) ** 2 - ((Y - y) / .16) ** 2) * (1 - (b2) ** 4)
        v.co = (X, Y, top - .004 + max(0, z) + .006 * noise.noise(f) * max(0, e))
    p.put(bm, '#f6f4ef', 0, 0, 80)
def blanket(p, k, asleep=False):
    """Pillows and covers of a bed; with somebody in it they follow the body."""
    w, l = SIZE[k]; y0, y1, hw, top = -l / 2, l / 2, w / 2, (0, .43, .52, .60)[k]; hy, bx = -LIE[k], SLEEP[k]; body = (bx, hy, top) if asleep else None; long = k < 3 or asleep; n = 40 if asleep else 26; hang = .20 if k == 1 else .28; up = hy - (.31 if asleep else .30 if long else .50)
    drape(p, -hw, hw, y0 + .02, up - .06, top + .035, hang, {1: fab('#7f93a3'), 2: '#e9e4da', 3: '#f0ece4'}[k], 3., .014, n=n, body=body)
    drape(p, -hw, hw, up - .24, up, top + .060, hang, {1: '#dfe5e8', 2: fab('#9fb0a4'), 3: '#e2d9c8'}[k], 3., .010, front=False, n=n, body=body, lift=.026, rows=8)
    if k > 1: drape(p, -hw, hw, y0 + .14, y0 + .62, top + .060, .30, fab('#b98d5f') if k == 2 else fab('#5f6f7d'), 3., .012, front=False, n=n, body=body, lift=.026, rows=16 if asleep else 12)
    for i, x in enumerate([0] if k == 1 else [bx, -bx]): pillow(p, x, hy + (0 if asleep and not i else .02), top, k, i, asleep and not i)
    if k == 3: [p.at(x, hy - .21, top + .02, rx=38, rz=6 * x, fn=lambda: soft(p, 0, 0, 0, .46, .44, .15, fab('#b5674a') if x > 0 else fab('#d9b98a'), .62, .006, 9 + x, 7, .02, .12)) for x in (-.40, .40) if x > 0 or not asleep]
for _k in (1, 2, 3): H[f'takaro{_k}'] = (lambda p, k: blanket(p, k), _k); H[f'takaro{_k}b'] = (lambda p, k: blanket(p, k, True), _k)
@thing('ejjeli')
def night(p, _): p.box(-.22, -.18, .16, .22, .18, .50, WAL, .016); p.box(-.20, -.186, .30, .20, -.176, .47, '#7d5f43', .004); p.box(-.20, -.186, .18, .20, -.176, .285, '#7d5f43', .004); legs(p, .32, .26, .17, WAL, .016, .02); p.cyl((.06, .03, .50), (.06, .03, .53), .07, 'gold', n=18, bevel=.006); p.cyl((.06, .03, .53), (.06, .03, .70), .009, 'gold', n=8); lampshade(p, .06, .03, .69, .12, .16); p.at(-.10, -.04, .50, rz=18, fn=lambda: (p.box(-.07, -.10, 0, .07, .10, .022, '#2f4e63', .004), p.box(-.064, -.094, .022, .064, .094, .042, '#a65a44', .004)))


# ---- kitchen
def hull(p, x0, x1, y0, y1, z0, z1, m, t=.032, r=.012):
    """A cupboard without its front: sides, top, bottom and back, white inside."""
    p.box(x0, y0, z0, x0 + t, y1, z1, m, r); p.box(x1 - t, y0, z0, x1, y1, z1, m, r); p.box(x0 + .004, y0, z1 - t, x1 - .004, y1, z1, m, r); p.box(x0 + .004, y0, z0, x1 - .004, y1, z0 + t, m, r); p.box(x0 + .004, y1 - t, z0 + .004, x1 - .004, y1, z1 - .004, m, r)
    W = '#eef1f1'; a, b, c, d, e = x0 + t, x1 - t, z0 + t, z1 - t, y1 - t; p.box(a - .002, y0 + .012, c, a + .010, e, d, W, 0); p.box(b - .010, y0 + .012, c, b + .002, e, d, W, 0); p.box(a, y0 + .012, d - .010, b, e, d + .002, W, 0); p.box(a, y0 + .012, c - .002, b, e, c + .010, W, 0); p.box(a, e - .010, c, b, e + .002, d, W, 0); p.box((a + b) / 2 - .07, y0 + .05, d - .020, (a + b) / 2 + .07, y0 + .11, d - .010, 'glow_cool', .002)
    return a + .012, b - .012, c, d, e
def larder(p, x0, x1, y0, y1, zs, seed=0):
    """Shelves with food on them."""
    C = ['#c8402f', '#d6a02c', '#7aa84a', '#efe6d2', '#5a9bd4', '#b86a3a', '#f3f1ea', '#8d5a7a']
    for q, z in enumerate(zs):
        p.box(x0, y0 + .03, z - .008, x1, y1, z, '#d5e2e4', .002); x = x0 + .035; i = 0
        while x < x1 - .05:
            k = int(rnd(i, seed + q * 3.1) * 4); c = C[int(rnd(i, seed + q * 1.7 + 9) * 8)]; y = y0 + .10 + .10 * rnd(i, seed + q + 4); w = .045 + .04 * rnd(i, q + 2.2)
            if k == 0: p.cyl((x + w / 2, y, z), (x + w / 2, y, z + .13 + .05 * rnd(i, 3)), w * .42, c, n=12, bevel=.006); p.cyl((x + w / 2, y, z + .13), (x + w / 2, y, z + .20), w * .18, c, n=8)
            elif k == 1: p.box(x, y - .05, z, x + w + .03, y + .05, z + .07 + .05 * rnd(i, 5), c, .006); x += .03
            elif k == 2: [p.ball(x + w * .5, y + v, z + .032, .032, c, n=1) for v in (-.03, .035)]
            else: p.cyl((x + w / 2, y, z), (x + w / 2, y, z + .075), w * .48, '#f3f1ea', n=14, bevel=.004); p.cyl((x + w / 2, y, z + .075), (x + w / 2, y, z + .083), w * .5, c, n=14)
            x += w + .025; i += 1
HINGE = {1: (.276, -.27), 2: (.298, -.275), 3: (.458, -.295)}
@thing('huto1', 'huto2', 'huto3')
def fridge(p, k):
    if k == 1: a, b, c, d, e = hull(p, -.28, .28, -.27, .30, .86, 1.24, '#a9c4bd', .030, .02); larder(p, a, b, -.26, e - .01, (c + .012, c + .17), 3); p.box(-.28, -.28, .05, .28, .30, .87, '#a9c4bd', .05, 4); p.box(-.276, -.315, .06, .276, -.27, .86, '#a9c4bd', .04, 3); handle(p, -.20, -.315, .60, .20, m='chrome'); p.box(-.26, -.24, 0, .26, .28, .06, DARK, .01)
    elif k == 2: a, b, c, d, e = hull(p, -.30, .30, -.28, .33, .70, 1.88, '#c9cccd'); larder(p, a, b, -.27, e - .01, (c + .012, c + .30, c + .57, c + .83), 1); p.box(-.30, -.28, .05, .30, .33, .71, '#c9cccd', .012); p.box(-.298, -.335, .07, .298, -.275, .70, 'steel', .014); handle(p, -.255, -.335, .32, .34); p.box(-.29, -.26, 0, .29, .3, .06, DARK, .01)
    else: a, b, c, d, e = hull(p, -.46, .46, -.30, .35, .73, 1.84, 'steel_dark'); p.box(-.012, -.29, c, .012, e, d, '#eef1f1', .002); larder(p, a, -.02, -.29, e - .01, (c + .012, c + .27, c + .53, c + .78), 2); larder(p, .02, b, -.29, e - .01, (c + .012, c + .27, c + .53, c + .78), 5); p.box(-.46, -.30, .05, .46, .35, .74, 'steel_dark', .012); p.box(-.458, -.362, .74, -.003, -.295, 1.835, 'steel_dark', .016); handle(p, -.035, -.362, .95, .62, m='chrome'); [p.box(-.458, -.362, a, .458, -.295, b, 'steel_dark', .016) for a, b in ((.07, .39), (.40, .73))]; [handle(p, -.30, -.362, z, .60, False, 'chrome') for z in (.33, .67)]; p.box(-.36, -.366, 1.15, -.16, -.345, 1.50, 'gloss', .012); p.box(-.33, -.369, 1.40, -.19, -.364, 1.46, 'glow_cool', .002); p.box(-.44, -.28, 0, .44, .32, .06, DARK, .01)
@thing('huto1a', 'huto2a', 'huto3a')
def fridgedoor(p, k):
    """The door by itself; its hinge stands at the origin."""
    def f():
        if k == 1: p.box(-.276, -.315, .88, .276, -.27, 1.23, '#a9c4bd', .04, 3); handle(p, -.20, -.315, .92, .16, m='chrome'); p.box(.05, -.322, 1.10, .20, -.312, 1.13, 'chrome', .004); B = (-.22, .22, -.268, 0, (.93, 1.08))
        elif k == 2: p.box(-.298, -.335, .715, .298, -.275, 1.87, 'steel', .014); handle(p, -.255, -.335, .78, .55); [p.box(x, -.340, z, x + .06, -.334, z + .045, c, .002) for x, z, c in ((.05, 1.35, '#e2b13c'), (.13, 1.28, '#5a9bd4'), (.02, 1.24, '#d0593f'))]; p.box(.08, -.3365, 1.42, .20, -.3345, 1.60, '#f4f1ea', .001); B = (-.24, .24, -.273, 1, (.80, 1.15, 1.48))
        else: p.box(.003, -.362, .74, .458, -.295, 1.835, 'steel_dark', .016); handle(p, .035, -.362, .95, .62, m='chrome'); B = (.05, .42, -.293, 2, (.82, 1.15, 1.48))
        a, b, y, sd, zs = B; p.box(a - .02, y - .004, zs[0] - .05, b + .02, y + .006, zs[-1] + .14, '#eef1f1', .004)
        for q, z in enumerate(zs):
            p.box(a, y, z, b, y + .085, z + .010, '#d5e2e4', .003); p.box(a, y + .078, z, b, y + .085, z + .05, '#d5e2e4', .003); x = a + .035
            for i in range(int((b - a) / .075)): h = .10 + .12 * rnd(i, sd + q) if len(zs) > 2 else .10; p.cyl((x, y + .042, z + .01), (x, y + .042, z + .01 + h), .026, ('#7a2f28', '#efe6d2', '#d6a02c', '#3f5f3a', '#c8402f')[int(rnd(i, sd * 2 + q) * 5)], n=10, bevel=.005); x += .075
    p.at(-HINGE[k][0], -HINGE[k][1], 0, fn=f)
def cabinet(p, x0, x1, front, top, tw=.035, sink=None, stove=0, plinth=DARK, grip='steel', parts=None, drawers=()):
    """A run of base units; the doors are cut to even widths."""
    p.box(x0 + .01, -.27, 0, x1 - .01, .30, .10, plinth, .004); p.box(x0, -.29, .09, x1, .30, .87, front, .006); n = parts or max(1, round((x1 - x0) / .5)); w = (x1 - x0) / n
    for i in range(n):
        a, b = x0 + i * w + .004, x0 + (i + 1) * w - .004
        if stove and a <= stove <= b: continue
        if i in drawers: [(p.box(a, -.312, z0, b, -.288, z1, front, .006), handle(p, (a + b) / 2 - .08, -.312, z1 - .05, .16, False, grip)) for z0, z1 in ((.11, .36), (.37, .62), (.63, .86))]
        else: p.box(a, -.312, .11, b, -.288, .86, front, .006); handle(p, b - .05 if i % 2 == 0 else a + .05, -.312, .62, .18, True, grip)
    p.box(x0 - .012, -.325, .87, x1 + .012, .305, .87 + tw, top, .008)
    if sink is not None: p.box(sink - .24, -.19, .868 + tw, sink + .24, .17, .874 + tw, 'steel', .004); p.box(sink - .21, -.16, .8745 + tw, sink + .21, .14, .876 + tw, 'steel_dark', .002); p.tube([(sink, .20, .87 + tw), (sink, .20, 1.14 + tw), (sink, .15, 1.21 + tw), (sink, .06, 1.20 + tw), (sink, .03, 1.13 + tw)], .013, 'chrome', 10); p.box(sink + .05, .185, .88 + tw, sink + .12, .205, .895 + tw, 'chrome', .004)
@thing('tuzhely1', 'tuzhely2', 'tuzhely3')
def kitchen(p, k):
    fr, top, grip = {1: ('#d8d3c5', OAK, 'steel'), 2: ('#5f7a72', 'quartz#e6e2da', 'gold'), 3: ('#2f3a45', 'quartz#f2efe9', 'gold')}[k]; L, R, S = -1.2, 1.2, -.60; t = .905
    cabinet(p, L, R, fr, top, sink=.55, stove=S, grip=grip, parts=4, drawers=(2,) if k > 1 else ())
    # the oven below the hob
    p.box(S - .29, -.330, .11, S + .29, -.288, .86, 'steel' if k < 3 else 'gloss', .010); p.box(S - .23, -.336, .24, S + .23, -.328, .62, 'gloss', .010); handle(p, S - .22, -.330, .685, .44, False, 'chrome'); [p.cyl((S - .20 + i * .10, -.330, .79), (S - .20 + i * .10, -.352, .79), .017, 'chrome' if k > 1 else DARK, n=14, bevel=.004) for i in range(5)]
    if k == 1: p.box(S - .28, -.27, t, S + .28, .26, t + .012, 'steel', .006); [(p.cyl((S + x, y, t + .01), (S + x, y, t + .024), .045, DARK, n=16), [p.at(S + x, y, t + .03, rz=45 * j, fn=lambda: p.box(-.105, -.005, 0, .105, .005, .010, 'black', .002)) for j in range(4)]) for x in (-.14, .14) for y in (-.13, .13)]
    else: p.box(S - .28, -.26, t, S + .28, .24, t + .006, 'gloss', .003); [p.cyl((S + x, y, t + .0062), (S + x, y, t + .0068), r, 'steel_dark', n=28) for x, y, r in ((-.14, -.12, .09), (.14, -.12, .075), (-.14, .11, .07), (.14, .11, .095))]
    # pot, kettle, board, bottles
    p.cyl((S - .14, .11, t + .03), (S - .14, .11, t + .16), .095, 'steel' if k < 3 else 'cuprum', n=24, bevel=.010); p.cyl((S - .14, .11, t + .16), (S - .14, .11, t + .172), .098, 'steel' if k < 3 else 'cuprum', n=24, bevel=.004); p.ball(S - .14, .11, t + .185, .013, DARK, n=2); p.box(-.06, -.14, t, .24, .09, t + .022, WAL, .008); p.cyl((.02, .19, t), (.02, .19, t + .05), .05, '#e8e4da', r1=.075, n=20, bevel=.006); [p.ball(.02 + .032 * math.cos(q), .19 + .032 * math.sin(q), t + .062, .030, c, n=2) for q, c in ((.4, '#c8402f'), (2.5, '#d6a02c'), (4.6, '#7aa84a'))]
    for i, (x, h, c) in enumerate(((.98, .24, '#3f5f3a'), (1.05, .20, '#c9a24a'), (1.11, .15, '#7a2f28'))): p.cyl((x, .20, t), (x, .20, t + h * .68), .028, c, n=12, bevel=.008); p.cyl((x, .20, t + h * .66), (x, .20, t + h), .011, c, n=8)
    # splash back, shelf or cupboards, hood
    if k == 1:
        p.box(L, .285, 1.34, .95, .305, 1.37, OAK, .004) if False else None; p.box(-.2, .10, 1.42, 1.15, .30, 1.45, OAK, .006); [p.box(x, .12, 1.32, x + .02, .30, 1.42, DARK, .004) for x in (-.05, .98)]; [p.cyl((-.08 + i * .16, .20, 1.45), (-.08 + i * .16, .20, 1.45 + (.13, .16, .11, .15)[i % 4]), .045, ('#e8e4da', '#c78f55', '#9db0a6', '#e8e4da')[i % 4], n=16, bevel=.008) for i in range(7)]; p.loft([[(S + sx * w / 2, y, z) for sx, y in ((-1, .30 - d), (1, .30 - d), (1, .30), (-1, .30))] for z, w, d in ((1.48, .56, .46), (1.54, .56, .46), (1.72, .26, .24), (2.45, .24, .22))], '#c9cccd', angle=25)
    else:
        for i in range(26): p.box(L + i * .0923 + .002, .296, .91, L + (i + 1) * .0923 - .002, .306, 1.44, ('#f0ede6', '#e6e2d8', '#ebe8e0')[int(rnd(i) * 3)] if k == 2 else ('#dfe3e4', '#d2d8da', '#e6e9ea')[int(rnd(i) * 3)], .003)
        for i, (a, b) in enumerate(((-.28, .21), (.215, .705), (.71, 1.2))): p.box(a, -.03, 1.45, b, .30, 2.18, fr, .006); p.box(a + .003, -.052, 1.452, b - .003, -.028, 2.178, fr, .006); handle(p, b - .05 if i < 2 else a + .05, -.052, 1.49, .16, True, grip)
        p.box(-.28, .0, 1.440, 1.2, .02, 1.448, 'strip', 0); p.box(S - .30, -.14, 1.50, S + .30, .30, 1.56, 'steel' if k == 2 else 'gloss', .010); p.box(S - .13, .04, 1.56, S + .13, .30, 2.45, 'steel' if k == 2 else 'gloss', .010); p.box(S - .22, -.10, 1.497, S + .22, -.06, 1.50, 'strip', 0)
        p.cyl((.28, .16, t), (.28, .16, t + .20), .06, 'chrome', r1=.05, n=20, bevel=.012); p.tube([(.33, .16, t + .16), (.39, .16, t + .14), (.38, .16, t + .05), (.335, .16, t + .04)], .008, DARK, 8); p.box(.86, -.10, t, .93, .02, t + .16, '#d8c9a6', .01)
    if k == 3:
        p.box(-.85, -1.62, 0, .85, -1.10, .87, fr, .010); [p.box(-.85 + i * .425 + .004, -1.098, .06, -.85 + (i + 1) * .425 - .004, -1.082, .85, fr, .006) for i in range(4)]; p.box(-.93, -1.86, .87, .93, -1.06, .915, top, .010)
        for x in (-.5, .05, .6): p.cyl((x, -1.98, .62), (x, -1.98, .67), .17, fab('#b5674a'), n=22, bevel=.018); [p.cyl((x + .13 * math.cos(a), -1.98 + .13 * math.sin(a), 0), (x + .08 * math.cos(a), -1.98 + .08 * math.sin(a), .63), .010, 'gold', n=6) for a in (.8, 2.4, 3.9, 5.5)]
        for x in (-.45, .45): p.cyl((x, -1.42, 1.86), (x, -1.42, 2.7), .004, DARK, n=5); p.cyl((x, -1.42, 1.66), (x, -1.42, 1.88), .15, 'cuprum', r1=.03, n=24, bevel=.006); p.ball(x, -1.42, 1.68, .045, 'lamp', n=2)
        p.cyl((.45, -1.35, .915), (.45, -1.35, .99), .10, '#e8e4da', r1=.15, n=24, bevel=.008); [p.ball(.45 + .07 * math.cos(a), -1.35 + .07 * math.sin(a), 1.01, .042, c, n=2) for a, c in ((0, '#d6a02c'), (1.6, '#8fb04a'), (3.1, '#c8402f'), (4.7, '#d6a02c'))]
def chair(p, x, y, rz, m=OAK, seat=None, style=0):
    def f():
        p.box(-.20, -.20, .43, .20, .19, .455, m, .014); seat and soft(p, 0, -.005, .447, .39, .37, .055, seat, .35, .003, x + y, 5)
        for sx in (-1, 1): p.cyl((sx * .19, -.19, 0), (sx * .165, -.165, .435), .013, m, r1=.018, n=8); p.tube([(sx * .19, .20, 0), (sx * .17, .175, .43), (sx * .175, .235, .86)], [.013, .018, .014], m, 8)
        if style == 1: p.box(-.19, .205, .62, .19, .235, .86, m, .012)
        else: [p.at(0, .205 + i * .012, .60 + i * .10, rx=-7, fn=lambda: p.box(-.17, -.009, 0, .17, .009, .055, m, .007)) for i in range(3)]
    p.at(x, y, 0, rz=rz, fn=f)
@thing('asztal1', 'asztal2', 'asztal3')
def table(p, k):
    if k == 1: p.cyl((0, 0, .71), (0, 0, .74), .40, '#efece5', n=36, bevel=.010); p.cyl((0, 0, .03), (0, 0, .71), .032, '#efece5', n=14); p.cyl((0, 0, 0), (0, 0, .03), .24, '#efece5', r1=.20, n=28, bevel=.01); chair(p, -.62, 0, 90, OAK); chair(p, .62, 0, -90, OAK); p.cyl((.05, .05, .74), (.05, .05, .86), .035, '#7f93a3', r1=.045, n=14); [leafy(p, .05, .05, .85, .16, .05, a, 1.1, 'leaf', .5, 4) for a in (20, 140, 260)]
    elif k == 2: p.box(-.72, -.40, .70, .72, .40, .74, OAK, .012); p.box(-.62, -.31, .63, .62, .31, .70, OAK, .006); legs(p, 1.24, .62, .66, OAK, .032, .04); [chair(p, x, s * .62, 0 if s > 0 else 180, OAK, fab('#8fa39a'), 1) for x in (-.34, .34) for s in (-1, 1)]; p.box(-.30, -.13, .741, .30, .13, .745, fab('#d9cdb4'), .001); p.cyl((0, 0, .745), (0, 0, .80), .08, '#d0c5b0', r1=.13, n=24, bevel=.006); [p.ball(.055 * math.cos(a), .055 * math.sin(a), .815, .038, '#8fb04a' if a > 2 else '#c8402f', n=2) for a in (0, 2.1, 4.2)]
    else:
        p.box(-1.0, -.48, .705, 1.0, .48, .755, WAL, .016); [(p.box(s * .72 - .03, -.34, 0, s * .72 + .03, .34, .03, DARK, .006), p.box(s * .72 - .03, -.03, .03, s * .72 + .03, .03, .70, DARK, .006), p.box(s * .72 - .03, -.30, .68, s * .72 + .03, .30, .705, DARK, .006)) for s in (-1, 1)]; [chair(p, x, s * .72, 0 if s > 0 else 180, WAL, fab('#4d5a68'), 1) for x in (-.62, 0, .62) for s in (-1, 1)]
        p.box(-.75, -.15, .756, .75, .15, .760, fab('#cdbf9f'), .001); [(p.cyl((x, 0, .76), (x, 0, .80), .035, 'gold', n=16, bevel=.004), p.cyl((x, 0, .80), (x, 0, 1.0 + .05 * i), .011, '#f4f1ea', n=10), p.ball(x, 0, 1.017 + .05 * i, .009, 'lamp', sz=1.8, n=1)) for i, x in enumerate((-.30, -.20))]; p.cyl((.18, 0, .76), (.18, 0, .97), .05, '#2f4e63', r1=.075, n=22, bevel=.01); [leafy(p, .18, 0, .96, .26, .07, a, 1.4 + .3 * (i % 2), 'hedge' if i % 2 else 'leaf', .7, 5) for i, a in enumerate(range(0, 360, 45))]


# ---- bathroom
@thing('zuhany1', 'zuhany2', 'zuhany3')
def shower(p, k):
    w, d = {1: (.80, .80), 2: (.92, .92), 3: (1.35, .95)}[k]; x0, x1, y0, y1 = -w / 2, w / 2, -d / 2, d / 2; p.box(x0, y0, 0, x1, y1, .07 if k < 3 else .025, '#f1f0ec', .018); p.box(x0 + .05, y0 + .05, .0695 if k < 3 else .0245, x1 - .05, y1 - .05, .071 if k < 3 else .026, '#dfe0de' if k < 3 else 'quartz#6f767a', .002); p.cyl((0, 0, .07 if k < 3 else .025), (0, 0, .075 if k < 3 else .03), .045, 'chrome', n=20)
    hx, hz = (0, 1.98) if k < 3 else (.22, 2.12)
    if k == 1:
        p.tube([(x0, y1, 2.0), (x0, y0, 2.0), (x1, y0, 2.0), (x1, y1, 2.0)], .012, 'chrome', 8); p.tube([(0, y1 - .03, 1.05), (0, y1 - .03, 2.02), (0, y1 - .18, 2.08)], .010, 'chrome', 8); p.cyl((0, y1 - .18, 2.08), (0, y1 - .22, 2.0), .02, 'chrome', r1=.055, n=18)
    else:
        G = 'glass'; p.box(x0, y0 + .02, .07 if k == 2 else .025, x0 + .008, y1, 2.05, G, .001); (p.box(x0, y0, .07, x0 + w * .42, y0 + .008, 2.05, G, .001), p.box(x1 - .008, y0, .07, x1, y1, 2.05, G, .001)) if k == 2 else p.box(x0, y0, .025, x0 + w * .55, y0 + .010, 2.15, G, .001)
        [p.box(x - .012, y - .012, .02, x + .012, y + .012, 2.07 if k == 2 else 2.17, 'chrome' if k == 2 else DARK, .003) for x, y in (((x0, y0), (x1, y0)) if k == 2 else ((x0, y0),))]; p.box(x0 - .012, y0 - .014, 2.05, x1 + .012, y0 + .014, 2.075, 'chrome', .004) if k == 2 else p.box(x0 - .01, y0 - .008, 2.15, x0 + w * .55, y0 + .016, 2.17, DARK, .003); p.box(x0 + .3, y0 - .30, 0, x1 - .1, y0 - .02, .014, fab('#8fa39a'), .005)
        m = 'chrome' if k == 2 else 'gold'; p.cyl((hx, y1 - .035, .95), (hx, y1 - .035, hz), .010, m, n=10); p.tube([(hx, y1 - .035, hz), (hx, y1 - .05, hz + .04), (hx, y1 - .30, hz + .04)], .010, m, 8); p.cyl((hx, y1 - .30, hz + .012), (hx, y1 - .30, hz + .026), .11 if k == 2 else .15, m, n=28, bevel=.004); p.box(hx - .11, y1 - .07, 1.02, hx + .11, y1 - .02, 1.06, m, .012)
    p.box(x1 - .26, y1 - .11, 1.15, x1 - .06, y1 - .01, 1.17, 'chrome', .004); [p.cyl((x1 - .22 + i * .06, y1 - .06, 1.17), (x1 - .22 + i * .06, y1 - .06, 1.17 + h), .021, c, n=12, bevel=.006) for i, (h, c) in enumerate(((.17, '#7fa7a0'), (.14, '#e8c26a'), (.11, '#e9e6df')))]
def curtain(p, front, tight):
    w = d = .80; x0, y0, y1 = -.4, -.4, .4; N = 56; L = d - .12; F = w * front; R = []
    for z in (.12, .9, 1.97):
        A = []
        for i in range(N + 1):
            t = i / N * (L + F); u = i * 1.15; a = .022 * tight * math.sin(u) * (1.15 - z * .3); A.append((x0 - a, y1 - .10 - t, z) if t <= L else (x0 + t - L, y0 - a, z))
        R.append(A + [(a + .004, b + .004, c) for a, b, c in A][::-1])
    p.loft(R, '#cfe0e2', angle=70)
@thing('zuhany1cs')
def curtain_shut(p, _): curtain(p, 1., 1.)
@thing('zuhany2a', 'zuhany3a')
def showerdoor(p, k):
    """Glass door, hinge at the origin."""
    a = {1: -(.92 * .56), 2: -(1.35 * .45)}[k]; h = 2.04 if k == 1 else 2.12; m = 'chrome' if k == 1 else 'gold'; p.box(a, -.008, .075 if k == 1 else .03, 0, 0, h, 'glass', .001); handle(p, a + .06, -.008, 1.0, .26, m=m); [p.box(-.045, -.016, z, .004, .008, z + .05, m, .003) for z in (.32, 1.72)]
@thing('mosdo1', 'mosdo2', 'mosdo3')
def basin(p, k):
    W = {1: .52, 2: .82, 3: 1.36}[k]; Z = .84
    if k == 1: p.cyl((0, .12, 0), (0, .12, .70), .11, '#f3f2ee', r1=.075, n=20, bevel=.012); p.loft([[(x, y, z) for x, y in rrect(a, .22 - b, .22, .09, 6)] for z, a, b in ((.68, .16, .24), (.74, .24, .40), (.82, .26, .44), (.835, .255, .435))], '#f3f2ee', angle=50); p.cyl((0, 0, .8351), (0, 0, .8365), .15, '#dcdcd8', n=26)
    else:
        p.box(-W / 2, -.24, .30 if k == 3 else .12, W / 2, .24, .80, WAL if k == 3 else '#7f948c', .010); n = 2 if k == 2 else 4; [(p.box(-W / 2 + i * W / n + .004, -.258, .32 if k == 3 else .14, -W / 2 + (i + 1) * W / n - .004, -.238, .785, WAL if k == 3 else '#7f948c', .006), handle(p, -W / 2 + (i + .5) * W / n - .06, -.258, .72, .12, False, 'gold')) for i in range(n)]; k == 2 and legs(p, W - .1, .36, .13, OAK, .02, 0); p.box(-W / 2 - .01, -.265, .80, W / 2 + .01, .245, .835, 'quartz#f2efe9', .008)
        for x in ((0,) if k == 2 else (-.34, .34)): p.loft([[(x + r * math.cos(2 * PI * i / 28), -.02 + r * .74 * math.sin(2 * PI * i / 28), z) for i in range(28)] for r, z in ((.15, .835), (.21, .90), (.215, .93), (.20, .93), (.14, .87), (.02, .855))], '#f6f5f1', angle=60)
    for x in ((0,) if k < 3 else (-.34, .34)): p.tube([(x, .16, .83), (x, .16, 1.03 if k > 1 else .93), (x, .12, 1.07 if k > 1 else .97), (x, .04, 1.05 if k > 1 else .95)], .012, 'chrome' if k < 3 else 'gold', 10); p.cyl((x + .06, .16, .83), (x + .06, .16, .87), .013, 'chrome' if k < 3 else 'gold', n=12)
    if k == 1: p.box(-.24, .215, 1.16, .24, .24, 1.80, WHT, .010); p.box(-.21, .211, 1.19, .21, .216, 1.77, 'spiegel', .001)
    elif k == 2: p.box(-.40, .10, 1.16, .40, .24, 1.84, '#7f948c', .010); [p.box(a, .092, 1.17, b, .101, 1.83, 'spiegel', .003) for a, b in ((-.395, -.003), (.003, .395))]; p.box(-.36, .10, 1.845, .36, .16, 1.865, 'strip', .003)
    else: p.box(-.68, .205, 1.10, .68, .24, 1.92, 'strip', .02); p.box(-.665, .198, 1.115, .665, .21, 1.905, 'spiegel', .003)
    x = W / 2 - .10 if k > 1 else .19; z = .835; p.cyl((x, .12, z), (x, .12, z + .09), .030, '#cfd8d4', r1=.033, n=14); [p.cyl((x + .008 * i, .12, z + .05), (x + .02 * i, .125, z + .19), .004, c, n=5) for i, c in ((-1, '#4a90c0'), (1, '#e0705a'))]; p.cyl((-x, .13, z), (-x, .13, z + .12), .026, '#d8b98a', n=14, bevel=.006)
@thing('vece')
def toilet(p, _):
    p.box(-.19, .14, .40, .19, .32, .80, '#f5f4f0', .03, 3); p.box(-.20, .13, .80, .20, .33, .825, '#f5f4f0', .012); p.cyl((0, .22, .825), (0, .22, .835), .028, 'chrome', n=18); E = lambda z, a, b, y: [(a * math.cos(2 * PI * i / 28), y + b * math.sin(2 * PI * i / 28), z) for i in range(28)]
    p.loft([E(0, .115, .20, .05), E(.10, .105, .19, .04), E(.28, .15, .23, -.03), E(.38, .185, .27, -.06), E(.40, .185, .27, -.06)], '#f5f4f0', angle=50); p.loft([E(.402, .188, .272, -.06), E(.425, .188, .272, -.06), E(.435, .17, .25, -.06)], '#f8f7f4', angle=40); p.cyl((.34, .30, .62), (.34, .30, .74), .055, '#f4f1ea', n=20); p.tube([(.34, .33, .68), (.34, .24, .68), (.34, .24, .69)], .006, 'chrome', 6)


# ---- living room
@thing('kanape1', 'kanape2', 'kanape3')
def sofa(p, k):
    W = {1: 1.55, 2: 2.15, 3: 2.65}[k]; c = {1: '#6f8794', 2: '#a8a08f', 3: '#566270'}[k]; m = fab(c); dk = fab({1: '#5f7683', 2: '#978f7e', 3: '#4a5562'}[k]); D = .88; hw = W / 2; a = .17; n = {1: 2, 2: 3, 3: 3}[k]; w = (W - 2 * a) / n
    legs(p, W - .2, D - .2, .13, OAK if k < 3 else WAL, .024, .02); p.box(-hw + .02, -D / 2 + .03, .12, hw - .02, D / 2, .28, dk, .03, 3); p.box(-hw + .04, D / 2 - .20, .2, hw - .04, D / 2, .72, dk, .07, 4)
    for s in (-1, 1): soft(p, s * (hw - a / 2), 0, .15, a + .03, D - .02, .47, m, .30, .004, s + 2, 8)
    for i in range(n):
        x = -hw + a + (i + .5) * w; soft(p, x, -.10, .27, w + .008, .66, .19, m, .24, .006, i + 3, 9, .018); p.at(x, .22, .44, rx=-13, fn=lambda: soft(p, 0, 0, 0, w + .004, .20, .43, m, .32, .007, i + 13, 9))
    if k == 3: soft(p, hw - a - w / 2 + .085, -.86, .15, w + a, .92, .13, dk, .16, .003, 31, 7); soft(p, hw - a - w / 2 + .085, -.84, .27, w + a - .01, .96, .19, m, .22, .007, 33, 9, .015); [p.cyl((x, -1.26, 0), (x, -1.26, .16), .02, WAL, n=8) for x in (hw - w - .02, hw - .10)]
    C = {1: [(-.45, '#d9a441')], 2: [(-.72, '#b5674a'), (.70, '#e4dac6'), (.42, '#7f948c')], 3: [(-.95, '#d9b98a'), (-.66, '#e8e2d4'), (.78, '#b5674a')]}[k]
    for i, (x, q) in enumerate(C): p.at(x, .02, .47, rx=-24, rz=(9, -12, 6)[i], fn=lambda: soft(p, 0, 0, 0, .42, .15, .42, fab(q), .60, .006, i + 40, 8, 0, .0))
    if k > 1: drape(p, -hw + .02, -hw + .30, -D / 2 + .16, D / 2 - .26, .635, .20, fab('#d6cbb4'), 21., .006, front=False, n=12)
@thing('tv1', 'tv2', 'tv3')
def tv(p, k):
    W = {1: .95, 2: 1.5, 3: 2.1}[k]; h = {1: .48, 2: .46, 3: .38}[k]; m = {1: OAK, 2: '#e7e3da', 3: WAL}[k]; z0 = .14 if k < 3 else .20; p.box(-W / 2, -.20, z0, W / 2, .20, h, m, .010); n = 2 if k == 1 else 3; [p.box(-W / 2 + i * W / n + .006, -.214, z0 + .012, -W / 2 + (i + 1) * W / n - .006, -.196, h - .012, m if k != 2 else '#d9d3c6', .005) for i in range(n)]; k < 3 and legs(p, W - .14, .28, .15, OAK, .018, .02); k == 3 and p.box(-W / 2 + .15, -.12, 0, W / 2 - .15, .16, z0, DARK, .01)
    if k == 1: p.box(-.33, -.18, h, .33, .08, h + .50, 'gloss', .03, 3); p.box(-.22, .06, h + .05, .22, .19, h + .42, 'gloss', .04, 3); p.box(-.29, -.186, h + .07, .20, -.178, h + .45, 'kepernyo', .016); [p.cyl((.265, -.18, h + z), (.265, -.196, h + z), .017, 'steel', n=12) for z in (.38, .30)]; [p.tube([(0, .05, h + .5), (s * .16, .05, h + .82)], .004, 'chrome', 5) for s in (-1, 1)]
    elif k == 2: p.box(-.62, .02, h + .09, .62, .055, h + .80, 'gloss', .008); p.box(-.607, .0165, h + .105, .607, .021, h + .785, 'kepernyo', .001); p.box(-.03, .03, h, .03, .06, h + .12, DARK, .004); p.box(-.24, -.08, h, .24, .14, h + .014, DARK, .005); p.box(.40, -.12, h, .66, .06, h + .05, 'gloss', .008)
    else: p.box(-.86, .165, h + .30, .86, .20, h + 1.28, 'gloss', .006); p.box(-.852, .1615, h + .308, .852, .166, h + 1.272, 'kepernyo', .001); p.box(-.56, -.02, h, .56, .09, h + .07, DARK, .02, 3); [(p.box(s * .98 - .11, -.10, 0, s * .98 + .11, .16, 1.02, 'gloss', .012), [p.cyl((s * .98, -.10, z), (s * .98, -.108, z), r, 'steel_dark', n=22, bevel=.003) for z, r in ((.80, .045), (.62, .075), (.42, .075))]) for s in (-1.26, 1.26)]; p.cyl((-.80, 0, h), (-.80, 0, h + .16), .05, '#d9cfc0', r1=.07, n=18); [leafy(p, -.80, 0, h + .15, .20, .05, a, 1.5, 'leaf', .7, 4) for a in range(0, 360, 60)]
@thing('gep1', 'gep2', 'gep3')
def desk(p, k):
    W = {1: 1.0, 2: 1.35, 3: 1.7}[k]; m = {1: OAK, 2: '#efece5', 3: WAL}[k]; p.box(-W / 2, -.32, .715, W / 2, .32, .745, m, .008)
    if k < 3: legs(p, W - .12, .52, .72, OAK if k == 1 else DARK, .020, .02)
    if k > 1: p.box(W / 2 - .42, -.29, .10 if k == 3 else .16, W / 2 - .02, .29, .715, m, .008); [(p.box(W / 2 - .416, -.306, a, W / 2 - .024, -.288, b, m, .005), handle(p, W / 2 - .29, -.306, b - .05, .14, False)) for a, b in ((.17, .34), (.35, .52), (.53, .70))]
    if k == 3: p.box(-W / 2 + .02, -.29, 0, -W / 2 + .06, .29, .715, m, .006); p.box(W / 2 - .40, -.26, 0, W / 2 - .04, .27, .11, DARK, .006)
    z = .745
    if k == 1: p.box(-.17, -.20, z, .17, .03, z + .014, 'steel', .005); p.box(-.15, -.10, z + .0142, .15, .01, z + .0155, 'gloss', .001); p.at(0, .03, z + .012, rx=-18, fn=lambda: (p.box(-.17, -.006, 0, .17, .004, .225, 'steel', .005), p.box(-.16, -.0075, .012, .16, -.0055, .215, 'kepernyo', .001)))
    else:
        S = [(-.10, 0)] if k == 2 else [(-.50, 14), (.10, -10)]
        for x, r in S: p.at(x, .12, 0, rz=r, fn=lambda: (p.box(-.29, -.012, z + .10, .29, .018, z + .46, 'gloss', .006), p.box(-.281, -.0155, z + .112, .281, -.011, z + .451, 'kepernyo', .001), p.box(-.022, .015, z, .022, .04, z + .30, DARK, .004), p.box(-.12, -.08, z, .12, .10, z + .012, DARK, .005)))
        x = -.10 if k == 2 else -.22; p.box(x - .22, -.21, z, x + .22, -.08, z + .018, '#dcdad4', .006); [p.box(x - .21 + i * .0305, -.20 + j * .029, z + .018, x - .21 + i * .0305 + .026, -.20 + j * .029 + .024, z + .025, '#f4f3ef', .002) for i in range(14) for j in range(4) if not p.lod]; p.box(x + .28, -.19, z, x + .335, -.09, z + .026, '#f4f3ef', .012)
    p.cyl((W / 2 - .16, .14, z), (W / 2 - .16, .14, z + .02), .075, DARK, n=20, bevel=.006); p.tube([(W / 2 - .16, .14, z + .02), (W / 2 - .12, .18, z + .30), (W / 2 - .30, .06, z + .48)], .008, DARK, 8); p.cyl((W / 2 - .30, .06, z + .50), (W / 2 - .335, .03, z + .43), .025, DARK, r1=.065, n=18); p.ball(W / 2 - .333, .032, z + .437, .035, 'lamp', n=2); p.cyl((-W / 2 + .13, -.02, z), (-W / 2 + .13, -.02, z + .09), .036, '#b5674a', r1=.040, n=18, bevel=.004)
    if k == 2: p.box(-.60, .17, z, -.46, .28, z + .20, 'gloss', .01)
    # the chair, pulled out a little
    y = -.62; x = -.10 if k > 1 else 0
    if k == 1: chair(p, x, y, 180, OAK)
    else: c = fab('#4d5a68' if k == 2 else '#3a3f46'); p.cyl((x, y, .08), (x, y, .42), .026, 'chrome', n=14); [p.at(x, y, 0, rz=72 * i, fn=lambda: (p.box(0, -.022, .06, .29, .022, .09, DARK, .012), p.cyl((.27, -.02, .03), (.27, .02, .03), .03, 'gloss', n=12))) for i in range(5)]; soft(p, x, y, .41, .50, .48, .10, c, .34, .003, 3, 8); p.at(x, y - .23, .54, rx=8, fn=lambda: soft(p, 0, 0, 0, .46, .09, .56 if k == 3 else .46, c, .34, .003, 6, 8)); [p.tube([(x + s * .24, y + .04, .46), (x + s * .29, y + .04, .52), (x + s * .29, y + .04, .64)], .013, DARK, 6) or p.box(x + s * .29 - .03, y - .10, .64, x + s * .29 + .03, y + .14, .665, DARK, .010) for s in (-1, 1)]
@thing('polc1', 'polc2', 'polc3')
def shelf(p, k):
    W, T, m = {1: (.85, 1.05, OAK), 2: (.95, 2.02, OAK), 3: (1.95, 2.30, WAL)}[k]; hw = W / 2; D = .15; n = {1: 3, 2: 6, 3: 6}[k]; c = 1 if k < 3 else 2; p.box(-hw, D - .012, .04, hw, D, T, m, .002)
    for i in range(c + 1): x = -hw + i * (W - .024) / c; p.box(x, -D, 0, x + .024, D, T, m, .004)
    for j in range(n + 1): z = .05 + j * (T - .074) / n; p.box(-hw + .02, -D + .004, z, hw - .02, D - .01, z + .022, m, .003)
    g = (T - .074) / n
    for j in range(n):
        for i in range(c):
            a, b = -hw + i * (W - .024) / c + .03, -hw + (i + 1) * (W - .024) / c - .005; z = .072 + j * g; q = (j * 3 + i * 5 + k) % 7
            if q == 2: books(p, a, a + (b - a) * .5, -.02, z, j + i * 9, min(.27, g * .86)); p.cyl((b - .14, -.02, z), (b - .14, -.02, z + .12), .045, '#d9cfc0', r1=.06, n=16, bevel=.006); [leafy(p, b - .14, -.02, z + .11, .15, .045, r, .9, 'leaf', 1.1, 4) for r in range(0, 360, 60)]
            elif q == 5: books(p, a + (b - a) * .42, b, -.02, z, j + i * 9 + 4, min(.27, g * .86)); p.box(a + .03, -.04, z, a + .20, -.02, z + .20, 'gold', .006); p.box(a + .042, -.043, z + .012, a + .188, -.038, z + .188, '#c9d6cf', .001)
            else: books(p, a, b - (.0 if q % 2 else .12), -.02, z, j + i * 9 + 2, min(.28, g * .87))
    if k == 3: [p.tube([(s * .20 + .45, -.62, 0), (s * .20 + .45, -.17, 2.18)], .016, OAK, 8) for s in (-1, 1)]; [p.box(.25, -.60 + i * .072, .28 + i * .345, .65, -.52 + i * .072, .30 + i * .345, OAK, .005) for i in range(6)]
@thing('tukor1', 'tukor2', 'tukor3')
def mirror(p, k):
    if k == 1: p.box(-.27, -.004, .75, .27, .03, 1.90, OAK, .010); p.box(-.24, -.008, .78, .24, -.003, 1.87, 'spiegel', .001)
    elif k == 2: p.at(0, .02, .03, rx=-7, fn=lambda: (p.box(-.33, -.012, 0, .33, .024, 1.82, 'gold', .014), p.box(-.305, -.016, .025, .305, -.011, 1.795, 'spiegel', .001))); [p.cyl((s * .20, .02, .9), (s * .24, .34, 0), .012, 'gold', n=8) for s in (-1, 1)]
    else: p.box(-.50, -.004, .55, .50, .04, 1.98, '#f3f1ec', .014); p.box(-.42, -.009, .62, .42, -.003, 1.91, 'spiegel', .001); [p.ball(s * .46, -.022, .68 + i * .233, .030, 'lamp', n=2) for s in (-1, 1) for i in range(6)]; [p.ball(-.34 + i * .17, -.022, 1.945, .030, 'lamp', n=2) for i in range(5)]; p.box(-.50, -.24, .50, .50, .04, .55, '#f3f1ec', .010)
@thing('edzo1', 'edzo2', 'edzo3')
def gym(p, k):
    p.box(-.92, -.32, .0, .92, .32, .012, '#5f7f7a' if k < 3 else '#4a4f55', .004)
    if k == 1: p.cyl((-.88, -.31, .035), (-.88, .31, .035), .032, '#5f7f7a', n=18); p.ball(.62, .52, .29, .29, '#c98a6a', n=3); p.box(-.35, .46, 0, -.12, .60, .09, '#7a5f86', .012)
    elif k == 2:
        p.box(-.75, .42, .0, .75, .78, .05, DARK, .008); [p.box(s * .72 - .03, .46, .05, s * .72 + .03, .74, .85, DARK, .008) for s in (-1, 1)]
        for z in (.36, .74):
            p.at(0, .60, z, rx=18, fn=lambda: p.box(-.72, -.14, 0, .72, .14, .025, DARK, .006))
            for i in range(5): x = -.54 + i * .27; r = (.075 if z < .5 else .055) - i * .004; p.cyl((x, .50, z + .10), (x, .70, z + .10), .013, 'chrome', n=8); [p.cyl((x, y, z + .10), (x, y + .055, z + .10), r, 'gloss', n=8, bevel=.008) for y in (.47, .675)]
        soft(p, .0, .0, .40, 1.15, .28, .08, '#2b2f35', .2, .001, 2, 6); [p.box(x - .03, -.16, 0, x + .03, .16, .035, DARK, .006) or p.box(x - .022, -.022, .03, x + .022, .022, .41, DARK, .004) for x in (-.42, .42)]
    else:
        p.box(-.95, -.38, .05, .80, .38, .20, 'gloss', .025, 3); p.box(-.90, -.26, .195, .55, .26, .206, '#23262a', .004); [p.box(-.90, s * .32 - .05, .195, .60, s * .32 + .05, .215, 'steel', .010) for s in (-1, 1)]; [p.tube([(.62, s * .34, .18), (.80, s * .34, 1.18), (.38, s * .34, 1.05)], .026, DARK, 10) for s in (-1, 1)]; p.at(.80, 0, 1.18, ry=-24, fn=lambda: (p.box(-.04, -.38, -.05, .03, .38, .30, 'gloss', .02, 3), p.box(-.046, -.22, .06, -.039, .22, .27, 'kepernyo', .002)))
def plant(p, x, y, kind, s=1., seed=0, m=None):
    if kind == 'ficus':
        pot(p, x, y, .17 * s, .30 * s, m or '#d9cfc0'); p.tube([(x, y, .28 * s), (x + .03 * s, y, .7 * s), (x - .02 * s, y + .02, 1.15 * s)], [.022 * s, .017 * s, .010 * s], 'bark', 8)
        for i in range(34 if not p.lod else 12): t = i / 34; a = i * 137.5 + seed * 40; leafy(p, x + (.03 - .05 * t) * s, y, (.62 + t * .62) * s, (.30 - .12 * t) * s, .115 * s, a, .75 + .5 * rnd(i, seed), 'leaf' if i % 3 else 'hedge', 1.0, 4)
    elif kind == 'monstera': pot(p, x, y, .19 * s, .27 * s, m or '#6f7f86'); [(p.tube([(x, y, .25 * s), (x + math.cos(a) * r * .5, y + math.sin(a) * r * .5, h * .72), (x + math.cos(a) * r, y + math.sin(a) * r, h)], .007 * s, 'green', 6), leafy(p, x + math.cos(a) * r, y + math.sin(a) * r, h, .30 * s, .27 * s, math.degrees(a), .15, 'hedge' if i % 2 else 'leaf', .55, 6)) for i in range(11 if not p.lod else 6) for a, r, h in ((i * 2.4 + seed, (.14 + .13 * rnd(i, 2)) * s, (.42 + .42 * rnd(i, 3)) * s),)]
    elif kind == 'snake': pot(p, x, y, .13 * s, .22 * s, m or '#c98a6a'); [leafy(p, x + .04 * s * math.cos(i * 2.4), y + .04 * s * math.sin(i * 2.4), .20 * s, (.22 + .1 * rnd(i, seed)) * s, .055 * s, i * 137, 3.0 + rnd(i, 1), 'hedge' if i % 2 else 'leaf', .9, 5) for i in range(10)]
    elif kind == 'fern': pot(p, x, y, .12 * s, .17 * s, m or '#e8e4da'); [leafy(p, x, y, .16 * s, (.30 + .1 * rnd(i, seed)) * s, .045 * s, i * 137.5, 1.1 + .5 * rnd(i, 4), 'leaf', 1.35, 6) for i in range(26 if not p.lod else 10)]
@thing('noveny1', 'noveny2', 'noveny3')
def plants(p, k): plant(p, 0, 0, 'ficus', 1. if k < 3 else 1.25, 1); k > 1 and (plant(p, .48, -.08, 'monstera', .9, 2), plant(p, .24, -.42, 'snake', 1., 3)); k > 2 and (plant(p, .92, .02, 'ficus', .85, 4, '#4d5a68'), plant(p, .70, -.42, 'fern', 1.1, 5))
@thing('szonyeg1', 'szonyeg2', 'szonyeg3')
def rug(p, k):
    W, D, c, e = {1: (1.9, 1.35, '#a9b3ad', '#8f9b94'), 2: (2.4, 1.7, '#d8cbb2', '#b5674a'), 3: (3.0, 2.1, '#c9c3b8', '#4d5a68')}[k]; p.slab(rrect(W / 2, -D / 2, D / 2, .03, 3), .001, .013, fab(e), .004); p.box(-W / 2 + .06, -D / 2 + .06, .012, W / 2 - .06, D / 2 - .06, .0145, fab(c), .001); [p.box(-W / 2 + .06, y - .012, .0142, W / 2 - .06, y + .012, .0152, fab(e), 0) for y in ((-D * .3, D * .3) if k < 3 else (-D * .34, -D * .29, D * .29, D * .34))]
    if k == 2: [p.at(-W / 2 + .30 + i * .36, 0, .0143, rz=45, fn=lambda: (p.box(-.12, -.12, 0, .12, .12, .0010, fab(e), 0), p.box(-.075, -.075, .0008, .075, .075, .0016, fab(c), 0))) for i in range(6)]
@thing('lampa')
def floorlamp(p, _): p.cyl((0, 0, 0), (0, 0, .025), .15, DARK, n=26, bevel=.006); p.cyl((0, 0, .02), (0, 0, 1.42), .012, DARK, n=10); lampshade(p, 0, 0, 1.36, .21, .27)
@thing('fuggo')
def pendant(p, _): p.cyl((0, 0, 0), (0, 0, .72), .004, DARK, n=5); p.cyl((0, 0, -.20), (0, 0, .02), .20, '#efece5', r1=.035, n=28, bevel=.006); p.ball(0, 0, -.16, .055, 'lamp', n=2)
@thing('ablak')
def window(p, _):
    W, z0, z1 = .85, .85, 2.15; [p.box(a, -.05, b, c, .05, d, '#f3f1ec', .008) for a, b, c, d in ((-W, z0, W, z0 + .06), (-W, z1 - .06, W, z1), (-W, z0, -W + .06, z1), (W - .06, z0, W, z1), (-.03, z0, .03, z1))]; p.box(-W - .06, -.17, z0 - .04, W + .06, .02, z0, '#f3f1ec', .010); p.cyl((-W - .25, -.10, z1 + .16), (W + .25, -.10, z1 + .16), .012, DARK, n=8); [p.ball(s * (W + .27), -.10, z1 + .16, .024, DARK, n=2) for s in (-1, 1)]
    for s in (-1, 1):
        N = 26; R = []
        for z in (.06, 1.2, z1 + .15): A = [(s * (W + .20) - s * i / N * .42 * (1 if z > .5 else 1.08), -.10 + .032 * math.sin(i * 1.45) * (1.1 - z * .12), z) for i in range(N + 1)]; B = [(a, b + .006, c) for a, b, c in A]; R.append((A + B[::-1])[::1 if s < 0 else -1])
        p.loft(R, fab('#dcd3c1'), angle=75)
@thing('kep1', 'kep2')
def picture(p, k): W, T = ((.62, .46), (.42, .58))[k - 1]; p.box(-W / 2, -.012, -T / 2, W / 2, .012, T / 2, OAK if k == 1 else DARK, .006); p.box(-W / 2 + .02, -.015, -T / 2 + .02, W / 2 - .02, -.011, T / 2 - .02, '#f4f1ea', .001); (p.box(-.20, -.0165, -.14, .20, -.0145, .0, '#5f7f7a', .001), p.box(-.20, -.0165, .0, .20, -.0145, .14, '#e3b98a', .001), p.cyl((.08, -.0168, .04), (.08, -.0145, .04), .045, '#d0593f', n=24)) if k == 1 else (p.cyl((0, -.0168, .06), (0, -.0145, .06), .10, '#2f4e63', n=28), p.box(-.11, -.0165, -.19, .11, -.0145, -.07, '#c78f55', .001))
@thing('ajto')
def frontdoor(p, _):
    m = '#4f6b62'; [p.box(a, -.06, b, c, .07, d, '#f3f0ea', .008) for a, b, c, d in ((-.56, 0, -.48, 2.28), (.48, 0, .56, 2.28), (-.56, 2.20, .56, 2.28))]; p.box(-.48, -.02, .01, .48, .04, 2.20, m, .006)
    for z0, z1 in ((.16, .78), (.90, 1.46), (1.58, 2.06)): [p.box(a, -.028, z0, b, -.014, z1, m, .010) for a, b in ((-.38, -.05), (.05, .38))]
    p.cyl((-.40, -.02, 1.02), (-.40, -.075, 1.02), .012, 'gold', n=10); p.box(-.41, -.085, 1.010, -.28, -.065, 1.032, 'gold', .008); p.cyl((-.40, -.02, 1.12), (-.40, -.030, 1.12), .020, 'gold', n=16); p.cyl((0, -.018, 1.52), (0, -.028, 1.52), .012, 'gold', n=12); p.slab(rrect(.42, -.68, -.12, .03, 3), .001, .016, '#6b5a48', .004); p.box(-.36, -.62, .016, .36, -.18, .018, '#8a7660', 0)
@thing('dohany')
def coffee(p, _):
    p.slab(rrect(.52, -.30, .30, .10, 5), .36, .39, WAL, .008); p.slab(rrect(.40, -.21, .21, .08, 5), .14, .155, WAL, .005); legs(p, .74, .36, .37, WAL, .018, .03); p.at(-.22, .04, .39, rz=14, fn=lambda: (p.box(-.13, -.09, 0, .13, .09, .024, '#d8c9a6', .004), p.box(-.12, -.085, .024, .11, .08, .044, '#3f5f4c', .004))); p.cyl((.20, -.04, .39), (.20, -.04, .47), .036, '#f1efe9', r1=.042, n=18, bevel=.004); p.cyl((.20, -.04, .455), (.20, -.04, .457), .036, '#4a2f1f', n=16); p.box(.02, -.20, .39, .06, -.04, .405, 'gloss', .006)
@thing('komod')
def sideboard(p, _):
    p.box(-.62, -.17, .17, .62, .19, .74, WAL, .010); legs(p, 1.06, .24, .18, WAL, .018, .02); [(p.box(-.61 + i * .41, -.186, .185, -.61 + (i + 1) * .41 - .008, -.168, .725, '#7d5f43' if i != 1 else '#d9d3c6', .005), p.cyl((-.41 + i * .41, -.186, .62), (-.41 + i * .41, -.204, .62), .012, 'gold', n=12)) for i in range(3)]
    p.cyl((-.42, .02, .74), (-.42, .02, .98), .075, '#b5674a', r1=.045, n=24, bevel=.02); lampshade(p, -.42, .02, .99, .15, .18); plant(p, .42, .02, 'snake', .75, 7) if False else None; p.cyl((.40, .02, .74), (.40, .02, .90), .055, '#e8e4da', r1=.075, n=22, bevel=.008); [leafy(p, .40, .02, .89, .26, .055, a, 1.6 + .5 * rnd(i, 2), 'leaf' if i % 2 else 'hedge', 1.0, 5) for i, a in enumerate(range(0, 360, 36))]; p.box(-.10, .08, .74, .10, .10, .98, 'gold', .005); p.box(-.085, .077, .755, .085, .082, .965, '#c9d6cf', .001); p.box(-.02, -.08, .74, .16, .02, .765, '#8d3f35', .004)
@thing('futo')
def runner(p, _): p.slab(rrect(1.5, -.45, .45, .02, 2), .001, .011, fab('#7a4a3a'), .003); p.box(-1.44, -.39, .0105, 1.44, .39, .0125, fab('#c9ad86'), .0005); [p.at(-1.2 + i * .4, 0, .0123, rz=45, fn=lambda: (p.box(-.13, -.13, 0, .13, .13, .0008, fab('#7a4a3a'), 0), p.box(-.08, -.08, .0006, .08, .08, .0014, fab('#d9c5a0'), 0))) for i in range(7)]
@thing('fogas')
def rack(p, _): p.box(-.42, .0, 1.62, .42, .025, 1.74, OAK, .008); [p.tube([(x, .0, 1.68), (x, -.06, 1.66), (x, -.075, 1.70)], .008, DARK, 6) for x in (-.32, -.11, .11, .32)]; p.at(-.32, -.06, 1.05, fn=lambda: soft(p, 0, 0, 0, .36, .12, .62, fab('#4d5a68'), .42, .014, 5, 8)); p.at(.11, -.05, 1.12, fn=lambda: soft(p, 0, 0, 0, .28, .09, .55, fab('#c9a24a'), .45, .014, 9, 8)); [p.at(x, -.16, 0, rz=r, fn=lambda: (p.box(-.045, -.13, 0, .045, .13, .022, '#efece5', .008), p.loft([[(a, b, z) for a, b in rrect(w, -y, .125, .035, 4)] for z, w, y in ((.022, .043, .12), (.05, .042, .10), (.085, .034, -.02), (.10, .030, -.03))], '#6f8794', angle=50))) for x, r in ((-.02, 4), (.10, -3))]
@thing('macska')
def cat(p, _):
    c = '#b98a5c'; soft(p, 0, .03, .0, .20, .34, .15, c, .55, .006, 4, 8, .015); p.ball(.0, -.15, .10, .066, c, sy=.95, n=3); [p.cyl((s * .036, -.145, .145), (s * .043, -.14, .195), .022, c, r1=.002, n=6) for s in (-1, 1)]; p.tube([(.06, .19, .035), (.15, .10, .03), (.14, -.05, .03), (.07, -.14, .03)], [.024, .022, .019, .010], c, 8); p.ball(0, -.21, .09, .022, '#e9dcc8', n=2)


# ---- things in hand and on the counter; long ones lie along +z like the fork
@thing('serpenyo')
def pan(p, _): p.loft([[(q * math.cos(2 * PI * i / 32), q * math.sin(2 * PI * i / 32), z) for i in range(32)] for q, z in ((.02, 0), (.105, 0), (.135, .042), (.140, .044), (.136, .046), (.128, .040), (.100, .007), (.0, .006))], 'graphite', angle=40); p.tube([(0, -.130, .036), (0, -.19, .050), (0, -.31, .062)], [.009, .011, .012], 'black', 8)
@thing('kes')
def knife(p, _): p.box(-.007, -.011, -.075, .007, .011, .040, 'black', .004); p.loft([[(-.0011, -.013, z), (.0011, -.013, z), (.0012, b, z), (-.0012, b, z)] for z, b in ((.040, .016), (.15, .014), (.185, .002), (.203, -.011))], 'steel', angle=20)
@thing('repa')
def carrot(p, _): p.at(0, 0, .018, ry=90, fn=lambda: (p.cyl((0, 0, -.09), (0, 0, .07), .008, '#d9702a', r1=.019, n=12, bevel=.003), [p.tube([(0, 0, .07), (.012 * math.cos(a), .012 * math.sin(a), .10), (.022 * math.cos(a), .022 * math.sin(a), .135)], [.003, .003, .001], 'leaf', 4) for a in (0, 1.6, 3.1, 4.6)]))
@thing('szeletek')
def slices(p, _): [p.at(.045 * math.cos(i * 2.4) * (i / 26) ** .5, .040 * math.sin(i * 2.4) * (i / 26) ** .5, .004 + .012 * (1 - i / 26) + .004 * rnd(i), rz=i * 77, rx=14 * (rnd(i, 3) - .5), fn=lambda: p.cyl((0, 0, 0), (0, 0, .006), .015, ('#d9702a', '#e08a3c', '#7aa84a', '#c8402f')[i % 4], n=10)) for i in range(26)]
@thing('etel')
def food(p, _): p.loft([[(q * math.cos(2 * PI * i / 22) * (1 + .08 * math.sin(i * 1.7)), q * math.sin(2 * PI * i / 22) * (1 + .08 * math.cos(i * 2.3)), z) for i in range(22)] for q, z in ((.086, 0), (.080, .012), (.056, .021), (.022, .026), (.002, .027))], '#e3bf6d', angle=70); [p.at(.060 * math.cos(i * 2.4) * (i / 18) ** .5, .060 * math.sin(i * 2.4) * (i / 18) ** .5, .020 - .012 * i / 18, rz=i * 50, rx=20 * (rnd(i) - .5), fn=lambda: p.box(-.011, -.009, 0, .011, .009, .010, ('#c8402f', '#7aa84a', '#d9702a', '#a8643a')[i % 4], .003)) for i in range(18)]
@thing('tanyer')
def plate(p, _): p.loft([[(q * math.cos(2 * PI * i / 36), q * math.sin(2 * PI * i / 36), z) for i in range(36)] for q, z in ((.060, 0), (.085, .002), (.128, .017), (.131, .019), (.127, .020), (.086, .007), (.0, .006))], '#f4f2ec', angle=50)
@thing('terit')
def cover(p, _): p.box(-.16, -.12, 0, .16, .12, .002, fab('#6f8791'), .0006) if False else None; p.box(.155, -.10, 0, .215, .10, .003, '#7f93a3', .001); p.box(.178, -.095, .003, .188, .02, .0055, 'chrome', .001); p.box(.179, .02, .003, .193, .095, .0055, 'chrome', .001); p.cyl((.17, .17, 0), (.17, .17, .105), .028, '#cfe3ea', r1=.033, n=18); p.cyl((.17, .17, .1045), (.17, .17, .1055), .0315, '#e8d79a', n=18)
@thing('fogkefe')
def toothbrush(p, _): p.tube([(0, 0, -.07), (0, 0, .06), (0, .002, .115)], [.0055, .0045, .0032], '#4a90c0', 6); p.box(-.005, -.010, .088, .005, 0, .116, '#f4f2ec', .001)
@thing('torolkozo')
def towel(p, _): soft(p, 0, 0, -.13, .26, .07, .26, fab('#e9e4d8'), .30, .014, 4, 8); p.box(-.128, -.036, -.10, .128, .036, -.085, fab('#8fa39a'), .004)
@thing('ontozo')
def can(p, _): p.cyl((0, 0, -.13), (0, 0, .02), .075, '#5f7a72', r1=.066, n=22, bevel=.008); p.tube([(0, -.07, -.09), (0, -.15, -.02), (0, -.24, .075)], [.014, .011, .009], '#5f7a72', 9); p.cyl((0, -.235, .068), (0, -.262, .094), .010, '#5f7a72', r1=.028, n=16); p.tube([(0, -.045, .015), (0, -.02, .085), (0, .05, .085), (0, .085, .02), (0, .073, -.07)], .009, '#5f7a72', 8)
@thing('sulyzo')
def dumbbell(p, _): p.cyl((0, 0, -.075), (0, 0, .075), .014, 'steel', n=12); [p.cyl((0, 0, s * .062), (0, 0, s * .128), .048, 'black', n=8, bevel=.006) for s in (-1, 1)]
@thing('tavka')
def remote(p, _): p.box(-.021, -.008, -.075, .021, .008, .080, 'black', .005); [p.cyl((x, -.0085, z), (x, -.0075, z), .0045, c, n=8) for x, z, c in ((-.010, .06, '#c8402f'), (.010, .06, '#e4e4e4'), (-.010, .03, '#e4e4e4'), (.010, .03, '#e4e4e4'), (0, .0, '#e4e4e4'))]
@thing('papir')
def paper(p, _): p.box(-.074, -.001, -.02, .074, .001, .19, '#f6f4ee', .0004); [p.box(-.058, -.0016, .165 - i * .016, .058 - .05 * rnd(i), -.0009, .169 - i * .016, '#5a5f66', 0) for i in range(10)]


OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'game', 'public', 'art', 'otthon.bin')
def job(n):
    Piece.keys = []; f, k = H[n]; p = Piece(n, 0); f(p, k); return n, p.mesh(rays=56), list(Piece.keys)
if __name__ == '__main__':
    from .forge import pack
    t = time.time(); names = [a for a in sys.argv[1:] if a[0] != '-'] or list(H); K, all_ = [], {}
    with ProcessPoolExecutor(int(os.environ.get('N', 4))) as ex:
        for n, (V, N, A, I, T), keys in ex.map(job, names): m = np.array([K.index(k) if k in K else (K.append(k) or len(K) - 1) for k in keys]); all_[n] = (V, N, A, m[I], T)
    Piece.keys = K; print('otthon.bin', pack(all_, os.environ.get('OUT', OUT)) // 1024, 'KB', len(all_), 'pieces', len(K), 'materials', round(time.time() - t), 's'); print('  '.join(f'{n}:{len(v[4])}' for n, v in all_.items()))
