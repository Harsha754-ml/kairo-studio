import { random } from '../../model';
import {
  createDoubleTarget,
  createFullscreenQuad,
  createProgram,
  FULLSCREEN_VERTEX,
  hexToRgb,
  type CompiledProgram,
  type DoubleTarget,
  type FullscreenQuad,
} from '../shaderLib';
import type { LiveEngine, RenderContextState } from '../types';

const STEP_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;
uniform sampler2D u_state;
uniform vec2 u_texel;
uniform float u_feed;
uniform float u_kill;
uniform float u_brush;
uniform vec2 u_pointer;
void main() {
  vec2 c = texture(u_state, v_uv).rg;
  vec2 l = texture(u_state, v_uv + vec2(-u_texel.x, 0.0)).rg;
  vec2 r = texture(u_state, v_uv + vec2(u_texel.x, 0.0)).rg;
  vec2 u = texture(u_state, v_uv + vec2(0.0, u_texel.y)).rg;
  vec2 d = texture(u_state, v_uv + vec2(0.0, -u_texel.y)).rg;
  vec2 ul = texture(u_state, v_uv + vec2(-u_texel.x, u_texel.y)).rg;
  vec2 ur = texture(u_state, v_uv + vec2(u_texel.x, u_texel.y)).rg;
  vec2 dl = texture(u_state, v_uv + vec2(-u_texel.x, -u_texel.y)).rg;
  vec2 dr = texture(u_state, v_uv + vec2(u_texel.x, -u_texel.y)).rg;

  vec2 lap = -c + 0.2 * (l + r + u + d) + 0.05 * (ul + ur + dl + dr);
  float a = c.r;
  float b = c.g;
  float abb = a * b * b;
  float na = a + (1.0 * lap.r - abb + u_feed * (1.0 - a));
  float nb = b + (0.5 * lap.g + abb - (u_kill + u_feed) * b);

  if (u_brush > 0.0) {
    float dist = length(v_uv - u_pointer);
    if (dist < 0.032) {
      nb = mix(nb, 0.9, u_brush);
      na = mix(na, 0.2, u_brush);
    }
  }

  fragColor = vec4(clamp(na, 0.0, 1.0), clamp(nb, 0.0, 1.0), 0.0, 1.0);
}`;

const DISPLAY_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;
uniform sampler2D u_state;
uniform vec2 u_texel;
uniform vec3 u_bg;
uniform vec3 u_fg;
uniform vec3 u_sec;
void main() {
  float b = texture(u_state, v_uv).g;
  float bx = texture(u_state, v_uv + vec2(u_texel.x, 0.0)).g - texture(u_state, v_uv - vec2(u_texel.x, 0.0)).g;
  float by = texture(u_state, v_uv + vec2(0.0, u_texel.y)).g - texture(u_state, v_uv - vec2(0.0, u_texel.y)).g;

  vec3 n = normalize(vec3(-bx * 18.0, -by * 18.0, 0.6));
  vec3 light = normalize(vec3(0.45, 0.65, 0.85));
  float diff = clamp(dot(n, light) * 0.5 + 0.5, 0.0, 1.0);
  float spec = pow(max(dot(n, light), 0.0), 20.0);

  float t = smoothstep(0.06, 0.34, b);
  float rim = smoothstep(0.11, 0.19, b) - smoothstep(0.19, 0.30, b);
  vec3 surface = mix(u_bg, u_fg, t);
  surface = mix(surface, u_sec, rim * 0.72);
  surface *= (0.76 + diff * 0.42);
  surface += vec3(spec * 0.18) * t;
  fragColor = vec4(clamp(surface, 0.0, 1.0), 1.0);
}`;

/** Real-time WebGL2 Gray-Scott reaction-diffusion engine with bump-shaded lighting and interactive seeding. */
export class ReactionEngine implements LiveEngine {
  readonly backend = 'webgl2' as const;
  readonly isStateful = true;
  readonly isPeriodic = false;

  private gl: WebGL2RenderingContext | null = null;
  private quad: FullscreenQuad | null = null;
  private stepProg: CompiledProgram | null = null;
  private displayProg: CompiledProgram | null = null;
  private stateTarget: DoubleTarget | null = null;
  private simRes = 256;
  private initialized = false;
  private lastKey = '';

  mount(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL2 unavailable for reaction-diffusion');
    this.gl = gl;
    this.quad = createFullscreenQuad(gl);
    this.stepProg = createProgram(gl, FULLSCREEN_VERTEX, STEP_FRAG, 'reaction:step');
    this.displayProg = createProgram(gl, FULLSCREEN_VERTEX, DISPLAY_FRAG, 'reaction:display');

    this.stateTarget = createDoubleTarget(gl, this.simRes, this.simRes, {
      internalFormat: gl.RGBA8,
      format: gl.RGBA,
      type: gl.UNSIGNED_BYTE,
      filter: gl.LINEAR,
      wrap: gl.REPEAT,
    });
  }

