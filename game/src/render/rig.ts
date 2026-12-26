// The skeleton of a person and everything it can do. A pose is a list of joint angles; the renderer turns it into one matrix per bone.
/** Bones: 0 hips, 1 waist, 2 chest, 3 neck, 4 head, 5-7 left arm (upper, lower, hand), 8-10 right arm, 11-13 left leg (thigh, shin, foot), 14-16 right leg. */
export const BONES = 17;
const PAR = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15];
/** Where the joints are when the model stands with its arms a little away: x to its left, y up, z ahead. */
export interface Skeleton { J: Float32Array }
export function skeleton(S: number[], E: number[], W: number[]): Skeleton { const J = [[0, .95, -.012], [0, 1.08, -.004], [0, 1.24, -.004], [0, 1.480, -.018], [0, 1.560, -.010], S, E, W, S, E, W, [.090, .915, -.008], [.096, .500, .006], [.100, .085, -.022], [.090, .915, -.008], [.096, .500, .006], [.100, .085, -.022]]; const a = new Float32Array(BONES * 3); J.forEach((q, b) => { const m = (b > 7 && b < 11) || b > 13 ? -1 : 1; a[b * 3] = q[0] * m; a[b * 3 + 1] = q[1]; a[b * 3 + 2] = q[2]; }); return { J: a }; }
export const REST = 35 * Math.PI / 180;
/** Angles of all joints (x, y, z each) and the shift and turn of the whole body. */
export type Pose = Float32Array; export const POSE = BONES * 3 + 6; export const pose = (): Pose => new Float32Array(POSE);
const P0 = BONES * 3, sin = Math.sin, cos = Math.cos, max = Math.max, min = Math.min, PI = Math.PI;

