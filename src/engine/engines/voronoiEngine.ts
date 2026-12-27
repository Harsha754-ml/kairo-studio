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

const VORONOI_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform vec2 u_res;
uniform float u_time;
uniform float u_seed;
uniform float u_density;
uniform float u_smooth;
uniform float u_warp;
uniform float u_motion;
uniform float u_layers;
uniform int u_mode; // 0: cells, 1: rings, 2: mosaic
uniform int u_dist; // 0: random, 1: grid, 2: spiral, 3: ring
uniform vec3 u_fg;
uniform vec3 u_sec;
uniform vec3 u_bg;
uniform vec2 u_pointer;
uniform float u_pointerActive;
uniform int u_transparent;

${GLSL_COMMON}

vec2 getCellOffset(vec2 cell, float seed, float time, float motion, int distMode) {
  vec2 h = hash22(cell + seed);
  float phase = time * 0.62831853 + h.x * TAU;
  float jitter = mix(0.28, 0.85, float(distMode == 0));
  if (distMode == 1) {
    return vec2(0.5) + vec2(sin(phase), cos(phase * 1.0 + h.y * TAU)) * motion * 0.22;
  }
  if (distMode == 2) {
    vec2 g = cell + 0.5;
    float r = length(g) * 0.5;
    return vec2(0.5) + vec2(cos(r + phase), sin(r + phase)) * (0.28 + motion * 0.16);
  }
  if (distMode == 3) {
    return vec2(0.5) + vec2(cos(phase), sin(phase)) * (0.36 * motion);
  }
  return vec2(0.5) + (h - 0.5) * jitter + vec2(sin(phase), cos(phase + h.y * TAU)) * motion * 0.28;
}

void voronoi(vec2 p, out float f1, out float f2, out float smoothF1, out float idHash) {
  vec2 n = floor(p);
  vec2 f = fract(p);
  f1 = 8.0;
  f2 = 8.0;
  smoothF1 = 8.0;
  idHash = 0.0;
  vec2 mr = vec2(0.0);
  vec2 mg = vec2(0.0);
  float k = max(0.001, u_smooth * 0.48);

  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 cell = n + g;
      vec2 o = getCellOffset(cell, u_seed, u_time, u_motion, u_dist);
      vec2 r = g + o - f;
      float d = length(r);

      // Smooth minimum for cell merging/splitting
      float res = exp(-d / k);
      if (i == -1 && j == -1) smoothF1 = res;
      else smoothF1 += res;

      if (d < f1) {
        f2 = f1;
        f1 = d;
        mr = r;
        mg = g;
        idHash = hash12(cell + u_seed * 0.37);
      } else if (d < f2) {
        f2 = d;
      }
    }
  }
  smoothF1 = -k * log(max(smoothF1, 1e-6));

  // Second pass for exact Euclidean border distance
  float md = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = mg + vec2(float(i), float(j));
      vec2 o = getCellOffset(n + g, u_seed, u_time, u_motion, u_dist);
      vec2 r = g + o - f;
      if (dot(mr - r, mr - r) > 0.00001) {
        md = min(md, dot(0.5 * (mr + r), normalize(r - mr)));
      }
    }
  }
  f2 = md;
}

