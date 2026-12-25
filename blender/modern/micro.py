"""Close-up detail for the ground, walls and hedges: every blade, chipping and leaf is modelled in Blender and photographed from straight above in soft daylight.
Writes game/public/art/apro-szin.webp (colour around a middle grey) and apro-forma.webp (normal.xy, height), one square under another.   python -m modern.micro [names...]"""
import math, os, random, sys, time
import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector
from .tiles import fbm, lin, vary
from .tiles import Bed as Slow
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', '..', 'game', 'public', 'art'); S = 1024
NAMES = ['gyep', 'aszfalt', 'asvany', 'lomb', 'talaj']   # sizes of the squares in the game, metres: see FINE in material.ts


class Bed(Slow):
    """The same as in tiles.py, but the pieces go into plain lists: thousands of blades are quick to add."""
    def __init__(s): s.V, s.F, s.C, s.S = [], [], [], []
    def add(s, src, col, wrap=True):
        src.verts.index_update(); P = [v.co[:] for v in src.verts]; Q = [[v.index for v in f.verts] for f in src.faces]; sm = [f.smooth for f in src.faces]; src.free(); xs = [p[0] for p in P]; ys = [p[1] for p in P]
        for i in (-1, 0, 1) if wrap else (0,):
            if not (max(xs) + i > 0 and min(xs) + i < 1): continue
            for j in (-1, 0, 1) if wrap else (0,):
                if not (max(ys) + j > 0 and min(ys) + j < 1): continue
                o = len(s.V); s.V += [(x + i, y + j, z) for x, y, z in P]; s.F += [[k + o for k in q] for q in Q]; s.C += [col] * len(Q); s.S += sm
    def mesh(s, name):
        me = bpy.data.meshes.new(name); me.from_pydata(s.V, [], s.F); me.polygons.foreach_set('use_smooth', s.S); a = me.attributes.new('c', 'FLOAT_VECTOR', 'FACE'); a.data.foreach_set('vector', np.array(s.C, np.float32).ravel()); me.update(); return me


def leaf(b, p, d, n, l, w, col, fold=.25, curl=.2):
    """A pointed leaf with a fold along the middle: base p, direction d, upper side n."""
    t = d.cross(n).normalized(); n = t.cross(d).normalized(); m = bmesh.new(); P = [(0, .06), (.22, .8), (.48, 1.), (.75, .62), (1, .0)]; C, L, R = [], [], []
    for u, k in P: q = p + d * l * u - n * curl * l * u * u; C.append(m.verts.new(q)); L.append(m.verts.new(q + t * w * k + n * fold * w * k)) if k else L.append(C[-1]); R.append(m.verts.new(q - t * w * k + n * fold * w * k)) if k else R.append(C[-1])
    for i in range(len(P) - 1):
        for A, B in ((C, L), (R, C)):
            q = [A[i], A[i + 1], B[i + 1], B[i]]; q = [v for j, v in enumerate(q) if v not in q[:j]]
            if len(q) > 2: m.faces.new(q)
    for f in m.faces: f.smooth = True
    b.add(m, col)


def blade(b, p, a, l, h, w, col):
    """A bent blade of grass seen from above."""
    e = Vector((math.cos(a), math.sin(a), 0)); o = Vector((-e.y, e.x, 0)); m = bmesh.new(); A, B = [], []; N = 5
    for i in range(N + 1):
        u = i / N; k = w * (1 - u ** 2.2) * (.7 + .6 * min(1, u * 3)); q = p + e * l * u ** 1.5 + Vector((0, 0, h * math.sin(u * 2.3) / math.sin(1.57)))
        A.append(m.verts.new(q - o * k)); B.append(m.verts.new(q + o * k)) if i < N else B.append(A[-1])
    for i in range(N): q = [A[i], A[i + 1], B[i + 1], B[i]]; m.faces.new(q[:2] + q[3:] if i == N - 1 else q)
    for f in m.faces: f.smooth = True
    b.add(m, col)


def gyep():
    b, r = Bed(), random.Random(5); u = r.random; b.box(-.1, -.1, 1.1, 1.1, 0, lin('#4a5230'), 0); G = [lin(c) for c in ('#6f9440', '#7da34a', '#628839', '#8cae56', '#739a4a')]; dry = lin('#b5a566'); cl, turn = fbm(3, 1.6, 2, 14, n=256), fbm(4, 1.8, 1, 9, n=256)
    for i in range(34000):
        x, y = u(), u(); k = cl[int(y * 255), int(x * 255)]; low = i < 15000   # first a short dense floor, then tufts that lean together
        if not low and u() > .15 + 1.2 * k: continue
        s = .016 + .012 * u() if low else .022 + .034 * u() * (.4 + k); c = vary(dry if u() < .06 else r.choice(G), r, .16); c = tuple(v * .72 for v in c) if low else c; a = turn[int(y * 255), int(x * 255)] * 14 + r.gauss(0, .9) if not low else u() * 6.3; blade(b, Vector((x, y, .002 * u())), a, s, .006 * u() + (.003 if low else .010 + .018 * u() * k), .0013 + .0010 * u(), c)
    for _ in range(70):                                                          # clover among the grass
        x, y = u(), u(); z = .022 + .008 * u(); a = u() * 6.3; c = vary(lin('#5c8a45'), r, .12)
        for i in range(3): q = a + i * 2.094; d = Vector((math.cos(q), math.sin(q), .15)).normalized(); leaf(b, Vector((x, y, z)), d, Vector((0, 0, 1)), .0085, .0042, c, .15, .1)
    return b, (0, .85)


