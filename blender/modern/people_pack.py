"""Joins the finished pieces of humans.py and faces.py for the game: people.bin.gz (shapes, bones) and two pictures with one tile per piece.
  people_pack.py <folder with .npz> <folder for the game>"""
import gzip, json, os, sys
import numpy as np
from PIL import Image
from simpler import far, simpler
from humans import *
from faces import FACES, HAIR, GLASS

BODY = ['m_tee', 'm_shirt', 'm_suit', 'm_hood', 'm_coat', 'm_old', 'm_work', 'm_shorts', 'm_puffer', 'w_jeans', 'w_dress', 'w_coat', 'w_office', 'w_old', 'w_sport', 'w_knit', 'k_boy', 'k_girl', 'm_pizsi', 'w_pizsi']
sm = lambda a, b, x: step(a, b, x)
def legs(P, T, top=.80):
    """Which leg each point belongs to (1 left, -1 right, 0 both), and the triangles without the few that decimation has stretched from foot to foot. Below the crotch of trousers or the hem of a skirt a whole connected piece goes with one leg."""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components, dijkstra
    x, z = P[:, 0], P[:, 2]; T = np.asarray(T).reshape(-1, 3); _, k = np.unique(np.round(P, 4), axis=0, return_inverse=True); k = k.ravel(); n = k.max() + 1
    def side(T, lim):
        low = z < lim; e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]]]); e = k[e[low[e].all(1)]]; c = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)), directed=False)[1][k]; m = np.bincount(c, x * low) / np.maximum(1, np.bincount(c, low.astype(float))); m = m[c]
        far = np.bincount(c, low & (x > .03)); near = np.bincount(c, low & (x < -.03)); return np.where(low, np.sign(m), 0), bool((np.minimum(far, near) > .12 * (far + near)).any())
    if side(T, .30)[1] or top < .80 and side(T, top - .03)[1]:      # every point goes with the leg it is nearer to along the surface; what ties the two together goes
        e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); L = np.linalg.norm(P[e[:, 0]] - P[e[:, 1]], axis=1) + 1e-5; G = coo_matrix((L, (k[e[:, 0]], k[e[:, 1]])), (n, n)).tocsr(); dl, dr = (dijkstra(G, directed=False, indices=np.unique(k[m & (z < top)]), min_only=True)[k] for m in (x > .05, x < -.05))
        a = (dl < dr)[T]; T = T[~(a.any(1) & ~a.all(1) & (z[T].max(1) < max(.34, top - .01)))]
    for lim in np.arange(top, .06, -.01):
        own, joined = side(T, lim)
        if not joined: return own, T, lim
    return own * 0, T, .3


