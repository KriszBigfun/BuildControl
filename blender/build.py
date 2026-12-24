#!/usr/bin/env python3
"""BuildControl asset kit builder.

  python build.py textures                 regenerate the PBR textures
  python build.py export [name ...]        write glTF files to export/
  python build.py render <what> [scale]    what: buildings[:a,b] roads props variants city street night
"""
import math
import os
import sys
import time

ROOT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ROOT)
import bpy                                                           # noqa: E402
from buildkit import buildings as B, stage, street as R              # noqa: E402
from buildkit.core import MB                                         # noqa: E402

OUT = os.path.join(ROOT, "renders")
PARTS = dict(ut_egyenes=R.road_straight, ut_atkelo=lambda: R.road_straight(True), ut_keresztezodes=R.road_cross,
             ut_t_csomopont=lambda: R.road_cross("ESW"), ut_kanyar=R.road_curve, ut_sugarut=R.road_avenue,
             utcai_lampa=R.lamp, kandelaber=R.lamp_classic, kozlekedesi_lampa=R.traffic_light, pad=R.bench, szemetes=R.bin_,
             tuzcsap=R.hydrant, poller=R.bollard, buszmegallo=R.bus_stop, biciklitarolo=R.bike_rack,
             lombos_fa=lambda: R.tree(seed=1), kis_fa=lambda: R.tree(h=7, spread=3, leaves=7500, seed=2), fenyo=lambda: R.conifer(seed=3),
             auto_sedan=lambda: R.car("sedan", "car_red"), auto_hatch=lambda: R.car("hatch", "car_white"), auto_suv=lambda: R.car("suv", "car_blue"),
             auto_van=lambda: R.car("van", "car_yellow"), busz=R.bus)


def put(mb, x=0, y=0, rot=0):
    o = mb.obj()
    o.location, o.rotation_euler.z = (x, y, 0), math.radians(rot)
    return o


def studio():
    stage.reset()
    stage.sky("day", clouds=False)
    mb = MB("ground")
    mb.face([(-9000, -9000, -.31), (9000, -9000, -.31), (9000, 9000, -.31), (-9000, 9000, -.31)], "offwhite")
    mb.obj()


def r_buildings(scale, only=None):
    studio()
    for k in only or B.ALL:
        o = put(B.ALL[k]())
        bpy.context.view_layer.update()
        stage.frame([o], el=13 if k in ("felhokarcolo", "irodahaz") else 19, margin=1.05)
        stage.render(f"{OUT}/epuletek/{k}.jpg", int(1280 * scale), int(960 * scale), int(40 * scale) + 12)
        bpy.data.objects.remove(o)