const W = new Float32Array(BONES * 9), T = new Float32Array(BONES * 3), Q = new Float32Array(9), R = new Float32Array(9), C0 = cos(REST), S0 = sin(REST);
function mul(a: Float32Array, o: number, b: Float32Array, out: Float32Array, p: number) { for (let i = 0; i < 3; i++) { const x = a[o + i * 3], y = a[o + i * 3 + 1], z = a[o + i * 3 + 2]; out[p + i * 3] = x * b[0] + y * b[3] + z * b[6]; out[p + i * 3 + 1] = x * b[1] + y * b[4] + z * b[7]; out[p + i * 3 + 2] = x * b[2] + y * b[5] + z * b[8]; } }
/** Rx(x) Rz(z) Ry(y) for limbs, Ry(y) Rx(x) Rz(z) for the trunk. */
function turn(limb: boolean, x: number, y: number, z: number) {
  const cx = cos(x), sx = sin(x), cy = cos(y), sy = sin(y), cz = cos(z), sz = sin(z);
  if (limb) { Q[0] = cz * cy; Q[1] = -sz; Q[2] = cz * sy; Q[3] = cx * sz * cy + sx * sy; Q[4] = cx * cz; Q[5] = cx * sz * sy - sx * cy; Q[6] = sx * sz * cy - cx * sy; Q[7] = sx * cz; Q[8] = sx * sz * sy + cx * cy; }
  else { Q[0] = cy * cz + sy * sx * sz; Q[1] = -cy * sz + sy * sx * cz; Q[2] = sy * cx; Q[3] = cx * sz; Q[4] = cx * cz; Q[5] = -sx; Q[6] = -sy * cz + cy * sx * sz; Q[7] = sy * sz + cy * sx * cz; Q[8] = cy * cx; }
}
/** Matrices of all bones, three rows of four numbers each, written from `o` on. girth: how stout; head: size of the head. */
export function solve(P: Pose, sk: Skeleton, out: Float32Array, o: number, girth = 1, head = 1) {
  const J = sk.J;
  for (let b = 0; b < BONES; b++) {
    const p = PAR[b], i = b * 3, right = (b > 7 && b < 11) || b > 13, m = right ? -1 : 1, arm = b > 4 && b < 11, limb = b > 4, x = P[i], y = P[i + 1], z = P[i + 2];
    if (limb) turn(true, b === 12 || b === 15 ? x : -x, (arm ? -y : y) * m, z * m); else turn(false, x, y, z);
    if (p < 0) { const c = Q.slice(); turn(false, P[P0 + 3], P[P0 + 4], P[P0 + 5]); mul(Q, 0, c, W, 0); const px = J[0], py = J[1], pz = J[2]; T[0] = P[P0] + Q[0] * px + Q[1] * py + Q[2] * pz; T[1] = P[P0 + 1] + Q[3] * px + Q[4] * py + Q[5] * pz; T[2] = P[P0 + 2] + Q[6] * px + Q[7] * py + Q[8] * pz; }
    else { mul(W, p * 9, Q, W, b * 9); const q = p * 3; let dx = J[i] - J[q], dy = J[i + 1] - J[q + 1], dz = J[i + 2] - J[q + 2]; if (b === 5 || b === 8) { const up = max(0, 1 - max(Math.abs(z), Math.abs(x) * .8) / 1.1); dx -= m * .042 * up; dy -= .058 * up; } /* the shoulder sinks and draws in when the arm hangs */ skin(p); const k = p === 4 ? head : 1; T[i] = T[q] + (R[0] * dx + R[1] * dy + R[2] * dz) * k; T[i + 1] = T[q + 1] + (R[3] * dx + R[4] * dy + R[5] * dz) * k; T[i + 2] = T[q + 2] + (R[6] * dx + R[7] * dy + R[8] * dz) * k; }
    skin(b); const g = b < 3 ? girth : b === 4 ? head : b === 3 ? 1 : 1 + (girth - 1) * .5, gy = b === 4 ? head : arm ? g : 1, gx = arm ? g : g, a = o + b * 12;
    for (let r = 0; r < 3; r++) { const u = R[r * 3] * gx, v = R[r * 3 + 1] * gy, w = R[r * 3 + 2] * g; out[a + r * 4] = u; out[a + r * 4 + 1] = v; out[a + r * 4 + 2] = w; out[a + r * 4 + 3] = T[i + r] - (u * J[i] + v * J[i + 1] + w * J[i + 2]); }
  }
}
/** Turn of the skin of a bone: arms were modelled raised a little, so they carry that angle on top. */
function skin(b: number) { const o = b * 9; if (b < 5 || b > 10) { for (let i = 0; i < 9; i++) R[i] = W[o + i]; return; } const s = b < 8 ? -S0 : S0; for (let i = 0; i < 3; i++) { const x = W[o + i * 3], y = W[o + i * 3 + 1]; R[i * 3] = x * C0 + y * s; R[i * 3 + 1] = -x * s + y * C0; R[i * 3 + 2] = W[o + i * 3 + 2]; } }
/** Where a hand is after `solve`, in the space of the model, and which way it points. */
export function hand(right: boolean, out: number[]) { const b = right ? 10 : 7; skin(b); const d = [right ? -S0 : S0, -C0, 0]; for (let r = 0; r < 3; r++) out[r] = T[b * 3 + r] + (R[r * 3] * d[0] + R[r * 3 + 1] * d[1]) * .085; return out; }

