"""Seamless surface patterns: every brick, tile, plank, pebble and blade is modelled in Blender, then photographed from straight above.
Writes game/src/assets/col.webp (colour x contact shade) and nr.webp (normal.xy, roughness).   python -m modern.tiles [names...]"""
import math, os, random, sys
from concurrent.futures import ProcessPoolExecutor
import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', '..', 'game', 'src', 'assets'); S = 512
LAYERS = ["plain", "brick_red", "brick_yellow", "brick_dark", "plaster", "concrete", "stone", "slate", "seam", "corrugated", "tile_red", "tile_brown", "wood_warm", "wood_grey", "asphalt", "pavers", "grass", "gravel", "bark", "solar", "cobble", "sand", "crops", "panel", "alu", "tile_light", "brick_white"]
lin = lambda h: tuple((lambda v: v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4)(int(h.lstrip('#')[i:i + 2], 16) / 255) for i in (0, 2, 4))


def fbm(seed, power=1.6, lo=1, hi=200, stretch=(1, 1), n=S):
    f = np.fft.fft2(np.random.default_rng(seed).standard_normal((n, n))); fy, fx = np.fft.fftfreq(n) * n * stretch[1], np.fft.fftfreq(n) * n * stretch[0]; r = np.hypot(*np.meshgrid(fy, fx, indexing='ij')); a = np.real(np.fft.ifft2(f * np.where((r >= lo) & (r <= hi), 1 / np.maximum(r, 1) ** power, 0))); return np.clip(.5 + (a - a.mean()) / (a.std() + 1e-9) / 5, 0, 1)


class Bed:
    """Collects coloured solids on the unit square; anything near an edge is repeated on the other side."""
    def __init__(s): s.bm = bmesh.new(); s.lay = s.bm.loops.layers.float_color.new('c')
    def add(s, src, col, wrap=True):
        xs = [v.co.x for v in src.verts]; ys = [v.co.y for v in src.verts]; off = [(0, 0)]
        if wrap: off = [(i, j) for i in (-1, 0, 1) for j in (-1, 0, 1) if max(xs) + i > 0 and min(xs) + i < 1 and max(ys) + j > 0 and min(ys) + j < 1]
        src.verts.index_update()
        for i, j in off:
            V = [s.bm.verts.new((v.co.x + i, v.co.y + j, v.co.z)) for v in src.verts]
            for f in src.faces:
                g = s.bm.faces.new([V[v.index] for v in f.verts]); g.smooth = f.smooth
                for l in g.loops: l[s.lay] = (*col, 1)
        src.free()
    def box(s, x0, y0, x1, y1, z, col, bev=.004, tilt=(0, 0), h=.05, seg=2):
        b = bmesh.new(); bmesh.ops.create_cube(b, size=1); b.transform(Matrix.Translation(((x0 + x1) / 2, (y0 + y1) / 2, z - h / 2)) @ Matrix.Diagonal((x1 - x0, y1 - y0, h, 1)))
        if tilt != (0, 0):
            for v in b.verts: v.co.z += (v.co.x - (x0 + x1) / 2) * tilt[0] + (v.co.y - (y0 + y1) / 2) * tilt[1]
        if bev: bmesh.ops.bevel(b, geom=[e for e in b.edges if all(v.co.z > z - h * .6 for v in e.verts)], offset=bev, segments=seg, profile=.5, affect='EDGES')
        s.add(b, col)
    def sheet(s, z, col, n=128, wrap=False):
        """Height field: z(x, y) as an array sampled on the tile."""
        b = bmesh.new(); k = z.shape[0]; g = [[b.verts.new((i / n, 1 - j / n, float(z[int(j * k / n) % k, int(i * k / n) % k]))) for i in range(n + 1)] for j in range(n + 1)]
        for j in range(n):
            for i in range(n): b.faces.new((g[j][i], g[j + 1][i], g[j + 1][i + 1], g[j][i + 1])).smooth = True
        s.add(b, col, wrap)


def vary(c, r, a):
    k, w = 1 + a * (r.random() - .5) * 2, a * .35 * (r.random() - .5); return (max(0, c[0] * k * (1 + w)), max(0, c[1] * k), max(0, c[2] * k * (1 - w)))
