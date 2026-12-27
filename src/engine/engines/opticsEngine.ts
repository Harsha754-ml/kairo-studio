import {
  createFullscreenQuad,
  createProgram,
  FULLSCREEN_VERTEX,
  GLSL_COMMON,
  hexToRgb,
  type CompiledProgram,
  type FullscreenQuad,
} from '../shaderLib';
import type { LiveEngine, RenderContextState } from '../types';

const OPTICS_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform vec2 u_res;
uniform float u_time;
uniform float u_freq;
uniform float u_amp;
uniform float u_distort;
uniform float u_rot;
uniform float u_size;
uniform int u_mode; // 0: torus, 1: cluster, 2: droplet, 3: lens
uniform vec3 u_fg;
uniform vec3 u_sec;
uniform vec3 u_bg;
uniform vec2 u_pointer;
uniform float u_pointerActive;

${GLSL_COMMON}

float sdTorus(vec3 p, vec2 t) {
  vec2 q = vec2(length(p.xz) - t.x, p.y);
  return length(q) - t.y;
}

float sdSphere(vec3 p, float r) {
  return length(p) - r;
}

float sdOctahedron(vec3 p, float s) {
  p = abs(p);
  return (p.x + p.y + p.z - s) * 0.57735027;
}

float map(vec3 p) {
  float t = u_time * 0.62831853;
  float yaw = u_rot * 0.01745329 + t * 0.5 + (u_pointerActive > 0.01 ? (u_pointer.x - 0.5) * 3.0 : 0.0);
  float pitch = 0.42 + sin(t * 0.5) * 0.25 + (u_pointerActive > 0.01 ? (u_pointer.y - 0.5) * 1.8 : 0.0);
  p.xz *= rot2(yaw);
  p.yz *= rot2(pitch);

  float disp = sin(p.x * u_freq * 1.8 + t) * sin(p.y * u_freq * 1.8 - t) * cos(p.z * u_freq * 1.8 + t);
  float dAmt = u_distort * 0.14;
  float sc = 0.65 + u_size * 0.0055;

  if (u_mode == 0) {
    float tor = sdTorus(p, vec2(0.85 * sc, 0.34 * sc));
    return tor + disp * dAmt;
  }
  if (u_mode == 1) {
    float d = sdOctahedron(p, 0.92 * sc) - 0.06;
    vec3 q = p;
    q.xz *= rot2(1.047 + t * 0.35);
    float d2 = sdOctahedron(q - vec3(0.45 * sc, 0.22 * sc, 0.0), 0.55 * sc);
    float d3 = sdOctahedron(q + vec3(0.42 * sc, 0.28 * sc, 0.1), 0.52 * sc);
    return smin(smin(d, d2, 0.22), d3, 0.22) + disp * dAmt * 0.5;
  }
  if (u_mode == 2) {
    float b0 = sdSphere(p, 0.68 * sc);
    float b1 = sdSphere(p - vec3(sin(t) * 0.55, cos(t * 1.3) * 0.38, sin(t * 0.7) * 0.35), 0.42 * sc);
    float b2 = sdSphere(p + vec3(cos(t * 0.9) * 0.52, sin(t * 1.1) * 0.42, -cos(t) * 0.3), 0.36 * sc);
    return smin(smin(b0, b1, 0.48), b2, 0.48) + disp * dAmt * 0.35;
  }
  // Optical ribbed concave lens
  float outer = sdSphere(p, 0.92 * sc);
  float flatCut = abs(p.z) - 0.26 * sc;
  float lens = max(outer, flatCut);
  float ribs = sin(length(p.xy) * u_freq * 9.0 - t * 2.0) * 0.025 * u_distort;
  return lens + ribs;
}

vec3 calcNormal(vec3 p) {
  vec2 e = vec2(0.002, -0.002);
  return normalize(
    e.xyy * map(p + e.xyy) +
    e.yyx * map(p + e.yyx) +
    e.yxy * map(p + e.yxy) +
    e.xxx * map(p + e.xxx)
  );
}

vec3 studioEnv(vec3 dir, vec3 fg, vec3 sec, vec3 bg) {
  float horizon = smoothstep(-0.35, 0.65, dir.y);
  vec3 env = mix(bg * 0.85, mix(bg, fg, 0.24), horizon);
  // Crisp softbox key light strips for physical glass feel
  float strip1 = smoothstep(0.86, 0.98, dot(dir, normalize(vec3(0.7, 0.65, 0.35))));
  float strip2 = smoothstep(0.82, 0.96, dot(dir, normalize(vec3(-0.75, 0.25, 0.55))));
  float band = smoothstep(0.02, 0.08, abs(fract(dir.x * 2.0 + dir.y * 1.5) - 0.5));
  env += fg * strip1 * 1.15;
  env += sec * strip2 * 0.92;
  env = mix(env * 0.88, env, band);
  return env;
}

