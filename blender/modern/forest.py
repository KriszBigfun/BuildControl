"""Trees that branch like real ones, bushes and rocks.
Every plant is grown from a trunk that splits into limbs, boughs and twigs; leaf sprays are modelled leaf by leaf. Close up the game draws
the branches with flat cards cut out along the leaves; farther away it shows photographs of the full model from 24 directions.
Writes game/src/assets/trees.bin.gz (meshes), leaf.webp (sprays) and fak.webp (photographs).   python -m modern.forest [mesh|leaf|foto]"""
import gzip, json, math, os, random, struct, sys, tempfile
from concurrent.futures import ProcessPoolExecutor
import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector, noise
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', '..', 'game', 'src', 'assets')
TILE, COLS, AZ, EL = 144, 18, 8, (10, 35, 62); UP = Vector((0, 0, 1))
# leaf sprays, in the order of the 3 x 2 atlas
SPRAYS = ['broad', 'fine', 'needle', 'tuft', 'hang', 'small']


# ---- leaf sprays: stem from (0, 0) along +y, two units long, one unit to either side ---------------------------------------------
def leaf(bm, p, d, l, w, r, tilt=.35, cup=.10):
    d = (d + Vector((0, 0, (r.random() - .5) * tilt))).normalized(); s = d.cross(UP).normalized(); a = (r.random() - .5) * 1.1; n = s.cross(d); s = s * math.cos(a) + n * math.sin(a); n = s.cross(d)
    rim = [(0, 0), (.22, .72), (.48, 1), (.76, .66), (1, 0), (.76, -.66), (.48, -1), (.22, -.72)]; V = [bm.verts.new(p + d * l * u + s * w * v + n * (abs(v) * cup * l - u * u * .12 * l)) for u, v in rim]; m = bm.verts.new(p + d * l * .5 - n * .02 * l)
    for i in range(8): bm.faces.new((V[i], V[(i + 1) % 8], m))
def stick(bm, a, b, r0, r1, n=4):
    d = (b - a).normalized(); t = d.orthogonal().normalized(); w = d.cross(t); L = [[bm.verts.new(p + (t * math.cos(6.283 * k / n) + w * math.sin(6.283 * k / n)) * q) for k in range(n)] for p, q in ((a, r0), (b, r1))]
    for k in range(n): bm.faces.new((L[0][k], L[0][(k + 1) % n], L[1][(k + 1) % n], L[1][k]))