// ---- what people do. t: seconds, s: something of their own (0..1)
export const DO = { jar: 0, telefon: 1, ul: 2, beszel: 3, ernyo: 4, bringa: 5, int: 6, eszik: 7, iszik: 8, foz: 9, gepel: 10, olvas: 11, tv: 12, zuhany: 13, mosdo: 14, edz: 15, tanc: 16, alszik: 17, soprol: 18, szonok: 19, olel: 20, taps: 21, dolgozik: 22, szomoru: 23, orul: 24, kezfog: 25, ulbeszel: 26, vece: 27, plakat: 28, vegez: 29, nyit: 30, kivesz: 31, vag: 32, tal: 33, visz: 34, mosogat: 35, torol: 36, fogmos: 37, ontoz: 38, tavka: 39, fekvo: 40, guggol: 41, emel: 42, nyujt: 43, harap: 44 } as const;
const arm = (P: Pose, right: boolean, x: number, y: number, z: number, elbow: number, wrist = 0, twist = 0) => { const b = right ? 24 : 15; P[b] = x; P[b + 1] = y; P[b + 2] = z; P[b + 3] = elbow; P[b + 4] = twist; P[b + 5] = 0; P[b + 6] = wrist; P[b + 7] = 0; P[b + 8] = 0; };
const leg = (P: Pose, right: boolean, hip: number, knee: number, out: number, side: number, foot = knee - hip) => { const b = right ? 42 : 33; P[b] = hip; P[b + 1] = out; P[b + 2] = side; P[b + 3] = knee; P[b + 4] = 0; P[b + 5] = 0; P[b + 6] = foot; P[b + 7] = 0; P[b + 8] = 0; };
/** Puts a palm at a point of the body as it stands (x towards its own side) with the elbow hanging down and `wide` to the side. */
function reach(P: Pose, right: boolean, x: number, y: number, z: number, wrist = 0, wide = .4, fore = -.45) {
  const a = .285, b = .318, sx = .164, sy = 1.402, sz = -.01; let hx = x - sx, hy = y - sy, hz = z - sz, D = Math.hypot(hx, hy, hz); hx /= D; hy /= D; hz /= D; D = min(a + b - .004, max(.10, D));
  let px = wide, py = -1, pz = fore; const q = px * hx + py * hy + pz * hz; px -= q * hx; py -= q * hy; pz -= q * hz; const l = Math.hypot(px, py, pz) || 1, ca = max(-1, min(1, (a * a + D * D - b * b) / (2 * a * D))), sa = Math.sqrt(1 - ca * ca), e = PI - Math.acos(max(-1, min(1, (a * a + b * b - D * D) / (2 * a * b)))), ux = hx * ca + px / l * sa, uy = hy * ca + py / l * sa, uz = hz * ca + pz / l * sa;
  let fx = hx * D - ux * a, fy = hy * D - uy * a, fz = hz * D - uz * a; const w = fx * ux + fy * uy + fz * uz; fx -= w * ux; fy -= w * uy; fz -= w * uz; const m = Math.hypot(fx, fy, fz) || 1; fx /= m; fy /= m; fz /= m;
  // columns of the turn: y = -u, z = f, x = y x z
  const X0 = -uy * fz + uz * fy, r1 = -ux, r4 = -uy, r7 = -uz, k = right ? 24 : 15, Z = -Math.asin(max(-1, min(1, r1))), X = Math.atan2(r7, r4), Y = Math.atan2(fx, X0); P[k] = -X; P[k + 1] = -Y; P[k + 2] = Z; P[k + 3] = e; P[k + 4] = 0; P[k + 5] = 0; P[k + 6] = wrist; P[k + 7] = 0; P[k + 8] = 0;
}
const spine = (P: Pose, bend: number, yaw = 0, lean = 0) => { P[3] = bend * .5; P[4] = yaw * .4; P[5] = lean * .5; P[6] = bend * .5; P[7] = yaw * .6; P[8] = lean * .5; };
const gaze = (P: Pose, down: number, yaw: number, roll = 0) => { P[9] = down * .4; P[10] = yaw * .35; P[11] = roll * .4; P[12] = down * .6; P[13] = yaw * .65; P[14] = roll * .6; };
/** Standing easily: weight on one leg, breathing, glancing about. */
function stand(P: Pose, t: number, s: number) {
  P.fill(0); const w = sin(t * .23 + s * 40) > 0 ? 1 : -1, k = min(1, Math.abs(sin(t * .23 + s * 40)) * 5) * w, b = sin(t * 1.5 + s * 9) * .012;
  P[P0] = k * .022; P[2] = -k * .040; leg(P, false, .02 + max(0, -k) * .10, .03 + max(0, -k) * .20, .16, .035); leg(P, true, .02 + max(0, k) * .10, .03 + max(0, k) * .20, .16, .035); P[P0 + 1] = -.004 - Math.abs(k) * .004; spine(P, .02 + b, 0, k * .045); gaze(P, .03, sin(t * .31 + s * 17) * .30 * (sin(t * .11 + s * 5) > -.3 ? 1 : .2));
  arm(P, false, .04 + b, .15, .10, .20 + s * .12, 0, .1); arm(P, true, .02 - b, .15, .10, .22 + s * .10, 0, .1);
}
/** Walking and running; ph runs once round for two steps, a is the length of the step. */
function walk(P: Pose, ph: number, a: number, s: number) {
  const q = sin(ph), c = cos(ph), h = .46 * a, run = max(0, a - .9) * 2.2, k = min(1, a * 2.5); P.fill(0);
  for (const right of [false, true]) { const m = right ? -1 : 1, x = h * q * m + .05 * a, sw = max(0, c * m), knee = .06 * k + a * (1.02 + run * .3) * sw ** 1.5 + .13 * a * max(0, -c * m) * max(0, q * m), toe = max(0, -q * m) * max(0, .35 + c * m) * .62 * a, heel = max(0, q * m) ** 2 * .20 * a; leg(P, right, x, knee, .06, .012, (knee - x) * (1 - .45 * sw) - toe + heel); }
  P[P0 + 1] = -.915 * (1 - cos(h * Math.abs(q))) - .010 * a + run * .02 * Math.abs(c); P[P0] = c * .016 * k; P[1] = -q * .11 * a; P[2] = c * .030 * a; spine(P, .025 + .07 * a * a + run * .06, q * .20 * a, -c * .020 * a); gaze(P, -.02, -q * .06 * a);
  for (const right of [false, true]) { const m = right ? 1 : -1, f = q * m; arm(P, right, f * (.40 * a + run * .15) + .02, .10, .085, .20 + .16 * a + max(0, f) * .34 * a + run * .8, 0, .1); }
}
/** Sitting on a chair whose seat is half a metre high. */
function sit(P: Pose, t: number, s: number, back = 0) {
  P.fill(0); const b = sin(t * 1.4 + s * 9) * .010, open = .05 + s * .12; P[P0 + 1] = -.335; P[P0 + 2] = -.02; leg(P, false, 1.50 - back * .10, 1.48 - back * .14 + s * .10, .10, open); leg(P, true, 1.50 - back * .10, 1.48 - back * .14 + (s > .6 ? .16 : 0), .10, open); P[0] = -back; spine(P, .06 + back * .45 + b, sin(t * .17 + s * 30) * .06); gaze(P, .05 - back * .2, sin(t * .29 + s * 13) * .32); reach(P, false, .13, 1.03, .32, .1); reach(P, true, .12, 1.035, .30, .1);
}
/** Lying on the back with the head towards -z; the bed is under y = 0. The blanket is cut to this pose (tests/bed.test.ts). */
function lie(P: Pose, t: number, s: number) { P.fill(0); P[P0 + 3] = -PI / 2; P[P0 + 1] = .115; const b = sin(t * 1.1 + s * 9) * .016; spine(P, .02 + b); gaze(P, .10, s > .5 ? .55 : -.5); reach(P, false, .175, .87, .04, 0, .12); reach(P, true, .175, .88, .05, 0, .12); leg(P, false, .03, .06, .10, .03, -.40); leg(P, true, .05, .10, .10, .035, -.40); }