void main() {
  float aspect = u_res.x / max(1.0, u_res.y);
  vec2 uv = v_uv - 0.5;
  uv.x *= aspect;

  // Interactive pointer site push/pull
  if (u_pointerActive > 0.01) {
    vec2 ptr = u_pointer - 0.5;
    ptr.x *= aspect;
    vec2 toPtr = uv - ptr;
    float pd = length(toPtr);
    uv -= toPtr * exp(-pd * pd * 16.0) * 0.16 * u_pointerActive;
  }

  // Organic domain warp
  vec2 p = uv * u_density;
  if (u_warp > 0.001) {
    float wx = fbm(p * 0.55 + vec2(u_time * 0.08, u_seed * 0.01), 3);
    float wy = fbm(p * 0.55 + vec2(5.2, 1.3) - vec2(u_time * 0.06, 0.0), 3);
    p += vec2(wx, wy) * u_warp * 1.15;
  }

  float f1, f2, sf1, idHash;
  voronoi(p, f1, f2, sf1, idHash);

  float dField = mix(f1, sf1, u_smooth);
  float edgeDist = f2;

  vec3 col = u_bg;
  float alpha = 1.0;

  // Compute subtle bevel normal from distance field
  float e = 0.015;
  float f1x, f2x, sf1x, idx;
  float f1y, f2y, sf1y, idy;
  voronoi(p + vec2(e, 0.0), f1x, f2x, sf1x, idx);
  voronoi(p + vec2(0.0, e), f1y, f2y, sf1y, idy);
  float hx = mix(f1x, sf1x, u_smooth) - dField;
  float hy = mix(f1y, sf1y, u_smooth) - dField;
  vec3 norm = normalize(vec3(-hx * 16.0, -hy * 16.0, 1.0));
  vec3 light = normalize(vec3(0.5, 0.7, 0.8));
  float spec = pow(max(dot(norm, light), 0.0), 14.0);
  float shade = clamp(dot(norm, light) * 0.5 + 0.5, 0.0, 1.0);

  if (u_mode == 0) {
    // Crisp architectural living cell membranes
    float membrane = 1.0 - smoothstep(0.012, 0.055, edgeDist);
    float core = 1.0 - smoothstep(0.0, 0.65, dField);
    vec3 cellTint = mix(u_bg * 0.75, mix(u_fg, u_sec, idHash), 0.08 + core * 0.28);
    col = cellTint * (0.72 + shade * 0.42);
    col = mix(col, mix(u_fg, u_sec, 0.32 + idHash * 0.45), membrane * 0.94);
    col += vec3(spec * 0.18) * (1.0 - membrane);
    alpha = u_transparent == 1 ? max(membrane, 0.15) : 1.0;
  } else if (u_mode == 1) {
    // Topographic distance-field contour rings
    float rings = abs(fract(edgeDist * max(2.0, u_layers * 1.15)) - 0.5);
    float line = 1.0 - smoothstep(0.02, 0.09, rings);
    float border = 1.0 - smoothstep(0.0, 0.04, edgeDist);
    vec3 ringCol = mix(u_fg, u_sec, smoothstep(0.0, 0.7, dField));
    col = mix(u_bg, ringCol * (0.75 + shade * 0.35), max(line * 0.88, border));
    alpha = u_transparent == 1 ? max(line, border) : 1.0;
  } else {
    // Stained sculptural mosaic with sharp/beveled seams
    vec3 tile = mix(u_fg, u_sec, idHash);
    float seam = smoothstep(0.018, 0.055, edgeDist);
    col = mix(u_bg * 0.65, tile * (0.58 + shade * 0.58) + vec3(spec * 0.22), seam);
    alpha = 1.0;
  }

  fragColor = vec4(clamp(col, 0.0, 1.0), alpha);
}`;

/** Real-time WebGL2 living Voronoi shader with smooth smin merging, domain warp, and interactive pointer site. */
export class VoronoiEngine implements LiveEngine {
  readonly backend = 'webgl2' as const;
  readonly isPeriodic = true;

  private gl: WebGL2RenderingContext | null = null;
  private quad: FullscreenQuad | null = null;
  private prog: CompiledProgram | null = null;

  mount(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL2 unavailable for Voronoi engine');
    this.gl = gl;
    this.quad = createFullscreenQuad(gl);
    this.prog = createProgram(gl, FULLSCREEN_VERTEX, VORONOI_FRAG, 'voronoi');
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
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.useProgram(this.prog.program);
    gl.uniform2f(this.prog.uniform('u_res'), width, height);
    gl.uniform1f(this.prog.uniform('u_time'), time);
    gl.uniform1f(this.prog.uniform('u_seed'), params.seed * 0.17);
    gl.uniform1f(this.prog.uniform('u_density'), Math.max(2, Math.sqrt(params.count) * 1.15));
    gl.uniform1f(this.prog.uniform('u_smooth'), params.voronoiSmooth);
    gl.uniform1f(this.prog.uniform('u_warp'), params.voronoiWarp);
    gl.uniform1f(this.prog.uniform('u_motion'), params.distortion / 100);
    gl.uniform1f(this.prog.uniform('u_layers'), params.layers);
    gl.uniform1i(this.prog.uniform('u_mode'), params.cellMode === 'cells' ? 0 : params.cellMode === 'rings' ? 1 : 2);
    gl.uniform1i(
      this.prog.uniform('u_dist'),
      params.voronoiDist === 'random' ? 0 : params.voronoiDist === 'grid' ? 1 : params.voronoiDist === 'spiral' ? 2 : 3
    );
    gl.uniform3f(this.prog.uniform('u_fg'), fg[0], fg[1], fg[2]);
    gl.uniform3f(this.prog.uniform('u_sec'), sec[0], sec[1], sec[2]);
    gl.uniform3f(this.prog.uniform('u_bg'), bg[0], bg[1], bg[2]);
    gl.uniform2f(this.prog.uniform('u_pointer'), pointer.x, 1 - pointer.y);
    gl.uniform1f(this.prog.uniform('u_pointerActive'), pointer.inside ? (pointer.down ? 1.0 : 0.45) : 0.0);
    gl.uniform1i(this.prog.uniform('u_transparent'), params.transparent ? 1 : 0);
    this.quad.draw();
  }

  dispose() {
    this.prog?.dispose();
    this.quad?.dispose();
    this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
    this.gl = null;
  }
}
