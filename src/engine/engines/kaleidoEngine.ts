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

const KALEIDO_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform vec2 u_res;
uniform float u_time;
uniform float u_symmetry;
uniform float u_freq;
uniform float u_distort;
uniform float u_size;
uniform float u_rot;
uniform int u_mode; // 0: warp, 1: lattice, 2: cellular, 3: prism
uniform vec3 u_fg;
uniform vec3 u_sec;
uniform vec3 u_bg;

${GLSL_COMMON}

void main() {
  float aspect = u_res.x / max(1.0, u_res.y);
  vec2 uv = (v_uv - 0.5) * vec2(aspect, 1.0);
  float t = u_time * 0.62831853; // exact 10s periodic loop

  float r = length(uv);
  float a = atan(uv.y, uv.x) + u_rot * 0.01745329 + t * 0.25;
  float folds = max(2.0, floor(u_symmetry));
  float sector = TAU / folds;
  a = mod(a, sector);
  a = abs(a - sector * 0.5);

  float zoom = 1.6 + (1.0 - u_size / 180.0) * 3.8;
  vec2 p = vec2(cos(a), sin(a)) * r * zoom;
  vec2 orbit = vec2(cos(t), sin(t)) * (0.28 + u_distort * 0.45);

  float pattern = 0.0;
  float accent = 0.0;

  if (u_mode == 0) {
    // Domain-warped FBM kaleidoscope
    vec2 q = vec2(fbm(p * u_freq * 0.45 + orbit, 3), fbm(p * u_freq * 0.45 - orbit + vec2(4.2, 1.8), 3));
    float w = fbm(p * u_freq * 0.5 + q * (1.0 + u_distort * 2.2), 4);
    pattern = smoothstep(-0.45, 0.55, w);
    accent = smoothstep(0.15, 0.65, length(q) * 0.65);
  } else if (u_mode == 1) {
    // Architectural optical lattice
    vec2 g = p * (u_freq * 1.65);
    g += vec2(sin(g.y + t), cos(g.x - t)) * u_distort * 0.85;
    float linesX = abs(fract(g.x) - 0.5);
    float linesY = abs(fract(g.y) - 0.5);
    float grid = 1.0 - smoothstep(0.03, 0.14, min(linesX, linesY));
    float diag = 1.0 - smoothstep(0.03, 0.12, abs(fract(g.x + g.y) - 0.5));
    pattern = max(grid, diag * 0.65);
    accent = diag;
  } else if (u_mode == 2) {
    // Folded cellular interference
    vec2 g = p * (u_freq * 1.15) + orbit * 0.6;
    vec2 cell = floor(g);
    vec2 f = fract(g);
    float dMin = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 o = vec2(float(i), float(j));
        vec2 h = hash22(cell + o);
        vec2 pt = o + 0.5 + 0.35 * vec2(sin(t + h.x * TAU), cos(t + h.y * TAU)) - f;
        dMin = min(dMin, length(pt));
      }
    }
    pattern = 1.0 - smoothstep(0.08, 0.65, dMin);
    accent = smoothstep(0.28, 0.55, abs(fract(dMin * 4.0) - 0.5));
  } else {
    // Layered geometric paper-cut prism
    float s = sin(p.x * u_freq * 3.0 + t) * cos(p.y * u_freq * 3.0 - t);
    float bands = floor((s * 0.5 + 0.5 + r * 0.45) * 6.0) / 6.0;
    pattern = bands;
    accent = step(0.5, fract(bands * 3.0 + u_distort));
  }

  // Subtle radial fade and crisp center aperture
  float edge = 1.0 - smoothstep(0.52, 0.92, r);
  vec3 col = mix(u_bg, mix(u_fg, u_sec, accent), clamp(pattern * (0.65 + edge * 0.45), 0.0, 1.0));
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

/** Real-time WebGL2 radial symmetry kaleidoscope engine with exact 10s periodic loop. */
export class KaleidoEngine implements LiveEngine {
  readonly backend = 'webgl2' as const;
  readonly isPeriodic = true;

  private gl: WebGL2RenderingContext | null = null;
  private quad: FullscreenQuad | null = null;
  private prog: CompiledProgram | null = null;

  mount(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL2 unavailable for Kaleido engine');
    this.gl = gl;
    this.quad = createFullscreenQuad(gl);
    this.prog = createProgram(gl, FULLSCREEN_VERTEX, KALEIDO_FRAG, 'kaleido');
  }

  render(state: RenderContextState) {
    const gl = this.gl;
    if (!gl || !this.quad || !this.prog) return;
    const { params, width, height, time } = state;

    const fg = hexToRgb(params.foreground);
    const sec = hexToRgb(params.secondary);
    const bg = hexToRgb(params.background);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.useProgram(this.prog.program);
    gl.uniform2f(this.prog.uniform('u_res'), width, height);
    gl.uniform1f(this.prog.uniform('u_time'), time);
    gl.uniform1f(this.prog.uniform('u_symmetry'), params.symmetry);
    gl.uniform1f(this.prog.uniform('u_freq'), params.frequency);
    gl.uniform1f(this.prog.uniform('u_distort'), params.distortion / 100);
    gl.uniform1f(this.prog.uniform('u_size'), params.size);
    gl.uniform1f(this.prog.uniform('u_rot'), params.rotation);
    gl.uniform1i(
      this.prog.uniform('u_mode'),
      params.kaleidoMode === 'warp' ? 0 : params.kaleidoMode === 'lattice' ? 1 : params.kaleidoMode === 'cellular' ? 2 : 3
    );
    gl.uniform3f(this.prog.uniform('u_fg'), fg[0], fg[1], fg[2]);
    gl.uniform3f(this.prog.uniform('u_sec'), sec[0], sec[1], sec[2]);
    gl.uniform3f(this.prog.uniform('u_bg'), bg[0], bg[1], bg[2]);
    this.quad.draw();
  }

  dispose() {
    this.prog?.dispose();
    this.quad?.dispose();
    this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
    this.gl = null;
  }
}
