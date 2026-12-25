"""Three-dimensional menu icons, the people of the story and the title picture.   python -m modern.icons <out dir> icons|people|key [names...]"""
import json, math, os, sys, time
import bpy
import numpy as np
from .studio import material, obj, shoot, studio
from .forge import Piece, rrect
from . import models
from .thumbs import add, building, clear, kit, road, surface, tree
I = {}
def icon(name, az=-58, el=28):
    def d(f): I[name] = (f, az, el); return f
    return d

@icon('tanacs', -70, 12)
def _(p):
    p.ball(0, 0, 1.75, 1.0, 'glow_warm#ffd257', n=4)
    p.cyl((0, 0, .55), (0, 0, .98), .46, 'paint#ffd257', r1=.66, n=28, bevel=.03); [p.cyl((0, 0, z), (0, 0, z + .13), .46, 'steel', n=28, bevel=.05) for z in (.40, .25, .10)]; p.cyl((0, 0, -.02), (0, 0, .1), .24, 'graphite', r1=.4, n=24, bevel=.03)
@icon('utak', -60, 34)
def _(p):
    p.slab(rrect(1.35, -1.9, 1.9, .25, 5), 0, .28, 'asphalt#59616b', .06); [p.box(s * 1.12 - .06, -1.7, .28, s * 1.12 + .06, 1.7, .31, 'white', 0) for s in (-1, 1)]; [p.box(-.1, y, .28, .1, y + .55, .31, 'paint#ffc53d', 0) for y in (-1.6, -.62, .36, 1.2)]
@icon('ovezet', -52, 34)
def _(p):
    for x, y, h, c in ((-.8, -.8, .75, '#5fbf6a'), (.8, -.8, 1.15, '#4a9be8'), (-.8, .8, 1.5, '#f2b33d'), (.8, .8, .95, '#9a7be0')): p.box(x - .7, y - .7, 0, x + .7, y + .7, h, 'paint' + c, .13)
@icon('epulet', -56, 20)
def _(p):
    p.box(-.95, -.8, 0, .55, .8, 2.7, 'paint#f4f1ea', .06); p.box(.55, -.6, 0, 1.45, .8, 1.5, 'paint#f2734e', .06); p.box(-1.05, -.9, 2.7, .65, .9, 2.85, 'graphite', .04)
    for z in (.45, 1.05, 1.65, 2.2): [p.box(x, -.83, z, x + .34, -.78, z + .34, 'carglass#3f86b8', .01) for x in (-.8, -.32, .14)]; [p.box(-.98, y, z, -.93, y + .34, z + .34, 'carglass#3f86b8', .01) for y in (-.62, -.12, .36)]
    [p.box(x, -.63, z, x + .24, -.58, z + .3, 'glow_warm', .01) for x in (.72, 1.1) for z in (.35, .9)]
@icon('terep', -56, 26)
def _(p):
    p.slab(rrect(1.5, -1.5, 1.5, .3, 5), 0, .42, 'soil#a06f49', .08); p.slab(rrect(1.5, -1.5, 1.5, .3, 5), .42, .62, 'paint#6fbf5a', .07)
    for z, x, y, r, c in ((.62, -.18, .16, 1.12, '#7fcb62'), (.98, -.24, .24, .84, '#97d86f'), (1.34, -.30, .30, .56, '#b4e481')): p.cyl((x, y, z), (x, y, z + .36), r, 'paint' + c, n=36, bevel=.09)
    p.cyl((.98, -.98, .62), (.98, -.98, 1.62), .13, 'paint#ffc53d', n=20, bevel=.03); p.cyl((.98, -.98, 1.55), (.98, -.98, 2.12), .36, 'paint#ffc53d', r1=.02, n=24, bevel=.02)
