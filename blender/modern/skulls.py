"""The shape of a head from landmarks of real faces. A head is star shaped seen from its middle, so it is a radius for every direction, drawn smoothly through the landmarks."""
import numpy as np
from scipy.interpolate import RBFInterpolator
from scipy.ndimage import gaussian_filter, map_coordinates, spline_filter
F = np.float32
EYE = 1.6475; MID = np.array((0., 0., EYE + .010))      # height of the eyes, middle of the head
# millimetres: height over the eyes: [(to the side, to the front), …]
FACE = {
 60: [(0, 93.5), (16, 91.5), (32, 84), (46, 71), (56, 54), (64, 34)],
 42: [(0, 98.5), (16, 97), (32, 90.5), (46, 77), (56, 59), (64, 40)],
 24: [(0, 100), (10, 100.5), (20, 99.5), (30, 96), (40, 89.5), (49, 78), (56, 61), (63, 42)],
 13: [(0, 97), (9, 95.5), (18, 92), (28, 91), (38, 87.5), (47, 77.5), (54, 62), (62, 41)],
 1: [(0, 95.5), (5, 91), (10, 84.5), (17, 82), (26, 83), (36, 81), (46, 73.5), (54, 61.5), (62, 42)],
 -13: [(0, 103), (5, 98.5), (10, 90), (16, 85.5), (24, 85), (32, 84.5), (41, 81), (50, 72), (58, 57), (65, 38)],
 -24: [(0, 111.5), (6, 105), (11, 95), (16, 89.5), (22, 88.5), (31, 87), (41, 82), (50, 72.5), (58, 57.5), (66, 37)],
 -35: [(0, 118), (7, 110), (13, 98), (18, 90), (24, 88), (33, 84), (42, 77), (51, 65), (58, 50), (65, 28)],
 -47: [(0, 103), (8, 101), (15, 95.5), (22, 90), (30, 84), (39, 75.5), (48, 62.5), (56, 44), (62, 22)],
 -58: [(0, 101.5), (9, 100), (17, 95.5), (25, 89), (34, 78.5), (43, 65.5), (51, 48), (58, 26)],
 -69: [(0, 99.5), (9, 98), (17, 93.5), (25, 87), (34, 75.5), (43, 60), (50, 42), (55.5, 22)],
 -80: [(0, 98.5), (9, 97), (17, 92.5), (25, 84.5), (34, 71.5), (42, 56), (49, 37)],
 -88: [(0, 97.8), (9, 96.4), (17, 91.5), (25, 81.5), (33, 68.5), (41, 50)],
 -98: [(0, 100.5), (9, 98.8), (17, 92), (24, 81)],
 -106: [(0, 97.5), (9, 95), (17, 86)],
}
SKULL = [  # to the side, to the front, height
 (0, 88, 73), (0, 77, 87), (0, 57, 100), (0, 30, 110), (0, 0, 113.5), (0, -30, 109), (0, -55, 97), (0, -75, 77), (0, -86, 54), (0, -89.5, 32), (0, -87, 10), (0, -79, -10), (0, -69, -28), (0, -62, -50),
 (28, 80, 73), (26, 62, 92), (32, 24, 104), (35, -8, 106.5), (33, -40, 98), (31, -68, 75), (34, -82, 44), (34, -83, 16), (33, -73, -8), (32, -62, -28),
 (50, 62, 66), (50, 42, 84), (57, 14, 90), (59, -12, 91), (56, -38, 81), (56, -57, 58), (58, -65, 32), (55, -66, 8), (50, -59, -14), (45, -50, -34),
 (67, 28, 58), (70, 4, 63), (72, -18, 59), (70, -40, 46), (75, -4, 36), (76, -22, 28), (71, -44, 18), (69, 22, 30), (68, 20, 8), (73, -4, 10), (72, -26, 2), (65, -44, -8), (68.5, 18, -18), (68, -4, -16), (64, -24, -26), (54, -40, -34),
 (65, 10, -38), (60, -12, -46), (60, 12, -56), (55.5, 9, -72), (50, 0, -78), (51.5, 25, -80), (45, 43, -88), (37, 59, -96), (28, 73, -103), (15, 82, -110), (0, 86, -112),
 (0, 66, -112), (0, 44, -108), (0, 22, -104), (18, 60, -109), (20, 38, -104), (32, 42, -98), (36, 20, -92), (22, 14, -100), (0, -10, -98), (30, -14, -90), (0, -40, -84), (34, -36, -66)]