const ease = (x: number) => x * x * (3 - 2 * x), beat = (t: number, len: number, a: number, b: number) => { const q = ((t % len) + len) % len / len; return q < a ? 0 : q < a + .08 ? ease((q - a) / .08) : q < b ? 1 : q < b + .08 ? 1 - ease((q - b) / .08) : 0; };
/** Works out the pose for something that is being done. */
export function act(P: Pose, what: number, t: number, ph: number, a: number, s: number, u = 9) {
  const j = t + s * 37;
  if (what === DO.jar || what === DO.telefon || what === DO.beszel || what === DO.ernyo || what === DO.int || what === DO.plakat || what === DO.visz) {
    if (a > .06) { stand(X, t, s); walk(P, ph, a, s); const k = min(1, a / .3); if (k < 1) for (let i = 0; i < POSE; i++) P[i] = X[i] + (P[i] - X[i]) * k; } else stand(P, t, s);
    if (what === DO.telefon) { if (s < .45) { reach(P, true, .118, 1.585, .020, -.25, .42, .55); gaze(P, .02, -.10, -.14); } else { reach(P, true, .05, 1.25 + sin(j * 3) * .004, .30, .1); if (s > .72) reach(P, false, .05, 1.24, .29, .1); gaze(P, .52, 0); } }
    else if (what === DO.beszel) { const g = sin(j * 1.7) * .5 + .5, h = sin(j * 2.3 + 1) * .5 + .5, on = sin(j * .6) > -.2 ? 1 : .35; reach(P, true, .24 + .06 * h, 1.02 + .24 * g * on, .24 + .10 * h * on, -.3 * g); if (s > .4) reach(P, false, .25 + .05 * g, 1.00 + .20 * h * on, .22 + .10 * g * on, -.3 * h); gaze(P, .04 + .07 * sin(j * 2.9) * on, .10 * sin(j * .8), .06 * sin(j * 1.1)); }
    else if (what === DO.ernyo) reach(P, true, .20, 1.30, .23);
    else if (what === DO.int) { reach(P, true, .36 + .07 * sin(j * 9), 1.72, .12, -.2, 1.); gaze(P, -.05, 0, .06); }
    else if (what === DO.visz) { reach(P, true, .125, 1.105, .33, .15); reach(P, false, .125, 1.105, .33, .15); P[9] += .04; }
    else if (what === DO.plakat) { const k = sin(j * 2.2); reach(P, true, .10 + .05 * k, 1.56 + .14 * k, .42, -.3); reach(P, false, .16, 1.42, .42, -.3); gaze(P, -.25, 0); }
    return;
  }
  switch (what) {
    case DO.ul: case DO.vece: sit(P, t, s); if (s > .82) { P[42] = 1.62; P[43] = .55; P[44] = -.05; P[45] = 1.10; P[48] = -.3; } break;
    case DO.ulbeszel: { sit(P, t, s); const g = sin(j * 1.7) * .5 + .5, on = sin(j * .55) > -.1 ? 1 : 0; if (on) reach(P, true, .22, 1.14 + .18 * g, .34 + .05 * sin(j * 2.6), -.3); gaze(P, .03 + .06 * sin(j * 2.8), .22 * sin(j * .5)); break; }
    case DO.bringa: { P.fill(0); P[P0 + 1] = .085; P[P0 + 2] = -.19; for (const right of [false, true]) { const u = ph + (right ? PI : 0), dx = .15 + .165 * sin(u), dy = -.635 + .165 * cos(u), l = min(.815, Math.hypot(dx, dy)), k = PI - Math.acos(max(-1, min(1, (.415 * .415 * 2 - l * l) / (2 * .415 * .415)))); leg(P, right, Math.atan2(dx, -dy) + k / 2, k, .03, .01, (k / 2 - Math.atan2(dx, -dy)) * .8 - .10); } P[0] = .22; spine(P, .16); gaze(P, -.32, .12 * sin(j * .4)); reach(P, false, .245, 1.05, .46, .2, .8); reach(P, true, .245, 1.05, .46, .2, .8); break; }
    case DO.eszik: { sit(P, t, s); const m = beat(j, 4.2, .15, .42); P[3] += .06; reach(P, true, .12 - .04 * m, 1.14 + .27 * m, .36 - .10 * m, .1, .6); reach(P, false, .14, 1.13, .36, .1, .6); gaze(P, .30 - .04 * m, 0); break; }
    case DO.iszik: { stand(P, t, s); const m = beat(j, 6, .3, .55); reach(P, true, .12 - .055 * m, 1.24 + .27 * m, .30 - .10 * m, -.2 * m, .6); gaze(P, .08 - .20 * m, 0); break; }
    case DO.foz: { stand(P, t, s); const u = j * 3.1; reach(P, true, .06 + .05 * cos(u), 1.135 + .01 * sin(u * 2), .355 + .05 * sin(u), .25); reach(P, false, .165, 1.03, .235, .1, .7); spine(P, .13); gaze(P, .50, .06 * sin(j * .7)); break; }
    case DO.nyit: { stand(P, t, s); const g = ease(min(1, u / .3)), q = ease(max(0, min(1, (u - .35) / .55))); reach(P, true, .10 + .16 * q, 1.0 + .12 * g, .22 + .26 * g - .24 * q, .1); spine(P, .05 + .05 * g - .05 * q, -.12 * q); gaze(P, .12, 0); break; }
    case DO.kivesz: { stand(P, t, s); const q = sin(max(0, min(1, u / 1.7)) * PI) ** 1.4; reach(P, true, .10 - .06 * q, 1.06 + .10 * q, .28 + .28 * q, .1); reach(P, false, .30, 1.10, .20, 0, .9); spine(P, .06 + .20 * q, .10 * q); gaze(P, .26, -.08 * q); break; }
    case DO.vag: { stand(P, t, s); const q = Math.abs(sin(j * 7.5)), w = (j * .22) % 1; reach(P, true, .055 - .04 * w, 1.005 + .035 * q, .315, .30, .55); reach(P, false, .045 + .035 * w, .995, .385, .35, .5); spine(P, .15); gaze(P, .58, .02 * sin(j)); break; }
    case DO.tal: { stand(P, t, s); const q = .5 - .5 * cos(j * 2.6), up = sin(j * 2.6) ** 2; reach(P, true, -.06 + .24 * q, 1.10 + .05 * up, .37, .25); reach(P, false, .20, 1.03, .25, .1, .7); spine(P, .14, -.10 * q); gaze(P, .50, .12 - .28 * q); break; }
    case DO.mosogat: { stand(P, t, s); const q = j * 6; reach(P, true, .035 + .035 * cos(q), 1.035 + .02 * sin(q), .425 + .015 * sin(q), .2); reach(P, false, .085, 1.03, .43, .2); spine(P, .19); gaze(P, .50, .03 * sin(j * .6)); break; }
    case DO.torol: { stand(P, t, s); const q = sin(j * 7) * .035, w = sin(j * .9); reach(P, true, .135, 1.70 + q, .015 + .03 * w, -.1, 1.2, .2); reach(P, false, .135, 1.70 - q, .015 - .03 * w, -.1, 1.2, .2); spine(P, .10); gaze(P, .24, .10 * w, .10 * w); break; }
    case DO.fogmos: { stand(P, t, s); const q = sin(j * 17) * .016, w = sin(j * .8) > 0 ? .02 : -.012; reach(P, true, .115 + q, 1.505 + w, .165, .1, 1.3, .1); reach(P, false, .23, .95, .34, .5); spine(P, .10); gaze(P, .06, .04 * sin(j * .5)); break; }
    case DO.ontoz: { stand(P, t, s); const q = sin(j * 1.1); reach(P, true, .13 + .05 * q, 1.17 + .01 * sin(j * 2.3), .34, .1); reach(P, false, .17, .98, .12, .3, 2); spine(P, .10, -.05 * q); gaze(P, .40, -.06 * q); break; }
    case DO.tavka: { sit(P, t, s, .16); const g = ease(min(1, u / .4)); reach(P, true, .13, 1.06 + .10 * g, .26 + .14 * g, 0); gaze(P, -.02, 0); break; }
    case DO.fekvo: { P.fill(0); const m = .5 - .5 * cos(j * 2.3), f = PI / 2 - .30 + .20 * m, c = cos(f), n = sin(f), oy = .03 - (.01 * c - .165 * n), oz = -.86 - (.01 * n + .165 * c), body = (Y: number, Z: number) => [(Y - oy) * c + (Z - oz) * n, -(Y - oy) * n + (Z - oz) * c]; P[P0 + 3] = f; P[P0 + 1] = oy; P[P0 + 2] = oz; const [hy, hz] = body(.075, .50); reach(P, true, .25, hy, hz, -1.35, .9, -.2); reach(P, false, .25, hy, hz, -1.35, .9, -.2); leg(P, true, 0, .02, 0, .02, .02); leg(P, false, 0, .02, 0, .02, .02); gaze(P, -.45, 0); break; }
    case DO.guggol: { P.fill(0); P[P0 + 1] = -.52; P[P0 + 2] = -.16; leg(P, false, 1.95, 2.20, .30, .16, .32); leg(P, true, 1.10, 2.35, .05, .08, .95); spine(P, .42); const q = sin(j * 1.6); reach(P, true, .06, .93 + .02 * cos(j * 3.2), .56 + .05 * q, .5); reach(P, false, .19, .92, .26, .1); gaze(P, .30, .05 * q); break; }
    case DO.emel: { stand(P, t, s); const c = j % 16; if (c < 9) { for (const right of [false, true]) { const m = .5 - .5 * cos(j * 2.4 + (right ? 0 : PI)); reach(P, right, .24 - .02 * m, .86 + .46 * m, .08 + .22 * m * (1.35 - m), 0, .2, -1); } gaze(P, .05, 0); } else { const m = .5 - .5 * cos(j * 2.1); for (const right of [false, true]) reach(P, right, .29 - .08 * m, 1.45 + .50 * m, .05, 0, 1.4, .1); gaze(P, -.08 * m, 0); } leg(P, false, .06, .10, .2, .09); leg(P, true, .06, .10, .2, .09); break; }
    case DO.nyujt: { stand(P, t, s); const c = j % 8; if (c < 4.5) { const m = ease(min(1, c / .9)) * ease(min(1, (4.5 - c) / .8)); reach(P, true, .10 + .10 * (1 - m), 1.0 + .98 * m, .10 - .06 * m, 0, 1.2, .2); reach(P, false, .10 + .10 * (1 - m), 1.0 + .98 * m, .10 - .06 * m, 0, 1.2, .2); spine(P, -.10 * m, 0, .16 * m * sin(j * .8)); gaze(P, -.22 * m, 0); } else { const m = ease(min(1, (c - 4.5) / 1)) * ease(min(1, (8 - c) / .9)); P[0] = .75 * m; spine(P, .75 * m); leg(P, false, .75 * m, .10 * m, .14, .06, 0); leg(P, true, .75 * m, .10 * m, .14, .06, 0); P[P0 + 2] = -.13 * m; reach(P, true, .12, 1.0 + .35 * m, .15 + .42 * m, 0, .3); reach(P, false, .12, 1.0 + .35 * m, .15 + .42 * m, 0, .3); gaze(P, .3 * m, 0); } break; }
    case DO.harap: { stand(P, t, s); const m = beat(j, 3.4, .15, .42); reach(P, true, .11 - .045 * m, 1.22 + .275 * m, .29 - .105 * m, -.15 * m, .6); gaze(P, .12 - .10 * m, .12 * sin(j * .5) * (1 - m)); break; }
    case DO.gepel: { sit(P, t, s); P[3] += .04; const u = sin(j * 11) * .03, v = sin(j * 13 + 1) * .03; reach(P, true, .09, 1.115 + u * .3, .40, .15 + u * 2, .6); reach(P, false, .09, 1.115 + v * .3, .40, .15 + v * 2, .6); gaze(P, .12, .05 * sin(j * .6)); break; }
    case DO.olvas: { sit(P, t, s, .12); const m = beat(j, 9, .8, .86); reach(P, true, .09 - .06 * m, 1.24 + .03 * m, .32, .1); reach(P, false, .09, 1.24, .32, .1); gaze(P, .46, .05 * sin(j * .9)); break; }
    case DO.tv: sit(P, t, s, .24); gaze(P, -.02, .06 * sin(j * .3)); if (s > .5) reach(P, true, .40, 1.30, .02, 0, 1.); break;
    case DO.zuhany: { stand(P, t, s); const u = sin(j * 5) * .10; if (sin(j * .7) > 0) { reach(P, true, .06, 1.76 + u * .3, .02 + u * .4, .2, 1.4); reach(P, false, .06, 1.76 - u * .3, .02 - u * .4, .2, 1.4); gaze(P, -.18, 0); } else { reach(P, true, -.06, 1.34 + u * .8, .15, .1, 1.); arm(P, false, .30, .3, .12, .6); gaze(P, .2, .1); } P[1] = sin(j * .5) * .25; break; }
    case DO.mosdo: { stand(P, t, s); const m = beat(j, 3.6, .2, .6), u = sin(j * 12) * .04; spine(P, .30 + .10 * m); reach(P, true, .05, 1.08 + .50 * m + u * .3, .34 - .17 * m, .2, .8); reach(P, false, .05, 1.08 + .50 * m - u * .3, .34 - .17 * m, .2, .8); gaze(P, .30, 0); break; }
    case DO.edz: { const c = j % 12; if (c < 6) { const m = .5 - .5 * cos(c * 2.1); stand(P, t, s); P[P0 + 1] = -.36 * m; P[P0 + 2] = -.10 * m; leg(P, false, 1.25 * m, 1.42 * m, .3, .14); leg(P, true, 1.25 * m, 1.42 * m, .3, .14); P[0] = .12 * m; spine(P, .30 * m); arm(P, false, 1.45 * m, .1, .06, .15); arm(P, true, 1.45 * m, .1, .06, .15); gaze(P, -.3 * m, 0); } else { const m = .5 - .5 * cos(c * 5.2); stand(P, t, s); P[P0 + 1] = .10 * sin(m * PI); leg(P, false, 0, .08, .15, .04 + .36 * m); leg(P, true, 0, .08, .15, .04 + .36 * m); arm(P, false, .1, 0, .12 + 2.6 * m, .12); arm(P, true, .1, 0, .12 + 2.6 * m, .12); } break; }
    case DO.tanc: { const u = j * 4.2, k = sin(u), h = cos(u * .5); stand(P, t, s); P[P0] = .05 * h; P[P0 + 1] = -.045 - .03 * k; P[2] = .10 * h; P[1] = .22 * h; leg(P, false, .16 + .10 * k, .32 + .20 * k, .2, .08); leg(P, true, .16 - .10 * k, .32 - .20 * k, .2, .08); spine(P, .05, -.30 * h, -.10 * h); arm(P, false, .75 + .35 * k, .2, .45 + .2 * h, 1.35 + .35 * h); arm(P, true, .75 - .35 * k, .2, .45 - .2 * h, 1.35 - .35 * h); gaze(P, .08 * k, .2 * h, .10 * h); break; }
    case DO.alszik: lie(P, t, s); break;
    case DO.soprol: { stand(P, t, s); const k = sin(j * 2.4); spine(P, .22, .20 * k); reach(P, true, .10 - .08 * k, 1.02, .34, .1); reach(P, false, .06 + .10 * k, 1.28, .40, .1); gaze(P, .42, .15 * k); leg(P, false, .16, .10, .15, .06); break; }
    case DO.szonok: { stand(P, t, s); const g = sin(j * 1.3), h = sin(j * 2.1 + 1); reach(P, true, .28 + .08 * h, 1.26 + .20 * g, .34, -.3, .8); reach(P, false, .27 - .05 * g, 1.12 + .10 * h, .32, -.3, .8); spine(P, .05 + .03 * g, .16 * sin(j * .5)); gaze(P, -.05 + .06 * h, .40 * sin(j * .45)); break; }
    case DO.olel: { stand(P, t, s); const u = sin(j * 2) * .04; spine(P, .14); reach(P, false, .05, 1.36 + u, .40, 0, 1.2); reach(P, true, .07, 1.28 - u, .40, 0, 1.2); gaze(P, .16, .25, .16); break; }
    case DO.taps: { stand(P, t, s); const k = max(0, sin(j * 12)); reach(P, false, .02 + .07 * k, 1.30, .28, 0, .7); reach(P, true, .02 + .07 * k, 1.30, .28, 0, .7); break; }
    case DO.dolgozik: { stand(P, t, s); const k = sin(j * 2.2), h = sin(j * 1.3 + 2); spine(P, .12 + .05 * h, .16 * h); reach(P, true, .14 + .08 * h, 1.12 + .05 * k, .36 + .06 * k, .1); reach(P, false, .16 - .05 * k, 1.10, .36 + .05 * h, .1); gaze(P, .40, .15 * h); break; }
    case DO.szomoru: stand(P, t, s); spine(P, .20); gaze(P, .48, .05 * sin(j * .5)); reach(P, true, .03, 1.60, .12, .2, .6); arm(P, false, .1, .3, .05, .3); break;
    case DO.orul: { stand(P, t, s); const k = Math.abs(sin(j * 4.4)); P[P0 + 1] = .12 * k; leg(P, false, .2 * (1 - k), .36 * (1 - k), .15, .06); leg(P, true, .2 * (1 - k), .36 * (1 - k), .15, .06); arm(P, false, 2.35, 0, .40, .55 - .3 * k); arm(P, true, 2.35, 0, .40, .55 - .3 * k); gaze(P, -.2, 0); break; }
    case DO.kezfog: { stand(P, t, s); const k = sin(j * 7) * .06; reach(P, true, .06, 1.10 + k, .42); spine(P, .08); gaze(P, .02, 0); break; }
    case DO.vegez: { stand(P, t, s); reach(P, false, .19, 1.03, .06, .5, 2.4); reach(P, true, .19, 1.03, .06, .5, 2.4); break; }
    default: stand(P, t, s);
  }
}
const X = pose();
/** One person in motion: remembers the last pose and glides into the next. */
export class Mover {
  cur = pose(); private from = pose(); private what = -1; private since = 1; private last = -1; private began = 0; m = new Float32Array(BONES * 12); tick = -9;
  /** stoop: how bent with age. */
  step(now: number, what: number, ph: number, a: number, s: number, stoop: number, sk: Skeleton, girth: number, head: number, wide = 0) {
    const dt = this.last < 0 ? 9 : min(.5, max(0, now - this.last)); this.last = now; if (what !== this.what) { if (this.what >= 0 && dt < 1) { this.from.set(this.cur); this.since = 0; } else this.since = 1; this.what = what; this.began = now; }
    act(this.cur, what, now, ph, a, s, now - this.began); if (wide && !what) { this.cur[17] += wide; this.cur[26] += wide; } /* hanging arms clear a wide skirt */ if (stoop) { this.cur[3] += stoop * .5; this.cur[6] += stoop; this.cur[9] -= stoop * .8; this.cur[12] -= stoop * .4; }
    if (this.since < 1) { this.since = min(1, this.since + dt / (what === DO.alszik ? .9 : .42)); const k = ease(this.since), c = this.cur, f = this.from; for (let i = 0; i < POSE; i++) c[i] = f[i] + (c[i] - f[i]) * k; }
    solve(this.cur, sk, this.m, 0, girth, head);
  }
}