@icon('nezet', -56, 30)
def _(p): [p.slab(rrect(1.35, -1.35, 1.35, .3, 5), z, z + .2, k, .06) for z, k in ((0, 'paint#4a9be8'), (.62, 'paint#ffc53d'), (1.24, 'paint#f2734e'))]
@icon('bontas', -128, 22)
def _(p):
    p.box(-.75, -1.0, .55, .75, 1.35, 1.35, 'paint#ffb52e', .1); p.box(-.62, .15, 1.35, .62, 1.3, 2.25, 'paint#ffb52e', .08); p.box(-.64, .3, 1.5, .64, 1.15, 2.05, 'carglass', .02); p.box(-.7, .1, 2.25, .7, 1.36, 2.36, 'graphite', .04); p.cyl((.35, -.5, 1.35), (.35, -.5, 2.0), .08, 'steel_dark', n=12)
    for s in (-1, 1): p.box(s * .98 - .24, -1.4, 0, s * .98 + .24, 1.4, .74, 'rubber', .24)
    p.box(-1.35, -2.05, .05, 1.35, -1.85, 1.05, 'steel', .07); [p.box(s * .6 - .08, -1.9, .35, s * .6 + .08, -.9, .5, 'steel_dark', .02) for s in (-1, 1)]
@icon('vissza', -90, 62)
def _(p):
    A = [(math.cos(t) * 1.05, math.sin(t) * 1.05 + .1, .3) for t in np.linspace(-2.2, 2.35, 22)]; p.tube(A, .24, 'paint#e9edf0', 12); x, y, _ = A[-1]; p.cyl((x + .25, y + .3, .3), (x - .62, y - .55, .3), .62, 'paint#e9edf0', r1=.02, n=24, bevel=.02)
@icon('varos', -58, 18)
def _(p):
    p.box(-1.6, -.75, 0, 1.6, .75, .22, 'stone', .04); p.box(-1.4, -.6, .22, 1.4, .6, 1.25, 'paint#f6efe0', .03); [p.cyl((x, -.68, .22), (x, -.68, 1.25), .11, 'white', n=14) for x in (-1.2, -.72, -.24, .24, .72, 1.2)]; p.box(-1.55, -.85, 1.25, 1.55, .7, 1.45, 'paint#e9ddc4', .03); p.cyl((0, 0, 1.45), (0, 0, 1.85), .62, 'paint#f6efe0', n=28, bevel=.02); p.ball(0, 0, 1.85, .62, 'paint#3fae93', n=4); p.cyl((0, 0, 2.4), (0, 0, 2.95), .04, 'gold', n=8); p.ball(0, 0, 2.98, .09, 'gold', n=2)
@icon('jaratok', -128, 20)
def _(p):
    p.box(-.75, -1.7, .32, .75, 1.7, 1.75, 'paint#ffc02e', .2); p.box(-.77, -1.45, .95, .77, 1.45, 1.5, 'carglass#3d5a70', .02); p.box(-.62, -1.73, .9, .62, -1.68, 1.52, 'carglass#3d5a70', .02); p.box(-.6, -1.2, 1.72, .6, 1.2, 1.86, 'white', .05); [p.cyl((s * .78, y, .34), (s * .55, y, .34), .33, 'rubber', n=24, bevel=.03) for s in (-1, 1) for y in (-1.05, 1.05)]; [p.cyl((s * .8, y, .34), (s * .77, y, .34), .17, 'alloy', n=20) for s in (-1, 1) for y in (-1.05, 1.05)]; [p.cyl((s * .5, -1.74, .55), (s * .5, -1.68, .55), .11, 'head', n=16) for s in (-1, 1)]
@icon('beall', -66, 52)
def _(p):
    n, P = 9, []
    for i in range(n): a = 2 * math.pi * i / n; P += [(math.cos(a + t) * r, math.sin(a + t) * r) for t, r in ((-.25, 1.02), (-.17, 1.42), (.17, 1.42), (.25, 1.02))]
    p.slab(P, 0, .5, 'paint#cfd6dc', .07); p.cyl((0, 0, .45), (0, 0, .56), .52, 'graphite', n=36, bevel=.03)
@icon('radio', -76, 14)
def _(p):
    p.box(-1.4, -.45, 0, 1.4, .45, 1.6, 'paint#f2734e', .2); p.cyl((-.62, -.44, .78), (-.62, -.5, .78), .52, 'graphite', n=40, bevel=.02); p.cyl((-.62, -.49, .78), (-.62, -.53, .78), .22, 'paint#f4f1ea', n=30, bevel=.02); p.box(.18, -.5, .85, 1.12, -.44, 1.28, 'glow_warm', .02); [p.cyl((x, -.44, .42), (x, -.56, .42), .15, 'paint#f4f1ea', n=22, bevel=.02) for x in (.38, .9)]; p.tube([(-1.0, .1, 1.58), (-1.0, .1, 1.95), (1.0, .1, 1.95), (1.0, .1, 1.58)], .07, 'graphite', 10); p.tube([(1.15, .2, 1.55), (1.75, .2, 2.75)], .035, 'steel', 8)
