"""Small modelling kit on top of Blender's bmesh: rounded solids, lofts and tubes with smooth, area-weighted normals and
ray-traced contact shading per vertex. Authoring space is the game's: x right, y back (front faces -y), z up, metres."""
import math
import bpy  # noqa: F401  (has to come before bmesh)
import bmesh
import numpy as np
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

PI = math.pi


def rrect(hw, y0, y1, r, n=4, side=1, cx=0.):
    """Rounded rectangle outline, counter-clockwise from above; `side` splits the long edges."""
    r = min(r, hw - 1e-3, (y1 - y0) / 2 - 1e-3); P = []
    for k, (x, y) in enumerate(((hw - r, y1 - r), (-hw + r, y1 - r), (-hw + r, y0 + r), (hw - r, y0 + r))):
        for i in range(n + 1): a = PI / 2 * (k + i / n); P.append((cx + x + r * math.cos(a), y + r * math.sin(a)))
        if side > 1 and k % 2:
            a, b = P[-1], (P[-1][0], y0 + r if k == 1 else y1 - r); P += [(a[0], a[1] + (b[1] - a[1]) * i / side) for i in range(1, side)]
    return P


class Piece:
    def __init__(s, name, lod=0): s.name, s.lod, s.M, s.parts, s.spots = name, lod, [Matrix()], [], []

    # -- placement
    def at(s, x=0, y=0, z=0, rz=0, rx=0, ry=0, k=1, fn=None):
        s.M.append(s.M[-1] @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(rz), 4, 'Z') @ Matrix.Rotation(math.radians(rx), 4, 'X') @ Matrix.Rotation(math.radians(ry), 4, 'Y') @ Matrix.Scale(k, 4)); fn(); s.M.pop()
    def put(s, bm, mats, bevel=0., seg=2, angle=38, sharp=30):
        """mats: one material or a function(face) -> material."""
        if bevel and not (s.lod and bevel < .09):
            bm.normal_update(); E = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(sharp)]
            bmesh.ops.bevel(bm, geom=E, offset=bevel, offset_type='OFFSET', segments=1 if s.lod or bevel < .032 else seg, profile=.5, affect='EDGES', clamp_overlap=True)
        bm.normal_update(); names = [mats(f) if callable(mats) else mats for f in bm.faces]; bm.faces.ensure_lookup_table()
        for f, m in zip(bm.faces, names): f.material_index = s.key(m)
        if s.M[-1].determinant() < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        bm.transform(s.M[-1]); bm.normal_update(); s.parts.append((bm, math.radians(angle)))
    keys = []; bone = 0
    def key(s, m):
        """Pieces that move carry the number of their bone behind the material: 'skin|3'."""
        if s.bone: m = f'{m}|{s.bone}'
        if m not in Piece.keys: Piece.keys.append(m)
        return Piece.keys.index(m)

    # -- solids
    def box(s, x0, y0, z0, x1, y1, z1, m, b=.02, seg=2, angle=38):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bm.transform(Matrix.Translation(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)) @ Matrix.Diagonal((x1 - x0, y1 - y0, z1 - z0, 1))); s.put(bm, m, min(b, .45 * min(x1 - x0, y1 - y0, z1 - z0)), seg, angle)
    def cbox(s, x, y, z, w, d, h, m, b=.02, **k): s.box(x - w / 2, y - d / 2, z, x + w / 2, y + d / 2, z + h, m, b, **k)
    def cyl(s, a, b, r, m, r1=None, n=14, bevel=0., seg=2, caps=True):
        a, b = Vector(a), Vector(b); r1 = r if r1 is None else r1; n = max(5, n // 2) if s.lod else n; d = b - a
        if s.lod and max(r, r1) < .025: n = 3
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=caps, segments=n, radius1=r, radius2=max(r1, 1e-4), depth=d.length); bm.transform(Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()); s.put(bm, m, bevel, seg, 50)
    def ball(s, x, y, z, r, m, sx=1, sy=1, sz=1, n=2, rough=0., seed=0, freq=1.6):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=max(1, n - s.lod), radius=1)
        for v in bm.verts: v.co *= 1 + (noise.noise(v.co * freq + Vector((seed, seed * 1.7, 0))) * rough if rough else 0)
        bm.transform(Matrix.Translation((x, y, z)) @ Matrix.Diagonal((r * sx, r * sy, r * sz, 1))); s.put(bm, m, 0, 0, 80)
    def tube(s, pts, r, m, n=8, close=False):
        P = [Vector(p) for p in pts]; n = max(3, n // 2) if s.lod else n; bm = bmesh.new(); R = []; up = Vector((0, 0, 1))
        for i, p in enumerate(P):
            t = ((P[(i + 1) % len(P)] if close or i + 1 < len(P) else p) - (P[i - 1] if close or i else p)).normalized(); u = t.cross(up if abs(t.z) < .95 else Vector((1, 0, 0))).normalized(); w = u.cross(t); q = r[i] if isinstance(r, (list, tuple)) else r
            R.append([bm.verts.new(p + (u * math.cos(2 * PI * k / n) + w * math.sin(2 * PI * k / n)) * q) for k in range(n)])
        for i in range(len(R) - (0 if close else 1)):
            A, B = R[i], R[(i + 1) % len(R)]
            for k in range(n): bm.faces.new((A[k], A[(k + 1) % n], B[(k + 1) % n], B[k]))
        if not close: bm.faces.new(R[0][::-1]); bm.faces.new(R[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); s.put(bm, m, 0, 0, 60 if n > 5 else 100)
    def loft(s, rings, m, cap0=True, cap1=True, angle=40, bevel=0.):
        """rings: equally long point lists (counter-clockwise from above, bottom to top); m: material or f(ring, segment, centre)."""
        bm = bmesh.new(); R = [[bm.verts.new(p) for p in r] for r in rings]; n = len(R[0]); F = {}
        for i in range(len(R) - 1):
            for k in range(n):
                f = bm.faces.new((R[i][k], R[i][(k + 1) % n], R[i + 1][(k + 1) % n], R[i + 1][k])); f.tag = True; F[f] = (i, k)
        if cap0: F[bm.faces.new(R[0][::-1])] = (-1, 0)
        if cap1: F[bm.faces.new(R[-1])] = (len(R) - 1, 0)
        mm = {}
        for f, (i, k) in F.items(): mm[f] = m(i, k, f.calc_center_median()) if callable(m) else m
        s.put(bm, lambda f: mm.get(f, 'paint'), 0 if not bevel else bevel, 2, angle)
    def slab(s, poly, z0, z1, m, b=.02, seg=2, angle=38):
        bm = bmesh.new(); A = [bm.verts.new((*p, z0)) for p in poly]; B = [bm.verts.new((*p, z1)) for p in poly]; n = len(poly)
        for k in range(n): bm.faces.new((A[k], A[(k + 1) % n], B[(k + 1) % n], B[k]))
        bm.faces.new(A[::-1]); bm.faces.new(B); s.put(bm, m, b, seg, angle)
    def side(s, prof, x0, x1, m, b=.02, seg=2, angle=38):
        """Side profile (y, z), extruded across x."""
        bm = bmesh.new(); A = [bm.verts.new((x0, *p)) for p in prof]; B = [bm.verts.new((x1, *p)) for p in prof]; n = len(prof)
        for k in range(n): bm.faces.new((A[k], A[(k + 1) % n], B[(k + 1) % n], B[k]))
        bm.faces.new(A[::-1]); bm.faces.new(B); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); s.put(bm, m, b, seg, angle)
    def quad(s, P, m): bm = bmesh.new(); bm.faces.new([bm.verts.new(p) for p in P]); s.put(bm, m)
    def both(s, fn): fn(1); fn(-1)

    # -- result
    def mesh(s, rays=40, reach=1.4, ground=True, floor=.42):
        """-> positions, normals, contact shade 0..1, material index, triangles (all numpy)"""
        V, N, A, K, T, bvs, bfs = [], [], [], [], [], [], []
        for bm, ang in s.parts:
            bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.normal_update(); bm.verts.index_update(); base = len(bvs); bvs += [v.co.copy() for v in bm.verts]; bfs += [[base + v.index for v in f.verts] for f in bm.faces]; c = math.cos(ang); seen = {}
            for f in bm.faces:
                tri = []
                if f.calc_area() < 1e-9: continue
                for l in f.loops:
                    n = Vector()
                    for g in l.vert.link_faces:
                        if g.normal.dot(f.normal) > c: n += g.normal * g.calc_area()
                    n = n.normalized() if n.length > 1e-12 else f.normal.copy(); k = (l.vert.index, f.material_index, round(n.x * 9), round(n.y * 9), round(n.z * 9)); i = seen.get(k)
                    if i is None: i = seen[k] = len(V); V.append(l.vert.co[:]); N.append(n[:]); K.append(f.material_index)
                    tri.append(i)
                T.append(tri)
        tree = BVHTree.FromPolygons(bvs, bfs) if bfs else None; g = 2.39996
        for p, n in zip(V, N):
            p, n = Vector(p), Vector(n); t = n.orthogonal().normalized(); b = n.cross(t); q = 0
            for i in range(rays):
                h = math.sqrt((i + .5) / rays); d = (t * math.cos(g * i) + b * math.sin(g * i)) * h + n * math.sqrt(1 - h * h); hit = tree.ray_cast(p + n * .004, d, reach)
                if hit[0] is not None: q += 1 - .5 * hit[3] / reach
                elif ground and d.z < -.05 and (p.z / -d.z) < reach: q += .55
            A.append(max(floor, 1 - q / rays * .95))
        return np.array(V, np.float32), np.array(N, np.float32), np.array(A, np.float32), np.array(K, np.int32), np.array(T, np.int32)


FINE = {'hatch', 'city', 'sedan', 'kombi', 'suv', 'mpv', 'coupe', 'oldie', 'pickup', 'taxi', 'police', 'van', 'ambulance', 'bus', 'busA', 'busB', 'mini'}      # lacquer mirrors the street: normals without steps
def pack(meshes, path):
    """Binary for the game. Header json: keys, pieces {name: [first byte, vertices, indices, scale]}. Every column (x, y, z, normal x, y, z, shade, key, indices) is stored on its own
    as differences from the value before, low bytes first and high bytes after them: that packs to half the size."""
    import gzip, json, struct
    out, head = bytearray(), {'keys': Piece.keys, 'pieces': {}}
    for name, (V, N, A, K, T) in meshes.items():
        while len(out) % 4: out += b'\0'
        k = max(float(np.abs(V).max()) / 16000, .0007 if name[-1] != '~' else .0015); head['pieces'][name] = [len(out), len(V), T.size, round(k, 7)]
        _, first = np.unique(T.ravel(), return_index=True); order = np.argsort(first); at = np.empty(len(V), int); at[:] = -1; used = T.ravel()[np.sort(first)]; at[used] = np.arange(len(used)); rest = np.where(at < 0)[0]; at[rest] = np.arange(len(used), len(V)); inv = np.argsort(at); V, N, A, K, T = V[inv], N[inv], A[inv], K[inv], at[T]      # vertices in the order in which they are used
        def wide(a): d = np.diff(a.astype(np.int64), prepend=0); d = ((d << 1) ^ (d >> 63)) & 0xffff if False else np.where(d < 0, -2 * d - 1, 2 * d); return (d & 255).astype('u1').tobytes() + (d >> 8 & 255).astype('u1').tobytes()
        def slim(a): return (np.diff(a.astype(np.int64), prepend=0) & 255).astype('u1').tobytes()
        for c in range(3): out += wide(np.clip(np.round(V[:, c] / k), -16000, 16000))
        for c in range(3): out += slim(np.round(N[:, c] * 126) if name in FINE else np.round(N[:, c] * 31) * 4)
        out += slim(np.round(np.round(A * 25) * 10.2)); out += slim(K); out += wide(T.ravel())
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); z = gzip.compress(struct.pack('<I', len(h)) + h + out, 9, mtime=0); open(path, 'wb').write(z); return len(z)
