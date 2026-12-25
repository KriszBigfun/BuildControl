"""Undergrowth: grasses, ferns, reeds, wild flowers and wheat, modelled blade by blade and photographed onto cards with a cut-out.

Writes game/src/assets/fu.webp: 4 x 2 cards of 256 px, colour + alpha. Order: KINDS.
Usage:  python -m modern.growth
"""
import math, os, random, sys
import bpy, bmesh, numpy as np
from mathutils import Vector
from .forest import stage, stick
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'game', 'src', 'assets'); KINDS = ['pazsit', 'magas', 'pafrany', 'nad', 'pipacs', 'buza', 'kek', 'lapu']; S = 256; V = lambda x, y, z: Vector((x, y, z))


class Bed:
    def __init__(s): s.bm = bmesh.new(); s.lay = s.bm.loops.layers.float_color.new('c')
    def face(s, P, c, top=None):
        f = s.bm.faces.new([s.bm.verts.new(p) for p in P]); lo, hi = min(p.z for p in P), max(p.z for p in P)
        for l in f.loops: k = (l.vert.co.z - lo) / max(1e-5, hi - lo) if top else 0; l[s.lay] = (*[a + ((top or c)[i] - a) * k for i, a in enumerate(c)], 1)
    def blade(s, p, lean, h, w, c, tip, bend=1.0, n=5):
        """A blade that rises, then bows over in the direction it leans."""
        t = Vector((-lean.y, lean.x, 0)); t = t.normalized() if t.length > 1e-5 else V(1, 0, 0); t = (t + V(.8, 0, 0)).normalized(); P = [p + lean * (u ** 1.8) * bend + V(0, 0, h * (u - .18 * bend * lean.length * u ** 3)) for u in (i / n for i in range(n + 1))]
        for i in range(n):
            a, b = 1 - (i / n) ** 1.6, 1 - ((i + 1) / n) ** 1.6; m = lambda u: tuple(c[k] + (tip[k] - c[k]) * u for k in range(3)); Q = [P[i] - t * w * a, P[i] + t * w * a, P[i + 1] + t * w * b, P[i + 1] - t * w * b]
            if b < .02: Q = Q[:3]
            s.face(Q, m(i / n), m((i + 1) / n))
    def leaflet(s, p, d, l, w, c):
        t = d.cross(V(0, 1, 0)).normalized(); s.face([p, p + d * l * .35 + t * w, p + d * l, p + d * l * .35 - t * w], c)
    def flower(s, p, r, c, eye, petals, rnd, tilt=.5):
        n = V((rnd.random() - .5) * tilt, -.75, .65).normalized(); a = n.orthogonal().normalized(); b = n.cross(a)
        for i in range(petals): q = 6.283 * i / petals; d = a * math.cos(q) + b * math.sin(q); t = a * -math.sin(q) + b * math.cos(q); w = r * 3.0 / petals; k = .8 + .4 * rnd.random(); s.face([p, p + d * r * .55 + t * w - n * r * .1, p + d * r + n * r * .14, p + d * r * .55 - t * w - n * r * .1], tuple(v * k for v in c))
        s.face([p + n * .006 + (a * math.cos(6.283 * i / 7) + b * math.sin(6.283 * i / 7)) * r * .27 for i in range(7)], eye)