def landmarks(f=0., kid=0., jaw=1., chin=1., nose=1., nw=1., brow=1., cheek=1., long=1., wide=1., full=0., hook=0., age=0.):
    L = [(x, y, z, 1) for z, R in FACE.items() for x, y in R] + [(x, y, z, 0) for x, y, z in SKULL]; O = []
    for x, y, z, fc in L:
        low = np.clip(-z / 60, 0, 1); X, Y, Z = x, y, z; side = np.clip((x - 14) / 34, 0, 1)
        if fc and z in (24, 13): Y += (brow - 1) * 6 * (1 - side) - (2.4 * f + 2.5 * kid) * (1 if z == 24 else .55) * (1 - .5 * side)
        if fc and z >= 42: Y += (f * 1.2 + kid * 2.0) * (z / 60)
        nz = np.exp(-(x / 11.) ** 2) * (1 if fc and -40 <= z <= 1 else 0)                    # the ridge of the nose
        if nz: up = 1 - np.clip(-z / 36, 0, 1); base = 84 + 7 * np.clip(-z / 36, 0, 1); Y = Y + nz * ((nose * (1 - .13 * f - .34 * kid) - 1) * (Y - base) * (1 if x < 9 else .5) + hook * 3.2 * np.sin(np.pi * np.clip((-z - 1) / 34, 0, 1)) - (1.6 * f + 1.5 * kid) * up)
        if z < -20: X *= 1 - low * (.055 * f + .02 * kid) + low * (jaw - 1) * (1 if z > -90 else .8)
        if fc and -40 < z < -10 and x > 26: k = np.exp(-((x - 44) / 14) ** 2); Y += (cheek - 1) * 9 * k; X += (cheek - 1) * 5 * k
        if fc and -90 < z < -30 and x > 20: k = np.exp(-((x - 38) / 13) ** 2) * np.exp(-((z + 58) / 20) ** 2); Y += (full * 5 + kid * 5 + f * .8 - age * 2.5 * (z > -62) + age * 1.6 * (z < -75)) * k
        if z < -90: Y += (chin - 1) * 14 * np.exp(-(x / 20) ** 2) - (1.2 * f + 5 * kid) * np.exp(-(x / 22) ** 2); X *= 1 + (chin - 1) * .5 - .05 * f
        X *= wide * (1 - .035 * f - (.02 * kid if z < 10 else 0)); Z = Z * long * (1 - .035 * f - .15 * kid) if z < 0 else Z; O.append((X, Y, Z))
    return np.array(O, float) / 1000


class Skull:
    """Distance to the bare head, without ears, lids and lips."""
    NA, NB = 720, 200
    def __init__(s, **k):
        L = landmarks(**k); P = np.stack([L[:, 0], -L[:, 1], L[:, 2] + EYE], 1) - MID; M = P[P[:, 0] > 1e-6] * (-1, 1, 1); P = np.concatenate([P, M]); r = np.linalg.norm(P, axis=1); rb = RBFInterpolator(P / r[:, None], r, kernel='cubic', degree=1, smoothing=6e-6)
        a = (np.arange(s.NA) / s.NA * 2 - 1) * np.pi; b = np.arange(s.NB) / (s.NB - 1) * np.pi / 2 * 1.02 - .02; A, B = np.meshgrid(a, b, indexing='ij'); U = np.stack([np.sin(B), -np.cos(B) * np.cos(A), np.cos(B) * np.sin(A)], -1); R = gaussian_filter(rb(U.reshape(-1, 3)).reshape(s.NA, s.NB), (1.7, 1.7), mode=('wrap', 'nearest'))
        da = 2 * np.pi / s.NA; ra = (np.roll(R, -1, 0) - np.roll(R, 1, 0)) / (2 * da) / np.maximum(np.cos(B), .08); rv = np.gradient(R, b, axis=1); s.g = (1 / np.sqrt(1 + (ra ** 2 + rv ** 2) / R ** 2)).astype(F); pad = lambda M: np.concatenate([M[-4:], M, M[:4]], 0); s.R = spline_filter(pad(R), order=3).astype(F); s.g = pad(s.g); s.b = b
    def __call__(s, Q):
        p = Q - MID.astype(F); r = np.linalg.norm(p, axis=1) + 1e-9; A = (np.arctan2(p[:, 2], -p[:, 1]) / (2 * np.pi) + .5) * s.NA + 4; B = (np.arcsin(np.clip(np.abs(p[:, 0]) / r, 0, 1)) - s.b[0]) / (s.b[1] - s.b[0]); C = np.stack([A, B]); return ((r - map_coordinates(s.R, C, order=3, prefilter=False, mode='nearest')) * map_coordinates(s.g, C, order=1, mode='nearest')).astype(F)