void main() {
  float aspect = u_res.x / max(1.0, u_res.y);
  vec2 uv = (v_uv - 0.5) * vec2(aspect, 1.0);

  vec3 ro = vec3(0.0, 0.1, 4.65);
  vec3 rd = normalize(vec3(uv, -1.7));

  float t = 0.0;
  bool hit = false;
  vec3 p = ro;
  for (int i = 0; i < 64; i++) {
    p = ro + rd * t;
    float d = map(p);
    if (d < 0.002) {
      hit = true;
      break;
    }
    if (t > 8.0) break;
    t += d * 0.88;
  }

  // Subtle architectural background backdrop with diagonal tone gradient
  vec3 backdrop = studioEnv(rd, u_fg, u_sec, u_bg) * 0.55 + u_bg * 0.45;
  // Soft horizon ring for spatial grounding
  float halo = smoothstep(0.68, 0.0, length(uv));
  backdrop = mix(backdrop, mix(u_bg, u_sec, 0.14), halo * 0.4);

  if (!hit) {
    fragColor = vec4(clamp(backdrop, 0.0, 1.0), 1.0);
    return;
  }

  vec3 n = calcNormal(p);
  vec3 v = -rd;
  float fresnel = pow(1.0 - max(dot(n, v), 0.0), 3.2);
  vec3 reflDir = reflect(rd, n);
  vec3 refl = studioEnv(reflDir, u_fg, u_sec, u_bg);

  // Chromatic dispersion via 3-wavelength Snell refraction
  float dispSpread = 0.03 + u_amp * 0.0012;
  vec3 rDir = refract(rd, n, 1.0 / (1.42 - dispSpread));
  vec3 gDir = refract(rd, n, 1.0 / 1.42);
  vec3 bDir = refract(rd, n, 1.0 / (1.42 + dispSpread));
  vec3 refr = vec3(
    studioEnv(rDir, u_fg, u_sec, u_bg).r,
    studioEnv(gDir, u_fg, u_sec, u_bg).g,
    studioEnv(bDir, u_fg, u_sec, u_bg).b
  );

  // Subtle internal thickness absorption tint
  float rim = smoothstep(0.0, 0.85, 1.0 - max(dot(n, v), 0.0));
  vec3 tint = mix(vec3(1.0), mix(u_fg, u_sec, 0.55), rim * 0.45);
  vec3 lightDir = normalize(vec3(0.55, 0.72, 0.65));
  float spec = pow(max(dot(reflect(-lightDir, n), v), 0.0), 42.0);
  float diff = clamp(dot(n, lightDir) * 0.5 + 0.5, 0.0, 1.0);

  vec3 glass = mix(refr * tint * (0.85 + diff * 0.3), refl, 0.25 + fresnel * 0.72);
  glass += u_fg * spec * 0.85;
  glass += mix(u_sec, u_fg, fresnel) * rim * 0.18;

  // Soft edge anti-aliasing blend
  fragColor = vec4(clamp(glass, 0.0, 1.0), 1.0);
}`;

/** Real-time WebGL2 ray-marched optical glass engine with Snell refraction and chromatic dispersion. */
export class OpticsEngine implements LiveEngine {
  readonly backend = 'webgl2' as const;
  readonly isPeriodic = true;

  private gl: WebGL2RenderingContext | null = null;
  private quad: FullscreenQuad | null = null;
  private prog: CompiledProgram | null = null;

  mount(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL2 unavailable for Optics engine');
    this.gl = gl;
    this.quad = createFullscreenQuad(gl);
    this.prog = createProgram(gl, FULLSCREEN_VERTEX, OPTICS_FRAG, 'optics');
  }

  render(state: RenderContextState) {
    const gl = this.gl;
    if (!gl || !this.quad || !this.prog) return;
    const { params, width, height, time, pointer } = state;

    const fg = hexToRgb(params.foreground);
    const sec = hexToRgb(params.secondary);
    const bg = hexToRgb(params.background);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.useProgram(this.prog.program);
    gl.uniform2f(this.prog.uniform('u_res'), width, height);
    gl.uniform1f(this.prog.uniform('u_time'), time);
    gl.uniform1f(this.prog.uniform('u_freq'), params.frequency);
    gl.uniform1f(this.prog.uniform('u_amp'), params.amplitude);
    gl.uniform1f(this.prog.uniform('u_distort'), params.distortion / 100);
    gl.uniform1f(this.prog.uniform('u_rot'), params.rotation);
    gl.uniform1f(this.prog.uniform('u_size'), params.size);
    gl.uniform1i(
      this.prog.uniform('u_mode'),
      params.opticsMode === 'torus' ? 0 : params.opticsMode === 'cluster' ? 1 : params.opticsMode === 'droplet' ? 2 : 3
    );
    gl.uniform3f(this.prog.uniform('u_fg'), fg[0], fg[1], fg[2]);
    gl.uniform3f(this.prog.uniform('u_sec'), sec[0], sec[1], sec[2]);
    gl.uniform3f(this.prog.uniform('u_bg'), bg[0], bg[1], bg[2]);
    gl.uniform2f(this.prog.uniform('u_pointer'), pointer.x, 1 - pointer.y);
    gl.uniform1f(this.prog.uniform('u_pointerActive'), pointer.inside ? 1 : 0);
    this.quad.draw();
  }

  dispose() {
    this.prog?.dispose();
    this.quad?.dispose();
    this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
    this.gl = null;
  }
}