def grow(kind):
    r = random.Random(KINDS.index(kind) + 21); B = Bed(); u = r.random; g = lambda k=1.: tuple(v * k * (.75 + .5 * u()) for v in (.115, .205, .040)); dry = (.42, .36, .15)
    def grass(n, h, w, spread=.42, c=1., lean=.30, tip=1.5):
        for _ in range(n): x = (u() - .5) * 2 * spread; q = 1 - .5 * abs(x / .5) ** 2; H = h * q * (.55 + .5 * u()); k = g(c); B.blade(V(x, (u() - .5) * .3, 0), V((u() - .5) * 2 * lean + x * .25, (u() - .5) * .2, 0), H, w * (.7 + .6 * u()), tuple(v * .5 for v in k), tuple(min(1, v * tip) for v in k))
    if kind == 'pazsit': grass(170, .80, .012, .46, 1.05, .34)
    elif kind == 'magas':
        grass(120, .74, .011, .42, .95, .30)
        for _ in range(26):                                                      # seed heads
            x = (u() - .5) * .74; h = .70 + .28 * u(); l = V((u() - .5) * .26, 0, 0); p = V(x, (u() - .5) * .2, 0); e = p + l + V(0, 0, h); stick(B.bm, p, e, .0035, .002, 3)
            for j in range(16): t = j / 16; B.leaflet(e - (l * .3 + V(0, 0, h * .30)) * t, V((u() - .5) * 1.5, 0, 1).normalized(), .035, .006, tuple(v * (.8 + .5 * u()) for v in (.36, .32, .15)))
    elif kind == 'pafrany':
        for i in range(13):
            a = (i - 6) / 6 * 1.22 + (u() - .5) * .1; L = .92 - .26 * abs(a / 1.2) + .06 * u(); k = tuple(v * (.7 + .5 * u()) for v in (.075, .185, .035)); y = (u() - .5) * .4; P = [V(math.sin(a) * L * .62 * t ** .9, y * t, L * (math.cos(a * .72) * t - .34 * t ** 2.6)) for t in (j / 24 for j in range(25))]
            for j in range(24):
                d = (P[j + 1] - P[j]).normalized(); stick(B.bm, P[j], P[j + 1], .004, .003, 3); t = j / 24; w = .17 * math.sin(math.pi * min(1, .16 + t * .86)) ** .8
                for o in (-1, 1): s = d.cross(V(0, 1, 0)).normalized() * o; B.leaflet(P[j], (s + d * .55 + V(0, (u() - .5) * .5, -.12)).normalized(), w, .011 + .004 * u(), tuple(v * (.75 + .5 * u()) * (.7 + .5 * t) for v in k))
    elif kind == 'nad':
        for _ in range(46): x = (u() - .5) * .78; k = tuple(v * (.7 + .6 * u()) for v in ((.15, .21, .055) if u() < .7 else (.33, .29, .12))); B.blade(V(x, (u() - .5) * .3, 0), V((u() - .5) * .26 + x * .1, 0, 0), .62 + .34 * u(), .0085, tuple(v * .5 for v in k), k)
        for _ in range(9):
            x = (u() - .5) * .66; h = .74 + .2 * u(); l = V((u() - .5) * .08, 0, 0); p = V(x, (u() - .5) * .2, 0); e = p + l + V(0, 0, h); n0 = len(B.bm.faces); stick(B.bm, p, e, .004, .003, 4); B.bm.faces.ensure_lookup_table()
            n1 = len(B.bm.faces); stick(B.bm, e - V(0, 0, .15), e - V(0, 0, .03), .0125, .0125, 8); B.bm.faces.ensure_lookup_table()
            for f in B.bm.faces[n1:]:
                for q in f.loops: q[B.lay] = (.115, .055, .022, 1)
    elif kind in ('pipacs', 'kek'):
        grass(95, .60, .010, .43, .9, .30)
        for i in range(30):
            x = (u() - .5) * .8; h = .42 + .5 * u(); l = V((u() - .5) * .16, -.05, 0); p = V(x, (u() - .5) * .3, 0); e = p + l + V(0, 0, h); stick(B.bm, p, e, .0035, .0025, 3)
            if kind == 'pipacs': (B.flower(e, .042, (.62, .035, .02), (.02, .015, .015), 5, r) if i % 3 else B.flower(e, .034, (.80, .80, .74), (.72, .42, .03), 11, r))
            elif i % 3: B.flower(e, .032, (.10, .14, .62), (.16, .08, .36), 9, r)
            else:
                for j in range(14): B.leaflet(e - V((u() - .5) * .03, 0, .16 * j / 14), V((u() - .5) * 2, -.3, .7).normalized(), .030, .010, tuple(v * (.7 + .6 * u()) for v in (.34, .12, .50)))
    elif kind == 'buza':
        for _ in range(110):
            x = (u() - .5) * .92; h = .52 + .20 * u(); l = V((u() - .5) * .12, 0, 0); p = V(x, (u() - .5) * .35, 0); e = p + l + V(0, 0, h); c = tuple(v * (.75 + .45 * u()) for v in (.60, .43, .135)); n0 = len(B.bm.faces); stick(B.bm, p, e, .0035, .0025, 3); B.bm.faces.ensure_lookup_table()
            for f in B.bm.faces[n0:]:
                for q in f.loops: q[B.lay] = (*[v * (.45 + .4 * q.vert.co.z / h) for v in c], 1)
            if u() < .5: B.blade(p + (e - p) * .5, V((u() - .5) * .4, 0, 0), .22, .006, tuple(v * .8 for v in c), c)
            for j in range(9):
                for o in (-1, 1): q = e + V(o * .004, 0, -.02 + .016 * j); d = V(o * .42 + l.x, 0, 1).normalized(); B.leaflet(q, d, .034, .0075, tuple(v * (.85 + .4 * u()) for v in (.68, .47, .15))); B.face([q, q + d * .10 + V(.0016, 0, 0), q + d * .10 - V(.0016, 0, 0)], (.72, .54, .22))
    else:
        grass(60, .34, .010, .44, .9, .30)
        for i in range(34):
            a = (u() - .5) * 2.6; L = .18 + .30 * u(); p = V((u() - .5) * .62, (u() - .5) * .3, 0); d = V(math.sin(a), (u() - .5) * .6, .35 + abs(math.cos(a)) * .7).normalized(); e = p + d * L; c = tuple(v * (.7 + .6 * u()) for v in (.10, .20, .045)); stick(B.bm, p, e, .004, .003, 3); t = V(-d.z, -.35, d.x).normalized(); w = .055 + .035 * u(); l = .13 + .07 * u()
            rim = [(0, 0), (.15, .8), (.45, 1), (.8, .6), (1, 0)]; m = [e + d * l * x for x, _ in rim]
            for o in (-1, 1):
                for j in range(4): A = [m[j], m[j] + (t * o * w + V(0, -.02, .015)) * rim[j][1], m[j + 1] + (t * o * w + V(0, -.02, .015)) * rim[j + 1][1], m[j + 1]]; B.face([q for k, q in enumerate(A) if k == 0 or (q - A[k - 1]).length > 1e-6][:4 if 0 < j < 3 else 3] if j in (0, 3) else A, tuple(v * (1.12 if o > 0 else .85) for v in c))
    for f in B.bm.faces:                                                         # bare stems: green
        for q in f.loops:
            if min(q[B.lay][:3]) > .99: q[B.lay] = (.12, .18, .05, 1)
    return B.bm


