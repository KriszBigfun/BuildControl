"""Photo studio for the interface art: soft clay-like light, transparent background, contact shadow."""
import json
import math
import os
import bpy
import numpy as np
from mathutils import Vector

PAL = {  # sRGB colour, roughness, metal, glow
    'paint': ('#f2734e', .35, 0, 0), 'gloss': ('#23272c', .35, 0, 0), 'carglass': ('#5c7f95', .08, .2, 0), 'head': ('#fff6e0', .3, 0, 1.4), 'tail': ('#e8322a', .3, 0, .5), 'chrome': ('#d9dde0', .2, .9, 0), 'alloy': ('#c5cacf', .3, .6, 0),
    'rubber': ('#2a2c30', .8, 0, 0), 'pvc': ('#e9ebec', .5, 0, 0), 'glow_warm': ('#ffd9a0', .4, 0, 1.2), 'glow_cool': ('#7fc4ff', .4, 0, 1.6), 'steel_dark': ('#4b5157', .5, .2, 0), 'steel': ('#c4c9cd', .35, .5, 0), 'roofwhite': ('#f4f3ef', .5, 0, 0),
    'bellows': ('#3a3f45', .8, 0, 0), 'deck': ('#c99b66', .7, 0, 0), 'wood_warm': ('#c98f55', .65, 0, 0), 'concrete': ('#cfccc4', .8, 0, 0), 'graphite': ('#3b4148', .5, 0, 0), 'glass': ('#a9d4e6', .08, 0, 0), 'strip': ('#ffe9c8', .4, 0, 1.5), 'lamp': ('#ffe3b0', .4, 0, 2),
    'hedge': ('#5f9a4a', .85, 0, 0), 'leaf': ('#82b957', .85, 0, 0), 'solar': ('#22436e', .2, .3, 0), 'brick_red': ('#b9583f', .8, 0, 0), 'stone': ('#d9d2c4', .75, 0, 0), 'water': ('#5cc3dd', .06, 0, 0), 'gold': ('#e6b34d', .3, .8, 0), 'plain': ('#ffffff', .5, 0, 0),
    'asphalt': ('#5b6067', .85, 0, 0), 'grass': ('#8fbf5f', .9, 0, 0), 'sand': ('#e3c78f', .9, 0, 0), 'tile_red': ('#c9603f', .75, 0, 0), 'white': ('#f7f6f2', .5, 0, 0), 'soil': ('#8a6243', .9, 0, 0), 'skin': ('#e3b08c', .55, 0, 0)}


def lin(h):
    h = h.lstrip('#'); return tuple((lambda v: v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4)(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4))


def material(key):
    m = bpy.data.materials.get(key)
    if m: return m
    name, _, tint = key.partition('#'); c, r, me, g = PAL.get(name, ('#ffffff', .5, 0, 0)); c = '#' + tint if tint else c
    m = bpy.data.materials.new(key); b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*lin(c), 1); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = me
    if g: b.inputs['Emission Color'].default_value = (*lin(c), 1); b.inputs['Emission Strength'].default_value = g
    if 'Subsurface Weight' in b.inputs and name == 'skin': b.inputs['Subsurface Weight'].default_value = .15; b.inputs['Subsurface Radius'].default_value = (.12, .05, .03)
    return m


def obj(name, V, T, K, keys, N=None, loc=(0, 0, 0), rot=0, scale=1, swap=None):
    me = bpy.data.meshes.new(name); me.from_pydata(V.tolist(), [], T.tolist()); used = sorted(set(K.tolist())); lut = {k: i for i, k in enumerate(used)}
    for k in used: me.materials.append(material((swap or {}).get(keys[k], keys[k])))
    me.polygons.foreach_set('material_index', [lut[K[t[0]]] for t in T]); me.polygons.foreach_set('use_smooth', [True] * len(T))
    if N is not None: me.normals_split_custom_set_from_vertices(N.tolist())
    o = bpy.data.objects.new(name, me); o.location = loc; o.rotation_euler = (0, 0, math.radians(rot)); o.scale = (scale,) * 3; bpy.context.scene.collection.objects.link(o); return o


def piece(fn, *a, loc=(0, 0, 0), rot=0, scale=1, swap=None, **k):
    """fn models into a Piece; the result is added to the scene."""
    from .forge import Piece
    p = Piece('x', 0); fn(p, *a, **k); V, N, A, K, T = p.mesh(rays=1); return obj('piece', V, T, K, Piece.keys, N, loc, rot, scale, swap)


def studio(samples=48, ground=True, sun=(38, -52), power=3.1, fill=.95, look='AgX - Medium High Contrast'):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles; c.use_denoising = True; c.samples = samples; c.use_adaptive_sampling = True; c.adaptive_threshold = .03; c.max_bounces = 5; c.sample_clamp_indirect = 6
    s.render.film_transparent = True; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.view_settings.view_transform = 'AgX'; s.view_settings.look = look; s.view_settings.exposure = .55; s.render.threads_mode = 'FIXED'; s.render.threads = int(os.environ.get('THREADS', '1'))
    w = s.world = bpy.data.worlds.new('w'); bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.80, .90, 1.0, 1); bg.inputs[1].default_value = fill
    e, a = (math.radians(q) for q in sun); d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))); li = bpy.data.lights.new('key', 'SUN'); li.energy = power; li.color = (1, .94, .85); li.angle = math.radians(9); o = bpy.data.objects.new('key', li); o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); s.collection.objects.link(o)
    if ground:
        me = bpy.data.meshes.new('g'); q = 400; me.from_pydata([(-q, -q, 0), (q, -q, 0), (q, q, 0), (-q, q, 0)], [], [(0, 1, 2, 3)]); g = bpy.data.objects.new('g', me); s.collection.objects.link(g); g.is_shadow_catcher = True
    return s


def shoot(path, size, lo, hi, az=-52, el=30, margin=1.05, lens=70, pts=None, ortho=False):
    """Frame a bounding box (or points) from compass angle az and render."""
    s = bpy.context.scene; w, h = size if isinstance(size, (list, tuple)) else (size, size); P = [Vector(p) for p in (pts if pts is not None else [(x, y, z) for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])])]
    a, e = math.radians(az), math.radians(el); d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))); r = Vector((-math.sin(a), math.cos(a), 0)); u = d.cross(r); c = sum(P, Vector()) / len(P); tx = 18 / lens * min(1, w / h); ty = 18 / lens * min(1, h / w)
    for _ in range(8):
        D = max(max(abs((p - c).dot(r)) / tx, abs((p - c).dot(u)) / ty) + (p - c).dot(d) for p in P) * margin; X = [(p - c).dot(r) / (D - (p - c).dot(d)) for p in P]; Y = [(p - c).dot(u) / (D - (p - c).dot(d)) for p in P]; c = c + r * (min(X) + max(X)) / 2 * D + u * (min(Y) + max(Y)) / 2 * D
    cam = s.camera or bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    if not s.camera: s.collection.objects.link(cam); s.camera = cam
    cam.data.lens = lens; cam.data.clip_end = 5000; cam.location = c + d * D; cam.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); s.render.resolution_x, s.render.resolution_y = w, h; s.render.filepath = path; os.makedirs(os.path.dirname(path), exist_ok=True); bpy.ops.render.render(write_still=True)