def spray(kind):
    """Returns the leaves and the wood of a spray as two meshes."""
    r = random.Random(SPRAYS.index(kind) + 3); L, W = bmesh.new(), bmesh.new(); v = lambda x, y, z=0.: Vector((x, y, z))
    if kind in ('broad', 'fine', 'small'):
        # a bough's end: a main twig, side twigs off it and shorter ones off those, all of them full of leaves the size of a hand or less
        n, l, w, step, fork = {'broad': (15, .138, .052, .064, .62), 'fine': (17, .094, .036, .048, .55), 'small': (15, .100, .032, .048, .5)}[kind]; stick(W, v(0, 0), v(0, 1.62), .020, .006)
        def twig(b, e, q, lv):
            m = max(2, int(q / step)); bend = (r.random() - .5) * .5; p = b
            for j in range(m):
                u = (j + 1) / m; f = Matrix.Rotation(bend * u, 3, 'Z') @ e; c = p + f * q / m; stick(W, p, c, .008 * (1.2 - u), .007 * (1.2 - u), 3); p = c
                for o in (1, -1):
                    if r.random() < .30: continue
                    g = Matrix.Rotation(o * (1.05 - .45 * u) + r.gauss(0, .28), 3, 'Z') @ f; k = .72 + .5 * r.random(); leaf(L, c + v(0, 0, r.gauss(0, .035)), g, l * k, w * k, r, .7, .13)
                if lv and j in (m // 3, 2 * m // 3): o = 1 if j == m // 3 else -1; twig(c, Matrix.Rotation(o * .85, 3, 'Z') @ f, q * .42, 0)
            leaf(L, p, Matrix.Rotation(r.gauss(0, .2), 3, 'Z') @ f, l, w, r, .5, .12)
        for i in range(n):
            t = i / (n - 1); s = 1 if i % 2 else -1; a = 1.20 - .75 * t + r.gauss(0, .07); q = (.90 * (1 - abs(t - .36) * fork * 1.5)) * (.72 + .36 * r.random()); twig(v(0, .10 + 1.42 * t), v(math.sin(a) * s, math.cos(a), r.gauss(0, .12)).normalized(), q * .92, 1)
        for a in (-.45, 0, .4): twig(v(0, 1.52), v(math.sin(a), math.cos(a)), .26, 0)
    elif kind == 'needle':
        stick(W, v(0, 0), v(0, 1.85), .03, .01)
        for i in range(25):
            t = i / 24; s = 1 if i % 2 else -1; y = .08 + 1.66 * t; q = (.92 - .76 * t) * (.88 + .2 * r.random()); e = v(math.sin(1.0) * s, math.cos(1.0), -.05); b = v(0, y); stick(W, b, b + e * q, .012, .005, 3); m = int(16 + 60 * q)
            for j in range(m): u = (j + .5) / m; o = 1 if j % 2 else -1; f = Matrix.Rotation(o * 1.0, 3, 'Z') @ e; leaf(L, b + e * q * u, f, .105 * (1 - .3 * u), .0105, r, .9, .02)
        for j in range(150): u = j / 150; o = 1 if j % 2 else -1; leaf(L, v(0, .1 + 1.75 * u), v(math.sin(.9) * o, math.cos(.9)), .105, .0105, r, .9, .02)
    elif kind == 'tuft':
        for i in range(9):
            t = i / 8; s = (1 if i % 2 else -1) * (i > 0); q = .62 - .2 * t; b = v(0, .25 + 1.0 * t); e = v(math.sin(.95) * s, math.cos(.95) if s else 1, 0).normalized(); stick(W, b, b + e * q, .02, .012); c = b + e * q
            for j in range(95): a = r.gauss(0, 1.05); f = Matrix.Rotation(a, 3, 'Z') @ e; leaf(L, c + e * (r.random() - .7) * .25, f + v(0, 0, r.gauss(0, .5)), .40 * (.75 + .4 * r.random()), .014, r, .3, .02)
        stick(W, v(0, 0), v(0, 1.3), .03, .015)
    else:                                                                        # hanging strands of a willow
        for i in range(12):
            x = -.80 + 1.60 * i / 11 + (r.random() - .5) * .08; q = 1.35 + .55 * r.random(); p = v(x * .55, 0); 
            for j in range(34): u = (j + .5) / 34; c = v(x * (.55 + .45 * min(1, u * 2)), q * u, (r.random() - .5) * .08); stick(W, p, c, .008, .006, 3); o = 1 if j % 2 else -1; leaf(L, c, v(o * (.35 + .3 * r.random()), 1), .155, .017, r, .8, .03); p = c
    return L, W


# ---- growing ----------------------------------------------------------------------------------------------------------------------
class Plant:
    """Branches as poly-lines with radii; sprays as (kind, foot, direction, face, size)."""
    def __init__(s): s.br, s.sp = [], []
def path(r, p, d, l, n, wander, lift):
    P = [p.copy()]; d = d.normalized()
    for _ in range(n): d = (d + Vector((r.gauss(0, wander), r.gauss(0, wander), r.gauss(0, wander))) + UP * lift).normalized(); P.append(P[-1] + d * l / n)
    return P
def at(P, t): t = min(.9999, max(0, t)) * (len(P) - 1); i = int(t); return P[i].lerp(P[i + 1], t - i), (P[i + 1] - P[i]).normalized()
def side(d, a, up): t = d.cross(UP) if abs(d.z) < .98 else Vector((1, 0, 0)); t.normalize(); b = d.cross(t); o = t * math.cos(a) + b * math.sin(a); return d * math.cos(up) + o * math.sin(up)
def tree(seed, H, bole, limbs, reach, open_, lift, boughs, twigs, kind, size, rad, crown=lambda t: math.sin(math.pi * min(1, .12 + t * .95)) ** .7, droop=0., lean=.02, wander=.10, sub=.55):
    """A broad-leaved tree: trunk -> limbs -> boughs -> twigs, each about half as long as the one it grows from."""
    r = random.Random(seed); q = Plant(); T = path(r, Vector((0, 0, -.2)), UP, H * .86, 8, lean, .06); q.br.append((T, rad, rad * .16, 0))
    for i in range(limbs):
        t = bole + (.97 - bole) * i / (limbs - 1); p, d = at(T, t); u = (t - bole) / (1 - bole); L = reach * crown(u) * (.86 + .28 * r.random()); e = side(d, i * 2.4 + r.random() * .5, open_ * (1.12 - .55 * u)); B = path(r, p, e, L, 5, wander, lift); w = rad * (.52 - .32 * u); q.br.append((B, w, w * .3, 1)); nb = max(2, round(boughs * (.6 + .5 * L / reach)))
        for j in range(nb):
            t2 = .30 + .68 * (j + .5 * r.random()) / nb; p2, d2 = at(B, t2); L2 = L * sub * (1.05 - .5 * t2) + .3; e2 = side(d2, (j * 2.4 + r.random()), .55 + .5 * r.random()); C = path(r, p2, e2, L2, 3, wander * 1.2, lift * .5 - droop); q.br.append((C, w * .34, w * .12, 2))
            for k in range(twigs): t3 = .35 + .65 * (k + r.random() * .6) / twigs; p3, d3 = at(C, t3); f = side(d3, k * 2.4 + r.random() * 2, .5 + .5 * r.random()); f = (f + UP * (.12 - droop * 2)).normalized(); q.sp.append((kind, p3, f, r.random() * 6.283, size * (.8 + .4 * r.random())))
            p3, d3 = at(C, 1); q.sp.append((kind, p3 - d3 * .1, (d3 - UP * droop).normalized(), r.random() * 6.283, size * (.85 + .3 * r.random())))
        p3, d3 = at(B, 1); q.sp.append((kind, p3 - d3 * .15, d3, r.random() * 6.283, size))
    p, d = at(T, 1); [q.sp.append((kind, p - UP * .2 * k, side(d, k * 2.1, .5), k, size)) for k in range(4)]; return q
def fir(seed=5, H=12.5, tiers=15):
    r = random.Random(seed); q = Plant(); T = [Vector((0, 0, -.2 + (H + .1) * i / 6)) for i in range(7)]; q.br.append((T, .21, .02, 0))
    for t in range(tiers):
        u = t / (tiers - 1); z = 1.1 + (H - 1.7) * u ** .94; R = 2.7 * (1 - u) ** .82 + .22; n = max(4, round(9 - 4 * u))
        for k in range(n):
            a = 6.283 * (k + .5 * (t % 2)) / n + r.gauss(0, .09); e = Vector((math.cos(a), math.sin(a), 0)); l = R * (.86 + .26 * r.random()); dip = -.30 + .55 * u; P = [Vector((0, 0, z)) + e * l * s + UP * l * (dip * s + .13 * s * s) for s in (0, .35, .7, 1)]; q.br.append((P, .045 * (1 - u) + .015, .008, 1)); m = max(1, round(l / .85))
            for j in range(m): s = (j + .15) / m; p, d = at(P, s); q.sp.append(('needle', p, d, 0., l / m * (.74 + .1 * r.random()) + .12))
    q.sp += [('needle', Vector((0, 0, H - 1.1)), UP, a, .55) for a in (0, 1.57)]; return q
def pine(seed=9, H=13):
    r = random.Random(seed); q = Plant(); T = path(r, Vector((0, 0, -.2)), UP, H * .92, 8, .035, .05); q.br.append((T, .24, .07, 0))
    for i in range(17):
        u = i / 16; p, d = at(T, .50 + .49 * u); L = (2.9 * math.sin(math.pi * (.22 + .72 * u)) ** .8) * (.8 + .4 * r.random()); B = path(r, p, side(d, i * 2.4 + r.random(), 1.35 - .6 * u), L, 4, .10, .12); q.br.append((B, .07, .02, 1))
        for j in range(5): p2, d2 = at(B, .4 + .6 * j / 4); f = (side(d2, j * 2.4, .7) + UP * .5).normalized(); q.sp.append(('tuft', p2 - f * .25, f, r.random() * 6.283, .72 + .2 * r.random()))
    return q
def willow(seed=4, H=9):
    r = random.Random(seed); q = Plant(); T = path(r, Vector((0, 0, -.2)), UP, H * .5, 5, .05, .05); q.br.append((T, .38, .2, 0))
    for i in range(12):
        p, d = at(T, .62 + .36 * i / 11); L = 4.3 * (.8 + .4 * r.random()); B = path(r, p, side(d, i * 2.4, .35 + .5 * r.random()), L, 6, .07, .10 - .22 * (i % 3) / 2); q.br.append((B, .12, .03, 1))
        for j in range(9): p2, d2 = at(B, .35 + .65 * j / 8); o = Vector((d2.x, d2.y, 0)); f = (o * .35 + Vector((r.gauss(0, .25), r.gauss(0, .25), -1))).normalized(); q.sp.append(('hang', p2, f, r.random() * 6.283, 1.25 + .5 * r.random()))
    return q
def bush(seed=2):
    r = random.Random(seed); q = Plant()
    for i in range(11):
        a = i * 2.4; o = .55 * math.sqrt((i + .5) / 11); p = Vector((math.cos(a) * .15, math.sin(a) * .15, -.05)); B = path(r, p, Vector((math.cos(a) * o * 1.7, math.sin(a) * o * 1.7, 1)), 1.25 + .4 * r.random(), 3, .12, .05); q.br.append((B, .03, .01, 1))
        for j in range(5): p2, d2 = at(B, .22 + .76 * j / 4); q.sp.append(('small', p2, side(d2, j * 2.4 + i, .75), r.random() * 6.283, .40 + .12 * r.random()))
    return q


# ---- rocks: a block split along random planes, then weathered ----------------------------------------------------------------------
def rock(kind):
    r = random.Random({'szikla': 3, 'oszlop': 8, 'tombok': 5}[kind]); bm = bmesh.new()
    def block(c, s, cuts, rot=0., tilt=0.):
        b = bmesh.new(); bmesh.ops.create_cube(b, size=2); b.transform(Matrix.Diagonal((*s, 1)))
        for _ in range(cuts):
            n = Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, .8))).normalized(); k = max(v.co.dot(n) for v in b.verts) * (.62 + .24 * r.random()); g = bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], plane_co=n * k, plane_no=n, clear_outer=True); e = [x for x in g['geom_cut'] if isinstance(x, bmesh.types.BMEdge)]
            if e: bmesh.ops.contextual_create(b, geom=e)
        bmesh.ops.recalc_face_normals(b, faces=b.faces); b.transform(Matrix.Translation(c) @ Matrix.Rotation(rot, 4, 'Z') @ Matrix.Rotation(tilt, 4, 'X')); me = bpy.data.meshes.new('t'); b.to_mesh(me); bm.from_mesh(me); b.free()
    if kind == 'szikla': block((0, 0, .55), (1.5, 1.15, 1.05), 11, .4, .1); block((1.35, -.5, .2), (.6, .5, .5), 8, 1.1); block((-1.0, .9, .15), (.45, .5, .4), 8, 2.)
    elif kind == 'tombok': [block((math.cos(i * 2.4) * .75 * math.sqrt(i), math.sin(i * 2.4) * .75 * math.sqrt(i), .12), (.62 - .06 * i, .5 - .04 * i, .42 - .03 * i), 8, i * 1.3, r.gauss(0, .2)) for i in range(7)]
    else:
        for i in range(17):                                                        # basalt columns
            a, d = i * 2.4, .46 * math.sqrt(i); h = max(.8, 5.2 - d * 1.5 + r.gauss(0, .7)); b = bmesh.new(); bmesh.ops.create_cone(b, cap_ends=True, segments=6, radius1=.60, radius2=.54, depth=h + .6); b.transform(Matrix.Translation((math.cos(a) * d, math.sin(a) * d * .8, h / 2 - .3)) @ Matrix.Rotation(r.gauss(0, .035), 4, 'X') @ Matrix.Rotation(r.random(), 4, 'Z')); n = Vector((r.gauss(0, .5), r.gauss(0, .5), 1)).normalized(); g = bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], plane_co=(math.cos(a) * d, math.sin(a) * d * .8, h * .93), plane_no=n, clear_outer=True); e = [x for x in g['geom_cut'] if isinstance(x, bmesh.types.BMEdge)]; e and bmesh.ops.contextual_create(b, geom=e); me = bpy.data.meshes.new('t'); b.to_mesh(me); bm.from_mesh(me); b.free()
    return bm