@icon('penz', -62, 26)
def _(p):
    for x, y, n in ((-.55, .25, 5), (.72, -.25, 3)): [p.cyl((x + .03 * math.sin(i * 2), y, i * .24), (x + .03 * math.sin(i * 2), y, i * .24 + .22), .72, 'gold#f0b93c', n=40, bevel=.05) for i in range(n)]
@icon('napom', -68, 24)
def _(p):
    p.box(-1.3, -.3, 0, 1.3, .3, 2.3, 'paint#f4f1ea', .1); p.box(-1.32, -.34, 1.75, 1.32, .34, 2.34, 'paint#f2734e', .1); [p.cyl((x, -.05, 2.15), (x, -.05, 2.62), .09, 'steel', n=16, bevel=.03) for x in (-.7, .7)]
    for i, (x, z) in enumerate([(x, z) for z in (1.22, .72, .22) for x in (-.98, -.42, .14, .70)]): p.box(x, -.36, z, x + .34, -.28, z + .32, 'paint#3f9be0' if i == 6 else 'paint#c5ccd2', .03)
@icon('otthon', -62, 22)
def _(p):
    p.box(-1.15, -.85, 0, 1.15, .85, 1.35, 'paint#f4f1ea', .05); p.loft([[(x, -1.12, 1.25), (x, 0, 2.38), (x, 1.12, 1.25), (x, 1.12, 1.42), (x, 0, 2.60), (x, -1.12, 1.42)] for x in (-1.32, 1.32)], 'paint#e8653f'); p.loft([[(x, -.82, 1.30), (x, 0, 2.28), (x, .82, 1.30)] for x in (-1.13, 1.13)], 'paint#f4f1ea')
    p.box(-.05, -.91, 0, .52, -.83, 1.02, 'paint#3f9be0', .02); p.ball(.40, -.93, .5, .045, 'gold#f0b93c', n=2); p.box(-.86, -.90, .48, -.34, -.83, 1.0, 'glow_warm', .02); p.box(.70, -.35, 1.5, 1.02, -.02, 2.75, 'paint#b67c4a', .03); [p.box(-1.20, y, .45, -1.12, y + .5, .98, 'carglass#3f86b8', .02) for y in (-.6, .12)]
@icon('baratok', -70, 12)
def _(p):
    for x, y, c, h, k in ((-.62, .22, '#3f9be0', '#5d4030', 1.0), (.66, -.22, '#f2734e', '#2c2420', .94)):
        p.loft([[(x + r * k * math.cos(i * math.tau / 28), y + r * .62 * k * math.sin(i * math.tau / 28), z * k) for i in range(28)] for r, z in ((.60, 0), (.66, .30), (.63, .75), (.44, 1.05), (.17, 1.22), (.16, 1.42))], 'paint' + c)
        p.ball(x, y, 1.82 * k, .46 * k, 'paint#e9b48f', n=4); p.ball(x, y + .10, 1.97 * k, .475 * k, 'paint' + h, n=4)
@icon('butor', -58, 26)
def _(p):
    p.box(-1.45, -.35, .22, 1.45, .75, .78, 'paint#2fa39a', .12); p.box(-1.45, .45, .35, 1.45, .95, 1.62, 'paint#2fa39a', .16); [p.box(min(s * 1.25, s * 1.68), -.42, .20, max(s * 1.25, s * 1.68), .95, 1.10, 'paint#2fa39a', .13) for s in (-1, 1)]; [p.box(x, -.42, .70, x + 1.20, .52, .98, 'paint#46bdb3', .11) for x in (-1.22, .02)]
    p.box(-1.05, .20, .98, -.45, .48, 1.52, 'paint#ffc53d', .12); [p.cyl((x, y, 0), (x, y, .24), .055, 'paint#8a5a34', n=12, bevel=.01) for x in (-1.3, 1.3) for y in (-.22, .78)]
