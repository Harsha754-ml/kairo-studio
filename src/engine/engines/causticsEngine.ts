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

const CAUSTICS_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform vec2 u_res;
uniform float u_time;
uniform float u_freq;
uniform float u_amp;
uniform float u_distort;
uniform float u_layers;
uniform float u_phase;
uniform int u_mode; // 0: ripple, 1: chladni, 2: caustic, 3: moire
uniform vec3 u_fg;
uniform vec3 u_sec;
uniform vec3 u_bg;
uniform vec2 u_pointer;
uniform float u_pointerActive;

${GLSL_COMMON}

float waveHeight(vec2 p, float t) {
  float k = u_freq * 4.5;
  float ph = u_phase * 0.01745329;
  int sources = int(clamp(u_layers, 2.0, 9.0));
  if (u_mode == 0) {
    float h = 0.0;
    for (int i = 0; i < 9; i++) {
      if (i >= sources) break;
      float a = float(i) / float(sources) * TAU + ph * 0.3;
      vec2 c = vec2(cos(a), sin(a)) * (0.28 + u_distort * 0.25);
      float d = length(p - c);
      h += sin(d * k * 2.2 - t) * exp(-d * 1.15);
    }
    if (u_pointerActive > 0.01) {
      float pd = length(p - u_pointer);
      h += sin(pd * k * 3.0 - t * 2.0) * exp(-pd * 2.2) * 1.2 * u_pointerActive;
    }
    return h / float(sources);
  }
  if (u_mode == 1) {
    // Classic Chladni plate standing wave harmonics
    float m = max(1.0, floor(u_freq));
    float n = m + max(1.0, floor(u_layers * 0.5));
    float q = p.x * PI * 2.0;
    float r = p.y * PI * 2.0;
    float mode1 = cos(m * q + ph) * cos(n * r) - cos(n * q) * cos(m * r + ph);
    float mode2 = sin((m + 1.0) * q) * sin((n - 1.0) * r + t);
    return mix(mode1, mode2, u_distort * 0.65);
  }
  if (u_mode == 2) {
    // Refracted water caustic lattice
    vec2 q = p * (1.8 + u_freq * 0.55);
    float acc = 0.0;
    for (int i = 0; i < 5; i++) {
      float fi = float(i + 1);
      q += vec2(
        sin(q.y * fi + t * 1.0 + ph) * 0.38,
        cos(q.x * fi - t * 1.0) * 0.38
      ) * (0.4 + u_distort * 0.85);
      acc += abs(sin(q.x + q.y));
    }
    return pow(clamp(1.0 - acc / 5.0, 0.0, 1.0), 1.7) * 2.0 - 0.5;
  }
  // Concentric moire interference plates
  float d1 = length(p - vec2(sin(t) * 0.16 * u_distort, cos(t) * 0.12 * u_distort));
  float d2 = length(p + vec2(sin(t + ph) * 0.18 * u_distort, -cos(t + ph) * 0.14 * u_distort));
  float g1 = sin(d1 * k * 5.0);
  float g2 = sin(d2 * k * 5.2 + ph);
  return g1 * g2;
}

void main() {
  float aspect = u_res.x / max(1.0, u_res.y);
  vec2 p = (v_uv - 0.5) * vec2(aspect, 1.0);
  float t = u_time * 0.62831853; // exact 10s loop period

  float e = 0.004;
  float h = waveHeight(p, t);
  float hx = waveHeight(p + vec2(e, 0.0), t);
  float hy = waveHeight(p + vec2(0.0, e), t);

  vec3 norm = normalize(vec3((h - hx) * (12.0 + u_amp * 0.12), (h - hy) * (12.0 + u_amp * 0.12), 1.0));
  vec3 light = normalize(vec3(0.45, 0.72, 0.85));
  float spec = pow(max(dot(norm, light), 0.0), 22.0);
  float diff = clamp(dot(norm, light) * 0.5 + 0.5, 0.0, 1.0);

  vec3 col = u_bg;
  if (u_mode == 1) {
    // Crisp nodal sand-line Chladni plates
    float nodal = 1.0 - smoothstep(0.0, 0.09 + u_amp * 0.0012, abs(h));
    float fine = 1.0 - smoothstep(0.0, 0.03, abs(h));
    col = mix(u_bg, mix(u_sec, u_fg, fine), nodal);
  } else if (u_mode == 2) {
    float cVal = smoothstep(0.0, 1.0, h * (0.65 + u_amp * 0.01));
    col = mix(u_bg, mix(u_sec, u_fg, cVal), cVal);
    col += u_fg * spec * 0.35;
  } else if (u_mode == 3) {
    float band = smoothstep(-0.15, 0.15, h);
    col = mix(u_bg, mix(u_sec, u_fg, 0.5 + 0.5 * h), band);
  } else {
    float contour = abs(fract(h * (2.5 + u_layers * 0.5)) - 0.5);
    float line = 1.0 - smoothstep(0.0, 0.07, contour);
    vec3 surf = mix(u_bg, mix(u_sec, u_fg, clamp(h * 0.9 + 0.5, 0.0, 1.0)), 0.35 + diff * 0.45);
    col = mix(surf, u_fg, line * 0.55) + u_fg * spec * 0.42;
  }

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

/** Real-time WebGL2 wave interference, Chladni plate, caustics, and moire engine (seamless 10s loop). */
export class CausticsEngine implements LiveEngine {
  readonly backend = 'webgl2' as const;
  readonly isPeriodic = true;

  private gl: WebGL2RenderingContext | null = null;
  private quad: FullscreenQuad | null = null;
  private prog: CompiledProgram | null = null;

  mount(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL2 unavailable for Caustics engine');
    this.gl = gl;
    this.quad = createFullscreenQuad(gl);
    this.prog = createProgram(gl, FULLSCREEN_VERTEX, CAUSTICS_FRAG, 'caustics');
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
    gl.uniform1f(this.prog.uniform('u_layers'), params.layers);
    gl.uniform1f(this.prog.uniform('u_phase'), params.phase);
    gl.uniform1i(
      this.prog.uniform('u_mode'),
      params.causticsMode === 'ripple' ? 0 : params.causticsMode === 'chladni' ? 1 : params.causticsMode === 'caustic' ? 2 : 3
    );
    gl.uniform3f(this.prog.uniform('u_fg'), fg[0], fg[1], fg[2]);
    gl.uniform3f(this.prog.uniform('u_sec'), sec[0], sec[1], sec[2]);
    gl.uniform3f(this.prog.uniform('u_bg'), bg[0], bg[1], bg[2]);
    gl.uniform2f(this.prog.uniform('u_pointer'), pointer.x - 0.5, 0.5 - pointer.y);
    gl.uniform1f(this.prog.uniform('u_pointerActive'), pointer.inside ? (pointer.down ? 1 : 0.45) : 0);
    this.quad.draw();
  }

  dispose() {
    this.prog?.dispose();
    this.quad?.dispose();
    this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
    this.gl = null;
  }
}