def bricks(cols, rows, c, mortar, gap=.010, dark=0., amp=.16):
    b, r, C = Bed(), random.Random(cols * rows), lin(c); b.box(-.1, -.1, 1.1, 1.1, -.010, lin(mortar), 0); w, h = 1 / cols, 1 / rows
    for j in range(rows):
        for i in range(cols): q = vary(C, r, amp); q = tuple(v * (.62 if r.random() < dark else 1) for v in q); x = (i + (j % 2) * .5) * w; b.box(x + gap / 4, j * h + gap / 4, x + w - gap / 4, (j + 1) * h - gap / 4, .002 * r.random(), q, .0035, h=.03)
    return b
def pantile(c, cols=9, rows=9):
    b, r, C = Bed(), random.Random(7), lin(c); w, h = 1 / cols, 1 / rows; b.box(-.1, -.1, 1.1, 1.1, -.05, tuple(v * .3 for v in C), 0)
    for j in range(rows):
        for i in range(cols):
            m = bmesh.new(); n = 9; q = vary(C, r, .13); g = [[m.verts.new(((i + k / n) * w, y, (.024 * math.cos(2 * math.pi * k / n)) + z)) for k in range(n + 1)] for y, z in ((j * h - .012, .026), (j * h - .010, .040), ((j + .5) * h, .028), ((j + 1) * h, .012))]
            for a in range(3):
                for k in range(n): m.faces.new((g[a][k], g[a][k + 1], g[a + 1][k + 1], g[a + 1][k])).smooth = a > 0
            b.add(m, q)
    return b
def shingle(c, cols=9, rows=14, amp=.2):
    b, r, C = Bed(), random.Random(9), lin(c); w, h = 1 / cols, 1 / rows
    for j in range(rows):
        for i in range(cols): x = (i + (j % 2) * .5) * w; b.box(x + .002, j * h - .004, x + w - .002, (j + 1) * h + .01, .012 + .003 * r.random(), vary(C, r, amp), .002, (0, -.22), h=.012)
    return b
def planks(c, n=9, amp=.13):
    b, r, C = Bed(), random.Random(3), lin(c); b.box(-.1, -.1, 1.1, 1.1, -.012, tuple(v * .25 for v in C), 0)
    for i in range(n): b.box(i / n + .004, -.1, (i + 1) / n - .004, 1.1, .002 * r.random(), vary(C, r, amp), .005)
    return b
def slabs(c, X, Y, off=0., gap=.006, amp=.06, joint=None, bev=.004, rnd=0):
    b, r, C = Bed(), random.Random(5), lin(c); b.box(-.1, -.1, 1.1, 1.1, -.008, lin(joint) if joint else tuple(v * .45 for v in C), 0)
    for j in range(Y):
        cuts = [i / X for i in range(X + 1)]
        if rnd: cuts = [0] + sorted(max(.06, min(.94, i / X + (r.random() - .5) * rnd / X)) for i in range(1, X)) + [1]
        for i in range(X): x0, x1 = cuts[i] + (j % 2) * off / X, cuts[i + 1] + (j % 2) * off / X; b.box(x0 + gap / 2, j / Y + gap / 2, x1 - gap / 2, (j + 1) / Y - gap / 2, .003 * r.random() * (amp > .05), vary(C, r, amp), bev)
    return b
def ribs(c, n, w=.02, h=.03):
    b, C = Bed(), lin(c); b.box(-.1, -.1, 1.1, 1.1, 0, C, 0); [b.box((i + .5) / n - w / 2, -.1, (i + .5) / n + w / 2, 1.1, h, C, .004) for i in range(n)]; return b
