"""Animals, sculpted as one smooth body each instead of being put together from tubes. They face -y and stand on z = 0."""
import math, random
import bmesh, bpy
import numpy as np
from .flesh import V, F, smin, cone, ell, noise, flip, Layer, nets, mesh, reduce, biggest
B = {}
def b(f): B[f.__name__] = f; return f
STEPS = 8   # poses of a walking dog


def blend(P, parts, k):
    d = None
    for q in parts: c = q(P); d = c if d is None else smin(d, c, k)
    return d
def C(*a): return lambda P: cone(P, *a)
def O(c, r, turn=None): return lambda P: ell(P, c, r, turn)
def chain(pts, k=.03):
    """A limb: joints as (x, y, z, r)."""
    return lambda P: blend(P, [C(a[:3], c[:3], a[3], c[3]) for a, c in zip(pts, pts[1:])], k)
def carve(P, T, f, where=None):
    """Splits the triangles of a mesh along the line where a field is zero, so that colours meet in a clean line; `where` keeps it to a part of the body."""
    s = f(P); s = np.where(np.abs(s) < 1e-6, 1e-6, s); P, out, new = list(P), [], {}
    def mid(a, c):
        k = (min(a, c), max(a, c))
        if k not in new: t = s[a] / (s[a] - s[c]); new[k] = len(P); P.append(P[a] + (P[c] - P[a]) * t)
        return new[k]
    on = where(np.array(P)[np.array(T)].mean(1)) if where else np.ones(len(T), bool)
    for t, w in zip(T, on):
        q = [s[i] < 0 for i in t]
        if not w or all(q) or not any(q): out.append(tuple(t)); continue
        k = q.index(sum(q) == 1); a, c, d = t[k], t[(k + 1) % 3], t[(k + 2) % 3]; m, n = mid(a, c), mid(a, d); out += [(a, m, n), (m, c, d), (m, d, n)]
    return np.array(P), out
