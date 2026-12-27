import {
  createDoubleTarget,
  createFullscreenQuad,
  createProgram,
  FULLSCREEN_VERTEX,
  GLSL_COMMON,
  type CompiledProgram,
  type DoubleTarget,
  type FullscreenQuad,
} from '../shaderLib';
import type { LiveEngine, RenderContextState } from '../types';

const EFFECT_IDS: Record<string, number> = {
  blur: 1,
  grain: 2,
  pixelate: 3,
  posterize: 4,
  contrast: 5,
  vignette: 6,
  dispersion: 7,
  halftone: 8,
  dither: 9,
  swirl: 10,
};

const CHROMA_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform sampler2D u_source;
uniform int u_effect;
uniform float u_amount;
uniform float u_opacity;
uniform float u_time;
uniform vec2 u_res;

${GLSL_COMMON}

void main() {
  vec4 original = texture(u_source, v_uv);
  vec4 c = original;

  if (u_effect == 1) {
    // 9-tap separable-style soft blur
    vec2 d = (0.8 + u_amount * 6.5) / u_res;
    c = original * 0.25;
    c += texture(u_source, v_uv + vec2(d.x, 0.0)) * 0.125;
    c += texture(u_source, v_uv - vec2(d.x, 0.0)) * 0.125;
    c += texture(u_source, v_uv + vec2(0.0, d.y)) * 0.125;
    c += texture(u_source, v_uv - vec2(0.0, d.y)) * 0.125;
    c += texture(u_source, v_uv + vec2(d.x, d.y)) * 0.0625;
    c += texture(u_source, v_uv + vec2(-d.x, d.y)) * 0.0625;
    c += texture(u_source, v_uv + vec2(d.x, -d.y)) * 0.0625;
    c += texture(u_source, v_uv + vec2(-d.x, -d.y)) * 0.0625;
  } else if (u_effect == 2) {
    // Organic film grain
    float n = hash12(floor(v_uv * u_res) + vec2(floor(u_time * 24.0) * 17.3, floor(u_time * 24.0) * 31.1)) - 0.5;
    c.rgb += vec3(n * u_amount * 0.42);
  } else if (u_effect == 3) {
    // Pixelate
    float px = 1.0 + floor(u_amount * 26.0);
    vec2 q = (floor(v_uv * u_res / px) * px + px * 0.5) / u_res;
    c = texture(u_source, q);
  } else if (u_effect == 4) {
    // Posterize
    float levels = max(2.0, floor(14.0 - u_amount * 11.0));
    c.rgb = floor(c.rgb * levels + 0.5) / levels;
  } else if (u_effect == 5) {
    // S-curve contrast
    c.rgb = (c.rgb - 0.5) * (0.4 + u_amount * 2.1) + 0.5;
  } else if (u_effect == 6) {
    // Smooth optical vignette
    float v = smoothstep(0.18, 0.78, length(v_uv - 0.5));
    c.rgb *= 1.0 - v * u_amount * 0.92;
  } else if (u_effect == 7) {
    // Radial chromatic dispersion
    vec2 dir = v_uv - 0.5;
    float shift = u_amount * 0.022;
    c.r = texture(u_source, v_uv + dir * shift).r;
    c.g = texture(u_source, v_uv).g;
    c.b = texture(u_source, v_uv - dir * shift).b;
  } else if (u_effect == 8) {
    // Rotated halftone screen
    float scale = 42.0 + (1.0 - u_amount) * 95.0;
    vec2 p = rot2(0.45) * (v_uv * scale);
    vec2 cell = fract(p) - 0.5;
    float lum = dot(original.rgb, vec3(0.2126, 0.7152, 0.0722));
    float dotR = sqrt(max(0.0, 1.0 - lum)) * 0.48;
    float mask = 1.0 - smoothstep(dotR - 0.08, dotR + 0.08, length(cell));
    vec3 ink = vec3(0.08, 0.08, 0.09);
    vec3 paper = vec3(0.95, 0.93, 0.89);
    c.rgb = mix(paper, ink, mask);
  } else if (u_effect == 9) {
    // Bayer 4x4 ordered dithering
    float lum = dot(original.rgb, vec3(0.2126, 0.7152, 0.0722));
    float t = bayer4(floor(v_uv * u_res * 0.5));
    float levels = max(2.0, floor(6.0 - u_amount * 4.0));
    float q = floor(lum * levels + t) / levels;
    c.rgb = vec3(q);
  } else if (u_effect == 10) {
    // Optical swirl lens warp
    vec2 d = v_uv - 0.5;
    float r = length(d);
    float angle = u_amount * 3.2 * max(0.0, 0.65 - r);
    vec2 warped = rot2(angle) * d + 0.5;
    c = texture(u_source, clamp(warped, 0.0, 1.0));
  }

  fragColor = mix(original, clamp(c, 0.0, 1.0), u_opacity);
}`;

/** Generate a crisp high-res studio test composition when no user image is loaded. */
function makeDefaultSourceCanvas(): HTMLCanvasElement {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#101216');
  grad.addColorStop(0.55, '#2b2524');
  grad.addColorStop(1, '#c85a38');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Sculptural lit sphere
  const sx = size * 0.46;
  const sy = size * 0.45;
  const sr = size * 0.28;
  const sg = ctx.createRadialGradient(sx - sr * 0.35, sy - sr * 0.35, sr * 0.08, sx, sy, sr);
  sg.addColorStop(0, '#faf6ee');
  sg.addColorStop(0.45, '#d9cfc0');
  sg.addColorStop(0.85, '#3b3735');
  sg.addColorStop(1, '#0d0e10');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(sx, sy, sr, 0, Math.PI * 2);
  ctx.fill();

  // Architectural hairline grid bars
  ctx.strokeStyle = 'rgba(244, 240, 232, 0.22)';
  ctx.lineWidth = 1.5;
  for (let i = 1; i < 8; i++) {
    ctx.beginPath();
    ctx.moveTo(0, (i / 8) * size);
    ctx.lineTo(size, (i / 8) * size);
    ctx.stroke();
  }
  ctx.fillStyle = '#ede6d9';
  ctx.font = '700 44px "Space Grotesk", "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('KAIRO / 01', 36, size - 40);
  return c;
}

/** Persistent WebGL2 multi-pass image effect pipeline (reuses single context, zero thrashing). */
export class ChromaEngine implements LiveEngine {
  readonly backend = 'webgl2' as const;
  readonly isPeriodic = true;

  private gl: WebGL2RenderingContext | null = null;
  private quad: FullscreenQuad | null = null;
  private prog: CompiledProgram | null = null;
  private sourceTex: WebGLTexture | null = null;
  private pingPong: DoubleTarget | null = null;
  private texW = 0;
  private texH = 0;
  private lastSource: object | null = null;
  private defaultCanvas: HTMLCanvasElement | null = null;

  mount(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL2 unavailable for Chroma pipeline');
    this.gl = gl;
    this.quad = createFullscreenQuad(gl);
    this.prog = createProgram(gl, FULLSCREEN_VERTEX, CHROMA_FRAG, 'chroma');
    this.sourceTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.sourceTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.defaultCanvas = makeDefaultSourceCanvas();
  }

  private uploadSource(src: HTMLImageElement | HTMLCanvasElement | { width: number; height: number; data: Uint8Array }) {
    const gl = this.gl!;
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    gl.bindTexture(gl.TEXTURE_2D, this.sourceTex);
    let w = 512;
    let h = 512;
    if (src instanceof HTMLImageElement || src instanceof HTMLCanvasElement) {
      w = src.width || 512;
      h = src.height || 512;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    } else {
      w = src.width;
      h = src.height;
      const rgba = new Uint8Array(w * h * 4);
      for (let i = 0; i < w * h; i++) {
        const v = src.data[i];
        rgba[i * 4] = v;
        rgba[i * 4 + 1] = v;
        rgba[i * 4 + 2] = v;
        rgba[i * 4 + 3] = 255;
      }
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
    }
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);

    if (w !== this.texW || h !== this.texH || !this.pingPong) {
      this.texW = w;
      this.texH = h;
      this.pingPong?.dispose();
      this.pingPong = createDoubleTarget(gl, Math.min(1024, w), Math.min(1024, h));
    }
  }

  render(state: RenderContextState) {
    const gl = this.gl;
    if (!gl || !this.quad || !this.prog || !this.sourceTex) return;
    const { params, width, height, time, colorImage, raster } = state;

    const srcObj = colorImage ?? raster ?? this.defaultCanvas!;
    if (srcObj !== this.lastSource) {
      this.lastSource = srcObj;
      this.uploadSource(srcObj);
    }
    if (!this.pingPong) return;

    gl.useProgram(this.prog.program);
    gl.uniform1f(this.prog.uniform('u_time'), time);

    const active = params.effects.filter((e) => e.enabled);
    if (active.length === 0) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, width, height);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.sourceTex);
      gl.uniform1i(this.prog.uniform('u_source'), 0);
      gl.uniform1i(this.prog.uniform('u_effect'), 0);
      gl.uniform1f(this.prog.uniform('u_opacity'), 1);
      gl.uniform2f(this.prog.uniform('u_res'), width, height);
      this.quad.draw();
      return;
    }

    let currentTex: WebGLTexture = this.sourceTex;
    for (let i = 0; i < active.length; i++) {
      const fx = active[i];
      const isLast = i === active.length - 1;
      gl.bindFramebuffer(gl.FRAMEBUFFER, isLast ? null : this.pingPong.write.fbo);
      gl.viewport(0, 0, isLast ? width : this.pingPong.width, isLast ? height : this.pingPong.height);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, currentTex);
      gl.uniform1i(this.prog.uniform('u_source'), 0);
      gl.uniform1i(this.prog.uniform('u_effect'), EFFECT_IDS[fx.kind] ?? 0);
      gl.uniform1f(this.prog.uniform('u_amount'), fx.amount);
      gl.uniform1f(this.prog.uniform('u_opacity'), fx.opacity);
      gl.uniform2f(this.prog.uniform('u_res'), isLast ? width : this.pingPong.width, isLast ? height : this.pingPong.height);
      this.quad.draw();
      if (!isLast) {
        currentTex = this.pingPong.write.texture;
        this.pingPong.swap();
      }
    }
  }

  dispose() {
    this.pingPong?.dispose();
    if (this.sourceTex && this.gl) this.gl.deleteTexture(this.sourceTex);
    this.prog?.dispose();
    this.quad?.dispose();
    this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
    this.gl = null;
  }
}
