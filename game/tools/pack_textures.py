"""Pack the Blender kit's textures into the strips the game loads.

col.webp : 512 x 512*N albedo layers      nr.webp : normal.x, normal.y, roughness
win.webp : window atlas, top = day colour, bottom = night emission (home | office)
Run with the Blender venv: python game/tools/pack_textures.py
"""
import os
import sys
import tempfile
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "blender", "buildkit"))
import textures as T                                                 # noqa: E402

LAYERS = ["plain", "brick_red", "brick_yellow", "brick_dark", "plaster", "concrete", "stone", "slate", "seam", "corrugated", "tile_red",
          "tile_brown", "wood_warm", "wood_grey", "asphalt", "pavers", "grass", "gravel", "bark", "solar", "cobble", "sand", "crops",
          "panel", "alu", "tile_light", "brick_white"]
S, OUT = 512, os.path.join(ROOT, "game", "src", "assets")
N = T.N


def extra(d):
    y, x = np.mgrid[0:N, 0:N] / N
    T.save(d, "plain", np.full((N, N, 3), 1.0), None, 1, 1.0)
    f, b = T.fbm(301, .8, 20), T.fbm(302, 1.6, 1, 50)
    u, v = (x * 6) % 1, (y * 10) % 1
    cell = np.clip(np.minimum(np.minimum(u, 1 - u) * 24, np.minimum(v, 1 - v) * 16), 0, 1)
    frame = (np.minimum((x * 1) % 1, 1 - (x * 1) % 1) < .012) | (np.minimum((y * 1) % 1, 1 - (y * 1) % 1) < .012)
    c = T.mix([.42, .46, .52], T.mix([.045, .075, .17], [.07, .11, .25], b), cell)
    T.save(d, "solar", np.where(frame[..., None], .72, c), cell * .3, 1.5, np.where(frame, .4, .22))
    pts = T.rng(303).random((260, 2))
    best, second = np.full((N, N), 9.), np.full((N, N), 9.)
    idx = np.zeros((N, N), int)
    for i, p in enumerate(pts):
        dx, dy = np.abs(x - p[0]), np.abs(y - p[1])
        q = np.hypot(np.minimum(dx, 1 - dx), np.minimum(dy, 1 - dy))
        m = q < best
        second = np.where(m, best, np.minimum(second, q)); idx = np.where(m, i, idx); best = np.minimum(best, q)
    edge = np.clip((second - best) * 60, 0, 1)
    tone = T.rng(304).random(260)[idx]
    val = (.40 + .16 * tone + .10 * (f - .5)) * (.45 + .55 * edge)
    T.save(d, "cobble", np.dstack([val, val * .98, val * .94]), edge ** .5 * 2, 3.5, .75)
    val = .80 + .10 * (f - .5) + .10 * (b - .5)
    T.save(d, "sand", np.dstack([val, val * .89, val * .68]), f + b, 2, .95)
    row = .5 + .5 * np.sin(x * 2 * np.pi * 12)
    g = T.fbm(305, .7, 20)
    col = T.mix([.36, .28, .18], T.mix([.36, .46, .16], [.66, .62, .28], b), np.clip(row * 1.5 - .2 + .4 * (g - .5), 0, 1))
    T.save(d, "crops", col * (.8 + .4 * g[..., None]), row * 3 + g, 4, .95)
    jo = np.minimum(np.abs((x * 2 + .5) % 1 - .5), np.abs((y * 2 + .5) % 1 - .5))
    j = np.clip(1 - jo / .012, 0, 1)
    st = T.fbm(306, 1.1, 1, 200, stretch=(.1, 1))
    val = .80 + .07 * (f - .5) + .12 * (st - .5) - .30 * j
    T.save(d, "panel", np.dstack([val, val * .985, val * .95]), -j * 2 + .3 * f, 2.5, .85)
    jo = np.minimum(np.abs((x * 3 + .5) % 1 - .5) / 3, np.abs((y * 2 + .5) % 1 - .5) / 2)
    j = np.clip(1 - jo / .003, 0, 1)
    val = .84 + .05 * (b - .5) - .5 * j
    T.save(d, "alu", np.dstack([val, val, val]), -j * 2, 2, .34 + .1 * b)
    T.rooftile(d, "tile_light", (.80, .79, .77), 47)
    T.brick(d, "brick_white", (.84, .82, .79), 9, (.70, .68, .65))


def main():
    os.makedirs(OUT, exist_ok=True)
    src = os.path.join(ROOT, "blender", "textures")
    col, nr = Image.new("RGB", (S, S * len(LAYERS))), Image.new("RGB", (S, S * len(LAYERS)))
    with tempfile.TemporaryDirectory() as d:
        extra(d)
        for i, k in enumerate(LAYERS):
            base = src if os.path.exists(os.path.join(src, k + "_col.jpg")) else d
            im = {s: Image.open(os.path.join(base, f"{k}_{s}.jpg")).convert("RGB").resize((S, S), Image.LANCZOS) for s in ("col", "nrm", "orm")}
            col.paste(im["col"], (0, i * S))
            n, o = im["nrm"].split(), im["orm"].split()
            nr.paste(Image.merge("RGB", (n[0], n[1], o[1])), (0, i * S))
    col.save(os.path.join(OUT, "col.webp"), quality=84, method=5)
    nr.save(os.path.join(OUT, "nr.webp"), quality=88, method=5)
    w = Image.new("RGB", (2048, 2048))
    for i, k in enumerate(("win_home", "win_office")):
        for j, s in enumerate(("col", "emi")):
            w.paste(Image.open(os.path.join(src, f"{k}_{s}.jpg")).resize((1024, 1024), Image.LANCZOS), (i * 1024, j * 1024))
    w.save(os.path.join(OUT, "win.webp"), quality=86, method=5)
    print("export const LAYER = " + repr(LAYERS))


if __name__ == "__main__":
    main()
