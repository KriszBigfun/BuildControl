"""Sky, sun, camera and Cycles settings."""
import math
import os
import bpy
from mathutils import Vector
from .core import set_night


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    from . import core
    core._cache.clear()
    s = bpy.context.scene
    s.world = bpy.data.worlds.new("World")
    s.render.engine = "CYCLES"
    s.cycles.use_denoising = True
    s.cycles.denoiser = "OPENIMAGEDENOISE"
    s.cycles.use_adaptive_sampling = True
    s.cycles.adaptive_threshold = .03
    s.cycles.max_bounces, s.cycles.diffuse_bounces, s.cycles.glossy_bounces, s.cycles.transparent_max_bounces = 6, 3, 3, 6
    s.cycles.sample_clamp_indirect = 6
    s.render.use_persistent_data = True
    s.view_settings.view_transform = "AgX"
    s.view_settings.look = "AgX - Medium High Contrast"
    s.render.image_settings.file_format = "JPEG"
    s.render.image_settings.quality = 93
    return s


def sky(mode="day", azimuth=-50, elevation=38, clouds=True):
    """mode: day | golden | night. azimuth is the compass angle of the sun seen from the origin."""
    s = bpy.context.scene
    nt = s.world.node_tree
    nt.nodes.clear()
    new, link = nt.nodes.new, nt.links.new
    out, bg = new("ShaderNodeOutputWorld"), new("ShaderNodeBackground")
    link(bg.outputs[0], out.inputs[0])
    for o in [o for o in bpy.data.objects if o.type == "LIGHT" and o.name.startswith("Sun")]:
        bpy.data.objects.remove(o)
    set_night(mode == "night")
    tex = new("ShaderNodeTexSky")
    tex.sky_type = "MULTIPLE_SCATTERING"
    tex.sun_disc = False
    el = {"day": elevation, "golden": 11, "night": -3.5}[mode]
    a = math.radians(azimuth)
    tex.sun_elevation, tex.sun_rotation = math.radians(el), math.pi / 2 - a
    tex.aerosol_density = 1.3
    strength = {"day": .19, "golden": .30, "night": 1.2}[mode]
    color = tex.outputs[0]
    if clouds:                                                      # flat cloud layer projected on the dome
        co, sep = new("ShaderNodeTexCoord"), new("ShaderNodeSeparateXYZ")
        link(co.outputs["Generated"], sep.inputs[0])
        zz = new("ShaderNodeMath"); zz.operation = "MAXIMUM"; zz.inputs[1].default_value = .02
        link(sep.outputs[2], zz.inputs[0])
        add = new("ShaderNodeMath"); add.operation = "ADD"; add.inputs[1].default_value = .12
        link(zz.outputs[0], add.inputs[0])
        dv = []
        for k in (0, 1):
            d = new("ShaderNodeMath"); d.operation = "DIVIDE"
            link(sep.outputs[k], d.inputs[0]); link(add.outputs[0], d.inputs[1]); dv.append(d)
        cmb = new("ShaderNodeCombineXYZ")
        link(dv[0].outputs[0], cmb.inputs[0]); link(dv[1].outputs[0], cmb.inputs[1])
        nz = new("ShaderNodeTexNoise")
        nz.inputs["Scale"].default_value, nz.inputs["Detail"].default_value, nz.inputs["Roughness"].default_value = 1.1, 9, .56
        nz.inputs["Distortion"].default_value = .25
        link(cmb.outputs[0], nz.inputs["Vector"])
        rp = new("ShaderNodeValToRGB")
        rp.color_ramp.elements[0].position, rp.color_ramp.elements[1].position = .47, .66
        link(nz.outputs[0], rp.inputs[0])
        fade = new("ShaderNodeMapRange"); fade.inputs[1].default_value, fade.inputs[2].default_value = .0, .16
        link(sep.outputs[2], fade.inputs[0])
        fac = new("ShaderNodeMath"); fac.operation = "MULTIPLY"
        link(rp.outputs[0], fac.inputs[0]); link(fade.outputs[0], fac.inputs[1])
        fac2 = new("ShaderNodeMath"); fac2.operation = "MULTIPLY"; fac2.inputs[1].default_value = .85
        link(fac.outputs[0], fac2.inputs[0])
        mx = new("ShaderNodeMix"); mx.data_type = "RGBA"
        link(fac2.outputs[0], mx.inputs[0]); link(color, mx.inputs[6])
        c = {"day": (6.4, 6.4, 6.5), "golden": (2.6, 1.7, 1.25), "night": (.020, .017, .026)}[mode]
        mx.inputs[7].default_value = (*c, 1)
        color = mx.outputs[2]
    link(color, bg.inputs[0])
    bg.inputs[1].default_value = strength
    li = bpy.data.lights.new("Sun", "SUN")
    li.energy = {"day": 5.2, "golden": 7.0, "night": .035}[mode]
    li.color = {"day": (1, .945, .86), "golden": (1, .62, .33), "night": (.55, .68, 1)}[mode]
    li.angle = math.radians(.6 if mode != "night" else 2)
    o = bpy.data.objects.new("Sun", li)
    s.collection.objects.link(o)
    e = math.radians(max(el, 30) if mode == "night" else el)
    d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
    o.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    s.view_settings.exposure = {"day": -.05, "golden": .45, "night": .9}[mode]


