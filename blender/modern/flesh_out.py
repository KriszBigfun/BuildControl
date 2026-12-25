"""From fields to a textured mesh with fewer levels of detail, and a quick picture of the result."""
import math, os
import numpy as np
import bpy
from flesh import *

TINT = {0: None, 1: (.80, .52, .38), 2: (.10, .055, .03), 3: (.06, .10, .19), 4: (.45, .06, .05), 5: (.32, .42, .55)}
lin = lambda c: np.where(c <= .04045, c / 12.92, ((np.maximum(c, 0) + .055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055)


def shrink(A, B, M, k):
    """Colour, normals and whose colour it is, averaged from k x k finer texels; gaps between patches are filled from their neighbours. B[..., 3:6] become weights of three switches that name the six kinds of colour."""
    S = A.shape[0]; bit = np.array([(0, 0, 0), (1, 0, 0), (0, 1, 0), (0, 0, 1), (1, 1, 0), (1, 0, 1)], F); T = bit[B[..., 3].astype(int)]; X = np.concatenate([lin(A[..., :3]), A[..., 3:], B[..., :3], T], -1); W = M[..., None].astype(F)
    if k > 1: r = lambda Q: Q.reshape(S // k, k, S // k, k, -1).mean((1, 3)); X, W = r(X * W), r(W); X = X / np.maximum(W, 1e-6); W = (W > 0).astype(F)
    X, W = X * W, W.copy()
    for _ in range(12):
        n = sum(np.roll(W, d, (0, 1)) for d in ((0, 1), (0, -1), (1, 0), (-1, 0))); v = sum(np.roll(X, d, (0, 1)) for d in ((0, 1), (0, -1), (1, 0), (-1, 0))); g = (W < .5) & (n > 0); X = np.where(g, v / np.maximum(n, 1), X); W = np.where(g, 1., W)
    e = W[..., 0] < .5; X[e] = X[~e].mean(0); return np.concatenate([srgb(X[..., :3]), X[..., 3:4]], -1).astype(F), X[..., 4:].astype(F)


def build(name, L, lo, hi, h, tris, size, uv=None, focus=None, mids=(.3,), pre=None, coarse=1.):
    DET[0] = coarse; P, q = nets(L, lo, hi, h); DET[0] = 1.; o = mesh(P, q, name); biggest(o)
    if pre: pre(o)
    reduce(o, tris, focus); (uv or unwrap)(o); V0, U0, T0 = arrays(o); N0 = smooth(V0, T0); isles = patches(L, V0, T0); ss = int(os.environ.get('SS', 1)); A, B, M = bake(L, V0, U0, T0, N0, size * ss); A, B = shrink(A, B, M, ss); lods = [(V0, U0, N0, T0)]
    for k in mids:
        c = copy(o, name + str(k)); active(c); m = c.modifiers.new('d', 'DECIMATE'); m.ratio = k; m.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier=m.name); v, u, t = arrays(c); lods.append((v, u, smooth(v, t), t)); bpy.data.objects.remove(c)
    bpy.data.objects.remove(o); return dict(name=name, A=A, B=B, lods=lods, cover=float(M.mean()), isles=isles)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 14; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 3; sc.view_settings.view_transform = 'AgX'; sc.render.film_transparent = False; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.62, .70, .80, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .75
    for e, rz, en, a in ((48, 35, 3.6, .04), (60, 215, 1.2, .3)):
        l = bpy.data.lights.new('s', 'SUN'); l.energy = en; l.angle = a; o = bpy.data.objects.new('s', l); o.rotation_euler = (math.radians(e), 0, math.radians(rz)); sc.collection.objects.link(o)


def show(r, lod=0, x=0, rz=0, tint=None, plain=False):
    """Puts a built piece into the scene the way the game will colour it."""
    v, u, n, t = r['lods'][lod]; me = bpy.data.meshes.new('s'); me.from_pydata([tuple(p) for p in v.tolist()], [], t.tolist()); l = me.uv_layers.new(); l.data.foreach_set('uv', u[t.reshape(-1)].reshape(-1)); me.shade_smooth(); me.normals_split_custom_set_from_vertices([tuple(k) for k in n.tolist()]); o = bpy.data.objects.new('s', me); o.location.x = x; o.rotation_euler.z = math.radians(rz); bpy.context.scene.collection.objects.link(o)
    A, B = r['A'], r['B']; S = A.shape[0]; T = {**TINT, **(tint or {})}; c = lin(A[..., :3]); out = np.zeros_like(c); q = B[..., 3:6]
    for k, col in T.items(): b = ((0, 0, 0), (1, 0, 0), (0, 1, 0), (0, 0, 1), (1, 1, 0), (1, 0, 1))[k]; w = np.prod([q[..., i] if b[i] else 1 - q[..., i] for i in range(3)], 0)[..., None]; out += w * (c if col is None else np.array(col) * c / .2140)
    out *= (.35 + .65 * A[..., 3:4]); im = bpy.data.images.new('a', S, S, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(np.concatenate([out, np.ones((S, S, 1))], -1).astype(np.float32).ravel()); nm = bpy.data.images.new('n', S, S, float_buffer=True); nm.colorspace_settings.name = 'Non-Color'; z = np.sqrt(np.clip(1 - ((B[..., :2] * 2 - 1) ** 2).sum(-1), 0, 1)); nm.pixels.foreach_set(np.stack([B[..., 0], B[..., 1], z * .5 + .5, B[..., 2]], -1).astype(np.float32).ravel())
    mt = bpy.data.materials.new('m'); mt.use_nodes = True; nt = mt.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .7; b.inputs['Specular IOR Level'].default_value = .35
    if not plain:
        i = nt.nodes.new('ShaderNodeTexImage'); i.image = im; nt.links.new(i.outputs[0], b.inputs['Base Color']); j = nt.nodes.new('ShaderNodeTexImage'); j.image = nm; k = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(j.outputs[0], k.inputs['Color']); nt.links.new(k.outputs[0], b.inputs['Normal']); nt.links.new(j.outputs[1], b.inputs['Roughness'])
    me.materials.append(mt); return o


def snap(path, w, h, at, dist, fov=18, yaw=0, pitch=6):
    sc = bpy.context.scene; c = bpy.data.cameras.get('c') or bpy.data.cameras.new('c'); c.angle = math.radians(fov); o = bpy.data.objects.get('c') or bpy.data.objects.new('c', c)
    if o.name not in sc.collection.objects: sc.collection.objects.link(o)
    a, p = math.radians(yaw), math.radians(pitch); o.location = (at[0] + dist * math.sin(a) * math.cos(p), at[1] - dist * math.cos(a) * math.cos(p), at[2] + dist * math.sin(p)); from mathutils import Vector; o.rotation_euler = (Vector(at) - o.location).to_track_quat('-Z', 'Y').to_euler(); sc.camera = o; sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = w, h, 100; sc.render.filepath = path; bpy.ops.render.render(write_still=True)


def save(r, path):
    d = dict(A=np.round(np.clip(r['A'], 0, 1) * 255).astype(np.uint8), B=np.round(np.clip(r['B'], 0, 1) * 255).astype(np.uint8), n=len(r['lods']))
    for i, l in enumerate(r['lods']): d.update({f'v{i}': l[0], f'u{i}': l[1], f'n{i}': l[2], f't{i}': l[3]})
    np.savez_compressed(path, **d)
def load(path): z = np.load(path); return dict(A=z['A'].astype(np.float32) / 255, B=z['B'].astype(np.float32) / 255, lods=[tuple(z[f'{k}{i}'] for k in 'vunt') for i in range(int(z['n']))])