@icon('kimegy', -66, 18)
def _(p):
    p.box(-1.0, -.12, 0, 1.0, .12, .12, 'graphite', .02); [p.box(x, -.12, 0, x + .16, .12, 2.75, 'paint#f4f1ea', .03) for x in (-1.0, .84)]; p.box(-1.0, -.12, 2.6, 1.0, .12, 2.78, 'paint#f4f1ea', .03); p.box(-.84, .10, .12, .84, .14, 2.6, 'glow_warm#bfe4ff', 0)
    p.put([(-.84, 0, .12), (-1.42, -1.28, .12), (-1.42, -1.28, 2.58), (-.84, 0, 2.58)], 'paint#3f9be0') if False else p.loft([[(-.84 - .58 * t, -1.30 * t, .12), (-.76 - .58 * t, -1.30 * t + .05, .12), (-.76 - .58 * t, -1.30 * t + .05, 2.58), (-.84 - .58 * t, -1.30 * t, 2.58)] for t in (0, 1)], 'paint#3f9be0'); p.ball(-1.28, -1.20, 1.3, .08, 'gold#f0b93c', n=2)
@icon('partom', -64, 14)
def _(p):
    p.cyl((-.95, 0, 0), (-.95, 0, 2.9), .09, 'steel', n=18, bevel=.03); p.ball(-.95, 0, 2.95, .16, 'gold#f0b93c', n=3); p.cyl((-.95, 0, 0), (-.95, 0, .16), .55, 'graphite', n=32, bevel=.05)
    N = 14; A = [(-.88 + 2.3 * i / N, .20 * math.sin(i / N * 5.6)) for i in range(N + 1)]; p.loft([[(x, y - .05, 1.32), (x, y + .05, 1.32), (x, y + .05, 2.72), (x, y - .05, 2.72)] for x, y in A], 'paint#3f9be0')
    p.cyl((.22, -.36, 2.02), (.22, .02, 2.02), .36, 'white', n=30, bevel=.03)
@icon('hivatal', -62, 26)
def _(p):
    p.cyl((0, 0, 0), (0, 0, .30), 1.15, 'paint#8a5a34', n=44, bevel=.07); p.cyl((0, 0, .30), (0, 0, .42), .86, 'paint#b67c4a', n=44, bevel=.05)
    a, b = (-.72, -.1, 1.12), (.72, .1, 1.42); p.cyl(a, b, .44, 'paint#b67c4a', n=32, bevel=.05)
    for t in (.10, .82): q = [a[i] + (b[i] - a[i]) * t for i in range(3)]; r = [a[i] + (b[i] - a[i]) * (t + .08) for i in range(3)]; p.cyl(tuple(q), tuple(r), .47, 'gold#f0b93c', n=32, bevel=.02)
    p.cyl((.02, .1, 1.35), (-.35, 1.75, 2.35), .11, 'paint#8a5a34', r1=.15, n=20, bevel=.03)
@icon('lakos', -72, 12)
def _(p):
    for x, y, s, c in ((-.62, .5, .86, '#4a9be8'), (.62, .5, .86, '#5fbf6a'), (0, -.2, 1.05, '#f2734e')): p.ball(x, y, 1.72 * s, .42 * s, 'skin', n=3); p.cyl((x, y, 0), (x, y, 1.18 * s), .58 * s, 'paint' + c, r1=.34 * s, n=30, bevel=.14 * s)
@icon('kedv', -90, 6)
def _(p): p.ball(0, 0, 1.2, 1.15, 'paint#ffcf4a', n=4); [p.ball(s * .4, -1.02, 1.5, .15, 'graphite', n=3) for s in (-1, 1)]; p.tube([(math.sin(t) * .62, -1.02 - .1 * math.cos(t * 1.2), 1.12 - .5 * math.cos(t)) for t in np.linspace(-1.15, 1.15, 14)], .085, 'graphite', 10)


