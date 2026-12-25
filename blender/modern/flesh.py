"""Modelling with smooth fields: a figure is a list of layers (skin, shirt, trousers, shoes), each a signed distance that melts muscles and cloth together.
The surface is polygonised, reduced and unwrapped in Blender; colour, folds, seams and shade are then baked from the same fields into a texture."""
import math
import numpy as np
import bpy  # noqa: F401
import bmesh

F = np.float32
DET = [1.]      # fine relief: weaker while the coarse surface is made, full when the texture is baked
_rng = np.random.default_rng(7); _LAT = _rng.random((64, 64, 64)).astype(F)


def V(*a): return np.array(a, F)
def smin(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25
def smax(a, b, k): return -smin(-a, -b, k)
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (b - a) * t
def flip(P): Q = P.copy(); Q[:, 0] = np.abs(Q[:, 0]); return Q


def noise(P):
    """Smooth value noise, 0..1."""
    i = np.floor(P); f = P - i; f = f * f * (3 - 2 * f); i = i.astype(np.int32) & 63; j = (i + 1) & 63; L = _LAT
    x0, y0, z0, x1, y1, z1 = i[:, 0], i[:, 1], i[:, 2], j[:, 0], j[:, 1], j[:, 2]; u, v, w = f[:, 0], f[:, 1], f[:, 2]
    a = mix(L[x0, y0, z0], L[x1, y0, z0], u); b = mix(L[x0, y1, z0], L[x1, y1, z0], u); c = mix(L[x0, y0, z1], L[x1, y0, z1], u); d = mix(L[x0, y1, z1], L[x1, y1, z1], u)
    return mix(mix(a, b, v), mix(c, d, v), w)
def ridge(P): n = 1 - np.abs(2 * noise(P) - 1); return n * n


def cone(P, a, b, r0, r1):
    a, b = V(*a), V(*b); d = b - a; q = P - a; t = np.clip(q @ d / (d @ d), 0, 1); return np.linalg.norm(q - t[:, None] * d, axis=1) - (r0 + (r1 - r0) * t)
def ell(P, c, r, turn=None):
    q = P - V(*c)
    if turn is not None: q = q @ turn
    r = V(*r); a = np.linalg.norm(q / r, axis=1); b = np.linalg.norm(q / (r * r), axis=1) + 1e-9; return a * (a - 1) / b
def ball(P, c, r): return np.linalg.norm(P - V(*c), axis=1) - r
def box(P, c, h, r, turn=None):
    q = P - V(*c)
    if turn is not None: q = q @ turn
    q = np.abs(q) - V(*h) + r; return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r
def rot(ax, deg):
    """Matrix whose rows turn world into local axes; for `turn`."""
    c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg)); M = {'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[ax]; return np.array(M, F)
def path(P, pts, r):
    """Chain of cones with a blended joint, and how far along it a point lies (0..1)."""
    d = None
    for i in range(len(pts) - 1): c = cone(P, pts[i], pts[i + 1], r[i], r[i + 1]); d = c if d is None else np.minimum(d, c)
    return d


class Layer:
    """f: field; tint: whose colour it takes (0 its own, 1 skin, 2 hair, 3 trousers, 4 second colour, 5 top); paint: function(P, N) -> rgb factor (.5 is neutral); rough."""
    def __init__(s, name, f, tint=5, paint=None, rough=.85): s.name, s.f, s.tint, s.paint, s.rough = name, f, tint, paint, rough


def union(L, P): D = np.stack([l.f(P) for l in L]); return D.min(0), D.argmin(0)
def grad(f, P, h=.0012):
    G = np.empty_like(P)
    for k in range(3): e = np.zeros(3, F); e[k] = h; G[:, k] = f(P + e) - f(P - e)
    return G / (np.linalg.norm(G, axis=1, keepdims=True) + 1e-9)


def nets(L, lo, hi, h, chunk=400000):
    """Naive surface nets on a grid of step h; only cells near the surface are worked out."""
    lo, hi = V(*lo), V(*hi); f = lambda P: np.concatenate([union(L, P[i:i + chunk])[0] for i in range(0, len(P), chunk)])
    H = h * 4; n = np.ceil((hi - lo) / H).astype(int) + 1; g = np.stack(np.meshgrid(*[np.arange(k) for k in n], indexing='ij'), -1).reshape(-1, 3); C = f((lo + g * H).astype(F)).reshape(n)
    N = (n - 1) * 4 + 1; D = np.full(N, 1., F); near = np.abs(C) < H * 2.2; from scipy.ndimage import maximum_filter, zoom
    near = maximum_filter(near, 3); up = np.repeat(np.repeat(np.repeat(near[:-1, :-1, :-1], 4, 0), 4, 1), 4, 2); D[:-1, :-1, :-1] = np.sign(np.repeat(np.repeat(np.repeat(C[:-1, :-1, :-1], 4, 0), 4, 1), 4, 2)); m = np.zeros(N, bool); m[:-1, :-1, :-1] = up
    I = np.argwhere(m); D[m] = f((lo + I * h).astype(F)); s = D < 0; A = [D[a:a - 1 or None, b:b - 1 or None, c:c - 1 or None] for a in (0, 1) for b in (0, 1) for c in (0, 1)]
    S = np.stack([a < 0 for a in A]); cut = S.any(0) & ~S.all(0); Q = np.argwhere(cut); vid = np.full(cut.shape, -1, np.int64); vid[cut] = np.arange(len(Q)); val = np.stack([a[cut] for a in A], 1); P = np.zeros((len(Q), 3)); W = np.zeros(len(Q))
    off = np.array([(a, b, c) for a in (0, 1) for b in (0, 1) for c in (0, 1)], float)
    for i in range(8):
        for j in range(i + 1, 8):
            if np.abs(off[i] - off[j]).sum() != 1: continue
            a, b = val[:, i], val[:, j]; k = (a < 0) != (b < 0); t = a[k] / (a[k] - b[k]); P[k] += off[i] + t[:, None] * (off[j] - off[i]); W[k] += 1
    P = (P / W[:, None] + Q) * h + lo; faces = []
    for ax in range(3):
        a = np.take(s, range(0, N[ax] - 1), ax); b = np.take(s, range(1, N[ax]), ax); E = np.argwhere(a != b); u, v = (ax + 1) % 3, (ax + 2) % 3; E = E[(E[:, u] > 0) & (E[:, v] > 0) & (E[:, u] < cut.shape[u]) & (E[:, v] < cut.shape[v])]
        def at(du, dv): e = E.copy(); e[:, u] -= du; e[:, v] -= dv; return vid[e[:, 0], e[:, 1], e[:, 2]]
        q = np.stack([at(1, 1), at(0, 1), at(0, 0), at(1, 0)], 1); fl = a[E[:, 0], E[:, 1], E[:, 2]]; q[~fl] = q[~fl][:, ::-1]; faces.append(q)
    q = np.concatenate(faces); q = q[(q >= 0).all(1)]; return P.astype(F), q


def mesh(P, q, name='m'):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in P.tolist()], [], q.tolist()); me.update(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def active(o):
    for x in bpy.context.selected_objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o
def biggest(o, keep=40):
    """Throws away crumbs that float inside or around the body."""
    bm = bmesh.new(); bm.from_mesh(o.data); left = set(bm.verts); dead = []
    while left:
        st = [left.pop()]; isle = st[:]
        while st:
            for e in st.pop().link_edges:
                for v in e.verts:
                    if v in left: left.remove(v); st.append(v); isle.append(v)
        if len(isle) < keep: dead += isle
    bmesh.ops.delete(bm, geom=dead, context='VERTS'); bm.to_mesh(o.data); bm.free()
def reduce(o, tris, weight=None):
    """Fewer triangles; `weight`(P) 0..1 says where detail matters."""
    active(o); me = o.data; n = sum(len(p.vertices) - 2 for p in me.polygons)
    if n <= tris: return o
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / n; m.use_collapse_triangulate = True
    if weight is not None:
        P = np.empty(len(me.vertices) * 3, F); me.vertices.foreach_get('co', P); w = weight(P.reshape(-1, 3)); g = o.vertex_groups.new(name='k')
        for i, v in enumerate(w): g.add([i], float(v) * .78, 'REPLACE')
        m.vertex_group = 'k'; m.invert_vertex_group = True; m.vertex_group_factor = 1.
    bpy.ops.object.modifier_apply(modifier=m.name); o.vertex_groups.clear(); biggest(o, 6); return o
def copy(o, name): c = o.copy(); c.data = o.data.copy(); c.name = name; bpy.context.scene.collection.objects.link(c); return c
def unwrap(o, margin=.009, angle=66):
    active(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=margin, area_weight=.3, correct_aspect=True, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
    gather(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=margin, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
def gather(o, small=26):
    """Lays the crumbs of the unwrapping (patches of a few triangles, which take in the colours of whatever lies next to them) flat against the patch they grew from."""
    me = o.data; n = len(me.polygons); lv = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', lv); assert len(lv) == n * 3; V3 = lv.reshape(-1, 3); P = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3); layer = me.uv_layers.active.data; uv = np.empty(len(lv) * 2, F); layer.foreach_get('uv', uv); UV = uv.reshape(-1, 3, 2).astype(float); E = {}
    for t in range(n):
        for i in range(3): a, b = V3[t, i], V3[t, (i + 1) % 3]; E.setdefault((min(a, b), max(a, b)), []).append((t, i))
    up = list(range(n))
    def root(x):
        while up[x] != x: up[x] = up[up[x]]; x = up[x]
        return x
    for v in E.values():
        for (t, i), (q, j) in zip(v, v[1:]):
            a, b, c, d = UV[t, i], UV[t, (i + 1) % 3], UV[q, (j + 1) % 3], UV[q, j]
            if np.abs(a - c).max() + np.abs(b - d).max() < 1e-4 and root(t) != root(q): up[root(t)] = root(q)
    R = np.array([root(t) for t in range(n)]); size = np.bincount(R, minlength=n); nor = np.cross(P[V3[:, 1]] - P[V3[:, 0]], P[V3[:, 2]] - P[V3[:, 0]]); nor /= np.linalg.norm(nor, axis=1, keepdims=True) + 1e-12; import heapq; H = []; before = len(np.unique(R))
    def offer(t):      # a triangle of a big patch offers its edges to the crumbs next to it
        for i in range(3):
            a, b = V3[t, i], V3[t, (i + 1) % 3]
            for q, j in E[(min(a, b), max(a, b))]:
                if q != t and size[R[q]] < small: heapq.heappush(H, (-float(nor[t] @ nor[q]) - 6 * float(np.linalg.norm(P[a] - P[b])), q, j, t, i))
    cr = lambda a, b: a[..., 0] * b[..., 1] - a[..., 1] * b[..., 0]
    for t in range(n):
        if size[R[t]] >= small: offer(t)
    a3 = np.linalg.norm(np.cross(P[V3[:, 1]] - P[V3[:, 0]], P[V3[:, 2]] - P[V3[:, 0]]), axis=1); a2 = np.abs(cr(UV[:, 1] - UV[:, 0], UV[:, 2] - UV[:, 0])); K = math.sqrt(a2.sum() / a3.sum())      # how large a metre is on the picture
    while H:
        _, q, j, t, i = heapq.heappop(H)
        if size[R[q]] >= small: continue
        ua, ub = UV[t, i], UV[t, (i + 1) % 3]; A, B, C = P[V3[t, i]], P[V3[t, (i + 1) % 3]], P[V3[q, (j + 2) % 3]]; e = B - A; l = np.linalg.norm(e) + 1e-12; d = ub - ua; k = np.linalg.norm(d) / l
        if l < 2e-5 or not K * .45 < k < K * 1.7: continue      # a hair-thin edge must not blow its neighbours up
        x = (C - A) @ e / l; h = math.sqrt(max(1e-14, (C - A) @ (C - A) - x * x)); side = np.array([-d[1], d[0]]) / (k * l); side *= -np.sign((UV[t, (i + 2) % 3] - ua) @ side or 1); c = ua + d * (x / l) + side * h * k; I = np.flatnonzero(R == R[t]); W = UV[I]; near = np.abs(W - c).sum(-1) + 9 * (V3[I] != V3[q, (j + 2) % 3])
        if near.min() < .25 * k * max(l, h): m = np.unravel_index(near.argmin(), near.shape); c = W[m]
        T = np.stack([ua, ub, c]); X = np.stack([T.mean(0), T.mean(0) * .4 + c * .6, c * .9 + ua * .1, c * .9 + ub * .1, c * .5 + ua * .47 + ub * .03, c * .5 + ub * .47 + ua * .03]); w = np.stack([cr(W[None, :, (r + 1) % 3] - W[None, :, r], X[:, None] - W[None, :, r]) for r in range(3)]); hit = ((w > 1e-12).all(0) | (w < -1e-12).all(0)).any()
        if hit or abs(cr(ub - ua, c - ua)) < 1e-12: continue
        UV[q, j], UV[q, (j + 1) % 3], UV[q, (j + 2) % 3] = (ub, ua, c) if V3[q, j] == V3[t, (i + 1) % 3] else (ua, ub, c); size[R[q]] -= 1; R[q] = R[t]; size[R[t]] += 1; offer(q)
    layer.foreach_set('uv', UV.reshape(-1).astype(F)); print('patches', before, '->', len(np.unique(R)), 'crumbs left', int((size[R] < small).sum()), 'of', n, 'triangles')
def arrays(o):
    """Corner-split arrays: positions, uv, triangles."""
    me = o.data; me.calc_loop_triangles(); T = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', T); lv = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', lv); P = np.empty(len(me.vertices) * 3, F); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3); uv = np.empty(len(me.loops) * 2, F); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    K = np.concatenate([lv[:, None], np.round(uv * 4096).astype(np.int32)], 1); U, first, inv = np.unique(K, axis=0, return_index=True, return_inverse=True); return P[lv[first]], uv[first], inv.reshape(-1)[T].reshape(-1, 3)


def patches(L, P, tri, small=60):
    """Looks for places where an inner layer shows through an outer one: little islands of a layer on the surface. Returns [(layer, neighbour, triangles, where)]."""
    C = P[tri].mean(1); lab = union(L, C)[1]; _, inv = np.unique(np.round(P * 1e5).astype(np.int64), axis=0, return_inverse=True); t = inv.reshape(-1)[tri]; E = {}
    for i, q in enumerate(t):
        for a, b in ((0, 1), (1, 2), (2, 0)): E.setdefault((min(q[a], q[b]), max(q[a], q[b])), []).append(i)
    nb = [[] for _ in t]
    for v in E.values():
        for a in v:
            for b in v:
                if a != b: nb[a].append(b)
    seen = np.zeros(len(t), bool); out = []; A = np.linalg.norm(np.cross(P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]]), axis=1) / 2
    for i in range(len(t)):
        if seen[i]: continue
        st, isle, rim = [i], [], []; seen[i] = True
        while st:
            k = st.pop(); isle.append(k)
            for m in nb[k]:
                if lab[m] == lab[k]:
                    if not seen[m]: seen[m] = True; st.append(m)
                else: rim.append(lab[m])
        if rim: out.append((L[lab[i]].name, L[int(np.bincount(rim).argmax())].name, len(isle), round(float(A[isle].sum()) * 1e4, 1), tuple(np.round(C[isle].mean(0), 2).tolist())))
    return out


