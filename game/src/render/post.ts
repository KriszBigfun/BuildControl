// Post-processing: MSAA scene target, ambient occlusion from depth, bloom, tone mapping and grading.
import * as THREE from 'three';

const VS = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
const mk = (fs: string, u: Record<string, THREE.IUniform>, o: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 vUv;\n' + fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, ...o });
const v = <T>(value: T) => ({ value });

export class Post {
  private rt!: THREE.WebGLRenderTarget; private ao!: THREE.WebGLRenderTarget; private ao2!: THREE.WebGLRenderTarget; private mips: THREE.WebGLRenderTarget[] = []; private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private sc = new THREE.Scene();
  aoOn = true; bloomOn = true; msaa = 4; exposure = 1; private w = 0; private h = 0;
  private mAo = mk(/* glsl */`
    uniform sampler2D tD; uniform vec2 uPx; uniform mat4 uP, uI; 
    vec3 pos(vec2 uv) { uv = (floor(uv / uPx) + .5) * uPx; vec4 c = uI * vec4(uv * 2. - 1., texture2D(tD, uv).r * 2. - 1., 1.); return c.xyz / c.w; }
    float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
    void main() {
      vec2 vv = (floor(vUv / uPx) + .5) * uPx; float z = texture2D(tD, vv).r; if (z > .99999) { gl_FragColor = vec4(1.); return; }
      vec3 p = pos(vv), l = pos(vv - vec2(uPx.x, 0.)), r = pos(vv + vec2(uPx.x, 0.)), d = pos(vv - vec2(0., uPx.y)), u = pos(vv + vec2(0., uPx.y));
      vec3 dx = abs(r.z - p.z) < abs(p.z - l.z) ? r - p : p - l, dy = abs(u.z - p.z) < abs(p.z - d.z) ? u - p : p - d; vec3 n = normalize(cross(dx, dy));
      float R = clamp(-p.z * .03, 1.6, 9.), s = R * uP[1][1] / -p.z * .5, o = 0., a = ign(gl_FragCoord.xy) * 6.283;
      for (int i = 0; i < 12; i++) { float f = (float(i) + .6) / 12., t = a + float(i) * 2.4; vec2 q = vv + vec2(cos(t) * uP[0][0] / uP[1][1], sin(t)) * s * f; vec3 e = pos(q) - p; float m = length(e); o += max(0., dot(n, e) / (m + .001) - .12) * smoothstep(R * 1.6, R * .2, m); }
      gl_FragColor = vec4(clamp(1. - o / 12. * 2.3, 0., 1.), 0., 0., 1.); }`, { tD: v(null), uPx: v(new THREE.Vector2()), uP: v(new THREE.Matrix4()), uI: v(new THREE.Matrix4()) });
  private mBlur = mk(/* glsl */`uniform sampler2D t; uniform vec2 d; void main() { float s = 0.; for (int y = -2; y <= 1; y++) for (int x = -2; x <= 1; x++) s += texture2D(t, vUv + (vec2(x, y) + .5) * d).r; gl_FragColor = vec4(s / 16.); }`, { t: v(null), d: v(new THREE.Vector2()) });
  private mDown = mk(/* glsl */`uniform sampler2D t; uniform vec2 d; uniform float first; void main() { vec3 c = vec3(0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec3 s = min(texture2D(t, vUv + vec2(x, y) * d).rgb, vec3(12.)); float w = (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.); if (first > .5) { float b = max(s.r, max(s.g, s.b)); s *= smoothstep(.95, 2.2, b); } c += s * w; } gl_FragColor = vec4(c / 16., 1.); }`, { t: v(null), d: v(new THREE.Vector2()), first: v(0) });
  private mUp = mk(/* glsl */`uniform sampler2D t; uniform vec2 d; void main() { vec3 c = texture2D(t, vUv).rgb * 4.; for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1. : 1., mod(float(i), 2.) < .5 ? -1. : 1.); c += texture2D(t, vUv + o * d).rgb * 1.; c += texture2D(t, vUv + vec2(o.x, 0.) * d).rgb + texture2D(t, vUv + vec2(0., o.y) * d).rgb; } gl_FragColor = vec4(c / 16., 1.); }`, { t: v(null), d: v(new THREE.Vector2()) }, { blending: THREE.AdditiveBlending, transparent: true });
  private mOut = mk(/* glsl */`uniform sampler2D t, tA, tB; uniform float ao, bl, ex, sh; uniform vec2 px;
    vec3 aces(vec3 x) { mat3 a = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777), b = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602); x = a * x; x = (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .4329510) + .238081); return clamp(b * x, 0., 1.); }
    void main() { vec3 c = texture2D(t, vUv).rgb; if (sh > 0.) { vec3 m = c / (1. + c), n = vec3(0.); for (int i = 0; i < 4; i++) { vec3 e = texture2D(t, vUv + vec2(i < 2 ? float(i) * 2. - 1. : 0., i < 2 ? 0. : float(i) * 2. - 5.) * px).rgb; n += e / (1. + e); } m = clamp(m + (m - n * .25) * sh, 0., .985); c = m / (1. - m); } if (ao > .5) c *= mix(vec3(1.), vec3(texture2D(tA, vUv).r), .85); if (bl > .5) c += texture2D(tB, vUv).rgb * .085; c = aces(c * ex); vec2 q = vUv - .5; c *= 1. - dot(q, q) * .12; float g = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(g), c, 1.12); c = mix(c, c * vec3(1.035, 1.005, .955), smoothstep(.25, .8, g)); c += vec3(.004, .0055, .009) * (1. - smoothstep(0., .22, g)); c = max(c, 0.); c = mix(c, c * c * (3. - 2. * c), .22); gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)), 1.); }`, { t: v(null), tA: v(null), tB: v(null), ao: v(1), bl: v(1), ex: v(1), sh: v(.35), px: v(new THREE.Vector2()) });
  constructor(private gl: THREE.WebGLRenderer) { this.sc.add(this.quad); this.quad.frustumCulled = false; }
  resize(w: number, h: number) {
    this.w = Math.max(2, w); this.h = Math.max(2, h); for (const r of [this.rt, this.ao, this.ao2, ...this.mips]) r?.dispose(); this.rt?.depthTexture?.dispose(); const H = { type: THREE.HalfFloatType, depthBuffer: false };
    this.rt = new THREE.WebGLRenderTarget(this.w, this.h, { type: THREE.HalfFloatType, samples: this.msaa }); this.rt.depthTexture = new THREE.DepthTexture(this.w, this.h, THREE.UnsignedIntType);
    const a = [Math.ceil(this.w / 2), Math.ceil(this.h / 2)]; this.ao = new THREE.WebGLRenderTarget(a[0], a[1], { depthBuffer: false }); this.ao2 = this.ao.clone(); this.mips = []; for (let i = 0, x = a[0], y = a[1]; i < 6 && x > 8 && y > 8; i++, x = Math.ceil(x / 2), y = Math.ceil(y / 2)) this.mips.push(new THREE.WebGLRenderTarget(x, y, H));
  }
  private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) { this.quad.material = m; this.gl.setRenderTarget(to); this.gl.render(this.sc, this.cam); }
  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const g = this.gl, keep = g.autoClear; g.setRenderTarget(this.rt); g.clear(); g.render(scene, cam);
    if (this.aoOn) { const u = this.mAo.uniforms; u.tD.value = this.rt.depthTexture; u.uPx.value.set(1 / this.w, 1 / this.h); u.uP.value.copy(cam.projectionMatrix); u.uI.value.copy(cam.projectionMatrixInverse); this.pass(this.mAo, this.ao); this.mBlur.uniforms.t.value = this.ao.texture; this.mBlur.uniforms.d.value.set(1 / this.ao.width, 1 / this.ao.height); this.pass(this.mBlur, this.ao2); }
    if (this.bloomOn) { let src: THREE.Texture = this.rt.texture, sw = this.w, sh = this.h; this.mips.forEach((m, i) => { const u = this.mDown.uniforms; u.t.value = src; u.d.value.set(1 / sw, 1 / sh); u.first.value = i ? 0 : 1; this.pass(this.mDown, m); src = m.texture; sw = m.width; sh = m.height; }); g.autoClear = false; for (let i = this.mips.length - 1; i > 0; i--) { const u = this.mUp.uniforms; u.t.value = this.mips[i].texture; u.d.value.set(1 / this.mips[i].width, 1 / this.mips[i].height); this.pass(this.mUp, this.mips[i - 1]); } g.autoClear = keep; }
    const o = this.mOut.uniforms; o.t.value = this.rt.texture; o.tA.value = this.ao2.texture; o.tB.value = this.mips[0]?.texture ?? null; o.ao.value = this.aoOn ? 1 : 0; o.bl.value = this.bloomOn ? 1 : 0; o.ex.value = this.exposure; o.sh.value = this.aoOn ? .35 : .2; o.px.value.set(1 / this.w, 1 / this.h); this.pass(this.mOut, null);
  }
}
