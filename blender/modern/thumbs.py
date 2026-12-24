"""Pictures of the game's own buildings and streets for the build menu.   python -m modern.thumbs <export dir> <out dir> b|r [ids...]"""
import json, math, os, random, sys, time
import bpy
import numpy as np
from .studio import material, obj, shoot, studio
from .forge import Piece, rrect
from . import models
HERE = os.path.dirname(os.path.abspath(__file__)); TEX = os.path.join(HERE, '..', '..', 'game', 'src', 'assets', 'col.webp')


def surface():
    """The game's material: painted vertices x pattern strip, glass where the window layer says so."""
    m = bpy.data.materials.new('game'); t = m.node_tree; n, l = t.nodes, t.links; b = n['Principled BSDF']
    def A(k): a = n.new('ShaderNodeAttribute'); a.attribute_name = k; return a
    def M(op, a, c=None):
        q = n.new('ShaderNodeMath'); q.operation = op
        for i, v in enumerate((a, c)):
            if v is None: continue
            if isinstance(v, (int, float)): q.inputs[i].default_value = v
            else: l.new(v, q.inputs[i])
        return q.outputs[0]
    uv = n.new('ShaderNodeSeparateXYZ'); l.new(A('uvl').outputs['Vector'], uv.inputs[0]); lay = M('ROUND', uv.outputs[2]); inset = lambda v: M('ADD', M('MULTIPLY', M('FRACT', v), .992), .004)
    xy = n.new('ShaderNodeCombineXYZ'); l.new(inset(uv.outputs[0]), xy.inputs[0]); l.new(M('DIVIDE', M('SUBTRACT', 27, M('ADD', lay, inset(M('MULTIPLY', uv.outputs[1], -1)))), 27), xy.inputs[1])
    im = n.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(os.path.abspath(TEX)); l.new(xy.outputs[0], im.inputs[0]); col = A('col').outputs['Color']; mul = n.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1; l.new(col, mul.inputs[6]); l.new(im.outputs[0], mul.inputs[7])
    win = M('MULTIPLY', M('GREATER_THAN', lay, 99), M('LESS_THAN', lay, 101.5)); flat = M('GREATER_THAN', lay, 99); mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; l.new(flat, mx.inputs[0]); l.new(mul.outputs[2], mx.inputs[6]); l.new(col, mx.inputs[7]); gl = n.new('ShaderNodeMix'); gl.data_type = 'RGBA'; l.new(win, gl.inputs[0]); l.new(mx.outputs[2], gl.inputs[6]); gl.inputs[7].default_value = (.075, .16, .23, 1); l.new(gl.outputs[2], b.inputs['Base Color'])
    q = n.new('ShaderNodeSeparateXYZ'); l.new(A('rmg').outputs['Vector'], q.inputs[0]); l.new(M('SUBTRACT', M('MULTIPLY', q.outputs[0], M('SUBTRACT', 1, win)), M('MULTIPLY', win, -.08)), b.inputs['Roughness']); l.new(q.outputs[1], b.inputs['Metallic']); l.new(gl.outputs[2], b.inputs['Emission Color']); l.new(M('MULTIPLY', q.outputs[2], 1.6), b.inputs['Emission Strength']); return m