def head(p, skin, hair, style, coat, shirt='#ffffff', glasses=False, beard=None, extra=None):
    """A friendly vinyl-figure bust; faces -y."""
    S, H, C = 'skin' + skin, 'plain' + hair, 'plain' + coat
    p.ball(0, 0, 2.55, .80, S, n=4, sx=.94, sy=.92, sz=1.08) ; p.ball(0, -.02, 2.22, .62, S, n=3, sx=.92, sy=.95, sz=.9); p.cyl((0, .06, 1.35), (0, .04, 2.1), .30, S, r1=.27, n=24)
    [p.ball(s * .77, .06, 2.5, .17, S, n=2, sx=.55, sy=.9, sz=1.2) for s in (-1, 1)]; p.ball(0, -.80, 2.42, .115, S, n=2, sx=.9, sy=1.0, sz=1.05)
    for s in (-1, 1): p.ball(s * .285, -.665, 2.60, .112, 'white', n=3, sx=1, sy=.55, sz=1.12); p.ball(s * .278, -.722, 2.60, .066, 'gloss#2b211c', n=3, sx=1, sy=.5, sz=1.12); p.ball(s * .262, -.752, 2.628, .02, 'white', n=1); p.tube([(s * .16, -.735, 2.80), (s * .29, -.75, 2.845), (s * .43, -.68, 2.80)], .033, H if style != 'bald' else 'paint#8d8478', 8)
    p.tube([(math.sin(t) * .24, -.735 + .10 * (1 - math.cos(t)), 2.19 - .10 * math.cos(t * 1.25)) for t in np.linspace(-1, 1, 11)], .030, 'paint#a5493f', 8)
    p.loft([[(math.cos(a) * rx, math.sin(a) * ry + .05, z) for a in np.linspace(0, 2 * math.pi, 36, endpoint=False)] for rx, ry, z in ((1.42, .72, 0), (1.42, .72, .7), (1.30, .68, 1.05), (.98, .56, 1.32), (.52, .40, 1.5), (.36, .33, 1.56))], C)
    if shirt: p.tube([(-.36, -.30, 1.56), (-.05, -.68, 1.12)], .10, 'paint' + shirt, 10); p.tube([(.36, -.30, 1.56), (.05, -.68, 1.12)], .10, 'paint' + shirt, 10)
    if glasses:
        for s in (-1, 1): p.tube([(s * .29 + math.cos(t) * .215, -.80 + .03 * abs(math.cos(t)), 2.60 + math.sin(t) * .19) for t in np.linspace(0, 2 * math.pi, 25)], .026, 'graphite' + glasses, 8); p.tube([(s * .50, -.78, 2.63), (s * .78, -.05, 2.62)], .022, 'graphite' + glasses, 6)
        p.tube([(-.08, -.82, 2.63), (.08, -.82, 2.63)], .024, 'graphite' + glasses, 6)
    if beard: p.ball(0, -.13, 2.13, .66, 'paint' + beard, n=3, sx=1.0, sy=.92, sz=.72); p.ball(0, -.70, 2.30, .17, 'paint' + beard, n=2, sx=1.7, sy=.6, sz=.55)
    if style == 'bun': p.ball(0, .12, 2.76, .86, H, n=4, sx=1.0, sy=.94, sz=.98); p.ball(0, .30, 3.62, .33, H, n=3); [p.ball(s * .62, -.32, 2.93, .33, H, n=3, sx=.7, sy=.8, sz=1) for s in (-1, 1)]; p.ball(-.2, -.52, 3.12, .36, H, n=3, sx=1.5, sy=.7, sz=.7)
    if style == 'short': p.ball(0, .13, 2.80, .86, H, n=4, sx=.98, sy=.92, sz=.94); extra == 'helmet' or [p.ball(x, -.46, 3.22 + .05 * k, .26, H, n=2, sx=1.15, sy=.8, sz=.8) for k, x in enumerate((-.42, 0, .4))]
    if style == 'side': p.ball(0, .14, 2.80, .86, H, n=4, sx=.99, sy=.92, sz=.92); p.ball(-.22, -.44, 3.26, .44, H, n=3, sx=1.45, sy=.75, sz=.55); p.ball(.5, -.3, 3.12, .28, H, n=2)
    if style == 'long': p.ball(0, .15, 2.76, .90, H, n=4, sx=1.02, sy=.92, sz=1.0); [p.loft([[(s * x + math.cos(a) * r, y + math.sin(a) * r * 1.3, z) for a in np.linspace(0, 2 * math.pi, 16, endpoint=False)] for x, y, z, r in ((.62, -.18, 3.0, .24), (.83, .0, 2.5, .24), (.86, .08, 1.9, .27), (.74, .02, 1.45, .20))], H) for s in (-1, 1)]; p.ball(.18, -.50, 3.18, .38, H, n=3, sx=1.5, sy=.7, sz=.62)
    if style == 'bald': [p.ball(s * .68, .2, 2.62, .34, H, n=3, sx=.6, sy=1.2, sz=1.1) for s in (-1, 1)]; p.ball(0, .55, 2.55, .52, H, n=3, sx=1.35, sy=.6, sz=.95)
    if extra == 'helmet': p.ball(0, .06, 2.98, .92, 'paint#ffc02e', n=4, sx=1.0, sy=1.04, sz=.74); p.cyl((0, -.06, 2.92), (0, -.06, 3.0), 1.04, 'paint#ffc02e', n=40, bevel=.03); p.box(-.09, -.62, 3.3, .09, .72, 3.70, 'paint#ffd35e', .08)
    if extra == 'cap': p.ball(0, .08, 2.98, .90, 'paint#24507a', n=4, sx=1.0, sy=1.0, sz=.72); p.slab([(q[0], q[1] - 1.02) for q in rrect(.62, -.42, .36, .3, 6)], 2.93, 3.0, 'paint#24507a', .02)
    if extra == 'phones': p.tube([(math.cos(t) * .95, .05, 2.6 + math.sin(t) * .98) for t in np.linspace(0, math.pi, 20)], .075, 'graphite', 10); [p.cyl((s * .80, .05, 2.52), (s * 1.02, .05, 2.52), .30, 'graphite', n=26, bevel=.06) for s in (-1, 1)]
    if extra == 'vest': [p.tube([(s * .62, -.62, 0), (s * .62, -.62, .85), (s * .50, -.42, 1.42)], .13, 'paint#f3f7d0', 10) for s in (-1, 1)]
    if extra == 'tie': p.box(-.10, -.86, .2, .10, -.70, 1.12, 'paint#a83232', .03)
