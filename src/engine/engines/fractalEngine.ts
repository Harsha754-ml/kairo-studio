import {
  createFullscreenQuad,
  createProgram,
  FULLSCREEN_VERTEX,
  hexToRgb,
  type CompiledProgram,
  type FullscreenQuad,
} from '../shaderLib';
import type { LiveEngine, RenderContextState } from '../types';

const FRACTAL_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform vec2 u_res;
uniform vec2 u_center;
uniform float u_zoom;
uniform float u_maxIter;
uniform float u_phase;
uniform int u_mode; // 0: mandelbrot, 1: julia, 2: ship
uniform vec3 u_fg;
uniform vec3 u_sec;
uniform vec3 u_bg;

void main() {
  float aspect = u_res.x / max(1.0, u_res.y);
  vec2 uv = (v_uv - 0.5) * vec2(aspect, 1.0);
  float scale = 3.2 / max(0.2, u_zoom);
  vec2 pos = u_center + uv * scale;

  vec2 z = u_mode == 1 ? pos : vec2(0.0);
  float ang = u_phase * 0.01745329;
  vec2 c = u_mode == 1 ? vec2(0.7885 * cos(ang), 0.7885 * sin(ang)) : pos;

  int limit = int(clamp(u_maxIter, 8.0, 260.0));
  float iter = 0.0;
  vec2 dz = vec2(1.0, 0.0);
  bool escaped = false;

  for (int i = 0; i < 260; i++) {
    if (i >= limit) break;
    if (u_mode == 2) {
      z = abs(z);
    }
    dz = 2.0 * vec2(z.x * dz.x - z.y * dz.y, z.x * dz.y + z.y * dz.x) + (u_mode == 1 ? vec2(0.0) : vec2(1.0, 0.0));
    z = vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y) + c;
    if (dot(z, z) > 256.0) {
      iter = float(i);
      escaped = true;
      break;
    }
  }

  if (!escaped) {
    fragColor = vec4(u_bg * 0.42, 1.0);
    return;
  }

  // Smooth continuous escape count
  float logZn = log(dot(z, z)) * 0.5;
  float nu = log(logZn / log(2.0)) / log(2.0);
  float smoothIter = iter + 1.0 - nu;
  float t = clamp(smoothIter / float(limit), 0.0, 1.0);

  // Subtle normal lighting from derivative estimate
  float dz2 = max(dot(dz, dz), 1e-12);
  vec2 u = z / dz;
  vec3 norm = normalize(vec3(u.x, u.y, 1.6 * sqrt(dz2) / max(length(z), 0.001)));
  vec3 light = normalize(vec3(0.55, 0.65, 0.6));
  float shade = clamp(dot(norm, light) * 0.5 + 0.5, 0.0, 1.0);

  float band = 0.5 + 0.5 * cos(smoothIter * 0.28);
  vec3 base = mix(u_bg, mix(u_sec, u_fg, pow(t, 0.55)), smoothstep(0.0, 0.35, t));
  vec3 col = mix(base, mix(u_fg, u_sec, band), 0.28 * (1.0 - t));
  col *= (0.62 + shade * 0.55);

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

/** Real-time WebGL2 smooth anti-aliased Mandelbrot, Julia, and Burning Ship explorer. */
export class FractalEngine implements LiveEngine {
  readonly backend = 'webgl2' as const;
  readonly isPeriodic = true;

  private gl: WebGL2RenderingContext | null = null;
  private quad: FullscreenQuad | null = null;
  private prog: CompiledProgram | null = null;

  mount(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL2 unavailable for Fractal engine');
    this.gl = gl;
    this.quad = createFullscreenQuad(gl);
    this.prog = createProgram(gl, FULLSCREEN_VERTEX, FRACTAL_FRAG, 'fractal');
  }

  render(state: RenderContextState) {
    const gl = this.gl;
    if (!gl || !this.quad || !this.prog) return;
    const { params, width, height, pointer, time } = state;

    const fg = hexToRgb(params.foreground);
    const sec = hexToRgb(params.secondary);
    const bg = hexToRgb(params.background);

    // Subtle pointer Julia modulation when dragging
    const phase =
      params.fractalMode === 'julia' && pointer.down && pointer.inside
        ? pointer.x * 360
        : params.phase + (state.playing ? time * 18 : 0);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.useProgram(this.prog.program);
    gl.uniform2f(this.prog.uniform('u_res'), width, height);
    gl.uniform2f(this.prog.uniform('u_center'), params.centerX, params.centerY);
    gl.uniform1f(this.prog.uniform('u_zoom'), Math.max(0.25, Math.pow(params.size / 30, 1.45)));
    gl.uniform1f(this.prog.uniform('u_maxIter'), Math.max(16, Math.min(240, params.count * 1.6)));
    gl.uniform1f(this.prog.uniform('u_phase'), phase);
    gl.uniform1i(
      this.prog.uniform('u_mode'),
      params.fractalMode === 'mandelbrot' ? 0 : params.fractalMode === 'julia' ? 1 : 2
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