def building(d, src, mat, loc=(0, 0, 0), rot=0):
    n, t, ns = d['n'], d['t'], int(d['ns']); raw = open(f"{src}/{d['id']}.bin", 'rb').read(); o = 0
    def take(dt, k): nonlocal o; a = np.frombuffer(raw, dt, k, o); o += a.nbytes; return a
    P = take(np.float32, n * 3).reshape(-1, 3); N = take(np.int8, n * ns).reshape(-1, ns)[:, :3] / 127.; U = take(np.float32, n * 2).reshape(-1, 2); C = take(np.uint8, n * 4).reshape(-1, 4) / 255.; A = take(np.uint8, n * 4).reshape(-1, 4); I = take(np.uint32, t).reshape(-1, 3)
    V = np.column_stack([P[:, 0], -P[:, 2], P[:, 1]]); NN = np.column_stack([N[:, 0], -N[:, 2], N[:, 1]]); me = bpy.data.meshes.new(d['id']); me.from_pydata(V.tolist(), [], I.tolist()); me.materials.append(mat); me.polygons.foreach_set('use_smooth', [True] * len(I)); me.normals_split_custom_set_from_vertices(NN.tolist())
    a = me.attributes.new('col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.column_stack([C[:, :3], np.ones(n)]).astype(np.float32).ravel()); a = me.attributes.new('uvl', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', np.column_stack([U, A[:, 0]]).astype(np.float32).ravel()); a = me.attributes.new('rmg', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', (A[:, 1:4] / 255.).astype(np.float32).ravel())
    ob = bpy.data.objects.new(d['id'], me); ob.location = loc; ob.rotation_euler = (0, 0, math.radians(rot)); bpy.context.scene.collection.objects.link(ob); return V


def clear(keep=('key', 'cam', 'g')):
    for o in list(bpy.data.objects):
        if o.name not in keep: bpy.data.objects.remove(o, do_unlink=True)
    for me in list(bpy.data.meshes):
        if not me.users: bpy.data.meshes.remove(me)


def add(fn, loc=(0, 0, 0), rot=0, scale=1, swap=None):
    p = Piece('x', 0); fn(p); V, N, _, K, T = p.mesh(rays=1); return obj('p', V, T, K, Piece.keys, N, loc, rot, scale, swap)


def kit(name, loc, rot=0, paint=None, scale=1):
    f, a, k = models.M[name]; return add(lambda p: f(p, *a, **k), loc, rot, scale, {'paint': f'paint{paint}'} if paint else None)


CARS = ['#f2734e', '#3f8fd0', '#f4f3ef', '#f0b93c', '#4fae7c', '#c9ced3']
def tree(x, y, s=1.0, seed=1):
    r = random.Random(seed)
    def f(p): p.cyl((0, 0, 0), (0, 0, 2.2), .16, 'wood_warm#7a5a42', r1=.11, n=8); [p.ball(q[0], q[1], q[2], q[3], 'leaf', n=3, rough=.16, seed=r.random() * 9) for q in ((0, 0, 3.5, 1.45), (.8, .3, 3.0, .95), (-.75, -.2, 3.1, 1.0), (.1, -.7, 4.2, .9))]
    return add(f, (x, y, 0), 0, s)


def road(d):
    """A 22 m slice of the street with everything that belongs on it."""
    L, W, r = 11, d['width'], random.Random(d['id']); mat = {'asphalt': 'asphalt', 'cobble': 'stone#a9a298', 'pavers': 'stone#cfc6b6', 'gravel': 'stone#c4baa8'}.get(d['mat'].split('#')[0], 'soil#b08d62'); p = Piece('x', 0); K = [s['k'] for s in d['strips']]
    p.slab(rrect(W / 2 + .5, -L, L, .6, 4), -1.6, -.12, 'soil#7d5c42', .12); cars = []; T = []
    for i, s in enumerate(d['strips']):
        a, b, x, k = s['x'] - s['w'] / 2, s['x'] + s['w'] / 2, s['x'], s['k']; line = lambda X, dash=0, c='#ffffff', w=.13: [p.box(X - w / 2, y, 0, X + w / 2, min(L, y + (2 if dash else 2 * L)), .015, 'white' + ('' if c == '#ffffff' else c), 0) for y in ([-L + 1 + j * 4.4 for j in range(5)] if dash else [-L])]
        if k in 'dbcpxhrw': key = {'c': 'paint#c9584a', 'w': 'stone#ddd4c4', 'b': 'asphalt#6e6a63'}.get(k, mat); p.box(a, -L, -.4, b, L, 0, key, 0)
        if k in 'sm': p.box(a, -L, -.4, b, L, .14, 'concrete#d8d4cb', .03); [p.box(a + .02, y, .13, b - .02, y + .05, .145, 'concrete#b9b4aa', 0) for y in np.arange(-L, L, 1.5)]
        if k in 'tgfq': p.box(a, -L, -.4, b, L, .14, 'grass', .03)
        if k == 'n': p.box(x - .1, -L, 0, x + .1, L, 2.3 if s['w'] > .4 else .9, 'glass' if s['w'] > .4 else 'steel', .03)
        if k == 'k': p.box(a, -L, -.4, b, L, .05, 'stone#a79c8d', .03); [p.box(x - 1.25, y, .05, x + 1.25, y + .25, .16, 'wood_warm#8b6b50', .02) for y in np.arange(-L + .3, L, .75)]
        if k in 'rqk': [p.box(x + q - .05, -L, 0, x + q + .05, L, .2 if k == 'k' else .16 if k == 'q' else .03, 'steel', 0) for q in (-.72, .72)]
        nx = d['strips'][i + 1]['k'] if i + 1 < len(K) else ''
        if k in 'db' and nx and nx in 'dbx': line(b, dash=s['dir'] == d['strips'][i + 1]['dir'] or d['cat'] in ('utca', 'gyalogos'))
        if k in 'dc' and nx and nx in 'dcphr' and k + nx not in ('dd',): line(b)
        if k == 't': T += [(x, -6.5), (x, 1.2), (x, 8.2)]
        if k == 'f': [p.ball(x + r.uniform(-.25, .25) * s['w'], y, .3, r.uniform(.16, .26), r.choice(['paint#e8536b', 'paint#f2b93c', 'paint#f4f1ea', 'leaf']), n=1) for y in np.arange(-L + .4, L, .42)]
        if k == 'd' and r.random() < (.75 if d['cat'] != 'utca' else .5): cars.append((r.choice(['sedan', 'hatch', 'suv', 'sedan']), x, r.uniform(-6, 6), s['dir']))
        if k == 'p': cars += [(r.choice(['hatch', 'sedan']), x, y, 1) for y in (-6.4, 6.2)]
        if k == 'b': cars.append(('bus', x, 0, s['dir']))
        if k in 'rq' and s['dir'] >= 0: cars.append(('tramA', x, 1.5, 1))
        if k == 'k' and s['dir'] >= 0: cars.append(('trainA', x, 0, 1))
        if k == 'c': cars.append(('bike', x, r.uniform(-7, 7), s['dir']))
        if k in 'sw': cars += [('person' + r.choice(['', '2', '3', '4']), x + r.uniform(-.2, .2) * s['w'], r.uniform(-9, 9), r.choice([1, -1])) for _ in range(2 if s['w'] > 2.4 else 1)]
    V, N, _, KK, TT = p.mesh(rays=1); obj('road', V, TT, KK, Piece.keys, N)
    for m, x, y, dr in cars:
        if m in models.M: kit(m, (x, y, .02 if not m.startswith('person') else .14), 180 if dr > 0 else 0, r.choice(CARS))
    [tree(x, y, 1, i + 1) for i, (x, y) in enumerate(T)]


if __name__ == '__main__':
    src, out, what = sys.argv[1:4]; J = json.load(open(f'{src}/index.json')); ids = set(sys.argv[4:]); part = os.environ.get('PART', '0/1').split('/'); t0 = time.time(); s = studio(28, ground=False, fill=1.05); s.view_settings.exposure = .55; os.makedirs(out, exist_ok=True)
    L = [d for i, d in enumerate(J['buildings' if what == 'b' else 'roads']) if (d['id'] in ids if ids else i % int(part[1]) == int(part[0]))]; mat = surface() if what == 'b' else None
    for d in L:
        clear()
        if what == 'b':
            V = building(d, src, mat); lo, hi = V.min(0), V.max(0); a, b = max(d['lot'][0] * 4, hi[0]), max(d['lot'][1] * 4, hi[1], -lo[1]); add(lambda p: p.slab(rrect(a + .8, -b - .8, b + .8, 2.2, 6), -1.1 - .02 * b, -.03, 'water#6fcbe0' if d['water'] else 'grass#a5cf72', .3)); z = -1.1; tall = hi[2] > 2.6 * max(a, b)
            shoot(f"{out}/{d['id']}.png", (176, 132), None, None, az=-56, el=24 if not tall else 14, margin=1.0, lens=80, pts=[(x, y, q) for x in (-a * .92, a * .92) for y in (-b * .92, b * .92) for q in (z, 0)] + V[np.random.default_rng(1).choice(len(V), min(len(V), 900), False)].tolist() + V[np.r_[V.argmin(0), V.argmax(0)]].tolist() + V[V[:, 2] > hi[2] - .5][:60].tolist())
        else:
            road(d); w = max(d['width'] / 2, 5); shoot(f"{out}/{d['id']}.png", (176, 132), None, None, az=-62, el=30, margin=1.0, lens=80, pts=[(x, y, q) for x in (-d['width'] / 2, d['width'] / 2) for y in (-11, 11) for q in (-1.6, 4.6 if 't' in [q['k'] for q in d['strips']] else 3.6 if set('brqk') & {q['k'] for q in d['strips']} else 1.4)])
    print('done', len(L), round(time.time() - t0, 1), 's')
