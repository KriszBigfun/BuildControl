"""Mesh builder, material library and facade system shared by every generator.

Units are metres, Z is up and every building faces -Y. A facade works in a local
frame: x runs along the wall (left to right seen from outside), y points INTO the
building and z is up.
"""
import math
import os
import random
import bpy
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEX = os.path.join(ROOT, "textures")

# texture set -> size in metres of one repeat
TILE = dict(brick_red=2.1, brick_yellow=2.1, brick_dark=2.1, plaster=4, concrete=5, stone=3.2, slate=3.2,
            seam=3, corrugated=2.4, tile_red=3.6, tile_brown=3.6, wood_warm=1.4, wood_grey=1.4, asphalt=6,
            pavers=3, grass=9, gravel=3, bark=1.2)

# plain materials: colour, roughness, metallic, ior, emission strength
FLAT = {
    "white": ((.82, .82, .80), .45, 0), "offwhite": ((.70, .66, .58), .55, 0), "frame_dark": ((.035, .037, .04), .4, .3),
    "frame_brown": ((.12, .062, .035), .5, 0), "frame_green": ((.05, .11, .085), .45, 0), "black": ((.015, .015, .016), .5, 0),
    "steel": ((.52, .53, .54), .32, 1), "steel_dark": ((.085, .086, .088), .5, .25), "copper": ((.27, .47, .40), .62, .25),
    "gold": ((.72, .50, .20), .3, 1), "rubber": ((.02, .02, .02), .85, 0), "chrome": ((.8, .8, .8), .12, 1),
    "paint_white": ((.78, .78, .75), .7, 0), "paint_yellow": ((.75, .52, .06), .7, 0), "red": ((.52, .035, .025), .35, 0),
    "blue": ((.035, .12, .34), .4, 0), "green": ((.05, .20, .10), .5, 0), "orange": ((.68, .22, .03), .5, 0),
    "soil": ((.075, .05, .034), .95, 0), "canvas_red": ((.45, .06, .05), .9, 0), "canvas_green": ((.06, .20, .13), .9, 0),
    "canvas_cream": ((.70, .62, .46), .9, 0), "manhole": ((.10, .10, .10), .5, .8), "tactile": ((.58, .43, .10), .85, 0),
    "leaf_a": ((.120, .215, .040), .6, 0), "leaf_b": ((.180, .280, .058), .6, 0), "leaf_c": ((.080, .155, .036), .6, 0),
    "pine": ((.045, .105, .045), .7, 0), "hedge": ((.050, .110, .026), .7, 0), "tire": ((.018, .018, .019), .8, 0),
    "car_red": ((.40, .016, .014), .28, .1), "car_blue": ((.025, .075, .21), .28, .3), "car_white": ((.76, .76, .75), .28, 0),
    "car_grey": ((.19, .20, .21), .28, .6), "car_black": ((.014, .014, .016), .2, .2), "car_yellow": ((.72, .46, .025), .3, 0),
    "bus_blue": ((.02, .13, .36), .3, 0), "pvc": ((.60, .61, .60), .5, 0), "skin": ((.5, .33, .24), .6, 0),
}
GLOW = {  # emission colour, day strength, night strength
    "lamp": ((1, .74, .42), .15, 26), "sign_warm": ((1, .66, .30), .5, 5), "sign_cool": ((.45, .75, 1), .5, 5),
    "sign_red": ((1, .10, .06), .5, 5), "tl_red": ((1, .04, .02), 4, 9), "tl_green": ((.05, 1, .30), 4, 9),
    "tl_amber": ((1, .45, .03), .05, .05), "head": ((1, .93, .80), .4, 14), "tail": ((1, .03, .02), .3, 5),
    "beacon": ((1, .05, .03), 1, 40), "strip": ((1, .82, .60), .1, 7),
}
GLASS = {  # atlas or colour, ior, roughness, tint, night strength
    "win_home": ("win_home", 1.9, .03, (1, 1, 1), 2.4), "win_office": ("win_office", 2.6, .03, (.62, .82, .95), 1.25),
    "win_bronze": ("win_office", 2.7, .03, (1.0, .74, .50), 1.25), "win_green": ("win_office", 2.4, .03, (.60, .95, .84), 1.25),
}
CLEAR = {"glass_rail": ((.50, .62, .62), .03, 2.0), "car_glass": ((.014, .018, .02), .03, 2.0), "water": ((.03, .20, .24), .04, 1.7)}
NIGHT = {"on": False}
_cache = {}