def sculpt(p, f, lo, hi, h, tris, key, far=.16, cuts=[], angle=70, slices=[], fine=0):
    """Skins a field, thins it out and gives every face its colour. `cuts` are fields that change sign where colours change (`slices` too, but `key` works those out itself); `key`(x, y, z, signs) names the colour."""
    P, q = nets([Layer('b', f)], lo, hi, h * (1.5 if p.lod else 1)); o = mesh(P, q); biggest(o); reduce(o, int(tris * far) if p.lod else tris); me = o.data
    if fine and not p.lod:      # long triangles would tear the edge of a patch of colour
        bm = bmesh.new(); bm.from_mesh(me)
        for _ in range(4): E = [e for e in bm.edges if e.calc_length() > fine]; bmesh.ops.subdivide_edges(bm, edges=E, cuts=1) if E else None; bmesh.ops.triangulate(bm, faces=bm.faces[:], quad_method='SHORT_EDGE', ngon_method='BEAUTY')
        bm.to_mesh(me); bm.free()
    me.calc_loop_triangles(); V_ = np.array([v.co[:] for v in me.vertices]); T = [tuple(t.vertices) for t in me.loop_triangles]; bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
    if not p.lod:
        for c in cuts + slices: V_, T = carve(V_, T, *(c if isinstance(c, tuple) else (c,)))
    bm = bmesh.new(); W = [bm.verts.new(v) for v in V_]
    for t in T:
        try: bm.faces.new([W[i] for i in t])
        except ValueError: pass
    bmesh.ops.dissolve_degenerate(bm, dist=.0004, edges=bm.edges[:]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.faces.ensure_lookup_table(); M = np.array([f.calc_center_median()[:] for f in bm.faces]); S = np.stack([c(M) < 0 for c in cuts], 1) if cuts else np.zeros((len(M), 1), bool); K = [key(*m, g) for m, g in zip(M.tolist(), S.tolist())]; bm.faces.index_update(); p.put(bm, lambda f: K[f.index], 0, 0, angle)
X, Y, Z = (lambda P: P[:, 0]), (lambda P: P[:, 1]), (lambda P: P[:, 2])
def eyes(p, x, y, z, r):
    if not p.lod: [p.ball(s * x, y, z, r, 'gloss', n=1) for s in (-1, 1)]
def tail(p, pts, r, key, n=6): p.tube(pts, r, key, 4 if p.lod else n)


def swing(ph, amp=.44):
    """Where a leg is in its step: how far it is turned forward, and how much it is folded while it is carried on."""
    ph %= 1
    if ph < .6: return amp * (1 - 2 * ph / .6), 0.
    t = (ph - .6) / .4; return -amp * math.cos(math.pi * t), math.sin(math.pi * t)
def limb(pts, th, fold, bend):
    """Turns a limb about its first joint by th and folds the next ones; bend: signs of folding at every joint."""
    out, turn = [pts[0]], th
    for i, (a, c) in enumerate(zip(pts, pts[1:])):
        dy, dz = c[1] - a[1], c[2] - a[2]; turn += fold * bend[i]; s, k = math.sin(turn), math.cos(turn); q = out[-1]; out.append((c[0], q[1] + dy * k + dz * s, q[2] - dy * s + dz * k, c[3]))
    return out
def dog(p, step=None):
    leg = lambda pts, off, bend: limb(pts, *(swing(step / STEPS + off) if step is not None else (0, 0)), bend); up = 0 if step is None else .006 * math.cos(4 * math.pi * step / STEPS)
    fore, hind = [(.058, -.20, .43, .064), (.074, -.150, .300, .044), (.072, -.180, .150, .027), (.072, -.188, .048, .0235), (.072, -.222, .024, .0265)], [(.054, .25, .43, .088), (.078, .185, .295, .054), (.074, .318, .170, .0245), (.074, .296, .048, .022), (.074, .262, .024, .0265)]
    legs = []
    for s, o in ((1, 0), (-1, .5)): legs += [[(s * a, y, z, r) for a, y, z, r in leg(fore, o + .28, (0, .25, .9, -.2))], [(s * a, y, z, r) for a, y, z, r in leg(hind, o, (-.35, .95, -.7, 0))]]
    trunk = [O((0, -.165, .432 + up), (.102, .170, .140)), C((0, -.10, .452 + up), (0, .20, .474 + up), .108, .088), O((0, .245, .462 + up), (.092, .120, .108)), C((0, -.23, .49 + up), (0, -.355, .625 + up), .094, .074)]
    n = 0 if step is None else .010 * math.sin(4 * math.pi * step / STEPS); z = lambda v: v + up + n
    head = [O((0, -.408, z(.682)), (.074, .086, .070)), C((0, -.462, z(.664)), (0, -.572, z(.650)), .050, .039), C((0, -.44, z(.634)), (0, -.552, z(.622)), .038, .028), C((0, -.45, z(.705)), (0, -.40, z(.722)), .036, .040)]
    ears = lambda P: ell(flip(P), (.079, -.385, z(.662)), (.0150, .040, .068), np.array([[.97, 0, .23], [0, 1, 0], [-.23, 0, .97]], F))
    def f(P):
        d = smin(blend(P, trunk, .07), blend(P, head, .035), .05); d = smin(d, ears(P), .010)
        for l in legs: d = smin(d, chain(l, .022)(P), .034)
        return d - .0035 * noise(P * 34)
    paws = lambda P: np.min([np.minimum(cone(P, l[3][:3], l[4][:3], .001, .001), 9) for l in legs], 0) - .040
    white = [lambda P: np.maximum(Y(P) + .496 + .9 * np.abs(X(P)) * (Z(P) > z(.67)), Z(P) - z(.684) + np.abs(X(P)) * .5), lambda P: np.maximum.reduce([Y(P) + .20, np.abs(X(P)) - .055 + np.maximum(0, .36 - Z(P)) * .3, Z(P) - .60 - up, .30 - Z(P), Z(P) - up - .455 + (Y(P) + .23) * 1.08]), paws]
    sculpt(p, f, (-.15, -.66, -.02), (.15, .44, .82), .0085, 960 if step is None else 820, lambda x, y, z_, s: '#e9e1d2' if any(s) else 'dye', .15, white); eyes(p, .0535, -.474, z(.702), .0125); w = 0 if step is None else .05 * math.sin(2 * math.pi * step / STEPS)
    if not p.lod: p.ball(0, -.606, z(.668), .0175, 'gloss', sx=1.2, sz=.85, n=2)
    tail(p, [(0, .32, .500 + up), (w * .4, .42, .515 + up), (w, .495, .575 + up), (w * 1.5, .53, .655 + up)], [.038, .029, .022, .008], 'dye')
    ax = V(0, -.125, .145); ax /= np.linalg.norm(ax); u = V(1, 0, 0); v = np.cross(ax, u); c = V(0, -.300, .565 + up)
    if not p.lod: p.tube([tuple(c + u * math.cos(a) * .0895 + v * math.sin(a) * .0925) for a in np.linspace(0, 2 * math.pi, 15)[:-1]], .0095, '#b8322c', 5, close=True)
B['dog'] = dog
for _k in range(STEPS): B[f'dog{_k}'] = (lambda k: lambda p: dog(p, k))(_k)


def four(parts, fore, hind, k=.12, kl=.05, rough=0., freq=6., extra=None):
    """A standing four-legged body: trunk parts, one front and one hind leg (mirrored), and whatever else is given."""
    def f(P):
        Q = flip(P); d = blend(P, parts, k); d = smin(d, chain(fore, kl)(Q), kl * 1.6); d = smin(d, chain(hind, kl)(Q), kl * 1.6)
        if extra: d = extra(P, Q, d)
        return d - rough * noise(P * freq) if rough else d
    return f
@b
def cow(p):
    fore, hind = [(.15, -.46, .98, .17), (.20, -.40, .70, .105), (.185, -.46, .40, .064), (.185, -.44, .15, .046), (.185, -.47, .055, .064)], [(.15, .74, 1.08, .22), (.235, .56, .76, .145), (.20, .86, .50, .072), (.20, .81, .16, .049), (.20, .78, .055, .066)]
    body = [O((0, -.36, 1.03), (.29, .46, .37)), O((0, .28, 1.0), (.355, .52, .40)), O((0, .74, 1.12), (.28, .28, .27)), C((0, -.52, 1.31), (0, .84, 1.30), .07, .075)]
    def extra(P, Q, d):
        d = smin(d, blend(P, [C((0, -.66, 1.16), (0, -1.10, 1.36), .20, .135), C((0, -.70, .88), (0, -1.02, 1.16), .06, .05)], .12), .14); h = blend(P, [O((0, -1.22, 1.41), (.125, .17, .135)), C((0, -1.28, 1.33), (0, -1.52, 1.17), .105, .088), O((0, -1.53, 1.165), (.098, .068, .078))], .09); d = smin(d, h, .08)
        d = smin(d, ell(Q, (.215, -1.13, 1.43), (.105, .028, .055), np.array([[.96, 0, -.25], [0, 1, 0], [.25, 0, .96]], F)), .03); return smin(d, ell(P, (0, .46, .64), (.17, .20, .12)), .06)
    spots = lambda P: np.minimum(.555 - noise(np.stack([X(P) * 2.6 + 3.4, Y(P) * 1.9 + 8.3, Z(P) * 1.7 + 2.2], 1)), np.minimum(Z(P) - .56, np.abs(X(P)) + .02 - .068 * np.clip((-1.12 - Y(P)) / .12, 0, 1) * np.clip((Z(P) - 1.10) / .12, 0, 1)))
    cuts = [lambda P: Z(P) - .085, lambda P: Y(P) + 1.535 + .25 * np.abs(X(P)), lambda P: np.maximum.reduce([.24 - Y(P), Z(P) - .60, np.abs(X(P)) - .14]), spots]
    sculpt(p, four(body, fore, hind, extra=extra), (-.45, -1.70, -.02), (.45, 1.12, 1.62), .021, 1600, lambda x, y, z, s: '#2b2420' if s[0] else '#c99c8c' if s[1] or s[2] else '#f0ebe0' if s[3] else 'dye', .13, cuts, fine=.075); eyes(p, .108, -1.27, 1.45, .021)
    if not p.lod: [p.tube([(s * .07, -1.13, 1.53), (s * .17, -1.13, 1.60), (s * .20, -1.18, 1.70)], [.028, .021, .006], '#d9cfb8', 7) for s in (-1, 1)]
    tail(p, [(0, 1.0, 1.28), (0, 1.09, 1.10), (0, 1.07, .72)], [.035, .02, .014], '#f0ebe0'); p.ball(0, 1.07, .62, .045, '#3a2f29', sz=2.2, n=1)
def equine(p, key, mane, cuts=[], tris=1900, tuft=False, slices=[]):
    fore, hind = [(.12, -.50, 1.16, .16), (.165, -.42, .90, .098), (.150, -.47, .50, .054), (.150, -.45, .19, .036), (.150, -.49, .055, .055)], [(.13, .68, 1.24, .21), (.195, .50, .90, .125), (.165, .82, .60, .058), (.165, .77, .20, .037), (.165, .73, .055, .057)]
    body = [O((0, -.38, 1.17), (.24, .40, .32)), O((0, .16, 1.17), (.27, .46, .31)), O((0, .64, 1.27), (.255, .30, .26)), C((0, -.50, 1.45), (0, .60, 1.45), .06, .06)]
    def extra(P, Q, d):
        d = smin(d, blend(P, [C((0, -.60, 1.36), (0, -.96, 1.84), .20, .105), C((0, -.52, 1.52), (0, -.88, 1.92), .07, .05)], .12), .12); d = smin(d, blend(P, [O((0, -1.05, 1.93), (.095, .13, .115)), C((0, -1.08, 1.88), (0, -1.40, 1.64), .102, .068), O((0, -1.42, 1.63), (.066, .066, .066))], .09), .06)
        return smin(d, blend(Q, [C((.055, -.98, 2.00), (.066, -.985, 2.135), .030, .008)], .02), .03)
    sculpt(p, four(body, fore, hind, extra=extra), (-.36, -1.58, -.02), (.36, 1.02, 2.20), .021, tris, key, .13, cuts, slices=slices); eyes(p, .083, -1.13, 1.95, .019)
    M = [(0, -.55, 1.60), (0, -.70, 1.78), (0, -.86, 1.95), (0, -.97, 2.05), (0, -1.08, 2.04)]; bm = bmesh.new(); n = len(M)   # a crest of hair
    for s in ((0,) if tuft else (-1, 1)): v = [[bm.verts.new((s * (.03 + .05 * t), y + (.02 if t else 0), z - (.20 * t if not tuft else -.09 * t) + .02 * (i % 2) * t)) for t in (0, 1)] for i, (_, y, z) in enumerate(M)]; [bm.faces.new((v[i][0], v[i + 1][0], v[i + 1][1], v[i][1])) for i in range(n - 1)]; tuft and [bm.faces.new([w.co and bm.verts.new(w.co) for w in (v[i][1], v[i + 1][1], v[i + 1][0], v[i][0])]) for i in range(n - 1)]
    p.put(bm, mane, 0, 0, 60); p.tube(M[:-1], [.045, .05, .045, .03], mane, 6)
@b
def horse(p):
    cuts = [lambda P: Z(P) - .085, lambda P: np.maximum(Z(P) - .42, Y(P)), lambda P: np.maximum(Z(P) - .24, .5 - Y(P)), lambda P: np.maximum.reduce([np.abs(X(P)) - .032 + np.maximum(0, -1.32 - Y(P)) * .2, Y(P) + 1.10, 1.70 - Z(P) + (-1.38 - Y(P)) * .7])]
    equine(p, lambda x, y, z, s: '#1d1714' if s[0] or s[1] else '#ece7dc' if s[2] or s[3] else 'dye', '#1d1512', cuts); tail(p, [(0, .88, 1.38), (0, 1.02, 1.24), (0, 1.06, .95), (0, 1.03, .55)], [.045, .075, .07, .02], '#1d1512', 8)
@b
def zebra(p):
    a, c = '#efece4', '#1b1a1a'
    slant = lambda P: Y(P) - .55 * (Z(P) - 1.5); lean = lambda P: Y(P) + .10 * np.clip(Y(P) / .4, -1, 1) * Z(P); leg = lambda P: (Z(P) < .90) & ((Y(P) < -.25) | (Y(P) > .35)); face = lambda P: -.8 * (Y(P) + 1.0) - .6 * (Z(P) - 1.97); head = lambda P: (face(P) > 0) & (Z(P) > 1.45) & (Y(P) < -1.02); neck = lambda P: ~leg(P) & ~head(P) & (slant(P) < -.47); trunk = lambda P: ~leg(P) & ~head(P) & (slant(P) >= -.47)
    cut = lambda f, v, w: (lambda P: f(P) - v, w); S = [cut(Z, .90, None), cut(slant, -.47, lambda P: Z(P) > .90)] + [cut(Z, .10 + i * .062, leg) for i in range(14)] + [cut(Y, -1.02, lambda P: Z(P) > 1.45), cut(face, 0, lambda P: (Z(P) > 1.45) & (Y(P) < -1.02))] + [cut(face, i * .046, head) for i in range(1, 10)] + [cut(slant, -.47 - i * .066, neck) for i in range(15)] + [cut(lean, -.56 + i * .080, trunk) for i in range(20)]
    def key(x, y, z, _):
        P = np.array([[x, y, z]]); q = (z - .10) / .062 if leg(P)[0] else min(9, face(P)[0] / .046) if head(P)[0] else (slant(P)[0] + .47) / .066 if neck(P)[0] else (lean(P)[0] + .56) / .080; return '#b5b2ac' if p.lod else c if z < .085 or math.floor(q) % 2 else a
    equine(p, key, c, [], 1150, True, S); tail(p, [(0, .88, 1.36), (0, .98, 1.15), (0, .98, .80)], [.03, .02, .035], c)
@b
def sheep(p):
    w, d_ = '#ece6d8', '#2a2522'; fore, hind = [(.12, -.27, .55, .08), (.13, -.25, .36, .045), (.125, -.28, .20, .027), (.125, -.28, .03, .032)], [(.12, .36, .58, .10), (.145, .28, .40, .055), (.13, .41, .25, .028), (.13, .38, .03, .033)]
    wool = [O((0, -.10, .70), (.27, .38, .27)), O((0, .26, .71), (.29, .36, .28)), C((0, -.36, .78), (0, -.48, .92), .17, .125), O((0, -.49, 1.03), (.10, .10, .07))]
    def f(P):
        q = P * 9; n = noise(q) - .5; d = blend(P, wool, .12) - .055 * n - .02 * (noise(P * 24) - .5); Q = flip(P); return np.minimum(d, np.minimum(chain(fore, .03)(Q), chain(hind, .03)(Q)))
    head = lambda P: smin(blend(P, [O((0, -.56, .955), (.072, .10, .078)), C((0, -.60, .93), (0, -.755, .84), .062, .042)], .04), ell(flip(P), (.125, -.52, .965), (.075, .022, .034), np.array([[.94, 0, .34], [0, 1, 0], [-.34, 0, .94]], F)), .025)
    sculpt(p, f, (-.36, -.70, -.02), (.36, .72, 1.18), .017, 1500, lambda x, y, z, s: d_ if s[0] else w, .13, [lambda P: np.maximum(Z(P) - .44, .012 - (blend(P, wool, .12) + .012))], angle=48); sculpt(p, head, (-.24, -.84, .74), (.24, -.42, 1.08), .0095, 360, lambda *q: d_, .25); eyes(p, .058, -.625, .975, .011)
@b
def elephant(p):
    g = '#8a8784'; fore, hind = [(.40, -.92, 1.85, .40), (.47, -.90, 1.10, .27), (.47, -.92, .55, .215), (.47, -.94, .16, .235)], [(.36, 1.12, 1.80, .50), (.47, .98, 1.10, .31), (.47, 1.16, .55, .215), (.47, 1.12, .16, .23)]
    body = [O((0, -.65, 2.0), (.72, .85, .80)), O((0, .45, 1.92), (.86, 1.05, .88)), O((0, 1.15, 1.98), (.70, .62, .74))]
    def extra(P, Q, d):
        d = smin(d, blend(P, [O((0, -1.66, 2.42), (.50, .50, .56)), C((0, -1.30, 2.25), (0, -1.62, 2.38), .52, .44)], .2), .22); t = blend(P, [C((0, -2.02, 2.30), (0, -2.34, 1.80), .27, .20), C((0, -2.34, 1.80), (0, -2.42, 1.10), .20, .145), C((0, -2.42, 1.10), (0, -2.39, .60), .145, .11), C((0, -2.39, .60), (0, -2.58, .34), .11, .075)], .09) + .010 * np.cos(P[:, 2] * 62)
        d = smin(d, t, .12); e = ell(Q, (.70, -1.42, 2.30), (.055, .44, .60), np.array([[.90, .43, 0], [-.43, .90, 0], [0, 0, 1]], F)); return smin(d, e, .05)
    sculpt(p, four(body, fore, hind, .22, .1, .02, 4., extra), (-1.1, -2.75, -.02), (1.1, 1.95, 3.1), .042, 2500, lambda *q: g, .13); eyes(p, .43, -1.98, 2.50, .036)
    [p.tube([(s * .24, -1.96, 2.0), (s * .31, -2.34, 1.70), (s * .28, -2.72, 1.80)], [.07, .055, .012], '#efe8d6', 8) for s in (-1, 1)]; tail(p, [(0, 1.74, 2.2), (0, 1.90, 1.7), (0, 1.88, 1.05)], [.06, .03, .025], g); p.ball(0, 1.88, .98, .05, '#3a3632', sz=1.8, n=1)
@b
def giraffe(p):
    c, q = '#dcb272', '#8f5526'; fore, hind = [(.14, -.62, 2.60, .20), (.19, -.56, 2.05, .115), (.175, -.62, 1.15, .066), (.175, -.60, .30, .048), (.175, -.64, .07, .075)], [(.14, .62, 2.38, .23), (.20, .46, 1.90, .135), (.18, .74, 1.20, .070), (.18, .70, .30, .048), (.18, .66, .07, .076)]
    body = [O((0, -.50, 2.66), (.30, .42, .44)), O((0, .06, 2.46), (.34, .52, .38)), O((0, .52, 2.38), (.29, .32, .31)), C((0, -.60, 3.0), (0, .55, 2.62), .07, .07)]
    def extra(P, Q, d):
        d = smin(d, blend(P, [C((0, -.62, 2.88), (0, -1.0, 3.78), .26, .155), C((0, -1.0, 3.78), (0, -1.26, 4.78), .155, .10)], .2), .2); d = smin(d, blend(P, [O((0, -1.32, 4.90), (.11, .17, .12)), C((0, -1.38, 4.86), (0, -1.72, 4.64), .098, .055), O((0, -1.76, 4.62), (.062, .06, .052))], .07), .07)
        d = smin(d, C((.05, -1.26, 4.99), (.06, -1.235, 5.17), .024, .020)(Q), .02); d = smin(d, O((.06, -1.235, 5.19), (.034, .034, .034))(Q), .01); return smin(d, ell(Q, (.20, -1.20, 4.93), (.115, .03, .055)), .03)
    R = np.random.RandomState(8); S = np.concatenate([np.stack([np.full(170, s) * R.uniform(.05, .3, 170), R.uniform(-1.4, .95, 170), R.uniform(1.3, 4.7, 170)], 1) for s in (-1, 1)])
    for _ in range(12):   # spreads the patches evenly
        D = S[:, None] - S[None]; r = np.linalg.norm(D, axis=2) + np.eye(len(S)); S = S + (D / r[..., None] ** 3 * (r < .5)[..., None]).sum(1) * .0012
    def patch(P):
        r = np.sort(np.linalg.norm(P[:, None] - S[None], axis=2), axis=1); return np.where((Z(P) < 1.25) | (Z(P) > 4.78) | (Y(P) < -1.34), 1., .045 - (r[:, 1] - r[:, 0]))
    sculpt(p, four(body, fore, hind, .14, .06, extra=extra), (-.45, -1.88, -.02), (.45, 1.0, 5.3), .026, 2900, lambda x, y, z, s: '#4a3524' if s[0] else '#2b2019' if s[1] else q if s[2] else c, .08, [lambda P: Z(P) - .10, lambda P: 5.13 - Z(P), patch]); eyes(p, .095, -1.40, 4.92, .021)
    tail(p, [(0, .80, 2.45), (0, .92, 2.0), (0, .90, 1.5)], [.035, .018, .012], c); p.ball(0, .90, 1.40, .04, '#2b2019', sz=2.4, n=1)
@b
def lion(p):
    c, m = '#cf9d5c', '#7a4a22'; fore, hind = [(.13, -.44, .86, .15), (.165, -.38, .62, .088), (.155, -.42, .34, .060), (.155, -.41, .11, .052), (.155, -.49, .045, .055)], [(.12, .56, .86, .18), (.18, .42, .60, .115), (.16, .68, .36, .052), (.16, .62, .11, .047), (.16, .53, .045, .055)]
    body = [O((0, -.32, .87), (.21, .38, .25)), C((0, -.05, .90), (0, .42, .90), .19, .165), O((0, .52, .90), (.175, .24, .20))]
    def extra(P, Q, d):
        d = smin(d, C((0, -.52, .96), (0, -.76, 1.12), .19, .15)(P), .1); return smin(d, blend(P, [O((0, -.86, 1.17), (.125, .145, .13)), C((0, -.92, 1.12), (0, -1.05, 1.09), .082, .062)], .05), .05)
    mane = lambda P: blend(P, [O((0, -.70, 1.12), (.27, .22, .30)), O((0, -.52, .92), (.24, .24, .30)), O((0, -.74, 1.32), (.20, .16, .13))], .1) - .05 * (noise(P * 8) - .5) - .03 * (noise(P * V(26, 26, 9)) - .5)
    sculpt(p, four(body, fore, hind, .1, .045, extra=extra), (-.32, -1.16, -.02), (.32, .86, 1.45), .016, 1700, lambda x, y, z, s: '#2b201a' if s[0] else '#efe0c2' if s[1] else c, .13, [lambda P: np.maximum(Y(P) + 1.095, 1.105 - Z(P)), lambda P: np.minimum(np.maximum(Y(P) + .99, Z(P) - 1.10), np.maximum.reduce([Z(P) - .74, np.abs(X(P)) - .09, np.abs(Y(P)) - .35]))]); sculpt(p, mane, (-.36, -.98, .48), (.36, -.22, 1.58), .02, 760, lambda *q: m, .16, angle=45); eyes(p, .062, -.975, 1.205, .014)
    [p.ball(s * .115, -.80, 1.335, .045, c, sy=.5, n=1) for s in (-1, 1)]; tail(p, [(0, .72, .95), (0, .94, .75), (0, 1.12, .55), (0, 1.28, .62)], [.032, .024, .019, .017], c); p.ball(0, 1.33, .66, .045, m, sy=1.5, n=1)