def weather(bm, fine):
    """Displacement: bevelled edges, then cracks, ledges and grain pushed into the surface."""
    me = bpy.data.meshes.new('r'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('r', me); bpy.context.scene.collection.objects.link(o); m = o.modifiers.new('v', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .045 if fine else .075; e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); b = bmesh.new(); b.from_mesh(e); bpy.data.objects.remove(o); b.normal_update()
    for v in b.verts:
        p = v.co.copy(); c = noise.voronoi(p * 1.1 + Vector((3, 1, 7)))[0]; crack = max(0, .09 - (c[1] - c[0])) / .09; ledge = abs((p.z * 2.3 + noise.noise(p * .9) * 1.2) % 1 - .5) * 2; v.co += v.normal * (.10 * noise.noise(p * 1.6) + .045 * noise.noise(p * 5) + .02 * noise.noise(p * 13) - .10 * crack - .05 * max(0, ledge - .8) * 5)
    b.normal_update(); return b


SPEC = {  # name: (maker, bark tone, height of the crown's middle, photographed radius, middle)
    'oak': lambda: tree(11, 11, .22, 11, 4.2, 1.15, .10, 6, 4, 'broad', .78, .30), 'lime': lambda: tree(21, 8.2, .20, 11, 2.5, .95, .14, 5, 4, 'fine', .64, .17), 'fir': fir, 'bush': bush, 'maple': lambda: tree(31, 10, .20, 12, 4.4, 1.25, .08, 6, 4, 'broad', .78, .32, wander=.13),
    'birch': lambda: tree(41, 12, .16, 16, 2.5, .85, .06, 5, 4, 'fine', .62, .15, droop=.10, crown=lambda t: math.sin(math.pi * min(1, .2 + t * .82)) ** .8), 'poplar': lambda: tree(51, 16, .08, 22, 2.2, .42, .16, 5, 4, 'fine', .64, .24, crown=lambda t: .55 + .45 * math.sin(math.pi * (.1 + t * .85))), 'pine': pine, 'willow': willow, 'szikla': None, 'oszlop': None, 'tombok': None}
NAMES = list(SPEC); ROCKS = NAMES[9:]; TONE = {'birch': 1., 'pine': .5, 'poplar': .7}
def frame(name, q=None, bm=None):
    P = [v.co for v in bm.verts] if bm else [p for b in q.br for p in b[0]] + [s[1] + s[2] * s[4] * 1.9 for s in q.sp]; lo, hi = min(p.z for p in P), max(p.z for p in P); w = max(math.hypot(p.x, p.y) for p in P); z = max(0, lo) * .5 + hi * .5; return z, max(math.hypot(p.x, p.y, p.z - z) for p in P) * 1.03, max(.01, lo), hi, w


# ---- close-up meshes --------------------------------------------------------------------------------------------------------------------
def mesh(name):
    V, N, S, UV, K, T = [], [], [], [], [], []
    if name in ROCKS:
        bm = weather(rock(name), False); me = bpy.data.meshes.new('d'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('d', me); bpy.context.scene.collection.objects.link(o); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, {'szikla': 420, 'oszlop': 900, 'tombok': 520}[name] / sum(len(p.vertices) - 2 for p in me.polygons)); e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); b = bmesh.new(); b.from_mesh(e); bmesh.ops.triangulate(b, faces=b.faces[:]); b.normal_update(); bpy.data.objects.remove(o); from mathutils.bvhtree import BVHTree; tr = BVHTree.FromBMesh(b)
        for v in b.verts:
            n = v.normal; t = n.orthogonal().normalized(); w = n.cross(t); k = 0.
            for i in range(28): h = math.sqrt((i + .5) / 28); d = (t * math.cos(2.4 * i) + w * math.sin(2.4 * i)) * h + n * math.sqrt(1 - h * h); k += tr.ray_cast(v.co + n * .03, d, 1.6)[0] is not None or v.co.z + d.z * .8 < 0
            V.append(v.co[:]); N.append(n[:]); S.append(max(.2, 1 - k / 28 * 1.1)); UV.append((0, 0)); K.append(3)
        T = [[v.index for v in f.verts] for f in b.faces]; b.free(); return V, N, S, UV, K, T
    q = SPEC[name](); cz, R, lo, hi, wide = frame(name, q); c = Vector((0, 0, cz)); r = random.Random(name); tone = TONE.get(name, 0.)
    for P, r0, r1, lv in q.br:
        if lv == 2 and r0 < .012: continue
        n = (8, 5, 3)[lv]; P = P if lv < 2 else P[::2] + ([P[-1]] if len(P) % 2 == 0 else []); b = len(V)
        for i, p in enumerate(P):
            t = i / (len(P) - 1); d = (P[min(i + 1, len(P) - 1)] - P[max(0, i - 1)]).normalized(); a = d.orthogonal().normalized(); w = d.cross(a); q0 = (r0 + (r1 - r0) * t) * (1.55 if lv == 0 and i == 0 and name not in ('bush',) else 1)
            for k in range(n): e = a * math.cos(6.283 * k / n) + w * math.sin(6.283 * k / n); V.append((p + e * q0)[:]); N.append(e[:]); S.append(.85 - .4 * min(1, max(0, (p.z - lo) / (hi - lo)) * (1.6 if lv == 0 else 1))); UV.append((tone, .5)); K.append(0)
        T += [x for i in range(len(P) - 1) for k in range(n) for a, b2 in ((b + i * n + k, b + i * n + (k + 1) % n),) for x in ([a, b2, b2 + n], [a, b2 + n, a + n])]
    for kind, p, d, roll, s in q.sp:
        i = SPRAYS.index(kind); u0, v0 = (i % 3) / 3, (i // 3) / 2; x = d.cross(UP) if abs(d.z) < .97 else Vector((1, 0, 0)); x.normalize(); x = Matrix.Rotation(roll if kind in ('broad', 'fine', 'small', 'hang', 'tuft') else roll, 3, d) @ x; n = x.cross(d); m = p + d * s; o = m - c; f = min(1, o.length / R); rad = Vector((o.x, o.y, o.z * .8)).normalized(); sh = (.34 + .66 * min(1, max(0, (math.hypot(o.x, o.y) / wide * .55 + max(0, (m.z - lo) / (hi - lo)) * .62)) ** .9)); b = len(V)
        for j, y in enumerate((0, 1, 2)):                                            # the card bends down towards its tip
            for i2 in (-1, 1): V.append((p + d * s * y * .97 + x * s * i2 - UP * (s * .13 * y * y if kind != 'hang' else 0) * (abs(d.z) < .9))[:]); N.append((rad * .8 + n * .25 * (1 if n.dot(rad) > 0 else -1) + UP * .15).normalized()[:]); S.append(min(1, sh * (.56 + .25 * y))); UV.append((u0 + (i2 + 1) / 6, v0 + .5 - y / 4)); K.append(2)
        T += [[b, b + 1, b + 3], [b, b + 3, b + 2], [b + 2, b + 3, b + 5], [b + 2, b + 5, b + 4]]
    return V, N, S, UV, K, T


# ---- photographs ------------------------------------------------------------------------------------------------------------------------
def stage(w, h, spp=20):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles; c.samples = spp; c.use_denoising = False; c.max_bounces = 2; c.pixel_filter_type = 'BOX'; s.render.film_transparent = True; s.render.resolution_x, s.render.resolution_y = w, h; s.view_settings.view_transform = 'Raw'; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.render.image_settings.color_depth = '16'; s.render.threads_mode = 'FIXED'; s.render.threads = 1; s.render.use_persistent_data = True
    s.world = bpy.data.worlds.new('w'); t = s.world.node_tree; n, l = t.nodes, t.links; bg = n['Background']; tc = n.new('ShaderNodeTexCoord'); sp = n.new('ShaderNodeSeparateXYZ'); mr = n.new('ShaderNodeMapRange'); mr.inputs[1].default_value = -1; mr.inputs[3].default_value = .12; mr.inputs[4].default_value = 1.25; l.new(tc.outputs['Generated'], sp.inputs[0]); l.new(sp.outputs[2], mr.inputs[0]); l.new(mr.outputs[0], bg.inputs[0])
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.clip_end = 500; s.collection.objects.link(cam); s.camera = cam; return s, cam
def skin(name, col, centre=None, round_=0.):
    """Two outputs switched by the scene: daylight on a white surface, or the direction it faces towards the camera (r, g)."""
    m = bpy.data.materials.new(name); t = m.node_tree; n, l = t.nodes, t.links; n.clear(); out = n.new('ShaderNodeOutputMaterial'); df = n.new('ShaderNodeBsdfDiffuse'); g = n.new('ShaderNodeNewGeometry'); ml = n.new('ShaderNodeMath'); ml.operation = 'MULTIPLY_ADD'; l.new(g.outputs['Random Per Island'], ml.inputs[0]); ml.inputs[1].default_value = .34 * col; ml.inputs[2].default_value = .80 * col; l.new(ml.outputs[0], df.inputs[0])
    nr = g.outputs['Normal']
    if centre is not None:
        sub = n.new('ShaderNodeVectorMath'); sub.operation = 'SUBTRACT'; l.new(g.outputs['Position'], sub.inputs[0]); sub.inputs[1].default_value = centre; no = n.new('ShaderNodeVectorMath'); no.operation = 'NORMALIZE'; l.new(sub.outputs[0], no.inputs[0]); mx = n.new('ShaderNodeMix'); mx.data_type = 'VECTOR'; mx.inputs[0].default_value = round_; l.new(nr, mx.inputs[4]); l.new(no.outputs[0], mx.inputs[5]); nr = mx.outputs[1]
    vt = n.new('ShaderNodeVectorTransform'); vt.vector_type = 'NORMAL'; vt.convert_from = 'WORLD'; vt.convert_to = 'CAMERA'; l.new(nr, vt.inputs[0]); ad = n.new('ShaderNodeVectorMath'); ad.operation = 'MULTIPLY_ADD'; ad.inputs[1].default_value = ad.inputs[2].default_value = (.5, .5, .5); l.new(vt.outputs[0], ad.inputs[0]); em = n.new('ShaderNodeEmission'); l.new(ad.outputs[0], em.inputs[0]); m['a'], m['b'] = 0, 0; m['out'] = out.name; m['df'] = df.name; m['em'] = em.name; return m
def shoot(s, mats):
    """Renders shade, then direction; returns an array with shade, nx, ny, alpha."""
    R = []
    for k in ('df', 'em'):
        for m in mats: t = m.node_tree; [t.links.remove(q) for q in list(t.nodes[m['out']].inputs[0].links)]; t.links.new(t.nodes[m[k]].outputs[0], t.nodes[m['out']].inputs[0])
        p = os.path.join(tempfile.gettempdir(), f'fa-{os.getpid()}.png'); s.render.filepath = p; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(p); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'; a = np.array(im.pixels[:], np.float32).reshape(s.render.resolution_y, s.render.resolution_x, 4)[::-1]; bpy.data.images.remove(im); os.remove(p); R.append(a)
    return np.dstack([R[0][..., 0], R[1][..., 0], R[1][..., 1], R[0][..., 3]])
def bleed(a, n=8):
    """Carries colours outwards under the cut-out, so filtering finds no dark rim."""
    c, w = a[..., :3] * (a[..., 3:] > .4), (a[..., 3:] > .4).astype(np.float32)
    for _ in range(n): S = sum(np.roll(np.roll(c, i, 0), j, 1) for i in (-1, 0, 1) for j in (-1, 0, 1)); W = sum(np.roll(np.roll(w, i, 0), j, 1) for i in (-1, 0, 1) for j in (-1, 0, 1)); on = w > 0; c = np.where(on, c, S / np.maximum(W, 1e-6)); w = np.where(on, w, (W > 0).astype(np.float32))
    return np.dstack([np.where(w > 0, c, .5), a[..., 3]])
def tone(sh, wood): return np.where(wood, .02 + .19 * np.clip(sh, 0, 1), .26 + .74 * np.clip(sh, 0, 1))
def add(s, bm, m, name='o'): me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(m); o = bpy.data.objects.new(name, me); s.collection.objects.link(o); return o
def spray_photo(i, S=512):
    s, cam = stage(S, S, 48); L, W = spray(SPRAYS[i]); lm, wm = skin('l', 1.), skin('w', .5); add(s, L, lm); add(s, W, wm); cam.data.ortho_scale = 2.02; cam.location = (0, 1, 5); a = shoot(s, [lm, wm]); on = a[..., 3] > .5; g = a[..., 0]; g = np.clip((g - g[on].mean()) / (g[on].std() + 1e-6) * .27 + .58, .04, 1); return i, bleed(np.dstack([tone(g, False), a[..., 1:]]))
def photos(name):
    """24 views of one plant."""
    s, cam = stage(TILE, TILE, 18)
    if name in ROCKS: bm = weather(rock(name), True); z, R, *_ = frame(name, bm=bm); [setattr(f, 'smooth', False) for f in bm.faces]; m = skin('r', .9); add(s, bm, m); mats, wood = [m], None
    else:
        q = SPEC[name](); z, R, lo, hi, wide = frame(name, q); c = (0, 0, z - .15 * R); lm, wm = skin('l', 1., c, .62), skin('w', .55); mats = [lm, wm]; kinds = {}
        for kind, p, d, roll, k in q.sp:
            if kind not in kinds: L, W = spray(kind); a, b = bpy.data.meshes.new('a'), bpy.data.meshes.new('b'); L.to_mesh(a); W.to_mesh(b); a.materials.append(lm); b.materials.append(wm); kinds[kind] = (a, b)
            x = d.cross(UP) if abs(d.z) < .97 else Vector((1, 0, 0)); x.normalize(); x = Matrix.Rotation(roll, 3, d) @ x; n = x.cross(d); M = Matrix((x, d, n)).transposed().to_4x4(); M.translation = p
            for me in kinds[kind]: o = bpy.data.objects.new('s', me); o.matrix_world = M @ Matrix.Diagonal((k, k, k, 1)); s.collection.objects.link(o)
        bm = bmesh.new()
        for P, r0, r1, lv in q.br:
            for i in range(len(P) - 1): t0, t1 = i / (len(P) - 1), (i + 1) / (len(P) - 1); stick(bm, P[i], P[i + 1], r0 + (r1 - r0) * t0, r0 + (r1 - r0) * t1, 7)
        add(s, bm, wm)
    cam.data.ortho_scale = 2 * R; out = []
    for el in EL:
        for k in range(AZ):
            a, e = 6.283185 * k / AZ, math.radians(el); d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))); cam.location = Vector((0, 0, z)) + d * 60; cam.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); out.append(shoot(s, mats))
    A = np.stack(out); on = A[..., 3] > .5; g = A[..., 0]; lo_, hi_ = np.percentile(g[on], 4), np.percentile(g[on], 97); g = np.clip((g - lo_) / (hi_ - lo_), 0, 1) ** .9; A[..., 0] = .26 + .74 * g; return name, z, R, [bleed(a) for a in A]