def card(kind):
    s, cam = stage(S, S, 64); bm = grow(kind); me = bpy.data.meshes.new('g'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('g', me); s.collection.objects.link(o)
    m = bpy.data.materials.new('m'); t = m.node_tree; n, l = t.nodes, t.links; n.clear(); at = n.new('ShaderNodeVertexColor'); at.layer_name = 'c'; df = n.new('ShaderNodeBsdfDiffuse'); tr = n.new('ShaderNodeBsdfTranslucent'); mx = n.new('ShaderNodeMixShader'); mx.inputs[0].default_value = .35; out = n.new('ShaderNodeOutputMaterial'); l.new(at.outputs[0], df.inputs[0]); l.new(at.outputs[0], tr.inputs[0]); l.new(df.outputs[0], mx.inputs[1]); l.new(tr.outputs[0], mx.inputs[2]); l.new(mx.outputs[0], out.inputs[0]); me.materials.append(m)
    bpy.ops.mesh.primitive_plane_add(size=6); f = bpy.context.object; f.is_holdout = True
    cam.data.ortho_scale = 1.0; e = math.radians(8); cam.location = (0, -6 * math.cos(e), .5 + 6 * math.sin(e)); cam.rotation_euler = (math.pi / 2 - e, 0, 0); f.location.z = -.02
    p = f'/tmp/fu-{os.getpid()}.png'; s.render.filepath = p; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(p); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'; a = np.array(im.pixels[:], np.float32).reshape(S, S, 4)[::-1]; os.remove(p)
    from .forest import bleed
    al = a[..., 3:]; c = np.where(al > .02, a[..., :3] / np.maximum(al, .02), 0) if a[..., :3].max() <= al.max() and False else a[..., :3]; b = bleed(np.dstack([c, al]), 14); c = np.clip(b[..., :3], 0, 1); mean = c[al[..., 0] > .5].mean(0); c = np.where(b[..., 3:] > .4, c, np.where(np.abs(c - .5).sum(-1, keepdims=True) < 1e-6, mean, c)); c = np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055); return np.dstack([c, b[..., 3]])


if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor; from PIL import Image
    with ProcessPoolExecutor(4) as ex: A = list(ex.map(card, KINDS))
    I = np.vstack([np.hstack(A[:4]), np.hstack(A[4:])]); Image.fromarray((np.clip(I, 0, 1) * 255).astype(np.uint8), 'RGBA').save(f'{OUT}/fu.webp', quality=86, method=6, exact=True); print('fu', os.path.getsize(f'{OUT}/fu.webp') // 1024, 'KB')