def pebbles(c, n, size, amp=.22, ground=None):
    b, r, C = Bed(), random.Random(6), lin(c); b.box(-.1, -.1, 1.1, 1.1, 0, lin(ground) if ground else tuple(v * .5 for v in C), 0)
    for i in range(n):
        m = bmesh.new(); bmesh.ops.create_icosphere(m, subdivisions=1, radius=1); s = size * (.6 + .8 * r.random()); a = r.random() * 6.3; m.transform(Matrix.Translation((r.random(), r.random(), s * .2)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Diagonal((s * (1 + .4 * r.random()), s, s * .6, 1)))
        for f in m.faces: f.smooth = True
        b.add(m, vary(C, r, amp))
    return b
def cobbles(c, n=11):
    b, r, C = Bed(), random.Random(8), lin(c); b.box(-.1, -.1, 1.1, 1.1, -.012, lin('#8b857c'), 0)
    for j in range(n):
        for i in range(n):
            w = 1 / n; x, y = (i + .5 + (j % 2) * .5 + (r.random() - .5) * .14) * w, (j + .5 + (r.random() - .5) * .14) * w; a, d = w * (.44 + .03 * r.random()), w * (.42 + .04 * r.random()); b.box(x - a, y - d, x + a, y + d, .008 * r.random(), vary(C, r, .12), .017, h=.05, seg=3)
    return b
def blades(greens, n, l, base, rows=0):
    b, r = Bed(), random.Random(2); b.box(-.1, -.1, 1.1, 1.1, 0, lin(base), 0); G = [lin(g) for g in greens]
    for i in range(n):
        x, y = r.random(), r.random()
        if rows: x = (round(x * rows - .5) + .5 + r.gauss(0, .17)) / rows
        a = r.random() * 6.3; s = l * (.5 + r.random()); w = s * .16; e = Vector((math.cos(a), math.sin(a), 0)); o = Vector((-e.y, e.x, 0)); p = Vector((x, y, r.random() * .01)); m = bmesh.new(); m.faces.new([m.verts.new(v) for v in (p - o * w, p + e * s * .6 - o * w * .7 + Vector((0, 0, s * .5)), p + e * s + Vector((0, 0, s * .45)), p + e * s * .6 + o * w * .7 + Vector((0, 0, s * .5)), p + o * w)]); b.add(m, vary(r.choice(G), r, .12))
    return b
def foliage(c, n=2300, size=.05):
    """Folded leaves lying over each other like roof tiles, for the skin of tree crowns."""
    b, r, C = Bed(), random.Random(12), lin(c); b.box(-.1, -.1, 1.1, 1.1, -.03, tuple(v * .22 for v in C), 0)
    for i in range(n):
        k = i / n; a = r.random() * 6.283; e = Vector((math.cos(a), math.sin(a), 0)); o = Vector((-e.y, e.x, 0)); l = size * (.75 + .5 * r.random()); w = l * .36; up = Vector((0, 0, 1)); p = Vector((r.random(), r.random(), k * .055)); t = (r.random() - .5) * .7; q = lambda u, v, z: p + e * l * u + o * w * v + up * (l * u * t + z * l)
        m = bmesh.new(); V = [m.verts.new(x) for x in (q(0, 0, 0), q(.32, 1, .10), q(.72, .72, .08), q(1, 0, -.02), q(.72, -.72, .08), q(.32, -1, .10), q(.5, 0, 0))]
        for f in ((0, 6, 1), (1, 6, 2), (2, 6, 3), (3, 6, 4), (4, 6, 5), (5, 6, 0)): m.faces.new([V[x] for x in f])
        m.normal_update()
        for f in m.faces:
            if f.normal.z < 0: f.normal_flip()
        b.add(m, vary(tuple(v * (.5 + .5 * k) for v in C), r, .16))
    return b
def grid(cx, cy, c, frame):
    b = Bed(); b.box(-.1, -.1, 1.1, 1.1, 0, lin('#8fa0b4'), 0); C = lin(c); r = random.Random(1)
    for j in range(cy):
        for i in range(cx): b.box((i + .06) / cx, (j + .05) / cy, (i + .94) / cx, (j + .95) / cy, .003, vary(C, r, .05), .0015)
    [b.box(*q, .012, lin(frame), .002) for q in ((-.012, -.1, .012, 1.1), (-.1, -.012, 1.1, .012))]; return b
def field(c, seed, amp, power=1.4, lo=1, hi=90): b = Bed(); b.sheet((fbm(seed, power, lo, hi) - .5) * amp, lin(c), 160); return b
def wave(c, n, a): b = Bed(); x = np.arange(S) / S; b.sheet(np.tile(np.sin(x * 2 * np.pi * n) * a, (S, 1)), lin(c), 192); return b

# builder, roughness, grain strength, contact shade strength, extra tone noise
DEF = {
    'plain': (lambda: field('#ffffff', 1, 0), .55, 0, 0, 0), 'brick_red': (lambda: bricks(8, 26, '#b9603f', '#d6c8b6', dark=.05), .84, .05, .8, .05), 'brick_yellow': (lambda: bricks(8, 26, '#d8ad69', '#e6dccb'), .84, .05, .7, .05), 'brick_dark': (lambda: bricks(8, 26, '#6b5450', '#a89d94', dark=.12), .82, .05, .7, .05), 'brick_white': (lambda: bricks(8, 26, '#efeae0', '#ddd6ca', amp=.05), .8, .03, .7, .03),
    'plaster': (lambda: field('#f3f1ec', 21, .006, .9, 8, 200), .88, .035, .2, .035), 'concrete': (lambda: slabs('#cdcac3', 2, 2, amp=.03, gap=.007, bev=.002), .82, .05, .7, .07), 'stone': (lambda: slabs('#dcd3c0', 3, 6, .5, .007, .09, '#b9ae9b', .006, .5), .84, .05, .8, .05), 'slate': (lambda: shingle('#76828f'), .62, .05, .8, .04), 'seam': (lambda: ribs('#e8eaec', 6), .42, .015, .8, .03), 'corrugated': (lambda: wave('#e4e6e8', 14, .012), .48, .02, .9, .04),
    'tile_red': (lambda: pantile('#d06f49'), .74, .05, .8, .05), 'tile_brown': (lambda: pantile('#94614a'), .74, .05, .8, .05), 'tile_light': (lambda: pantile('#dcd8ce'), .74, .04, .8, .04), 'wood_warm': (lambda: planks('#cf9359'), .66, .05, .9, .05), 'wood_grey': (lambda: planks('#b9b1a5'), .74, .05, .9, .05),
    'asphalt': (lambda: field('#777d84', 23, .010, .55, 20, 250), .9, .09, .4, .05), 'pavers': (lambda: slabs('#dbd6cc', 6, 9, .5, .005, .055, '#b8b2a6', .003), .8, .035, .8, .03), 'grass': (lambda: blades(('#7fae4f', '#8fbc5c', '#6f9f47', '#9cc566'), 11000, .034, '#6f9c49'), .95, .03, .25, .04), 'gravel': (lambda: pebbles('#c9c2b5', 2600, .012), .9, .04, .8, .04), 'bark': (lambda: planks('#7a5f48', 14, .25), .9, .12, 1, .1),
    'solar': (lambda: grid(6, 10, '#23467a', '#dfe4e8'), .2, .01, .4, .02), 'cobble': (lambda: cobbles('#b9b2a7'), .78, .05, .9, .04), 'sand': (lambda: field('#ecd6a6', 25, .012, 1.1, 3, 120), .95, .05, .5, .05), 'crops': (lambda: blades(('#a9b356', '#c4bb63', '#8fa64c'), 9000, .034, '#9a7b52', 12), .95, .03, .6, .05), 'panel': (lambda: slabs('#dedad1', 2, 2, amp=.035, gap=.012, bev=.004), .84, .04, .8, .06), 'alu': (lambda: slabs('#e3e6e8', 3, 2, amp=.025, gap=.008, bev=.003, joint='#6f767c'), .34, .012, .8, .02),
    'lomb': (lambda: foliage('#f4f4f4'), .8, .02, .85, .05),
}


def scene():
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles; c.samples = 24; c.use_denoising = True; c.max_bounces = 0; s.render.resolution_x = s.render.resolution_y = S; s.view_settings.view_transform = 'Raw'; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_depth = '16'; s.render.threads_mode = 'FIXED'; s.render.threads = 1; s.world = bpy.data.worlds.new('w'); s.world.node_tree.nodes['Background'].inputs[1].default_value = 0; s.cycles.pixel_filter_type = 'BOX'; s.cycles.use_light_tree = False
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1; cam.location = (.5, .5, 2); s.collection.objects.link(cam); s.camera = cam; return s


def job(name):
    from PIL import Image
    s = scene(); fn, rough, grain, shade, tone = DEF[name]; bed = fn(); me = bpy.data.meshes.new(name); bed.bm.to_mesh(me); o = bpy.data.objects.new(name, me); s.collection.objects.link(o); m = bpy.data.materials.new('m'); me.materials.append(m); t = m.node_tree; n, l = t.nodes, t.links; n.clear(); out, em = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeEmission'); l.new(em.outputs[0], out.inputs[0])
    at = n.new('ShaderNodeAttribute'); at.attribute_name = 'c'; geo = n.new('ShaderNodeNewGeometry'); ad = n.new('ShaderNodeVectorMath'); ad.operation = 'MULTIPLY_ADD'; ad.inputs[1].default_value = ad.inputs[2].default_value = (.5, .5, .5); l.new(geo.outputs['Normal'], ad.inputs[0]); sep = n.new('ShaderNodeSeparateXYZ'); l.new(geo.outputs['Position'], sep.inputs[0]); hg = n.new('ShaderNodeMath'); hg.operation = 'MULTIPLY_ADD'; hg.inputs[1].default_value = 6; hg.inputs[2].default_value = .5; l.new(sep.outputs[2], hg.inputs[0]); R = {}; s.cycles.samples = 9; s.cycles.use_denoising = False
    for k, src in (('col', at.outputs['Color']), ('h', hg.outputs[0]), ('nor', ad.outputs[0])):
        for q in list(em.inputs[0].links): l.remove(q)
        l.new(src, em.inputs[0]); p = f'/tmp/tile-{os.getpid()}-{k}.png'; s.render.filepath = p; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(p); im.colorspace_settings.name = 'Non-Color'; a = np.array(im.pixels[:], np.float32).reshape(S, S, 4)[::-1, :, :3]; bpy.data.images.remove(im); os.remove(p); R[k] = a
    hgt = (R['h'][..., 0] - .5) / 6; F = np.fft.fft2(hgt); w2 = np.add.outer(np.fft.fftfreq(S) ** 2, np.fft.fftfreq(S) ** 2); occ = sum(np.clip((np.real(np.fft.ifft2(F * np.exp(-2 * (math.pi * sg) ** 2 * w2))) - hgt) * k, 0, 1) for sg, k in ((3, 55), (9, 26)))   # how far a point lies below its surroundings
    R['ao'] = np.clip(1 - occ, .15, 1)[..., None]
    seed = sum(map(ord, name)); st = (.12, 1) if name.startswith('wood') or name == 'bark' else (1, 1); g = fbm(seed, .5, 30, 256, st); f = fbm(seed + 1, 1.5, 1, 30, st if st != (1, 1) else (1, 1))
    c = R['col'] * (1 - shade * (1 - np.clip(R['ao'][..., :1], 0, 1))) * (1 + (g[..., None] - .5) * grain * 5) * (1 + (f[..., None] - .5) * tone * 4); c = np.clip(c, 0, 1); c = np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
    nn = R['nor'] * 2 - 1; dx, dy = (np.roll(g, -1, 1) - np.roll(g, 1, 1)) * grain * 5, (np.roll(g, 1, 0) - np.roll(g, -1, 0)) * -grain * 5; nx, ny = np.clip(nn[..., 0] * .8 - dx, -.95, .95), np.clip(nn[..., 1] * .8 + dy, -.95, .95)
    return name, (c * 255).astype(np.uint8), (np.dstack([nx * .5 + .5, ny * .5 + .5, np.clip(rough + (f - .5) * .12, 0, 1)]) * 255).astype(np.uint8)


if __name__ == '__main__':
    from PIL import Image
    if not sys.argv[1:] or 'lomb' in sys.argv[1:]:                        # crown skin: brightness, normal.xy
        _, c, q = job('lomb'); g = c.mean(2); g = np.clip((g - g.mean()) / (g.std() + 1e-6) * 44 + 168, 30, 255); Image.fromarray(np.dstack([g, q[..., 0], q[..., 1]]).astype(np.uint8)).resize((256, 256), Image.LANCZOS).save(OUT + '/lomb.webp', quality=84, method=6); print('lomb', os.path.getsize(OUT + '/lomb.webp') // 1024, 'KB')
        if sys.argv[1:] == ['lomb']: sys.exit()
    names = sys.argv[1:] or LAYERS; col, nr = np.zeros((S * len(LAYERS), S, 3), np.uint8), np.zeros((S * len(LAYERS), S, 3), np.uint8)
    if sys.argv[1:]: col[:] = np.asarray(Image.open(OUT + '/col.webp').convert('RGB')); nr[:] = np.asarray(Image.open(OUT + '/nr.webp').convert('RGB'))
    with ProcessPoolExecutor(4) as ex:
        for n, c, q in ex.map(job, names): i = LAYERS.index(n); col[i * S:(i + 1) * S] = c; nr[i * S:(i + 1) * S] = q
    Image.fromarray(col).save(OUT + '/col.webp', quality=82, method=5); Image.fromarray(nr).save(OUT + '/nr.webp', quality=84, method=5); print('col', os.path.getsize(OUT + '/col.webp') // 1024, 'KB  nr', os.path.getsize(OUT + '/nr.webp') // 1024, 'KB')