def _img(name, data):
    im = bpy.data.images.get(name) or bpy.data.images.load(os.path.join(TEX, name))
    im.colorspace_settings.name = "Non-Color" if data else "sRGB"
    return im


def material(key):
    """key is a FLAT/GLOW/GLASS/CLEAR name, a texture set, or 'set#rrggbb' (tinted)."""
    if key in _cache:
        return _cache[key]
    m = bpy.data.materials.new(key)
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    link, new = nt.links.new, nt.nodes.new

    def tex(name, data=False):
        t = new("ShaderNodeTexImage")
        t.image = _img(name, data)
        return t

    def tinted(img, rgb):
        mx = new("ShaderNodeMix")
        mx.data_type, mx.blend_type = "RGBA", "MULTIPLY"
        mx.inputs[0].default_value = 1
        link(img.outputs[0], mx.inputs[6])
        mx.inputs[7].default_value = (*rgb, 1)
        link(mx.outputs[2], b.inputs["Base Color"])

    if key in FLAT:
        c, r, me = FLAT[key]
        b.inputs["Base Color"].default_value = (*c, 1)
        b.inputs["Roughness"].default_value, b.inputs["Metallic"].default_value = r, me
        if key.startswith(("car_", "bus_")):
            b.inputs["Coat Weight"].default_value, b.inputs["Coat Roughness"].default_value = 1, .03
    elif key in GLOW:
        c, day, night = GLOW[key]
        b.inputs["Base Color"].default_value = (*[.25 + .6 * v for v in c], 1)
        b.inputs["Emission Color"].default_value = (*c, 1)
        b.inputs["Emission Strength"].default_value = night if NIGHT["on"] else day
    elif key in GLASS:
        atlas, ior, rough, tint, night = GLASS[key]
        tinted(tex(atlas + "_col.jpg"), tint)
        b.inputs["IOR"].default_value, b.inputs["Roughness"].default_value = ior, rough
        link(tex(atlas + "_emi.jpg").outputs[0], b.inputs["Emission Color"])
        b.inputs["Emission Strength"].default_value = night if NIGHT["on"] else .03
    elif key in CLEAR:
        c, r, ior = CLEAR[key]
        b.inputs["Base Color"].default_value = (*c, 1)
        b.inputs["Roughness"].default_value, b.inputs["IOR"].default_value = r, ior
        if key == "glass_rail":
            b.inputs["Alpha"].default_value = .32
    else:
        name, _, tint = key.partition("#")
        if name not in TILE:
            raise KeyError(f"unknown material {key!r}")
        col = tex(name + "_col.jpg")
        if tint:
            srgb = [int(tint[i:i + 2], 16) / 255 for i in (0, 2, 4)]
            tinted(col, [v ** 2.2 for v in srgb])
        else:
            link(col.outputs[0], b.inputs["Base Color"])
        nm = new("ShaderNodeNormalMap")
        link(tex(name + "_nrm.jpg", True).outputs[0], nm.inputs["Color"])
        link(nm.outputs[0], b.inputs["Normal"])
        sep = new("ShaderNodeSeparateColor")
        link(tex(name + "_orm.jpg", True).outputs[0], sep.inputs[0])
        link(sep.outputs[1], b.inputs["Roughness"])
        link(sep.outputs[2], b.inputs["Metallic"])
    _cache[key] = m
    return m


def set_night(on):
    NIGHT["on"] = on
    for key, m in _cache.items():
        s = m.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"]
        if key in GLOW:
            s.default_value = GLOW[key][2 if on else 1]
        elif key in GLASS:
            s.default_value = GLASS[key][4] if on else .03


