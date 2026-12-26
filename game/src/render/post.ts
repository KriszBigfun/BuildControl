// Post-processing. The town is drawn with fewer pixels than the screen has, shifted by a part of a pixel every time; pictures drawn
// before are carried along with whatever has moved and put together into one sharp, calm picture. Then ambient occlusion, light in the haze, bloom, tones.
import * as THREE from 'three';
import { NOISE, U } from './material';
import { MOVE } from './motion';
import { SANE } from './sane';

const VS = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
const mk = (fs: string, u: Record<string, THREE.IUniform>, o: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 vUv;\n' + fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, ...o });
const v = <T>(value: T) => ({ value });

/** Packed HDR colour, half the memory traffic of half floats; falls back where it cannot be drawn to. */
export function hdr(gl: THREE.WebGLRenderer): { type: THREE.TextureDataType; format: THREE.PixelFormat } {
  const g = gl.getContext() as WebGL2RenderingContext, n = g.getExtension('EXT_color_buffer_float') ? g.getInternalformatParameter(g.RENDERBUFFER, g.R11F_G11F_B10F, g.SAMPLES) as Int32Array | null : null;
  return n && Math.max(0, ...n) >= 4 ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } : { type: THREE.HalfFloatType, format: THREE.RGBAFormat };
}
/** Offsets of the picture within a pixel, evenly spread however many of them are used. */
const halton = (i: number, b: number) => { let f = 1, r = 0; for (i++; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };
/** Contact shade looks at least this many dots away. Any closer and a far-off dot is measured against itself: nought divided by nought, which graphics chips round to a number that jumps with every picture (dark blots dancing over distant meadows). */
export const OWN = '1.3';
const TONE = /* glsl */`
    vec3 sq(vec3 c) { return c / (1. + max(c.r, max(c.g, c.b))); } vec3 un(vec3 c) { return c / max(1. - max(c.r, max(c.g, c.b)), .002); }
    vec3 yc(vec3 c) { return vec3(dot(c, vec3(.25, .5, .25)), dot(c, vec3(.5, 0., -.5)), dot(c, vec3(-.25, .5, -.25))); } vec3 rgb(vec3 y) { float t = y.x - y.z; return vec3(t + y.y, y.x + y.z, t - y.y); }`;
export class Post {
  private rt!: THREE.WebGLRenderTarget; private mv!: THREE.WebGLRenderTarget; private his: THREE.WebGLRenderTarget[] = []; private hk = 0; private ao!: THREE.WebGLRenderTarget; private ao2!: THREE.WebGLRenderTarget; private mips: THREE.WebGLRenderTarget[] = []; private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private sc = new THREE.Scene();
  aoOn = true; bloomOn = true; shafts = 0; sun: THREE.DirectionalLight | null = null; private sh!: THREE.WebGLRenderTarget; private sh2!: THREE.WebGLRenderTarget; exposure = 1; /** Size of the town's picture and of the finished one. */ w = 0; h = 0; W = 0; H = 0;
  private n = 0; private pv = new THREE.Matrix4(); private last = new THREE.Matrix4(); private eye = new THREE.Vector3(); private fresh = true; private age = 0; private seen: THREE.Scene | null = null;
  private mAo = mk(/* glsl */`
    uniform sampler2D tD; uniform vec2 uPx; uniform mat4 uP; uniform float uR, uTick;
    vec3 at(vec2 uv, float d) { float z = -uP[3][2] / (d * 2. - 1. + uP[2][2]); return vec3((uv * 2. - 1.) * -z / vec2(uP[0][0], uP[1][1]), z); }
    vec3 pos(vec2 uv) { uv = (floor(uv / uPx) + .5) * uPx; return at(uv, texture2D(tD, uv).r); }
    float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
    void main() { // GTAO: in two slices through the eye, find how high the surroundings rise and integrate the open part of the sky
      vec2 vv = (floor(vUv / uPx) + .5) * uPx; float z = texture2D(tD, vv).r; if (z > .99999) { gl_FragColor = vec4(1.); return; }
      vec3 p = at(vv, z), l = pos(vv - vec2(uPx.x, 0.)), r = pos(vv + vec2(uPx.x, 0.)), d = pos(vv - vec2(0., uPx.y)), u = pos(vv + vec2(0., uPx.y));
      vec3 dx = abs(r.z - p.z) < abs(p.z - l.z) ? r - p : p - l, dy = abs(u.z - p.z) < abs(p.z - d.z) ? u - p : p - d; vec3 n = normalize(cross(dx, dy)), V = normalize(-p); if (dot(n, V) < 0.) n = -n;
      float R = clamp(-p.z * .035, uR, 11.), s = R * uP[1][1] / -p.z * .5, rnd = ign(gl_FragCoord.xy + 5.588238 * uTick), jit = fract(rnd * 7.13 + .37), o = 0.;
      for (int k = 0; k < SLICES; k++) {
        float a = (float(k) + rnd) * 3.1415927 / float(SLICES); vec2 w = vec2(cos(a), sin(a)); vec3 dir = vec3(w, 0.), ort = dir - dot(dir, V) * V, ax = normalize(cross(dir, V)), pn = n - ax * dot(n, ax); float pl = max(length(pn), 1e-4), g = sign(dot(ort, pn)) * acos(clamp(dot(pn, V) / pl, 0., 1.)); vec2 h = vec2(-1.);
        for (int i = 0; i < 4; i++) { float f = (float(i) + jit) / 4.; f = f * f + .015; vec2 q = vec2(w.x * uP[0][0] / uP[1][1], w.y) * s * f; q *= max(1., ${OWN} / length(q / uPx)); vec3 e0 = pos(vv + q) - p, e1 = pos(vv - q) - p; float m0 = max(length(e0), 1e-4), m1 = max(length(e1), 1e-4); h.x = max(h.x, mix(-1., dot(e0, V) / m0, smoothstep(R * 1.5, R * .4, m0))); h.y = max(h.y, mix(-1., dot(e1, V) / m1, smoothstep(R * 1.5, R * .4, m1))); }
        float h0 = -acos(clamp(h.y, -1., 1.)), h1 = acos(clamp(h.x, -1., 1.)); h0 = g + max(h0 - g, -1.5707963); h1 = g + min(h1 - g, 1.5707963); float sg = sin(g), cg = cos(g); o += pl * .5 / float(SLICES) * ((cg + 2. * h0 * sg - cos(2. * h0 - g)) + (cg + 2. * h1 * sg - cos(2. * h1 - g))); }
      gl_FragColor = vec4(pow(clamp(o * .5, 0., 1.), 1.25), 0., 0., 1.); }`, { tD: v(null), uPx: v(new THREE.Vector2()), uP: v(new THREE.Matrix4()), uR: v(1.8), uTick: U.uTick }, { defines: { SLICES: 1 } });
  /** Sunlight caught by haze: every pixel's line of sight is walked and asked whether the sun reaches it. */
  private mShaft = mk(/* glsl */`
    uniform sampler2D tD, tS; uniform mat4 uPV, uM; uniform vec3 uEye, uSunD; uniform float uCloudS, uTime, uDense, uFar, uMist; uniform int uN; uniform float uTick;
    uniform sampler2D tNoise; float bcN(vec2 p) { ${NOISE} }
    void main() {
      vec4 q = uPV * vec4(vUv * 2. - 1., texture2D(tD, vUv).r * 2. - 1., 1.); vec3 e = q.xyz / q.w - uEye; float D = length(e), L = min(D, uFar), st = 1. / float(max(uN, 1)), o = 0., T = 1.; e /= D; ivec2 g4 = ivec2(gl_FragCoord.xy) & 3; float j = (float((g4.x & 1) * 8 + ((g4.x ^ g4.y) & 1) * 4 + (g4.x >> 1) * 2 + ((g4.x ^ g4.y) >> 1)) + .5) / 16.; j = fract(j + uTick * .618034);   // sixteen offsets, evened out exactly by the 4 x 4 blur
      float S0 = e.y < 0. ? clamp((uEye.y - 190.) / -e.y, 0., L * .95) : 0., R = L - S0, K = mix(2., 1., clamp(uEye.y / 120., 0., 1.));
      for (int i = 0; i < 24; i++) { if (i >= uN) break; float a = (float(i) + j) * st, t = S0 + R * pow(a, K), dt = R * K * pow(a, K - 1.) * st; vec3 p = uEye + e * t; float lit = 1.; vec4 c = uM * vec4(p, 1.); if (all(greaterThan(c.xy, vec2(0.))) && all(lessThan(c.xyz, vec3(1.)))) lit = step(c.z - .0006, textureLod(tS, c.xy, 0.).r);
        vec2 g = p.xz - uSunD.xz / max(uSunD.y, .12) * max(p.y, 0.); lit *= 1. - uCloudS * 1.5 * smoothstep(.46, .72, bcN(g / 520. + uTime * .009) * .64 + bcN(g / 190. - uTime * .007) * .36);
        float dn = uDense * (exp(-max(p.y, 0.) / 55.) * (.6 + .8 * bcN(p.xz / 85. + uTime * .03)) + .18 * exp(-max(p.y, 0.) / 260.)); T *= exp(-dn * dt * .6); o += T * dn * dt * max(lit, 0.); }
      float M = 0.; if (uMist > 0.) { // ground mist: the exact integral of a layer that thins out with height, broken into drifts
        const float H = 4.2; float y0 = max(uEye.y + 4.6, 0.), y1 = max(y0 + e.y * L, 0.), I = abs(e.y) > 1e-3 ? H * (exp(-y1 / H) - exp(-y0 / H)) / -e.y : L * exp(-y0 / H); vec3 p = uEye + e * L; float nz = bcN(p.xz / 160. + uTime * .012) * .62 + bcN(p.xz / 58. - uTime * .02) * .38; M = uMist * max(I, 0.) * mix(.25, 1.5, smoothstep(.25, .75, nz)); }
      gl_FragColor = vec4(o, 1. - exp(-M), 0., 1.); }`, { tD: v(null), tS: v(null), uPV: v(new THREE.Matrix4()), uM: v(new THREE.Matrix4()), uEye: v(new THREE.Vector3()), uSunD: U.uSunD, uCloudS: U.uCloudS, uTime: U.uTime, uDense: v(0), uFar: v(2600), uN: v(12), uMist: v(0), tNoise: U.tNoise, uTick: U.uTick });
  private mBlur = mk(/* glsl */`uniform sampler2D t; uniform vec2 d; void main() { vec2 s = vec2(0.); for (int y = -2; y <= 1; y++) for (int x = -2; x <= 1; x++) s += texture2D(t, vUv + (vec2(x, y) + .5) * d).rg; gl_FragColor = vec4(s / 16., 0., 1.); }`, { t: v(null), d: v(new THREE.Vector2()) });
  /** Puts the new picture and the ones before together. */
  private mJoin = mk(/* glsl */`
    uniform sampler2D tC, tH, tD, tM, tA, tV; uniform vec2 uIn, uOut, uJ; uniform mat4 uInv, uPrev; uniform float uNew, uAge, ao, vo, uMov; uniform vec3 uGlowC, uSunD, uEye, uMistC;${TONE}${SANE}
    vec3 past(vec2 uv) { vec2 px = 1. / uOut, P = uv * uOut, c = floor(P - .5) + .5, f = P - c, w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w = w1 + w2, a = (c - 1.) * px, b = (c + w2 / w) * px, d = (c + 2.) * px; float k0 = w.x * w0.y, k1 = w0.x * w.y, k2 = w.x * w.y, k3 = w3.x * w.y, k4 = w.x * w3.y;
      return max((sq(texture2D(tH, vec2(b.x, a.y)).rgb) * k0 + sq(texture2D(tH, vec2(a.x, b.y)).rgb) * k1 + sq(texture2D(tH, b).rgb) * k2 + sq(texture2D(tH, vec2(d.x, b.y)).rgb) * k3 + sq(texture2D(tH, vec2(b.x, d.y)).rgb) * k4) / (k0 + k1 + k2 + k3 + k4), 0.); }
    void main() {
      vec2 p = vUv * uIn + uJ, uv = p / uIn; ivec2 b = ivec2(floor(p)), top = ivec2(uIn) - 1; vec3 k = vec3(1.), add = vec3(0.);
      if (ao > .5) { float a = texture2D(tA, uv).r; vec3 c = texelFetch(tC, clamp(b, ivec2(0), top), 0).rgb, q = clamp(c, 0., .9); k = mix(vec3(1.), max(vec3(a), ((a * (2.04 * q - .33) + (-4.79 * q + .64)) * a + (2.76 * q + .69)) * a), mix(1., .55, smoothstep(.25, .9, dot(c, vec3(.3, .6, .1))))); }
      if (vo > 0.) { vec2 g = texture2D(tV, uv).rg; vec4 q = uInv * vec4(vUv * 2. - 1., 1., 1.); float s = max(dot(normalize(q.xyz / q.w - uEye), uSunD), 0.), m = g.g * .86; k *= 1. - m; add = (uMistC + uGlowC * .30 * pow(s, 4.)) * m + uGlowC * g.r * (.07 + .60 * pow(s, 3.) + 1.1 * pow(s, 14.)); }
      float up = uOut.x / uIn.x, K = 2.29 * up * up, ws = 0., wb = 0., z = 1.; ivec2 at = b; vec3 one = vec3(0.), soft = vec3(0.), m1 = vec3(0.), m2 = vec3(0.);
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 q = clamp(b + ivec2(x, y), ivec2(0), top); vec3 c = yc(sq(bcSane(texelFetch(tC, q, 0).rgb * k + add, 60.))); vec2 d = vec2(b + ivec2(x, y)) + .5 - p; float r = dot(d, d), w = exp(-r * K), v = exp(-r * 1.9); one += c * w; ws += w; soft += c * v; wb += v; m1 += c; m2 += c * c; float e = texelFetch(tD, q, 0).r; if (e < z) { z = e; at = q; } }
      soft /= wb; vec2 cu = (vec2(at) + .5 - uJ) / uIn, vel; vec2 mv = uMov > .5 ? texelFetch(tM, at, 0).rg : vec2(9.);
      if (mv.x < 4.) vel = mv; else { vec4 w = uInv * vec4(cu * 2. - 1., z * 2. - 1., 1.), o = uPrev * vec4(w.xyz / w.w, 1.); vel = cu - (o.xy / o.w * .5 + .5); }
      vec2 hu = vUv - vel; float go = length(vel * uOut); if (uNew > .5 || any(lessThan(hu, vec2(0.))) || any(greaterThan(hu, vec2(1.)))) { gl_FragColor = vec4(un(rgb(soft)), 1.); return; }
      vec3 mu = m1 / 9., sg = sqrt(max(m2 / 9. - mu * mu, 0.)) * mix(1.7, 1.05, clamp(go * .25, 0., 1.)) + .0015, h = yc(past(hu)), d = h - mu, e = abs(d / sg); float f = max(e.x, max(e.y, e.z)); vec3 hc = f > 1. ? mu + d / f : h;   // what no longer fits its surroundings is not carried along
      float near = clamp(ws * 1.15, 0., 1.), a = mix(.075, .16, clamp(go * .12, 0., 1.)) * near; a = max(a, max(.012, near / (1. + .42 * uAge))); vec3 cur = mix(soft, one / max(ws, 1e-4), smoothstep(.02, .3, ws)); float out1 = clamp((f - 1.) * .30, 0., 1.); a = mix(a, max(a, .30), out1); cur = mix(cur, soft, out1 * .6);
      gl_FragColor = vec4(bcSane(un(max(rgb(mix(hc, cur, a)), 0.)), 60.), 1.); }`, { tC: v(null), tH: v(null), tD: v(null), tM: v(null), tA: v(null), tV: v(null), uIn: v(new THREE.Vector2()), uOut: v(new THREE.Vector2()), uJ: v(new THREE.Vector2()), uInv: v(new THREE.Matrix4()), uPrev: v(new THREE.Matrix4()), uNew: v(1), uAge: v(0), ao: v(1), vo: v(0), uMov: v(0), uGlowC: U.uGlowC, uSunD: U.uSunD, uEye: v(new THREE.Vector3()), uMistC: v(new THREE.Color()) });
  private mDown = mk(/* glsl */`uniform sampler2D t; uniform vec2 d; uniform float first, ex; void main() { vec3 c = vec3(0.); for (int i = 0; i < 4; i++) { vec3 s = min(texture2D(t, vUv + vec2(i < 2 ? -1. : 1., (i & 1) == 0 ? -1. : 1.) * d).rgb, vec3(12.)); if (first > .5) { float b = max(s.r, max(s.g, s.b)); s *= smoothstep(.95, 2.2, b * ex) * min(ex, 1.7); } c += s; } gl_FragColor = vec4(c / 4., 1.); }`, { t: v(null), d: v(new THREE.Vector2()), first: v(0), ex: v(1) });
  private mUp = mk(/* glsl */`uniform sampler2D t; uniform vec2 d; void main() { vec3 c = vec3(0.); for (int i = 0; i < 4; i++) c += texture2D(t, vUv + vec2(i < 2 ? -.5 : .5, (i & 1) == 0 ? -.5 : .5) * d).rgb; gl_FragColor = vec4(c / 4., 1.); }`, { t: v(null), d: v(new THREE.Vector2()) }, { blending: THREE.AdditiveBlending, transparent: true });
  private mOut = mk(/* glsl */`uniform sampler2D t, tB; uniform float bl, ex, sh, nt; uniform vec2 px;${TONE}
    vec3 film(vec3 x) { mat3 a = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777), b = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602); x = a * x; x = (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .4329510) + .238081); return clamp(b * x, 0., 1.); }
    void main() { // sharpened as far as the surroundings allow, so that no edge gets a halo
      vec3 m = sq(texture2D(t, vUv).rgb), a = sq(texture2D(t, vUv - vec2(px.x, 0.)).rgb), b = sq(texture2D(t, vUv + vec2(px.x, 0.)).rgb), d = sq(texture2D(t, vUv - vec2(0., px.y)).rgb), e = sq(texture2D(t, vUv + vec2(0., px.y)).rgb), lo = min(m, min(min(a, b), min(d, e))), hi = max(m, max(max(a, b), max(d, e)));
      vec3 am = sqrt(clamp(min(lo, 1. - hi) / max(hi, 1e-4), 0., 1.)); float w = -sh * min(am.r, min(am.g, am.b)); vec3 c = un(clamp((m + (a + b + d + e) * w) / (1. + 4. * w), lo * .85, hi * 1.08));
      if (bl > .5) c += texture2D(tB, vUv).rgb * .10; c *= ex; if (nt > 0.) { float m = dot(c, vec3(.15, .6, .25)); c = mix(c, m * vec3(.62, .88, 1.42), nt * .62 * (1. - smoothstep(.015, .30, m))); }   // in the dark the eye sees blue and grey
      c = film(c); vec2 q = vUv - .5; c *= 1. - dot(q, q) * .12; float g = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(g), c, 1.13); c = mix(c, c * vec3(1.035, 1.005, .955), smoothstep(.25, .8, g)); c += vec3(.004, .0055, .009) * (1. - smoothstep(0., .22, g)); c = max(c, 0.); c = mix(c, c * c * (3. - 2. * c), .22);
      gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)) + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255., 1.); }`, { t: v(null), tB: v(null), bl: v(1), ex: v(1), nt: v(0), sh: v(.16), px: v(new THREE.Vector2()) });
  private fmt: ReturnType<typeof hdr>;
  constructor(private gl: THREE.WebGLRenderer) { this.fmt = hdr(gl); this.sc.add(this.quad); this.quad.frustumCulled = false; }
  /** w, h: how the town is drawn; W, H: the finished picture. */
  resize(w: number, h: number, W = w, H = h) {
    this.w = Math.max(2, w); this.h = Math.max(2, h); this.W = Math.max(2, W); this.H = Math.max(2, H); this.fresh = true; this.rt?.depthTexture?.dispose(); if (this.mv) this.mv.depthTexture = null; for (const r of [this.rt, this.mv, this.ao, this.ao2, this.sh, this.sh2, ...this.his, ...this.mips]) r?.dispose(); const F = { ...this.fmt, depthBuffer: false }, near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } as const;
    this.rt = new THREE.WebGLRenderTarget(this.w, this.h, { ...this.fmt, ...near }); const D = this.rt.depthTexture = new THREE.DepthTexture(this.w, this.h, THREE.UnsignedIntType); this.mv = new THREE.WebGLRenderTarget(this.w, this.h, { type: THREE.HalfFloatType, format: THREE.RGFormat, ...near }); this.mv.depthTexture = D; this.his = [0, 1].map(() => new THREE.WebGLRenderTarget(this.W, this.H, { type: THREE.HalfFloatType, depthBuffer: false }));
    const a = [Math.ceil(this.w / 2), Math.ceil(this.h / 2)]; this.ao = new THREE.WebGLRenderTarget(a[0], a[1], { depthBuffer: false, format: THREE.RedFormat }); this.ao2 = this.ao.clone(); const q = [Math.ceil(this.w / 2), Math.ceil(this.h / 2)]; this.sh = new THREE.WebGLRenderTarget(q[0], q[1], F); this.sh2 = this.sh.clone(); this.mips = []; for (let i = 0, x = Math.ceil(this.W / 2), y = Math.ceil(this.H / 2); i < 6 && x > 8 && y > 8; i++, x = Math.ceil(x / 2), y = Math.ceil(y / 2)) this.mips.push(new THREE.WebGLRenderTarget(x, y, F));
  }
  private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) { this.quad.material = m; this.gl.setRenderTarget(to); this.gl.render(this.sc, this.cam); }
  /** Haze per metre near the ground. */
  haze = .0008; /** How far night has fallen, for the eye's sense of colour. */ night = 0; /** Shortest reach of the contact shade in metres. */ reach = 1.8; mist = 0; mistC = new THREE.Color();
  /** Forgets the pictures before: another place, another town. */
  cut() { this.fresh = true; }
  /** `moving` holds copies of all that moves by itself, which write how far they have come (see motion.ts). */
  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, moving: THREE.Scene | null = null) {
    const g = this.gl, keep = g.autoClear, sm = this.sun?.shadow, bright = U.uGlowC.value.r > .02, rays = bright && this.shafts > 0 && !!sm?.map?.depthTexture && !sm.map.depthTexture.compareFunction, air = rays || (bright && this.mist > .002 && this.shafts >= 0);
    if (this.seen !== scene) { this.seen = scene; this.fresh = true; } const E = cam.projectionMatrix.elements, x8 = E[8], x9 = E[9], up = (this.W / this.w) ** 2, i = this.n % Math.min(32, Math.round(8 * up)), jx = halton(i, 2) - .5, jy = halton(i, 3) - .5; this.n++; U.uTick.value = this.n % 64;
    cam.updateMatrixWorld(); this.pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); if (this.eye.distanceTo(cam.position) > 60 + cam.position.y * .4) this.fresh = true; this.eye.copy(cam.position); if (this.fresh) this.last.copy(this.pv); const inv = this.pv.clone().invert();
    E[8] -= jx * 2 / this.w; E[9] -= jy * 2 / this.h; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); g.setRenderTarget(this.rt); g.clear(); g.render(scene, cam);
    if (moving) { MOVE.uNow.value.copy(this.pv); MOVE.uOld.value.copy(this.last); const c = g.getClearColor(new THREE.Color()), a = g.getClearAlpha(); g.setRenderTarget(this.mv); g.setClearColor(0xffffff, 1); g.autoClear = false; this.nine(); g.render(moving, cam); g.autoClear = keep; g.setClearColor(c, a); }
    if (this.aoOn) { const u = this.mAo.uniforms; u.tD.value = this.rt.depthTexture; u.uPx.value.set(1 / this.w, 1 / this.h); u.uP.value.copy(cam.projectionMatrix); u.uR.value = this.reach; this.pass(this.mAo, this.ao); this.mBlur.uniforms.t.value = this.ao.texture; this.mBlur.uniforms.d.value.set(1 / this.ao.width, 1 / this.ao.height); this.pass(this.mBlur, this.ao2); }
    const o = this.mJoin.uniforms; U.uShaft.value = rays ? 1 : 0; o.vo.value = air ? 1 : 0;
    if (air) { const u = this.mShaft.uniforms, I = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert(); u.tD.value = this.rt.depthTexture; u.tS.value = rays ? sm!.map!.depthTexture : null; u.uPV.value.copy(I); if (sm) u.uM.value.copy(sm.matrix); u.uEye.value.copy(cam.position); o.uEye.value.copy(cam.position); u.uN.value = rays ? this.shafts : 0; u.uDense.value = this.haze; u.uMist.value = this.mist; o.uMistC.value.copy(this.mistC); this.pass(this.mShaft, this.sh); this.mBlur.uniforms.t.value = this.sh.texture; this.mBlur.uniforms.d.value.set(1 / this.sh.width, 1 / this.sh.height); this.pass(this.mBlur, this.sh2); o.tV.value = this.sh2.texture; }
    E[8] = x8; E[9] = x9; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    const old = this.his[this.hk], now = this.his[this.hk ^= 1]; o.tC.value = this.rt.texture; o.tH.value = old.texture; o.tD.value = this.rt.depthTexture; o.tM.value = this.mv.texture; o.uMov.value = moving ? 1 : 0; o.tA.value = this.ao2.texture; o.ao.value = this.aoOn ? 1 : 0; o.uIn.value.set(this.w, this.h); o.uOut.value.set(this.W, this.H); o.uJ.value.set(jx, jy); o.uInv.value.copy(inv); o.uPrev.value.copy(this.last); o.uNew.value = this.fresh ? 1 : 0; this.age = this.fresh ? 0 : this.age + 1; o.uAge.value = this.age; this.pass(this.mJoin, now); this.last.copy(this.pv); this.fresh = false;
    if (this.bloomOn) { let src: THREE.Texture = now.texture, sw = this.W, sh = this.H; this.mips.forEach((m, i) => { const u = this.mDown.uniforms; u.t.value = src; u.d.value.set(1 / sw, 1 / sh); u.first.value = i ? 0 : 1; u.ex.value = this.exposure / 1.2; this.pass(this.mDown, m); src = m.texture; sw = m.width; sh = m.height; }); g.autoClear = false; for (let i = this.mips.length - 1; i > 0; i--) { const u = this.mUp.uniforms; u.t.value = this.mips[i].texture; u.d.value.set(1 / this.mips[i].width, 1 / this.mips[i].height); this.pass(this.mUp, this.mips[i - 1]); } g.autoClear = keep; }
    const q = this.mOut.uniforms; q.t.value = now.texture; q.tB.value = this.mips[0]?.texture ?? null; q.bl.value = this.bloomOn ? 1 : 0; q.ex.value = this.exposure; q.nt.value = this.night; q.px.value.set(1 / this.W, 1 / this.H); this.pass(this.mOut, null);
  }
  /** Every pixel starts as "nothing here moves by itself". */
  private nine() { const c = this.gl.getContext() as WebGL2RenderingContext; c.clearBufferfv(c.COLOR, 0, NINE); }
}
const NINE = new Float32Array([9, 9, 9, 9]);