def chips(b, r, n, size, cols, z0, flat=.55, amp=.16, sub=1):
    for _ in range(n):
        m = bmesh.new(); bmesh.ops.create_icosphere(m, subdivisions=sub, radius=1); s = size * (.45 + 1.1 * r.random() ** 2)
        for v in m.verts: v.co *= .78 + .44 * r.random()
        m.transform(Matrix.Translation((r.random(), r.random(), z0 - s * flat * (.35 + .5 * r.random()))) @ Matrix.Rotation(r.random() * 6.3, 4, 'Z') @ Matrix.Diagonal((s * (1 + .5 * r.random()), s, s * flat, 1))); b.add(m, vary(r.choice(cols), r, amp))


def aszfalt():
    b, r = Bed(), random.Random(8); z = (fbm(31, .9, 6, 200, n=512) - .5) * .004; b.sheet(z, lin('#55534f'), 220); chips(b, r, 5200, .0075, [lin(c) for c in ('#8d8a84', '#7b7873', '#a09c94', '#6c6a66', '#8a8177')], .0032); chips(b, r, 2600, .0038, [lin('#77746f'), lin('#928e87')], .0030); return b, (0, .7)


def asvany():
    b, r = Bed(), random.Random(12); z = (fbm(41, .75, 5, 256, n=512) - .5) * .0065; st = fbm(42, 1.1, 30, 200, n=512); z = z - .006 * np.clip((st - .73) / .06, 0, 1); b.sheet(z, lin('#9b9891'), 300); chips(b, r, 1500, .0030, [lin(c) for c in ('#b5b1a8', '#87847d', '#a8a297')], .0008, .4); return b, (0, .5)


def lomb():
    """The face of a clipped hedge: leaves in every direction over a dark inside."""
    b, r = Bed(), random.Random(14); u = r.random; b.box(-.1, -.1, 1.1, 1.1, -.075, lin('#1d2413'), 0); G = [lin(c) for c in ('#5f8740', '#6d9549', '#4f7535', '#7ba254', '#587f3f')]; mound = fbm(61, 1.5, 3, 12, n=256)
    for k, (n, z0) in enumerate(((1500, -.058), (2100, -.036), (2300, -.012))):
        for _ in range(n):
            x, y = u(), u(); a = u() * 6.3; d = Vector((math.cos(a), math.sin(a), (u() - .55) * .9)).normalized(); nn = Vector(((u() - .5) * 1.1, (u() - .5) * 1.1, 1)).normalized(); l = .034 + .020 * u(); g = r.choice(G); g = vary(lin('#93b35c') if k == 2 and u() < .10 else g, r, .16); g = tuple(v * (.55, .8, 1.)[k] for v in g); leaf(b, Vector((x, y, z0 + .022 * u() + .034 * (mound[int(y * 255), int(x * 255)] - .5))), d, nn, l, l * .27, g, .22, .22)
    for _ in range(90): a = u() * 6.3; p = Vector((u(), u(), -.05)); q = p + Vector((math.cos(a), math.sin(a), 0)) * .10; o = (q - p).normalized().cross(Vector((0, 0, 1))) * .0016; m = bmesh.new(); m.faces.new([m.verts.new(v) for v in (p - o, q - o, q + o, p + o)]); b.add(m, lin('#5a4630'))
    return b, (0, .95)


def talaj():
    b, r = Bed(), random.Random(20); u = r.random; z = (fbm(71, 1.1, 3, 200, n=512) - .5) * .034; b.sheet(z, lin('#6a5038'), 260); chips(b, r, 2600, .010, [lin(c) for c in ('#765a40', '#5d452f', '#846a50')], .006, .7, .2); chips(b, r, 260, .010, [lin('#9b9183'), lin('#857b6d')], .012, .6)
    for _ in range(240): a = u() * 6.3; leaf(b, Vector((u(), u(), .017 + .008 * u())), Vector((math.cos(a), math.sin(a), .1)).normalized(), Vector(((u() - .5) * .7, (u() - .5) * .7, 1)).normalized(), .020 + .012 * u(), .0060, vary(lin(r.choice(('#8a6a3c', '#6f5230', '#9a7f4a'))), r, .2), .2, .3)
    return b, (0, .8)