class MB:
    """Collects polygons with world-scale UVs and bakes them into one mesh."""

    def __init__(self, name, seed=0):
        self.name, self.r = name, random.Random(seed)
        self.v, self.f, self.uv, self.mi, self.sm, self.mats = [], [], [], [], [], {}
        self.stack = [Matrix.Identity(4)]

    # transforms
    def at(self, x=0, y=0, z=0, rot=0):
        mb = self

        class Ctx:
            def __enter__(s):
                mb.stack.append(mb.stack[-1] @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(rot), 4, "Z"))
                return mb

            def __exit__(s, *a):
                mb.stack.pop()
        return Ctx()

    def face(self, pts, mat, uv=None, smooth=False):
        M = self.stack[-1]
        P = [M @ Vector(p) for p in pts]
        if uv is None:
            n = Vector((0, 0, 0))
            for a, b in zip(P, P[1:] + P[:1]):                    # Newell normal
                n += Vector(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
            if n.length < 1e-10:
                return
            n.normalize()
            s = 1 / TILE.get(mat.partition("#")[0], 1)
            if abs(n.z) > .98:
                uv = [(p.x * s, p.y * s) for p in P]
            else:
                t = Vector((-n.y, n.x, 0)).normalized()
                w = n.cross(t)
                uv = [(p.dot(t) * s, p.dot(w) * s) for p in P]
        i = len(self.v)
        self.v += [tuple(p) for p in P]
        self.f.append(tuple(range(i, i + len(P))))
        self.uv += [c for q in uv for c in q]
        self.mi.append(self.mats.setdefault(mat, len(self.mats)))
        self.sm.append(smooth)

    def box(self, x0, y0, z0, x1, y1, z1, mat, skip="", top=None):
        """skip: any of b(ottom) t(op) f(ront -y) k(back +y) l(eft) r(ight)."""
        a = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
        for k, idx in dict(b=(3, 2, 1, 0), t=(4, 5, 6, 7), f=(0, 1, 5, 4), k=(2, 3, 7, 6), l=(3, 0, 4, 7), r=(1, 2, 6, 5)).items():
            if k not in skip:
                self.face([a[i] for i in idx], top if (k == "t" and top) else mat)

    def cbox(self, cx, cy, z0, sx, sy, sz, mat, **k):
        self.box(cx - sx / 2, cy - sy / 2, z0, cx + sx / 2, cy + sy / 2, z0 + sz, mat, **k)

    def prism(self, poly, z0, z1, mat, top=None, bottom=False):
        """Vertical extrusion of a CCW polygon."""
        for a, b in zip(poly, poly[1:] + poly[:1]):
            self.face([(*a, z0), (*b, z0), (*b, z1), (*a, z1)], mat)
        self.face([(*p, z1) for p in poly], top or mat)
        if bottom:
            self.face([(*p, z0) for p in reversed(poly)], mat)

    def cyl(self, x, y, z0, z1, r0, mat, r1=None, n=16, cap=True, smooth=True):
        r1 = r0 if r1 is None else r1
        c = [(math.cos(2 * math.pi * i / n), math.sin(2 * math.pi * i / n)) for i in range(n)]
        s = 1 / TILE.get(mat.partition("#")[0], 1)
        per = 2 * math.pi * max(r0, r1) * s
        h = math.hypot(z1 - z0, r1 - r0) * s
        for i in range(n):
            a, b = c[i], c[(i + 1) % n]
            q = [(x + a[0] * r0, y + a[1] * r0, z0), (x + b[0] * r0, y + b[1] * r0, z0),
                 (x + b[0] * r1, y + b[1] * r1, z1), (x + a[0] * r1, y + a[1] * r1, z1)]
            uv = [(per * i / n, 0), (per * (i + 1) / n, 0), (per * (i + 1) / n, h), (per * i / n, h)]
            if r1 < 1e-4:
                q, uv = q[:3], uv[:3]
            self.face(q, mat, uv, smooth)
        if cap and r1 > 1e-4:
            self.face([(x + a * r1, y + b * r1, z1) for a, b in c], mat)
        if cap and r0 > 1e-4:
            self.face([(x + a * r0, y + b * r0, z0) for a, b in reversed(c)], mat)

    def tube(self, a, b, r, mat, r1=None, n=8):
        """Cylinder between two arbitrary points."""
        a, b = Vector(a), Vector(b)
        d = b - a
        if d.length < 1e-6:
            return
        q = Vector((0, 0, 1)).rotation_difference(d).to_matrix().to_4x4()
        self.stack.append(self.stack[-1] @ Matrix.Translation(a) @ q)
        self.cyl(0, 0, 0, d.length, r, mat, r1=r1, n=n)
        self.stack.pop()

    def sphere(self, x, y, z, r, mat, sz=1, n=12, m=8):
        for j in range(m):
            t0, t1 = math.pi * j / m - math.pi / 2, math.pi * (j + 1) / m - math.pi / 2
            for i in range(n):
                p0, p1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
                pt = lambda t, p: (x + r * math.cos(t) * math.cos(p), y + r * math.cos(t) * math.sin(p), z + r * sz * math.sin(t))
                q = [pt(t0, p0), pt(t0, p1), pt(t1, p1), pt(t1, p0)]
                if j == 0:
                    q = q[1:] if False else [q[0], q[2], q[3]]
                elif j == m - 1:
                    q = q[:3]
                self.face(q, mat, smooth=True)

    def pane(self, x0, x1, z0, z1, y, mat, wobble=0.0):
        """Window glass showing a random room from the 4x4 interior atlas."""
        c = self.r.randrange(16)
        u, v, e = (c % 4) / 4, (c // 4) / 4, .004
        w = lambda: self.r.uniform(-wobble, wobble)
        self.face([(x0, y + w(), z0), (x1, y + w(), z0), (x1, y + w(), z1), (x0, y + w(), z1)], mat,
                  [(u + e, v + e), (u + .25 - e, v + e), (u + .25 - e, v + .25 - e), (u + e, v + .25 - e)])

    def obj(self, collection=None):
        me = bpy.data.meshes.new(self.name)
        me.from_pydata(self.v, [], self.f)
        for k in self.mats:
            me.materials.append(material(k))
        me.polygons.foreach_set("material_index", self.mi)
        me.polygons.foreach_set("use_smooth", self.sm)
        me.uv_layers.new(name="UVMap").data.foreach_set("uv", self.uv)
        if any(self.sm):                                          # weld so smooth shading works
            import bmesh
            bm = bmesh.new()
            bm.from_mesh(me)
            sv = {v for f in bm.faces if f.smooth for v in f.verts}
            bmesh.ops.remove_doubles(bm, verts=list(sv), dist=1e-4)
            bm.to_mesh(me)
            bm.free()
        me.update()
        o = bpy.data.objects.new(self.name, me)
        (collection or bpy.context.scene.collection).objects.link(o)
        return o


# --- facade system --------------------------------------------------------

def rect(w, d, cx=0, cy=0):
    return [(cx - w / 2, cy - d / 2), (cx + w / 2, cy - d / 2), (cx + w / 2, cy + d / 2), (cx - w / 2, cy + d / 2)]


def sides(mb, poly, z=0):
    """Yield (index, length, context) for every wall of a CCW footprint."""
    for i, (a, b) in enumerate(zip(poly, poly[1:] + poly[:1])):
        yield i, math.dist(a, b), mb.at(a[0], a[1], z, math.degrees(math.atan2(b[1] - a[1], b[0] - a[0])))


def split(length, target):
    n = max(1, round(length / target))
    return [(length * i / n, length * (i + 1) / n) for i in range(n)]


def wall_hole(mb, x0, x1, z0, z1, h, wall, depth=.22, reveal=None):
    """Wall panel with a rectangular opening h = (hx0, hx1, hz0, hz1) and its reveals."""
    a, b, c, d = h
    q = lambda xa, xb, za, zb: xb - xa > 1e-4 and zb - za > 1e-4 and mb.face([(xa, 0, za), (xb, 0, za), (xb, 0, zb), (xa, 0, zb)], wall)
    q(x0, a, z0, z1), q(b, x1, z0, z1), q(a, b, z0, c), q(a, b, d, z1)
    rv = reveal or wall
    mb.face([(a, 0, c), (a, depth, c), (a, depth, d), (a, 0, d)], rv)
    mb.face([(b, depth, c), (b, 0, c), (b, 0, d), (b, depth, d)], rv)
    mb.face([(a, 0, d), (a, depth, d), (b, depth, d), (b, 0, d)], rv)
    mb.face([(a, depth, c), (a, 0, c), (b, 0, c), (b, depth, c)], rv)


def window(mb, a, b, c, d, y=.16, frame="white", glass="win_home", cols=2, rows=1, t=.06, transom=0):
    """Framed window filling the opening; transom is the height share of the top light."""
    fy = y - .05
    mb.box(a, fy, c, a + t, y + .03, d, frame), mb.box(b - t, fy, c, b, y + .03, d, frame)
    mb.box(a, fy, c, b, y + .03, c + t, frame), mb.box(a, fy, d - t, b, y + .03, d, frame)
    zt = d - (d - c) * transom
    for i in range(1, cols):
        x = a + (b - a) * i / cols
        mb.box(x - t * .55, fy, c, x + t * .55, y + .02, zt, frame, skip="btk")
    for j in range(1, rows):
        z = c + (zt - c) * j / rows
        mb.box(a, fy, z - t * .4, b, y + .02, z + t * .4, frame, skip="lrk")
    if transom:
        mb.box(a, fy, zt - t * .5, b, y + .02, zt + t * .5, frame, skip="lrk")
    mb.pane(a, b, c, d, y, glass)


def door(mb, a, b, c, d, y=.16, leaf="frame_brown", frame="white", glass="win_home", light=.35):
    window(mb, a, b, d - (d - c) * .18, d, y, frame, glass, cols=1)
    zt = d - (d - c) * .18
    mb.box(a, y - .05, c, a + .07, y + .03, zt, frame), mb.box(b - .07, y - .05, c, b, y + .03, zt, frame)
    mb.box(a + .07, y, c, b - .07, y + .04, zt, leaf)
    w = b - a
    if light:
        mb.box(a + w * .25, y - .02, c + (zt - c) * (1 - light), b - w * .25, y, zt - .16, frame)
        mb.pane(a + w * .29, b - w * .29, c + (zt - c) * (1 - light) + .05, zt - .21, y - .025, glass)
    mb.box(a + w * .25, y - .02, c + .2, b - w * .25, y, c + (zt - c) * (1 - light) - .15, leaf)
    mb.tube((b - .2, y - .08, c + .95), (b - .2, y - .08, c + 1.25), .018, "steel")


def ledge(mb, length, z, out, h, mat, ext=0.0):
    """Horizontal band projecting from the wall plane."""
    e = mb.r.uniform(0, .008)                                      # keeps mitred corners from being coplanar
    mb.box(-ext, -out, z - e, length + ext, .02, z + h + e, mat, skip="k")


def cornice(mb, length, z, steps, mat):
    """Stepped profile, steps = [(projection, height), ...] from bottom to top."""
    for out, h in steps:
        e = mb.r.uniform(0, .008)
        mb.box(-out, -out, z - e, length + out, .05, z + h + e, mat, skip="k")
        z += h
    return z


def railing(mb, pts, z, h=1.05, mat="steel_dark", step=.12, glass=False):
    """Railing along a polyline of (x, y) points."""
    for a, b in zip(pts, pts[1:]):
        L = math.dist(a, b)
        mb.tube((*a, z + h), (*b, z + h), .024, mat, n=6)
        if glass:
            mb.face([(*a, z + .08), (*b, z + .08), (*b, z + h - .04), (*a, z + h - .04)], "glass_rail")
        else:
            mb.tube((*a, z + .08), (*b, z + .08), .014, mat, n=4)
        n = max(1, round(L / (1.2 if glass else step)))
        for i in range(n + 1):
            x, y = a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n
            w = .018 if glass else .009
            mb.box(x - w, y - w, z, x + w, y + w, z + h, mat, skip="bt")


def balcony(mb, a, b, z, depth=1.4, slab="concrete", glass=False, th=.16, rail="steel_dark"):
    mb.box(a, -depth, z - th, b, 0, z, slab, skip="k")
    railing(mb, [(a + .05, -.02), (a + .05, -depth + .06), (b - .05, -depth + .06), (b - .05, -.02)], z, glass=glass, mat=rail)


def flat_roof(mb, poly, z, parapet=.7, wall="plaster", floor="gravel", cap="steel_dark", th=.3):
    """Roof slab with a parapet; poly is the outer CCW footprint."""
    n = len(poly)
    inner = []
    for i in range(n):
        p, a, b = Vector(poly[i]), Vector(poly[i - 1]), Vector(poly[(i + 1) % n])
        e0, e1 = (p - a).normalized(), (b - p).normalized()
        n0, n1 = Vector((-e0.y, e0.x)), Vector((-e1.y, e1.x))
        inner.append(tuple(p + (n0 + n1) * th / (1 + n0.dot(n1))))
    mb.face([(*p, z) for p in inner], floor)
    for i in range(n):
        a, b, c, d = poly[i], poly[(i + 1) % n], inner[(i + 1) % n], inner[i]
        zt = z + parapet
        mb.face([(*a, z - .02), (*b, z - .02), (*b, zt), (*a, zt)], wall)
        mb.face([(*c, z), (*d, z), (*d, zt), (*c, zt)], wall)
        mb.face([(*a, zt + .05), (*b, zt + .05), (*c, zt + .05), (*d, zt + .05)], cap)
        mb.face([(*a, zt), (*b, zt), (*b, zt + .05), (*a, zt + .05)], cap)
        mb.face([(*c, zt), (*d, zt), (*d, zt + .05), (*c, zt + .05)], cap)
    return inner


def hvac(mb, x, y, z, w=2.2, d=1.5, h=1.3):
    mb.cbox(x, y, z + .18, w, d, h, "pvc")
    for sx in (-1, 1):
        mb.cbox(x + sx * w * .4, y, z, .12, d, .18, "steel_dark")
    for i in range(max(1, int(w // 1.1))):
        cx = x - w / 2 + (i + .5) * w / max(1, int(w // 1.1))
        mb.cyl(cx, y, z + h + .18, z + h + .32, .42, "steel_dark", n=14)
        mb.cyl(cx, y, z + h + .325, z + h + .33, .36, "black", n=14)
    for i in range(7):
        mb.box(x - w / 2 + .1, y - d / 2 - .02, z + .35 + i * h * .11, x + w / 2 - .1, y - d / 2, z + .39 + i * h * .11, "steel_dark")


def gable_roof(mb, w, d, z, pitch, mat, over=.45, gable=None, fascia="white", th=.16, ridge=True):
    """Gable roof, ridge along x. Returns the ridge height."""
    k = math.tan(math.radians(pitch))
    rz, X, Y = z + d / 2 * k, w / 2 + over, d / 2 + over
    ez = z - over * k
    for s in (-1, 1):
        a, b, c, e = (-X, s * Y, ez), (X, s * Y, ez), (X, 0, rz), (-X, 0, rz)
        up = [(p[0], p[1], p[2] + th) for p in (a, b, c, e)]
        mb.face(up if s < 0 else up[::-1], mat)
        lo = [a, b, c, e]
        mb.face(lo[::-1] if s < 0 else lo, fascia)
        ea = [a, b, up[1], up[0]]
        mb.face(ea if s < 0 else ea[::-1], fascia)
        for x, sg in ((X, 1), (-X, -1)):
            q = [(x, s * Y, ez), (x, 0, rz), (x, 0, rz + th), (x, s * Y, ez + th)]
            mb.face(q if s * sg < 0 else q[::-1], fascia)
        mb.tube((-X, s * (Y + .07), ez + .06), (X, s * (Y + .07), ez + .06), .075, "steel_dark", n=8)      # gutter
        mb.tube((X - over - .1, s * (Y + .07), ez), (X - over - .1, s * (d / 2 + .06), ez - .35), .045, "steel_dark", n=6)
        mb.tube((X - over - .1, s * (d / 2 + .06), ez - .35), (X - over - .1, s * (d / 2 + .06), .1), .045, "steel_dark", n=6)
    if ridge:
        n = int(2 * X / .4)
        for i in range(n):
            x = -X + (i + .5) * 2 * X / n
            mb.tube((x - X / n * 1.02, 0, rz + th - .02), (x + X / n * 1.02, 0, rz + th), .115, mat, n=8)
    if gable:
        for x, sg in ((w / 2, 1), (-w / 2, -1)):
            q = [(x, -d / 2, z), (x, d / 2, z), (x, 0, rz)]
            mb.face(q if sg > 0 else q[::-1], gable)
    return rz + th


def text(mb, s, x, y, z, size, mat, depth=.04, center=True):
    """Raised lettering on a facade plane (reads left to right from outside)."""
    cu = bpy.data.curves.new("txt", "FONT")
    cu.body, cu.size, cu.extrude = s, size, depth / 2
    cu.align_x = "CENTER" if center else "LEFT"
    cu.resolution_u = 3
    o = bpy.data.objects.new("txt", cu)
    bpy.context.scene.collection.objects.link(o)
    me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    vs = [v.co.copy() for v in me.vertices]
    for p in me.polygons:
        mb.face([(x + vs[i].x, y - depth / 2 - vs[i].z, z + vs[i].y) for i in p.vertices], mat, [(0, 0)] * len(p.vertices))
    o.to_mesh_clear()
    bpy.data.objects.remove(o)
    bpy.data.curves.remove(cu)