if __name__ == '__main__':
    from PIL import Image
    want = sys.argv[1:] or ['mesh', 'leaf', 'foto']
    if 'mesh' in want:
        bpy.ops.wm.read_factory_settings(use_empty=True); out = bytearray(); head = {}
        for n in NAMES:
            V, N, S, UV, K, T = [np.array(x) for x in mesh(n)]; z, R = frame(n, None if n in ROCKS else SPEC[n](), weather(rock(n), True) if n in ROCKS else None)[:2]
            while len(out) % 4: out += b'\0'
            k = float(np.abs(V).max()) / 32000; head[n] = [len(out), len(V), T.size, k, round(z, 3), round(R, 3)]; out += np.round(V / k).astype('<i2').tobytes() + np.round(UV * 65535).astype('<u2').tobytes() + np.round(np.clip(N, -1, 1) * 127).astype('i1').tobytes() + np.round(np.clip(S, 0, 1) * 255).astype('u1').tobytes() + K.astype('u1').tobytes()
            while len(out) % 4: out += b'\0'
            out += T.astype('<u2').tobytes(); print(n, T.size // 3, 'triangles', flush=True)
        h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); q = gzip.compress(struct.pack('<I', len(h)) + h + out, 9, mtime=0); open(os.path.join(OUT, 'trees.bin.gz'), 'wb').write(q); print('trees', len(q) // 1024, 'KB', flush=True)
    with ProcessPoolExecutor(4) as ex:
        save = lambda a, p, q: (Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(os.path.join(OUT, p), quality=q, method=6, exact=True), print(p, a.shape, os.path.getsize(os.path.join(OUT, p)) // 1024, 'KB', flush=True))
        if 'leaf' in want:
            A = np.zeros((1024, 1536, 4), np.float32)
            for i, a in ex.map(spray_photo, range(6)): A[(i // 3) * 512:(i // 3 + 1) * 512, (i % 3) * 512:(i % 3 + 1) * 512] = a
            save(A, 'leaf.webp', 88)
        if 'foto' in want:
            n = len(NAMES) * AZ * len(EL); A = np.zeros((-(-n // COLS) * TILE, COLS * TILE, 4), np.float32)
            for name, z, R, L in ex.map(photos, NAMES):
                for j, a in enumerate(L): i = NAMES.index(name) * AZ * len(EL) + j; y, x = i // COLS * TILE, i % COLS * TILE; A[y:y + TILE, x:x + TILE] = a
                print(name, 'z', round(z, 2), 'R', round(R, 2), flush=True)
            save(A, 'fak.webp', 86)