def bake(L, P, uv, tri, N, size):
    """Colour factor, tangent normal, shade, roughness and tint for every texel. N: smooth normals of the low mesh."""
    uvp = uv * size - .5; own = np.full((size, size), -1, np.int32); BA = np.zeros((size, size, 3), F)
    for t, (a, b, c) in enumerate(tri):
        A, B, C = uvp[a], uvp[b], uvp[c]; x0, x1 = int(max(0, math.floor(min(A[0], B[0], C[0]) - 1))), int(min(size - 1, math.ceil(max(A[0], B[0], C[0]) + 1))); y0, y1 = int(max(0, math.floor(min(A[1], B[1], C[1]) - 1))), int(min(size - 1, math.ceil(max(A[1], B[1], C[1]) + 1)))
        d = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1])
        if abs(d) < 1e-9 or x1 < x0 or y1 < y0: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); v = ((X - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (Y - A[1])) / d; w = ((B[0] - A[0]) * (Y - A[1]) - (X - A[0]) * (B[1] - A[1])) / d; u = 1 - v - w; pad = -1.05 / max(1., math.sqrt(abs(d)) * .7); k = np.minimum(np.minimum(u, v), w); sub = own[y0:y1 + 1, x0:x1 + 1]; ok = (k > 0) | ((k > pad) & (sub < 0)); sub[ok] = t; BA[y0:y1 + 1, x0:x1 + 1][ok] = np.stack([u, v, w], -1)[ok]
    M = own >= 0; T = tri[own[M]]; b = np.clip(BA[M], -.2, 1.2); Q = (P[T] * b[..., None]).sum(1); n = (N[T] * b[..., None]).sum(1); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
    e1, e2 = P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]; d1, d2 = uv[T[:, 1]] - uv[T[:, 0]], uv[T[:, 2]] - uv[T[:, 0]]; tg = e1 * d2[:, 1:] - e2 * d1[:, 1:]; dt = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; tg *= np.sign(dt)[:, None]; tg -= n * (tg * n).sum(1, keepdims=True); tg /= np.linalg.norm(tg, axis=1, keepdims=True) + 1e-9; bt = np.cross(n, tg) * np.sign(dt)[:, None]
    fu = lambda X: union(L, X)[0]; ch = 300000; R = np.empty_like(Q); G = np.empty_like(Q); lab = np.empty(len(Q), np.int32); ao = np.empty(len(Q), F)
    for i in range(0, len(Q), ch):
        s = slice(i, i + ch); X = Q[s].copy()
        for _ in range(3): d = np.clip(fu(X), -.012, .012); X -= n[s] * d[:, None]
        R[s] = X; g = grad(fu, X, .0009); G[s] = np.where(((g * n[s]).sum(1) > .15)[:, None], g, n[s]); lab[s] = union(L, X)[1]; o = np.ones(len(X), F)
        for h, k in ((.006, .30), (.018, .30), (.05, .26), (.11, .20)): o -= k * np.clip(1 - fu(X + n[s] * h) / h, 0, 1)
        ao[s] = np.clip(o, 0, 1)
    rgb = np.full((len(Q), 3), .5, F); rough = np.empty(len(Q), F); tint = np.empty(len(Q), np.uint8)
    for i, l in enumerate(L):
        k = lab == i; tint[k] = l.tint; rough[k] = l.rough
        if l.paint is not None and k.any():
            c = l.paint(R[k], G[k]); rgb[k] = c[0] if isinstance(c, tuple) else c
            if isinstance(c, tuple): rough[k] = c[1]
    nt = np.stack([(G * tg).sum(1), (G * bt).sum(1)], 1); A = np.zeros((size, size, 4), F); B = np.zeros((size, size, 4), F); B[..., :2] = .5; A[M, :3] = rgb; A[M, 3] = ao; B[M, :2] = nt * .5 + .5; B[M, 2] = rough; B[M, 3] = tint; A[~M, :3] = .5; A[~M, 3] = 1
    return A, B, M
def smooth(P, tri):
    """Area-weighted normals joined over texture seams."""
    n = np.cross(P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]]); _, inv = np.unique(np.round(P * 1e5).astype(np.int64), axis=0, return_inverse=True); inv = inv.reshape(-1); S = np.zeros((inv.max() + 1, 3)); np.add.at(S, inv[tri].reshape(-1), np.repeat(n, 3, 0)); S /= np.linalg.norm(S, axis=1, keepdims=True) + 1e-12; return S[inv].astype(F)