def weights(P, s, head=False, Nn=None, own=None):
    """Four bones and their shares for every point (rest pose of the modelling space)."""
    n = len(P); w = np.zeros((n, 17), F); x, y, z = P.T; q = np.abs(x); left = x > 0
    neck = sm(1.455, 1.505, z); hd = sm(1.525, 1.585, z)
    if head:      # hair that hangs down follows the shoulders a little
        low = (1 - sm(1.40, 1.545, z)) * .55; w[:, 4] = np.where(y < .02, 1, 1) * hd * 1.; w[:, 3] = (1 - hd) * neck; w[:, 2] = (1 - hd) * (1 - neck)
        if head == 'haj': w[:] = 0; w[:, 4] = 1 - low; w[:, 2] = low
    else:
        sp = sm(1.00, 1.10, z); ch = sm(1.14, 1.27, z); w[:, 0] = 1 - sp; w[:, 1] = sp * (1 - ch); w[:, 2] = sp * ch * (1 - neck); w[:, 3] = sp * ch * neck * (1 - hd); w[:, 4] = sp * ch * neck * hd
        S, d = s.S, V(SN, 0, -CS); Q = flip(P) - V(*S); t = Q @ d; off = Q @ V(CS, 0, SN); out = (Nn * np.stack([np.where(left, 1, -1) * CS, 0 * x, 0 * x + SN], 1)).sum(1); under = sm(.055, .115, t) * sm(.25, -.25, out) * (off > -.125)      # the inner side of a sleeve looks towards the trunk, the trunk looks towards the sleeve
        gate = np.maximum(sm(-.080, -.035, off) * np.where(off < -.02, sm(.45, .0, out), 1), under); a = np.maximum(sm(-.105, .085, t) * gate * sm(.055, .15, q), sm(.262, .30, q) * (t > .12)) * (z > .55); u = (flip(P) - V(*s.E)) @ V(*s.d); wr = (flip(P) - V(*s.W)) @ V(*s.d); f = sm(-.040, .040, u) * a; h = sm(-.018, .018, wr) * f; w *= (1 - a)[:, None]
        for k, m in ((5, left), (8, ~left)): w[:, k] += np.where(m, a - f, 0); w[:, k + 1] += np.where(m, f - h, 0); w[:, k + 2] += np.where(m, h, 0)
        arm_ = a > .5; g = (1 - sm(.845, .965, z)) * (1 - a); kn = 1 - sm(.445, .555, z); an = 1 - sm(.060, .125, z); side = sm(-.045, .045, x); side = side if own is None else np.where(own != 0, own > 0, side)
        for k, m in ((11, side), (14, 1 - side)): w[:, k] += g * m * (1 - kn); w[:, k + 1] += g * m * kn * (1 - an); w[:, k + 2] += g * m * kn * an
        w[:, :5] *= (1 - g)[:, None] if not arm_.all() else 1
    i = np.argsort(-w, 1)[:, :4]; v = np.take_along_axis(w, i, 1); v /= v.sum(1, keepdims=True) + 1e-9; v = np.round(v * 32) / 32; r = np.round(v * 255).astype(int); r[:, 0] += 255 - r.sum(1); return i.astype(np.uint8), np.clip(r, 0, 255).astype(np.uint8)


def order(P, U, N, T):
    """Points in the order in which the triangles meet them, triangles in the order of their first point."""
    T = T[np.lexsort((T.min(1),))]; seen = np.full(len(P), -1); f = T.reshape(-1); _, first = np.unique(f, return_index=True); o = f[np.sort(first)]; seen[o] = np.arange(len(o)); return P[o], U[o], N[o], seen[T]
def delta(a): a = a.astype(np.int64); d = np.diff(a, axis=0, prepend=np.zeros((1, a.shape[1]), np.int64)); return (d & 0xffff).astype(np.uint16)
def planes(a): b = a.astype('<u2').T.copy().view(np.uint8).reshape(a.shape[1], -1, 2); return np.concatenate([b[:, :, 0].ravel(), b[:, :, 1].ravel()]).tobytes()


def shaded(a):
    """Colour with the contact shade mixed in, reddish on the light side of deep folds as in life."""
    c = (a[..., :3] / 255.) ** 2.2 * (.26 + .74 * (a[..., 3:4] / 255.) ** np.array([.92, 1., 1.04])); return np.clip(np.round(c ** (1 / 2.2) * 255), 0, 255).astype(np.uint8)


OLD = np.array([(0, 0, 0), (1, 0, 0), (0, 1, 0), (0, 0, 1), (1, 1, 0), (1, 0, 1)], F); CODE = np.array([(0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1), (0, 1, 1), (0, 1, 0)], F)
def recode(t):
    """Whose colour a texel takes (own, skin, hair, trousers, second colour, top) as three switches, named so that nothing halfway between two clothes ever means skin."""
    q = t.astype(F) / 255; w = np.stack([np.where(o > .5, q, 1 - q).prod(-1) for o in OLD], -1); w = w ** 2; w /= w.sum(-1, keepdims=True) + 1e-9; return np.round(w @ CODE * 255).astype(np.uint16)