def job(name):
    t0 = time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles; c.samples = 6; c.use_denoising = False; c.max_bounces = 0; s.render.resolution_x = s.render.resolution_y = S; s.view_settings.view_transform = 'Raw'; s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '32'; s.render.threads_mode = 'FIXED'; s.render.threads = 1; s.world = bpy.data.worlds.new('w'); bg = s.world.node_tree.nodes['Background']; c.pixel_filter_type = 'BOX'
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1; cam.location = (.5, .5, 2); s.collection.objects.link(cam); s.camera = cam
    bed, trans = globals()[name](); print(name, 'built', round(time.time() - t0), 's', flush=True); me = bed.mesh(name); o = bpy.data.objects.new(name, me); s.collection.objects.link(o); m = bpy.data.materials.new('m'); me.materials.append(m); t = m.node_tree; n, l = t.nodes, t.links; n.clear(); out = n.new('ShaderNodeOutputMaterial'); at = n.new('ShaderNodeAttribute'); at.attribute_name = 'c'; em = n.new('ShaderNodeEmission'); l.new(at.outputs['Vector'], em.inputs[0]); l.new(em.outputs[0], out.inputs[0])
    geo = n.new('ShaderNodeNewGeometry'); sep = n.new('ShaderNodeSeparateXYZ'); l.new(geo.outputs['Position'], sep.inputs[0]); com = n.new('ShaderNodeCombineXYZ'); l.new(sep.outputs[2], com.inputs[2]); nm = n.new('ShaderNodeSeparateXYZ'); l.new(geo.outputs['Normal'], nm.inputs[0]); l.new(nm.outputs[0], com.inputs[0]); l.new(nm.outputs[1], com.inputs[1])
    def shoot():
        p = f'/tmp/micro-{os.getpid()}.exr'; s.render.filepath = p; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(p); im.colorspace_settings.name = 'Non-Color'; a = np.array(im.pixels[:], np.float32).reshape(S, S, 4)[::-1, :, :3]; bpy.data.images.remove(im); os.remove(p); return a
    bg.inputs[1].default_value = 0; col = shoot(); l.new(com.outputs[0], em.inputs[0]); f = shoot()
    # broad differences are left to the game: here everything averages out to one tone, so no repeat shows
    w2 = np.add.outer(np.fft.fftfreq(S) ** 2, np.fft.fftfreq(S) ** 2); z = f[..., 2] * S; Z = np.fft.fft2(z); occ = 1.   # daylight reaching a point: less the more its surroundings, near and far, stand above it
    for sg in (2, 5, 12, 26): occ = occ * (1 - trans[1] * np.clip((np.real(np.fft.ifft2(Z * np.exp(-2 * (math.pi * sg) ** 2 * w2))) - z) / (sg * 1.1), 0, 1))
    col = col * occ[..., None]; F = np.fft.fft2(col, axes=(0, 1)); low = np.real(np.fft.ifft2(F * np.exp(-2 * (math.pi * S * .16) ** 2 * w2)[..., None], axes=(0, 1))); col = col / np.maximum(low.mean(2, keepdims=True), 1e-4) * low.mean(); mean = col.mean((0, 1)); k = col / mean; q = np.clip(k * .5, 0, 1); q = np.sqrt(q * .5)   # 1 -> .5 -> stored as a square root, up to four times the middle tone
    print(name, round(time.time() - t0), 's', flush=True); z = f[..., 2]; lo, hi = np.percentile(z, .5), np.percentile(z, 99.7); g = np.dstack([np.clip(f[..., 0] * .5 + .5, 0, 1), np.clip(f[..., 1] * .5 + .5, 0, 1), np.clip((z - lo) / max(1e-5, hi - lo), 0, 1)]); return name, (q * 255 + .5).astype(np.uint8), (g * 255 + .5).astype(np.uint8), mean


if __name__ == '__main__':
    import subprocess, tempfile
    if sys.argv[1:2] == ['one']: q = job(sys.argv[2]); np.savez(sys.argv[3], a=q[1], b=q[2]); print(q[0], np.round(q[3], 3)); os._exit(0)
    from PIL import Image
    names = sys.argv[1:] or NAMES; n = len(NAMES); A = [np.full((S * n, S, 3), 128, np.uint8) for _ in range(2)]; F = [('apro-szin', 78), ('apro-forma', 76)]
    if sys.argv[1:]:
        for a, (f, _) in zip(A, F):
            if os.path.exists(f'{OUT}/{f}.webp'): o = np.asarray(Image.open(f'{OUT}/{f}.webp').convert('RGB')); k = min(len(o), len(a)); a[:k] = o[:k]
    with tempfile.TemporaryDirectory() as d:                                     # each square in a process of its own: Blender does not like to be forked
        P = [(k, subprocess.Popen([sys.executable, '-m', 'modern.micro', 'one', k, f'{d}/{k}.npz'], stdout=subprocess.DEVNULL)) for k in names]
        for k, p in P:
            if p.wait(): raise SystemExit(f'{k} failed')
            q = np.load(f'{d}/{k}.npz'); i = NAMES.index(k)
            for a, v in zip(A, (q['a'], q['b'])): a[i * S:(i + 1) * S] = v
    for a, (f, q) in zip(A, F): Image.fromarray(a).save(f'{OUT}/{f}.webp', quality=q, method=5); print(f, os.path.getsize(f'{OUT}/{f}.webp') // 1024, 'KB')
