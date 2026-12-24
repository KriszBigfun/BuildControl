"""Trees and bushes: sculpted crowns (merged blobs, voxel remesh, decimate) with leaf sprays along the outline, three levels of detail.
Writes game/src/assets/trees.bin.gz and leaf.webp.   python -m modern.forest"""
import gzip, json, math, os, random, struct, sys
import bpy
import bmesh
import numpy as np
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', '..', 'game', 'src', 'assets')

# name: height, trunk radius, blobs(rng) -> [(x, y, z, r, squash)], number of leaf sprays per level, spray size
def oak(r, H=10.5, R=3.7, n=11, flat=.78):
    B = [(0, 0, H * .60, R * .72, .95)]
    for i in range(n): a = i * 2.4 + r.random() * .6; q = R * (.50 + .16 * r.random()); z = H * (.47 + .34 * (i % 3) / 2 + .05 * r.random()); s = R * (.42 + .16 * r.random()) * (1 - .15 * (i % 3 == 2)); B.append((math.cos(a) * q * (1 - .28 * (i % 3 == 2)), math.sin(a) * q * (1 - .28 * (i % 3 == 2)), z, s, flat))
    return B
def ball(r, H=7.2, R=2.2): return [(0, 0, H * .62, R * .85, 1.12)] + [(math.cos(i * 2.4) * R * .46, math.sin(i * 2.4) * R * .46, H * (.5 + .28 * (i % 3) / 2), R * (.5 + .12 * r.random()), 1) for i in range(7)]
def birch(r, H=11, R=1.9): return [(math.cos(i * 2.4) * R * .42 * (1 - i / 16), math.sin(i * 2.4) * R * .42 * (1 - i / 16), H * (.36 + .054 * i), R * (.60 - .026 * i) * (.92 + .2 * r.random()), 1.1) for i in range(11)]
def bush(r, H=1.8, R=1.35): return [(0, 0, H * .45, R * .7, .85)] + [(math.cos(i * 1.26) * R * .52, math.sin(i * 1.26) * R * .52, H * (.30 + .2 * r.random()), R * (.42 + .14 * r.random()), .9) for i in range(5)]
KIND = {'oak': (oak, .30, (64, 20, 0), 1.0), 'ball': (ball, .16, (44, 14, 0), .72), 'fir': (None, .2, (0, 0, 0), .8), 'bush': (bush, 0, (22, 8, 0), .5), 'oak2': (lambda r: oak(r, 9.2, 4.3, 14, .66), .34, (72, 22, 0), 1.0), 'birch': (birch, .13, (52, 16, 0), .74)}
FACES = {'oak': (900, 260, 72), 'ball': (560, 170, 52), 'bush': (240, 84, 30), 'oak2': (1000, 280, 80), 'birch': (620, 190, 56)}


def crown(name, blobs, faces):
    """One closed skin around all blobs, lumpy like foliage, reduced to `faces` triangles."""
    bm = bmesh.new()
    for i, (x, y, z, s, k) in enumerate(blobs):
        t = bmesh.new(); bmesh.ops.create_icosphere(t, subdivisions=4, radius=1)
        for v in t.verts: v.co = Vector((x, y, z)) + Vector((v.co.x, v.co.y, v.co.z * k)) * s * (1 + .13 * noise.noise(v.co * 2.1 + Vector((i * 3.1, 0, 0))) + .07 * noise.noise(v.co * 5.2 + Vector((0, i * 1.7, 0))))
        me = bpy.data.meshes.new('t'); t.to_mesh(me); bm.from_mesh(me); t.free()
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); size = max(v.co.length for v in me.vertices)
    m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = size / 58; m = o.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = 2; m = o.modifiers.new('d', 'DECIMATE'); dg = bpy.context.evaluated_depsgraph_get(); n = sum(len(p.vertices) - 2 for p in o.evaluated_get(dg).data.polygons); m.ratio = min(1, faces / n); bpy.context.view_layer.update()
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); b = bmesh.new(); b.from_mesh(e); bmesh.ops.triangulate(b, faces=b.faces[:]); b.normal_update(); bpy.data.objects.remove(o); return b


