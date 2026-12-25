"""Fewer triangles for somebody seen from further off."""
import ctypes as c
import numpy as np
from meshoptimizer._loader import lib
F, I, Z = c.POINTER(c.c_float), c.POINTER(c.c_uint), c.c_size_t
_f = lib.meshopt_simplifyWithAttributes; _f.restype = Z; _f.argtypes = [I, I, Z, F, Z, Z, F, Z, F, Z, c.c_void_p, Z, c.c_float, c.c_uint, F]


def cut(T, V, at, wt, tris):
    T = np.ascontiguousarray(np.asarray(T).reshape(-1), np.uint32); V = np.ascontiguousarray(V, np.float32); at = np.ascontiguousarray(at, np.float32); wt = np.array(wt, np.float32); p = lambda a, t: a.ctypes.data_as(t); out = np.empty_like(T); err = np.zeros(1, np.float32)
    return out[:_f(p(out, I), p(T, I), len(T), p(V, F), len(V), 12, p(at, F), at.shape[1] * 4, p(wt, F), at.shape[1], None, tris * 3, 10., 0, p(err, F))].astype(np.int64)
def simpler(V, U, N, T, tris):
    """Keeps to points of the fine shape, so the picture on it stays right, and joins along texture seams, where Blender's own decimation gives up and eats shoes instead."""
    k, inv = np.unique(cut(T, V, np.concatenate([N, U], 1), [.10] * 3 + [.35] * 2, tris), return_inverse=True); return V[k], np.asarray(U)[k], np.asarray(N)[k], inv.reshape(-1, 3)


def far(V, U, N, T, A, K, tris, tint=.35):
    """The shape for the distance: no seams at all; every point has one colour, the mean of the cloth around it, and one of the six kinds (own, skin, hair, trousers, second colour, top). A: picture with its bottom row first (0..1, linear), K: kind of every texel."""
    from scipy.spatial import cKDTree
    _, a, k = np.unique(np.round(V, 4), axis=0, return_index=True, return_inverse=True); k = k.ravel(); P = V[a]; M = np.zeros((len(a), 3)); np.add.at(M, k, N); M /= np.linalg.norm(M, axis=1, keepdims=True) + 1e-9; T = np.asarray(T).reshape(-1, 3); W = k[T]; W = W[(W[:, 0] != W[:, 1]) & (W[:, 1] != W[:, 2]) & (W[:, 2] != W[:, 0])]
    n = A.shape[0]; at = lambda uv: tuple(np.clip((uv[:, i] * n).astype(int), 0, n - 1) for i in (1, 0)); mid = np.asarray(U)[T].mean(1); c = at(mid); look = np.array([(.25, .25, .25), (.80, .55, .40), (.10, .05, .02), (.10, .18, .45), (.80, .25, .05), (.45, .45, .10)]) / .2140; c = np.minimum(1, A[c] * np.where(K[c] == 0, 1, 0)[:, None] + A[c] * look[K[c]] * np.where(K[c] == 0, 0, 1)[:, None])      # the borders between clothes, in colours that could be worn
    H = np.zeros((len(a), 4)); [np.add.at(H, k[T[:, i]], np.concatenate([c, np.ones((len(c), 1))], 1)) for i in range(3)]; H = np.sqrt(H[:, :3] / np.maximum(1, H[:, 3:]))
    q, t = np.unique(cut(W, P, np.concatenate([M, H], 1), [.05] * 3 + [tint] * 3, tris), return_inverse=True); P, M, t = P[q], M[q], t.reshape(-1, 3)
    b = np.array([(i + 1 / 3, j + 1 / 3) for i in range(6) for j in range(6 - i)]) / 6; b = np.stack([b[:, 0], b[:, 1], 1 - b.sum(1)], 1); area = np.linalg.norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]), axis=1); S = np.einsum('kj,tjc->tkc', b, V[T]).reshape(-1, 3); G = np.einsum('kj,tjc->tkc', b, N[T]).reshape(-1, 3); uv = np.einsum('kj,tjc->tkc', b, np.asarray(U)[T]).reshape(-1, 2); w = np.repeat(area, len(b))
    y, x = at(uv); C, H = A[y, x], K[y, x]; near = cKDTree(np.concatenate([P, M * .05], 1)).query(np.concatenate([S, G * .05], 1))[1]
    votes = np.zeros((len(P), 6)); np.add.at(votes, (near, H), w); kind = votes.argmax(1); w = w * (H == kind[near]); col = np.zeros((len(P), 3)); np.add.at(col, near, C * w[:, None]); s = np.bincount(near, w, len(P)); return P, M, t, col / np.maximum(s, 1e-12)[:, None], np.where(s > 0, kind, 0), s > 0