WHO = {'ilona': dict(skin='#e8b896', hair='#c9c4bd', style='bun', coat='#7a4a78', shirt='#f4efe6', glasses='#5a3b4e'), 'gergo': dict(skin='#dba67e', hair='#5a3a22', style='short', coat='#f07a2e', shirt='#3b5168', extra='helmet'), 'viktor': dict(skin='#e2b190', hair='#2f2a28', style='side', coat='#2f3b4d', shirt='#f7f7f5', extra='tie'),
       'nora': dict(skin='#dfa982', hair='#7c3a22', style='long', coat='#3f8f6d', shirt='#f4efe6'), 'feri': dict(skin='#d99f7b', hair='#b9b3aa', style='bald', coat='#3d6a94', shirt='#e9e2d0', beard='#cdc8c0', extra='cap'),
       'zsofi': dict(skin='#ecbf9f', hair='#e0a94e', style='long', coat='#ff8f6b', shirt='', extra='phones'), 'bela': dict(skin='#8f5f42', hair='#2a2320', style='short', coat='#3b3550', shirt='#e9b44c', beard='#2a2320', extra='phones'), 'volt': dict(skin='#e2b190', hair='#3fb6e8', style='short', coat='#2b2f36', shirt='', glasses='#6fd3ff', extra='phones')}