  private seed(seed: number, mode: string) {
    const gl = this.gl!;
    const N = this.simRes;
    const data = new Float32Array(N * N * 4);
    for (let i = 0; i < N * N; i++) {
      data[i * 4] = 1;
      data[i * 4 + 1] = 0;
      data[i * 4 + 3] = 1;
    }
    const rng = random(seed);
    const count = mode === 'coral' ? 28 : mode === 'stripes' ? 16 : 12;
    for (let s = 0; s < count; s++) {
      const cx = Math.floor(rng() * N);
      const cy = Math.floor(rng() * N);
      const rad = mode === 'stripes' ? 6 : 5;
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          if (dx * dx + dy * dy > rad * rad) continue;
          const x = (cx + dx + N) % N;
          const y = (cy + dy + N) % N;
          const idx = (y * N + x) * 4;
          data[idx] = 0.5;
          data[idx + 1] = 0.25 + rng() * 0.25;
        }
      }
    }

    const bytes = new Uint8Array(N * N * 4);
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.round(data[i] * 255);

    const upload = (tex: WebGLTexture) => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    };

    upload(this.stateTarget!.read.texture);
    upload(this.stateTarget!.write.texture);

    // Pre-warm evolution so frame 0 already looks rich and organic!
    this.stepIterations(
      140,
      mode === 'coral' ? 0.0545 : mode === 'stripes' ? 0.029 : 0.0367,
      mode === 'coral' ? 0.062 : mode === 'stripes' ? 0.057 : 0.0649,
      0,
      0,
      0
    );
    this.initialized = true;
  }

  private stepIterations(steps: number, feed: number, kill: number, brush: number, px: number, py: number) {
    const gl = this.gl!;
    if (!this.stepProg || !this.stateTarget || !this.quad) return;
    gl.useProgram(this.stepProg.program);
    gl.viewport(0, 0, this.simRes, this.simRes);
    gl.uniform2f(this.stepProg.uniform('u_texel'), 1 / this.simRes, 1 / this.simRes);
    gl.uniform1f(this.stepProg.uniform('u_feed'), feed);
    gl.uniform1f(this.stepProg.uniform('u_kill'), kill);
    gl.uniform2f(this.stepProg.uniform('u_pointer'), px, py);
    for (let i = 0; i < steps; i++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.stateTarget.write.fbo);
      gl.uniform1i(this.stepProg.uniform('u_state'), this.stateTarget.read.attach(0));
      gl.uniform1f(this.stepProg.uniform('u_brush'), i === 0 ? brush : 0);
      this.quad.draw();
      this.stateTarget.swap();
    }
  }

  reset() {
    this.initialized = false;
  }

  render(state: RenderContextState) {
    const gl = this.gl;
    if (!gl || !this.quad || !this.displayProg) return;
    const { params, width, height, pointer } = state;

    const key = `${params.seed}:${params.reactionMode}`;
    if (!this.initialized || this.lastKey !== key) {
      this.lastKey = key;
      this.seed(params.seed, params.reactionMode);
    }

    const steps = state.playing ? 8 : pointer.down ? 4 : 0;
    if (steps > 0) {
      this.stepIterations(
        steps,
        params.feed,
        params.kill,
        pointer.down ? 1 : 0,
        pointer.x,
        1 - pointer.y
      );
    }

    const fg = hexToRgb(params.foreground);
    const sec = hexToRgb(params.secondary);
    const bg = hexToRgb(params.background);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.useProgram(this.displayProg.program);
    gl.uniform1i(this.displayProg.uniform('u_state'), this.stateTarget!.read.attach(0));
    gl.uniform2f(this.displayProg.uniform('u_texel'), 1 / this.simRes, 1 / this.simRes);
    gl.uniform3f(this.displayProg.uniform('u_bg'), bg[0], bg[1], bg[2]);
    gl.uniform3f(this.displayProg.uniform('u_fg'), fg[0], fg[1], fg[2]);
    gl.uniform3f(this.displayProg.uniform('u_sec'), sec[0], sec[1], sec[2]);
    this.quad.draw();
  }

  dispose() {
    this.stateTarget?.dispose();
    this.stepProg?.dispose();
    this.displayProg?.dispose();
    this.quad?.dispose();
    this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
    this.gl = null;
  }
}