def street_lights(on):
    """Real light sources under the lamp heads; only used for night renders."""
    for o in [o for o in bpy.data.objects if o.name.startswith("LampLight")]:
        bpy.data.objects.remove(o)
    if not on:
        return
    li = bpy.data.lights.new("LampLight", "SPOT")
    li.energy, li.color, li.shadow_soft_size, li.spot_size, li.spot_blend = 2600, (1, .70, .38), .18, math.radians(150), .6
    pl = bpy.data.lights.new("LampLightSmall", "POINT")
    pl.energy, pl.color, pl.shadow_soft_size = 260, (1, .72, .42), .2
    for o in list(bpy.data.objects):
        kind = o.name.partition(".")[0]
        if kind in ("lampa", "kandelaber"):
            n = bpy.data.objects.new("LampLight", li if kind == "lampa" else pl)
            n.location = o.matrix_world @ Vector((1.8, 0, 8.3) if kind == "lampa" else (0, 0, 4.4))
            bpy.context.scene.collection.objects.link(n)


def haze(density):
    """Aerial perspective: one homogeneous scattering volume over the whole district."""
    o = bpy.data.objects.get("Haze")
    if o:
        bpy.data.objects.remove(o)
    if not density:
        return
    me = bpy.data.meshes.new("Haze")
    a, h = 4000, 260
    me.from_pydata([(x, y, z) for z in (-60, h) for x, y in ((-a, -a), (a, -a), (a, a), (-a, a))], [],
                   [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
    m = bpy.data.materials.new("Haze")
    nt = m.node_tree
    nt.nodes.clear()
    v, out = nt.nodes.new("ShaderNodeVolumeScatter"), nt.nodes.new("ShaderNodeOutputMaterial")
    v.inputs["Color"].default_value, v.inputs["Density"].default_value, v.inputs["Anisotropy"].default_value = (.86, .92, 1, 1), density, .35
    nt.links.new(v.outputs[0], out.inputs["Volume"])
    me.materials.append(m)
    bpy.context.scene.collection.objects.link(bpy.data.objects.new("Haze", me))


def camera(loc, target, lens=35, fstop=None):
    s = bpy.context.scene
    cam = s.camera
    if cam is None:
        cam = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
        s.collection.objects.link(cam)
        s.camera = cam
    cam.data.clip_end = 5000
    cam.data.lens = lens
    cam.location = loc
    v = Vector(target) - Vector(loc)
    cam.rotation_euler = v.to_track_quat("-Z", "Y").to_euler()
    cam.data.dof.use_dof = bool(fstop)
    if fstop:
        cam.data.dof.focus_distance, cam.data.dof.aperture_fstop = v.length, fstop
    return cam


def frame(objs, az=-58, el=16, lens=50, margin=1.06, aspect=4 / 3):
    """Place the camera so that all objects fit, looking from compass angle az."""
    P = [o.matrix_world @ v.co for o in objs for v in o.data.vertices]
    lo, hi = Vector([min(p[i] for p in P) for i in range(3)]), Vector([max(p[i] for p in P) for i in range(3)])
    c = (lo + hi) / 2
    a, e = math.radians(az), math.radians(el)
    d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
    right = Vector((-math.sin(a), math.cos(a), 0))
    up = d.cross(right)
    tx = 18 / lens
    ty = tx / aspect
    for _ in range(6):                                              # recentre on the perspective outline
        dist = max(max(abs((p - c).dot(right)) / tx, abs((p - c).dot(up)) / ty) + (p - c).dot(d) for p in P) * margin
        X = [(p - c).dot(right) / (dist - (p - c).dot(d)) for p in P]
        Y = [(p - c).dot(up) / (dist - (p - c).dot(d)) for p in P]
        c = c + right * (min(X) + max(X)) / 2 * dist + up * (min(Y) + max(Y)) / 2 * dist
    camera(c + d * dist, c, lens)


def render(path, w, h, samples=96):
    s = bpy.context.scene
    s.render.resolution_x, s.render.resolution_y = w, h
    s.cycles.samples = samples
    s.render.filepath = path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.render.render(write_still=True)
