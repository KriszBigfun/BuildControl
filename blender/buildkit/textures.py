"""Tileable PBR textures generated with numpy (no downloaded assets).

Every surface gets three maps: <name>_col (albedo), <name>_nrm (OpenGL normal)
and <name>_orm (R = occlusion, G = roughness, B = metallic - the glTF/Unreal layout).
"""
import os
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

N = 1024


def rng(seed):
    return np.random.default_rng(seed)


def fbm(seed, power=1.6, lo=1, hi=400, n=N, stretch=(1, 1)):
    """Tileable fractal noise in 0..1; stretch < 1 on x gives vertical streaks."""
    f = np.fft.fft2(rng(seed).standard_normal((n, n)))
    fy = np.fft.fftfreq(n) * n * stretch[1]
    fx = np.fft.fftfreq(n) * n * stretch[0]
    r = np.hypot(*np.meshgrid(fy, fx, indexing="ij"))
    amp = np.where((r >= lo) & (r <= hi), 1 / np.maximum(r, 1) ** power, 0)
    a = np.real(np.fft.ifft2(f * amp))
    a = (a - a.mean()) / (a.std() + 1e-9)
    return np.clip(0.5 + a / 5, 0, 1)


def normal(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * strength
    v = np.dstack([-dx, -dy, np.ones_like(h)])
    v /= np.linalg.norm(v, axis=2, keepdims=True)
    return v * 0.5 + 0.5


def mix(a, b, t):
    t = t[..., None] if np.ndim(t) == 2 else t
    return np.asarray(a, float) * (1 - t) + np.asarray(b, float) * t


def save(out, name, col, h=None, strength=4.0, rough=0.8, metal=0.0, ao=None):
    def w(suffix, a, q=88):
        Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(
            os.path.join(out, f"{name}_{suffix}.jpg"), quality=q, subsampling=0)
    shape = col.shape[:2]
    w("col", col)
    h = np.zeros(shape) if h is None else h
    w("nrm", normal(h, strength), 90)
    full = lambda x: np.broadcast_to(np.asarray(x, float), shape)
    w("orm", np.dstack([full(1.0 if ao is None else ao), full(rough), full(metal)]))


def grid(rows, cols, gap, offset=0.5, n=N):
    """Running-bond grid -> (inside mask 0..1 with bevel, cell id, u, v in cell)."""
    y, x = np.mgrid[0:n, 0:n] / n
    r = np.floor(y * rows).astype(int)
    xs = x * cols + (r % 2) * offset
    c = np.floor(xs).astype(int) % cols
    u, v = xs % 1, (y * rows) % 1
    gx, gy = gap * cols, gap * rows
    d = np.minimum(np.minimum(u, 1 - u) / gx, np.minimum(v, 1 - v) / gy)
    return np.clip(d - 0.5, 0, 1), r * cols + c, u, v


# --- individual surfaces -------------------------------------------------

def brick(out, name, base, seed, mortar=(.62, .59, .54)):
    m, cid, _, _ = grid(28, 8, 0.0032)
    pick = rng(seed).random((28 * 8, 3))
    tone = pick[cid]
    fine, big = fbm(seed + 1, .9, 8), fbm(seed + 2, 1.8, 1, 40)
    b = np.asarray(base) * (0.78 + 0.36 * tone[..., :1]) * (0.8 + 0.4 * fine[..., None])
    b[..., 1] *= 0.92 + 0.16 * tone[..., 1]
    b = mix(b, b * 0.45, (tone[..., 2] > .93) * .8)
    mo = np.asarray(mortar) * (0.75 + 0.4 * fine[..., None])
    col = mix(mo, b, m) * (0.82 + 0.36 * big[..., None])
    h = m * (0.8 + 0.2 * tone[..., 0]) + fine * .25
    save(out, name, col, h, 3.2, 0.82 + 0.12 * fine, ao=0.7 + 0.3 * m)


def plaster(out):
    f, b = fbm(11, .8, 20), fbm(12, 1.7, 1, 60)
    streak = fbm(13, 1.2, 1, 200, stretch=(.12, 1))
    v = 0.86 + 0.10 * (f - .5) + 0.16 * (b - .5) + 0.10 * (streak - .5)
    col = np.dstack([v, v * .995, v * .985])
    save(out, "plaster", col, f + .4 * b, 1.6, 0.86 + .1 * (f - .5))


def concrete(out):
    f, b = fbm(21, .9, 10), fbm(22, 1.8, 1, 50)
    streak = fbm(23, 1.1, 1, 200, stretch=(.1, 1))
    pores = (fbm(24, .5, 60) > .80) * 1.0
    y, x = np.mgrid[0:N, 0:N] / N
    seam = np.minimum(np.abs((x * 2) % 1 - .5), np.abs((y * 2) % 1 - .5))
    joint = np.clip(1 - np.abs(seam) / .004, 0, 1)
    v = 0.60 + .14 * (f - .5) + .12 * (b - .5) + .10 * (streak - .5) - .12 * pores - .16 * joint
    col = np.dstack([v, v * .985, v * .955])
    save(out, "concrete", col, .5 * f - .5 * pores - 1.2 * joint, 2.2, .8 + .15 * (b - .5), ao=1 - .4 * joint)


def stone(out):
    m, cid, _, _ = grid(8, 4, 0.0035)
    t = rng(31).random(32)[cid]
    f, b = fbm(32, .9, 10), fbm(33, 1.7, 1, 60)
    v = .70 * (.88 + .22 * t) + .14 * (f - .5) + .2 * (b - .5)
    col = np.dstack([v, v * .955, v * .86]) * (0.55 + .45 * m[..., None])
    save(out, "stone", col, m * 1.5 + .3 * f, 2.8, .8, ao=.6 + .4 * m)


def rooftile(out, name, base, seed):
    rows, cols = 12, 16
    y, x = np.mgrid[0:N, 0:N] / N
    r = np.floor(y * rows).astype(int)
    xs = x * cols
    c = np.floor(xs).astype(int) % cols
    u, v = xs % 1, (y * rows) % 1
    wave = np.sin(u * np.pi) ** .7
    # v grows downwards in the image, i.e. towards the eaves
    h = wave * .9 + v * .9
    t = rng(seed).random((rows, cols, 2))[r, c]
    f, b = fbm(seed + 1, .9, 8), fbm(seed + 2, 1.7, 1, 40)
    edge = np.clip(v * 14, 0, 1) * np.clip(np.minimum(u, 1 - u) * 14, .25, 1)
    col = np.asarray(base) * (.80 + .32 * t[..., :1]) * (.78 + .44 * f[..., None])
    col = mix(col, np.array([.30, .31, .24]), np.clip((b - .66) * 1.5, 0, .22))
    col = col * (.35 + .65 * edge[..., None])
    save(out, name, col, h, 5.0, .72 + .2 * f, ao=.45 + .55 * edge)


def slate(out):
    m, cid, u, v = grid(20, 14, 0.0022)
    t = rng(51).random((20 * 14, 2))[cid]
    f = fbm(52, .9, 10, stretch=(.3, 1))
    val = .34 * (.7 + .6 * t[..., 0]) * (.8 + .4 * f)
    col = np.dstack([val * .97, val, val * 1.06]) * (.4 + .6 * m[..., None])
    save(out, "slate", col, m * .6 + v * .8, 3.5, .55 + .25 * t[..., 1], ao=.5 + .5 * m)


def standing_seam(out):
    y, x = np.mgrid[0:N, 0:N] / N
    s = np.abs((x * 6) % 1 - .5)
    ridge = np.clip(1 - s / .045, 0, 1)
    b, st = fbm(61, 1.7, 1, 60), fbm(62, 1.1, 1, 200, stretch=(.08, 1))
    v = .78 + .16 * (b - .5) + .16 * (st - .5) - .25 * (np.abs(s - .06) < .012)
    save(out, "seam", np.dstack([v, v, v]), ridge * 2.5 + .15 * b, 4, .42 + .3 * (st - .5), .75, .7 + .3 * (s > .09))


def corrugated(out):
    y, x = np.mgrid[0:N, 0:N] / N
    w = .5 + .5 * np.sin(x * 2 * np.pi * 20)
    b, st = fbm(71, 1.7, 1, 60), fbm(72, 1.1, 1, 200, stretch=(.06, 1))
    rust = np.clip((st * .6 + b * .5 - .66) * 5, 0, 1)
    v = (.72 + .14 * (b - .5)) * (.72 + .28 * w)
    col = mix(np.dstack([v, v, v]), [.36, .20, .11], rust * .7)
    save(out, "corrugated", col, w * 3, 3.2, .5 + .35 * rust, .5 * (1 - rust), .6 + .4 * w)


def wood(out, name, base, seed, planks=8):
    y, x = np.mgrid[0:N, 0:N] / N
    p = np.floor(x * planks).astype(int)
    u = (x * planks) % 1
    t = rng(seed).random((planks, 2))[p]
    g = fbm(seed + 1, 1.0, 4, 500, stretch=(.05, 1))
    g2 = fbm(seed + 2, 1.5, 1, 80, stretch=(.1, 1))
    gap = np.clip(np.minimum(u, 1 - u) / .03, 0, 1)
    v = (.72 + .4 * t[..., 0]) * (.7 + .4 * g + .25 * g2)
    col = np.asarray(base) * v[..., None] * (.2 + .8 * gap[..., None])
    save(out, name, col, gap * 1.6 + .5 * g, 3, .6 + .2 * g, ao=.4 + .6 * gap)


def asphalt(out):
    f, b = fbm(81, .35, 40, 512), fbm(82, 1.7, 1, 40)
    cr = np.abs(fbm(83, 1.35, 2, 120) - .5)
    crack = np.clip(1 - cr / .0035, 0, 1) * (fbm(84, 1.8, 1, 12) > .56)
    v = .31 + .22 * (f - .5) + .05 * (b - .5) - .10 * crack
    save(out, "asphalt", np.dstack([v, v * .975, v * .94]), f * 1.2 - crack, 2.2, .86 + .16 * (b - .5) - .1 * (f > .7))


def pavers(out):
    m, cid, _, _ = grid(10, 5, 0.0025)
    t = rng(91).random(50)[cid]
    f, b = fbm(92, .7, 20), fbm(93, 1.7, 1, 40)
    v = .56 * (.88 + .20 * t) + .12 * (f - .5) + .05 * (b - .5)
    col = np.dstack([v, v * .975, v * .93]) * (.5 + .5 * m[..., None])
    save(out, "pavers", col, m + .3 * f, 2.6, .82, ao=.6 + .4 * m)


def grass(out):
    f, b, c = fbm(101, .55, 30, 512), fbm(102, 1.6, 1, 60), fbm(103, 1.4, 2, 90)
    col = mix([.24, .31, .12], [.46, .53, .24], np.clip(f * 1.7 - .35, 0, 1))
    col = mix(col, [.52, .50, .29], np.clip((c - .56) * 1.6, 0, .35))
    save(out, "grass", col * (.86 + .28 * b[..., None]), f, 5, .95, ao=.5 + .5 * f)


def gravel(out):
    f, b = fbm(111, .6, 30, 300), fbm(112, 1.7, 1, 40)
    v = .40 + .5 * (f - .5) + .12 * (b - .5)
    save(out, "gravel", np.dstack([v, v * .97, v * .91]), f, 5, .92, ao=.5 + .5 * f)


def bark(out):
    g = fbm(121, 1.0, 4, 300, stretch=(.16, 1))
    b = fbm(122, 1.6, 1, 50)
    v = .36 * (.45 + 1.1 * g) * (.8 + .4 * b)
    save(out, "bark", np.dstack([v * 1.06, v * .97, v * .84]), g, 9, .95, ao=.4 + .6 * g)


# --- window atlas: 4x4 interiors, day albedo + night emission -------------

def windows(out, name, seed, office=False, n=2048, k=4):
    r = rng(seed)
    c = n // k
    day, lit = Image.new("RGB", (n, n)), Image.new("RGB", (n, n))
    for i in range(k * k):
        px, py = (i % k) * c, (i // k) * c
        d, l = Image.new("RGB", (c, c)), Image.new("RGB", (c, c))
        dd, ld = ImageDraw.Draw(d), ImageDraw.Draw(l)
        on = r.random() < (.44 if office else .5)
        warm = np.array([255, 196, 120]) if not office else np.array([235, 238, 225])
        if r.random() < .4:
            warm = np.array([255, 214, 150])
        lvl = (.45 + .55 * r.random()) if on else .012
        wall = np.array([46, 44, 42]) * (.6 + .7 * r.random()) + r.integers(-5, 6, 3)
        for y in range(c):
            t = y / c
            dd.line([(0, y), (c, y)], fill=tuple(int(max(0, v * (1.05 - .55 * t))) for v in wall))
            ld.line([(0, y), (c, y)], fill=tuple(int(v * lvl * (.80 - .40 * t)) for v in warm))
        dark = lambda q: tuple(int(v * lvl * q) for v in warm)
        if office:
            for q in range(3):                                   # ceiling light strips
                y = int(c * (.06 + .055 * q)); ins = int(c * (.05 + .06 * q))
                dd.rectangle([ins, y, c - ins, y + 6], fill=(120, 124, 122))
                ld.rectangle([ins, y, c - ins, y + 6], fill=dark(1.25) if on else (0, 0, 0))
            for _ in range(r.integers(2, 5)):                    # desks, monitors, people
                x = int(r.integers(0, c - 90)); w = int(r.integers(60, 150)); h = int(r.integers(80, 190))
                dd.rectangle([x, c - h, x + w, c], fill=(24, 25, 27)); ld.rectangle([x, c - h, x + w, c], fill=dark(.16))
        else:
            for _ in range(r.integers(1, 4)):                    # furniture, pictures
                x = int(r.integers(20, c - 150)); w = int(r.integers(60, 170)); h = int(r.integers(90, 260))
                dd.rectangle([x, c - h, x + w, c], fill=(26, 22, 19)); ld.rectangle([x, c - h, x + w, c], fill=dark(.22))
            x, y = int(r.integers(80, c - 160)), int(r.integers(90, 190))
            dd.rectangle([x, y, x + 80, y + 60], fill=(70, 62, 50)); ld.rectangle([x, y, x + 80, y + 60], fill=dark(.4))
        d, l = d.filter(ImageFilter.GaussianBlur(4)), l.filter(ImageFilter.GaussianBlur(7))
        dd, ld = ImageDraw.Draw(d), ImageDraw.Draw(l)
        kind = r.random()
        if kind < (.45 if office else .30):                      # blinds pulled down part of the way
            stop = int(c * r.uniform(.15, .8)); tone = int(r.integers(120, 185))
            for y in range(0, stop, 14):
                dd.rectangle([0, y, c, y + 9], fill=(tone, tone, tone - 6)); dd.rectangle([0, y + 10, c, y + 13], fill=(60, 60, 58))
                ld.rectangle([0, y, c, y + 9], fill=dark(.42)); ld.rectangle([0, y + 10, c, y + 13], fill=dark(.9))
        elif not office and kind < .85:                          # curtains
            hue = np.array([[205, 198, 184], [186, 176, 160], [150, 80, 66], [104, 122, 134], [196, 178, 128]][r.integers(0, 5)])
            width = int(c * r.uniform(.14, .34))
            for side in (0, 1):
                for q in range(width):
                    s = .62 + .30 * np.sin(q / 8.0 + side) + .08 * np.sin(q / 3.1)
                    x = q if side == 0 else c - 1 - q
                    dd.line([(x, 0), (x, c)], fill=tuple(int(v * s * .72) for v in hue))
                    ld.line([(x, 0), (x, c)], fill=tuple(int(a * v / 255 * lvl * s * .75) for a, v in zip(hue, warm)))
        day.paste(d, (px, py)); lit.paste(l, (px, py))
    day.save(os.path.join(out, f"{name}_col.jpg"), quality=90)
    lit.save(os.path.join(out, f"{name}_emi.jpg"), quality=90)


JOBS = [
    (brick, ("brick_red", (.47, .225, .16), 1)), (brick, ("brick_yellow", (.68, .55, .37), 2)),
    (brick, ("brick_dark", (.25, .155, .13), 3, (.36, .34, .32))),
    (plaster, ()), (concrete, ()), (stone, ()), (slate, ()), (standing_seam, ()), (corrugated, ()),
    (rooftile, ("tile_red", (.60, .36, .26), 41)), (rooftile, ("tile_brown", (.42, .30, .25), 45)),
    (wood, ("wood_warm", (.60, .45, .31), 77)), (wood, ("wood_grey", (.48, .45, .41), 78)),
    (asphalt, ()), (pavers, ()), (grass, ()), (gravel, ()), (bark, ()),
    (windows, ("win_home", 5)), (windows, ("win_office", 8, True)),
]


def _run(job):
    fn, args, out = job
    fn(out, *args)


def generate(out):
    os.makedirs(out, exist_ok=True)
    with ProcessPoolExecutor(4) as ex:
        list(ex.map(_run, [(f, a, out) for f, a in JOBS]))


if __name__ == "__main__":
    generate(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "textures"))