def fir(level):
    """Drooping skirts, one above the other."""
    bm = bmesh.new(); H, n, tiers = 12, (18, 11, 7)[level], (7, 6, 4)[level]
    for t in range(tiers):
        u = t / tiers; z0 = 1.5 + u * (H - 2.2); R = 2.55 * (1 - u) ** .86 + .28; h = (H - z0) * .48 + .75; top = bm.verts.new((0, 0, min(H, z0 + h))); rim = []; mid = []
        for k in range(n):
            a = 2 * math.pi * (k + t * .5) / n; w = 1 + (.13 if k % 2 else -.10) * (level < 2); rim.append(bm.verts.new((math.cos(a) * R * w, math.sin(a) * R * w, z0 - .30 * w))); mid.append(bm.verts.new((math.cos(a) * R * .56, math.sin(a) * R * .56, z0 + h * .36)))
        c = bm.verts.new((0, 0, z0 + .12))
        for k in range(n): q = (k + 1) % n; bm.faces.new((rim[k], rim[q], mid[q], mid[k])); bm.faces.new((mid[k], mid[q], top)); bm.faces.new((rim[q], rim[k], c))
    bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.normal_update(); return bm


def build(name):
    f, tr, cards, cs = KIND[name]; r = random.Random(name); out = []; full = None
    for lv in range(3):
        bm = fir(lv) if name == 'fir' else crown(name, f(random.Random(name)), FACES[name][lv]); V, N, S, UV, K, T = [], [], [], [], [], []
        tree = BVHTree.FromBMesh(bm); lo, hi = min(v.co.z for v in bm.verts), max(v.co.z for v in bm.verts); reach = (hi - lo) * .5; c = Vector((0, 0, lo * .45 + hi * .55))
        def ao(p, n, k=36):
            t = n.orthogonal().normalized(); b = n.cross(t); q = 0
            for i in range(k):
                h = math.sqrt((i + .5) / k); d = (t * math.cos(2.4 * i) + b * math.sin(2.4 * i)) * h + n * math.sqrt(1 - h * h); hit = tree.ray_cast(p + n * .02, d, reach); q += 0 if hit[0] is None else 1 - .6 * hit[3] / reach; q += .5 * max(0, -d.z)
            return max(.12, 1 - q / k * 1.05)
        def shade(p, n): u = (p.z - lo) / (hi - lo); return max(.1, min(1, ao(p, n) * (.62 + .42 * u)))
        bm.verts.ensure_lookup_table(); at = []
        for v in bm.verts: n = (v.normal * .72 + (v.co - c).normalized() * .42).normalized(); at.append(len(V)); V.append(v.co[:]); N.append(n[:]); S.append(shade(v.co, v.normal)); UV.append((0, 0)); K.append(1)
        T += [[at[v.index] for v in q.verts] for q in bm.faces]; areas = [q.calc_area() for q in bm.faces]; bm.faces.ensure_lookup_table()
        for i in range(cards[lv]):                                       # leaf sprays standing off the skin
            q = bm.faces[r.choices(range(len(areas)), areas)[0]]; w = [r.random() for _ in q.verts]; s = sum(w); p = sum((v.co * (a / s) for v, a in zip(q.verts, w)), Vector()); n = q.normal.copy()
            if n.z < -.55: continue
            t = n.orthogonal().normalized(); a = r.random() * 6.28; t = (t * math.cos(a) + n.cross(t) * math.sin(a)); up = (n * .75 + t.cross(n) * .5).normalized(); z = cs * (1.0 if lv == 0 else 1.45) * (.8 + .5 * r.random()); sh = min(1, shade(p, n) * 1.06 + .03); b = len(V); m = (n * .7 + (p - c).normalized() * .5).normalized()
            for i2, j2 in ((-1, -1), (1, -1), (1, 1), (-1, 1)): V.append((p - n * z * .25 + t * i2 * z + up * (j2 * z * .9 + z * .35))[:]); N.append(m[:]); S.append(sh * (.86 if j2 < 0 else 1.06)); UV.append(((i2 + 1) / 2, (j2 + 1) / 2)); K.append(2)
            T += [[b, b + 1, b + 2], [b, b + 2, b + 3]]
        if tr:                                                          # trunk and three limbs
            n = (8, 5, 3)[lv]; top = lo + (hi - lo) * (.45 if name != 'fir' else .9); limbs = [((0, 0, -.1), (0, 0, top), tr, tr * .5)] + ([((0, 0, lo * .72), (math.cos(a) * 1.5 * tr * 5, math.sin(a) * 1.5 * tr * 5, lo + (hi - lo) * .28), tr * .5, tr * .22) for a in (.4, 2.5, 4.6)] if lv == 0 and name not in ('fir', 'birch') else [])
            for p0, p1, r0, r1 in limbs:
                b = len(V); d = (Vector(p1) - Vector(p0)).normalized(); t = d.orthogonal().normalized(); w = d.cross(t)
                for k in range(n):
                    e = t * math.cos(2 * math.pi * k / n) + w * math.sin(2 * math.pi * k / n)
                    for p, q, s in ((p0, r0 * 1.15, .8), (p1, r1, .45)): V.append((Vector(p) + e * q)[:]); N.append(e[:]); S.append(s); UV.append((0, 0)); K.append(0)
                T += [t3 for k in range(n) for a, b2 in ((b + 2 * k, b + 2 * ((k + 1) % n)),) for t3 in ([a, b2, b2 + 1], [a, b2 + 1, a + 1])]
        out.append([np.array(x) for x in (V, N, S, UV, K, T)]); bm.free()
    return out