def r_roads(scale):
    studio()
    ms = [R.road_straight(), R.road_straight(True), R.road_cross(), R.road_cross("ESW"), R.road_curve()]
    objs = [put(m, (i % 3) * 22, -(i // 3) * 22) for i, m in enumerate(ms)] + [put(R.road_avenue(), 50, -22)]
    bpy.context.view_layer.update()
    stage.frame(objs, az=-78, el=52, aspect=1.7)
    stage.render(f"{OUT}/utelemek.jpg", int(1600 * scale), int(940 * scale), int(44 * scale) + 12)


def r_props(scale):
    studio()
    row = [("sedan", "car_red"), ("hatch", "car_white"), ("suv", "car_blue"), ("van", "car_yellow")]
    objs = [put(R.car(k, p), -4.5 + i * 3.3, 0, 32) for i, (k, p) in enumerate(row)] + [put(R.bus(), 12.5, 4, 32)]
    for m, x, y in ((R.bus_stop(), -8.5, 5), (R.bike_rack(), -9.5, 1), (R.lamp(), -3.5, 7), (R.lamp_classic(), 0, 6.5), (R.traffic_light(), 5.5, 7),
                    (R.bench(), 2.4, 5), (R.bin_(), 4.0, 5), (R.hydrant(), 6.6, 5), (R.bollard(), -5.4, 4.4), (R.bollard(), -4.6, 4.4)):
        objs.append(put(m, x, y))
    for m, x in ((R.tree(seed=1), -9.5), (R.tree(h=7, spread=3, leaves=7500, seed=2), -.5), (R.conifer(seed=3), 6.5)):
        objs.append(put(m, x, 14))
    bpy.context.view_layer.update()
    stage.frame(objs, az=-82, el=13, aspect=1.7)
    stage.render(f"{OUT}/utcai_elemek.jpg", int(1600 * scale), int(940 * scale), int(44 * scale) + 12)


def r_variants(scale):
    """The same three generators with different parameters."""
    studio()
    rows = [
        [B.family_house(plot=False), B.family_house(w=13, d=8, wall="brick_yellow", roof="slate", shutter=None, dormers=3, pitch=48, seed=41),
         B.family_house(w=9, d=8, wall="plaster#a9c0b4", roof="tile_brown", shutter="white", garage=False, dormers=1, pitch=36, plot=False, seed=42),
         B.family_house(w=14, d=9, wall="plaster#d98f6c", roof="tile_red", shutter="frame_brown", pitch=30, dormers=0, plot=False, seed=43)],
        [B.modern_apartment(w=18, floors=4), B.modern_apartment(w=18, floors=6, wall="brick_dark", accent="plaster#e8e2d4", seed=44),
         B.modern_apartment(w=18, floors=8, wall="plaster#b9c8cf", accent="wood_grey", seed=45), B.modern_apartment(w=18, floors=10, wall="plaster#e5b98a", accent="concrete", balconies=False, seed=46)],
    ]
    objs = []
    for j, row in enumerate(rows):
        for i, m in enumerate(row):
            objs.append(put(m, (i - 1.5) * 27, j * 34))
    bpy.context.view_layer.update()
    stage.frame(objs, az=-80, el=20, aspect=1.7)
    stage.render(f"{OUT}/testreszabas.jpg", int(1920 * scale), int(1130 * scale), int(44 * scale) + 12)


VIEWS = {   # location, target, lens, sky, sun azimuth
    "city": ("mintavaros_nappal", (142, -196, 80), (-2, 28, 43), 29, "day", -105),
    "street": ("utcaszint_naplemente", (2.6, -13.2, 1.75), (-11.5, 16, 8.0), 21, "golden", -52),
    "night": ("mintavaros_ejjel", (128, -178, 66), (-6, 40, 30), 31, "night", 200),
}


HAZE = {"day": .00013, "golden": .00022, "night": 0}


def r_city(scale, views):
    from buildkit import city
    stage.reset()
    city.build()
    for v in views:
        name, loc, tgt, lens, mode, az = VIEWS[v]
        stage.sky(mode, az)
        bpy.context.view_layer.update()
        stage.street_lights(mode == "night")
        stage.haze(HAZE[mode])
        stage.camera(loc, tgt, lens)
        stage.render(f"{OUT}/{name}.jpg", int(1920 * scale), int(1080 * scale), int(44 * scale) + 12)


def export(names):
    allp = {**B.ALL, **PARTS}
    out = os.path.join(ROOT, "export")
    os.makedirs(out, exist_ok=True)
    for k in names or allp:
        stage.reset()
        o = put(allp[k]())
        o.name = o.data.name = k
        bpy.ops.export_scene.gltf(filepath=os.path.join(out, k + ".gltf"), export_format="GLTF_SEPARATE", export_keep_originals=True, export_apply=True, export_yup=True)
        tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
        print(f"{k:20} {tris:7} tris  {len(o.data.materials):3} materials", flush=True)


if __name__ == "__main__":
    cmd, *a = sys.argv[1:] or ["help"]
    t = time.time()
    if cmd == "textures":
        from buildkit import textures
        textures.generate(os.path.join(ROOT, "textures"))
    elif cmd == "export":
        export(a)
    elif cmd == "render":
        what, _, only = a[0].partition(":")
        scale = float(a[1]) if len(a) > 1 else 1
        if what == "buildings":
            r_buildings(scale, only.split(",") if only else None)
        elif what in VIEWS:
            r_city(scale, [what] + (only.split(",") if only else []))
        else:
            dict(roads=r_roads, props=r_props, variants=r_variants)[what](scale)
    else:
        sys.exit(__doc__)
    print(f"done in {time.time() - t:.0f}s")