def main(src, dst):
    names = [*BODY, *FACES, *HAIR, *GLASS]; tiles = [n for n in names if n not in GLASS] + ['szemuveg']; W, TS = 8, 512; H = -(-len(tiles) // W); A = np.full((H * TS, W * TS, 3), 128, np.uint8); B = np.full_like(A, 128); C = np.zeros((H * TS // 2, W * TS // 2, 3), np.uint8); head, blob = dict(cols=W, rows=H, tile=TS, pieces={}, bones={}), []; at = 0
    for n in names:
        z = np.load(f'{src}/{n}.npz'); g = n in GLASS; k = tiles.index('szemuveg' if g else n); x, y = k % W * TS, k // W * TS; a, b = z['A'], z['B']; S = a.shape[0]; ox = (list(GLASS).index(n) * 256) if g else 0
        a, b = a[::-1], b[::-1]; A[y:y + S, x + ox:x + ox + S] = shaded(a); B[y:y + S, x + ox:x + ox + S] = b[..., :3]; t = recode(b[..., 3:6]); C[y // 2:(y + S) // 2, (x + ox) // 2:(x + ox + S) // 2] = ((t[::2, ::2] + t[1::2, ::2] + t[::2, 1::2] + t[1::2, 1::2]) // 4)
        s = OUTFIT[n][1] if n in OUTFIT else None; L = []
        if s: head['bones'][n] = [[round(float(v), 4) for v in (q[0], q[2], -q[1])] for q in (s.S, s.E, s.W)]
        for i in range(int(z['n'])):
            plain = i == 2 and not g and n not in FACES; v, u, m, t = (z[f'{q}{i}'] for q in 'vunt')
            if plain: kinds = (z['B'][..., 3:6].astype(F) / 255)[..., None, :]; kinds = np.abs(kinds - OLD).sum(-1).argmin(-1); v, m, t, col, kind, _ = far(z['v0'], z['u0'], z['n0'], z['t0'], (shaded(z['A']) / 255.) ** 2.2, kinds, 460 if s else 100); u = np.concatenate([col, kind[:, None]], 1)
            elif i == 1 and s: v, u, m, t = simpler(z['v0'], z['u0'], z['n0'], z['t0'], 2000 if n == 'm_puffer' else 1380)
            P, U, Nn, T = order(v, u, m, t); own, T, top = legs(P, T, .80 if i == 0 else top) if s else (None, T, 0);
            if s: P = P.copy(); P[:, 0] = np.where((own != 0) & (P[:, 0] * own < .004), own * .004, P[:, 0])      # a point that decimation has thrown over to the other leg
            bi, bw = weights(P, s, False if s else 'haj' if n in HAIR else True, Nn, own); scale = S / TS; Q = U; U = None if plain else np.stack([U[:, 0] * scale + ox / TS, (1 - U[:, 1]) * scale], 1); G = np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1); M = np.stack([Nn[:, 0], Nn[:, 2], -Nn[:, 1]], 1)
            parts = [planes(delta(np.round(G * 16000).astype(np.int64))), b'' if plain else planes(delta(np.round(np.clip(U, 0, 1) * 65535).astype(np.int64))), np.round(M * 127).astype(np.int8).T.tobytes(), bi.T.tobytes(), bw.T.tobytes(), planes(delta(T.reshape(-1, 1))), np.concatenate([np.round(np.clip(Q[:, :3], 0, 1) ** (1 / 2.2) * 255), Q[:, 3:]], 1).astype(np.uint8).T.tobytes() if plain else b'']; L.append([at, len(P), T.size, *([1] if plain else [])]); blob += parts; at += sum(map(len, parts))
        head['pieces'][n] = dict(t=k, l=L)
    j = json.dumps(head, separators=(',', ':')).encode(); raw = len(j).to_bytes(4, 'little') + j + b''.join(blob); os.makedirs(dst, exist_ok=True); open(f'{dst}/emberek.bin', 'wb').write(gzip.compress(raw, 9, mtime=0)); Image.fromarray(A).save(f'{dst}/emberek-szin.webp', quality=86, method=6); Image.fromarray(B).save(f'{dst}/emberek-forma.webp', quality=84, method=6); Image.fromarray(C).save(f'{dst}/emberek-festek.webp', lossless=True, method=6)
    for f in sorted(os.listdir(dst)):
        if f.startswith('emberek'): print(f, os.path.getsize(f'{dst}/{f}') // 1024, 'kB')
    print(len(names), 'pieces', A.shape, 'raw', len(raw) // 1024, 'kB')
if __name__ == '__main__': main(*sys.argv[1:3])