def leaves(path, S=512):
    """Two sprays, photographed from above: broad leaves and needles."""
    from . import studio as st
    from PIL import Image
    st.studio(24, ground=False, sun=(62, -40), power=2.6, fill=1.1, look='AgX - Base Contrast'); r = random.Random(4); bm = bmesh.new()
    for k in range(230):
        a, d = r.random() * 6.283, r.random() ** .55 * .84; p = Vector((math.cos(a) * d, math.sin(a) * d * .95, r.random() * .5)); l = .15 + r.random() * .07; w = l * .33; b = a + (r.random() - .5) * 2.2; x = Vector((math.cos(b), math.sin(b), -.25 + r.random() * .5)).normalized(); y = Vector((0, 0, 1)).cross(x).normalized(); z = x.cross(y)
        L = [p, p + x * l * .35 + y * w + z * .015, p + x * l * .75 + y * w * .7, p + x * l, p + x * l * .75 - y * w * .7, p + x * l * .35 - y * w + z * .015]; M = p + x * l * .5 - z * .02; q = [bm.verts.new(v) for v in L]; m = bm.verts.new(M)
        for i in range(6): bm.faces.new((q[i], q[(i + 1) % 6], m))
    me = bpy.data.meshes.new('l'); bm.to_mesh(me); o = bpy.data.objects.new('l', me); m = st.material('leaf#e9ecdf'); m.use_backface_culling = False; me.materials.append(m); s = bpy.context.scene; s.collection.objects.link(o)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.04; cam.location = (0, 0, 5); s.collection.objects.link(cam); s.camera = cam; s.render.resolution_x = s.render.resolution_y = S // 2; s.render.filepath = path + '.png'; bpy.ops.render.render(write_still=True)
    im = Image.open(path + '.png'); a = np.asarray(im).astype(float); al = a[..., 3:] / 255; rgb = np.where(al > .02, a[..., :3], 190); g = rgb.mean(2, keepdims=True); on = g[al > .5]; g = np.where(al > .02, np.clip((g - on.mean()) / (on.std() + 1e-6) * 34 + 186, 60, 255), 186); im = Image.fromarray(np.dstack([g, g, g, a[..., 3]]).astype(np.uint8)); im.save(path, quality=86, exact=True); os.remove(path + '.png'); print('leaf', os.path.getsize(path) // 1024, 'KB')


if __name__ == '__main__':
    if sys.argv[1:] == ['leaf']: leaves(os.path.join(OUT, 'leaf.webp')); sys.exit()
    bpy.ops.wm.read_factory_settings(use_empty=True); out = bytearray(); head = {}
    for n in KIND:
        L = build(n); head[n] = []
        for V, N, S, UV, K, T in L:
            while len(out) % 4: out += b'\0'
            k = float(np.abs(V).max()) / 32000; head[n].append([len(out), len(V), T.size, k]); out += np.round(V / k).astype('<i2').tobytes() + np.round(np.clip(N, -1, 1) * 127).astype('i1').tobytes() + np.round(np.clip(S, 0, 1) * 255).astype('u1').tobytes() + np.round(UV * 255).astype('u1').tobytes() + K.astype('u1').tobytes()
            while len(out) % 4: out += b'\0'
            out += T.astype('<u2').tobytes()
        print(n, [x[2] // 3 for x in head[n]], 'triangles', flush=True)
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); z = gzip.compress(struct.pack('<I', len(h)) + h + out, 9, mtime=0); open(os.path.join(OUT, 'trees.bin.gz'), 'wb').write(z); print('trees', len(z) // 1024, 'KB'); leaves(os.path.join(OUT, 'leaf.webp'))