def key(src):
    """Title picture: a corner of town built from the game's own houses, as a model on a table."""
    from .thumbs import CARS
    X = json.load(open(f'{src}/index.json')); J = {b['id']: b for b in X['buildings']}; m = surface(); p = Piece('x', 0); q = 62
    p.slab(rrect(q, -q, q, 14, 10), -5, -.25, 'soil#8a6a50', .8); p.slab(rrect(q - .5, -q + .5, q - .5, 13.5, 10), -.4, 0, 'grass#9ccb68', .1)
    for a, b, c, d in ((-6, -q + .6, 6, q - .6), (-q + .6, -6, q - .6, 6)): p.box(a, b, -.1, c, d, .12 if a == -6 else .123, 'concrete#ddd8cd', 0)
    for a, b, c, d in ((-3.6, -q + .6, 3.6, q - .6), (-q + .6, -3.6, q - .6, 3.6)): p.box(a, b, -.1, c, d, .14 if a == -3.6 else .143, 'asphalt#656c75', 0)
    for t in range(-57, 58, 5):
        if abs(t) > 9: p.box(-.09, t - 1, .14, .09, t + 1, .155, 'white', 0); p.box(t - 1, -.09, .14, t + 1, .09, .155, 'white', 0)
    for u in range(-3, 4):
        for s in (-1, 1): p.box(u - .3, s * 6.6 - 1, .14, u + .3, s * 6.6 + 1, .16, 'white', 0); p.box(s * 6.6 - 1, u - .3, .14, s * 6.6 + 1, u + .3, .16, 'white', 0)
    V, N, _, K, T = p.mesh(rays=1); obj('base', V, T, K, Piece.keys, N)
    for n, x, y, r in (('varoshaza', 27, 24, 0), ('teglaloft', -20, 20, 0), ('mozi', -44, 42, 0), ('modern_tarsashaz', -46, 17, 0), ('templom', 47, 47, 0), ('kavezo', 14, -15, 180), ('sorhaz', 34, -16, 180), ('csaladi_haz', 24, -42, 180), ('kockahaz', 46, -40, 180), ('kispark', -21, -19, 180), ('berhaz', -45, -18, 180), ('kisbolt', -17, -42, 180), ('villa', -43, -43, 180), ('kis_tarsashaz', -18, 45, 0), ('konyvtar', 20, 48, 0)):
        if n in J: building(J[n], src, m, (x, y, .05), r)
    for n, x, y, r, c in (('bus', -1.8, -22, 0, '#ffc02e'), ('hatch', 1.8, -14, 180, '#f2734e'), ('sedan', 1.8, 21, 180, '#f4f3ef'), ('suv', -1.8, 14, 0, '#3f8fd0'), ('sedan', -20, -1.8, 90, '#4fae7c'), ('hatch', 18, 1.8, -90, '#f0b93c'), ('van', 36, -1.8, 90, '#f4f3ef'), ('hatch', -38, 1.8, -90, '#d8483c'), ('bus', 47, 1.8, -90, '#3fa7a0'), ('person', 5, -9.5, 20, '#d8483c'), ('person2', -5, -30, 200, '#3f8fd0'), ('person3', 10, -5, 90, '#f0b93c'), ('person4', 5, 12, 0, '#4fae7c'), ('stop', -5.2, -29, 90, None)): kit(n, (x, y, .14), r, c)
    for i, (x, y) in enumerate([(s * 7.2, y) for s in (-1, 1) for y in (-52, -36, -27, 33, 56)] + [(x, s * 7.2) for s in (-1, 1) for x in (-54, -32, 9.5, 56)] + [(-30, -30), (-56, -30), (36, -54), (10, -54), (56, -22), (-30, 56), (-58, 56), (38, 34), (56, 30), (-30, 30)]): tree(x, y, .95 + .3 * ((i * 7) % 5) / 5, i + 1)
    return q


if __name__ == '__main__':
    out, what = sys.argv[1:3]; names = sys.argv[3:]; os.makedirs(out, exist_ok=True); t0 = time.time()
    if what == 'icons':
        s = studio(40, ground=False, sun=(46, -100), power=3.4, fill=1.15); s.view_settings.exposure = .55
        for n in names or I: clear(); f, az, el = I[n]; o = add(f); V = np.array([v.co for v in o.data.vertices]); shoot(f'{out}/{n}.png', 96, None, None, az=az, el=el, margin=1.03, lens=85, pts=V[::3].tolist())
    if what == 'people':
        s = studio(56, ground=False, sun=(40, -125), power=3.2, fill=1.0); s.view_settings.exposure = .5
        for n in names or WHO: clear(); add(lambda p: head(p, **WHO[n])); shoot(f'{out}/{n}.png', 256, None, None, az=-104, el=6, margin=1.0, lens=85, pts=[(x, y, z) for x in (-1.06, 1.06) for y in (-.6, .6) for z in (.72, 3.96)])
    if what == 'key':
        w, h, n = int(names[1]), int(names[2]), int(names[3]); s = studio(n, ground=False, sun=(34, -150), power=4.2, fill=.85); s.view_settings.exposure = .35; q = key(names[0]); shoot(f'{out}/key.png', (w, h), None, None, az=-58, el=27, margin=.98, lens=60, pts=[(x, y, z) for x in (-q, q) for y in (-q, q) for z in (-5, 0)] + [(-46, 17, 24), (47, 47, 34)])
    print('done', round(time.time() - t0, 1))
