import { random } from '../../model';
import {
  createDoubleTarget,
  createFullscreenQuad,
  createProgram,
  createRenderTarget,
  FULLSCREEN_VERTEX,
  hexToRgb,
  type CompiledProgram,
  type DoubleTarget,
  type FullscreenQuad,
  type RenderTarget,
} from '../shaderLib';
import type { LiveEngine, RenderContextState } from '../types';
import { detectCapabilities } from '../capabilities';

const SPLAT_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;
uniform sampler2D u_target;
uniform float u_aspect;
uniform vec2 u_point;
uniform vec3 u_color;
uniform float u_radius;
void main() {
  vec2 p = v_uv - u_point;
  p.x *= u_aspect;
  float splat = exp(-dot(p, p) / max(u_radius, 0.0001));
  vec3 base = texture(u_target, v_uv).xyz;
  fragColor = vec4(base + splat * u_color, 1.0);
}`;

const ADVECT_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;
uniform sampler2D u_velocity;
uniform sampler2D u_source;
uniform vec2 u_texelSize;
uniform float u_dt;
uniform float u_dissipation;
void main() {
  vec2 coord = v_uv - u_dt * texture(u_velocity, v_uv).xy * u_texelSize;
  fragColor = u_dissipation * texture(u_source, coord);
}`;

const CURL_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;
uniform sampler2D u_velocity;
uniform vec2 u_texelSize;
void main() {
  float L = texture(u_velocity, v_uv - vec2(u_texelSize.x, 0.0)).y;
  float R = texture(u_velocity, v_uv + vec2(u_texelSize.x, 0.0)).y;
  float T = texture(u_velocity, v_uv + vec2(0.0, u_texelSize.y)).x;
  float B = texture(u_velocity, v_uv - vec2(0.0, u_texelSize.y)).x;
  fragColor = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0);
}`;

const VORTICITY_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;
uniform sampler2D u_velocity;
uniform sampler2D u_curl;
uniform vec2 u_texelSize;
uniform float u_curlStrength;
uniform float u_dt;
uniform vec2 u_force;
void main() {
  float L = texture(u_curl, v_uv - vec2(u_texelSize.x, 0.0)).x;
  float R = texture(u_curl, v_uv + vec2(u_texelSize.x, 0.0)).x;
  float T = texture(u_curl, v_uv + vec2(0.0, u_texelSize.y)).x;
  float B = texture(u_curl, v_uv - vec2(0.0, u_texelSize.y)).x;
  float C = texture(u_curl, v_uv).x;
  vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
  force /= length(force) + 0.0001;
  force *= u_curlStrength * C;
  vec2 vel = texture(u_velocity, v_uv).xy + (force + u_force) * u_dt;
  vel = clamp(vel, vec2(-120.0), vec2(120.0));
  fragColor = vec4(vel, 0.0, 1.0);
}`;

const DIVERGENCE_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;
uniform sampler2D u_velocity;
uniform vec2 u_texelSize;
void main() {
  float L = texture(u_velocity, v_uv - vec2(u_texelSize.x, 0.0)).x;
  float R = texture(u_velocity, v_uv + vec2(u_texelSize.x, 0.0)).x;
  float T = texture(u_velocity, v_uv + vec2(0.0, u_texelSize.y)).y;
  float B = texture(u_velocity, v_uv - vec2(0.0, u_texelSize.y)).y;
  vec2 C = texture(u_velocity, v_uv).xy;
  if (v_uv.x - u_texelSize.x < 0.0) L = -C.x;
  if (v_uv.x + u_texelSize.x > 1.0) R = -C.x;
  if (v_uv.y - u_texelSize.y < 0.0) B = -C.y;
  if (v_uv.y + u_texelSize.y > 1.0) T = -C.y;
  float div = 0.5 * (R - L + T - B);
  fragColor = vec4(div, 0.0, 0.0, 1.0);
}`;

const PRESSURE_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;
uniform sampler2D u_pressure;
uniform sampler2D u_divergence;
uniform vec2 u_texelSize;
void main() {
  float L = texture(u_pressure, v_uv - vec2(u_texelSize.x, 0.0)).x;
  float R = texture(u_pressure, v_uv + vec2(u_texelSize.x, 0.0)).x;
  float T = texture(u_pressure, v_uv + vec2(0.0, u_texelSize.y)).x;
  float B = texture(u_pressure, v_uv - vec2(0.0, u_texelSize.y)).x;
  float div = texture(u_divergence, v_uv).x;
  fragColor = vec4((L + R + B + T - div) * 0.25, 0.0, 0.0, 1.0);
}`;

const GRADIENT_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;
uniform sampler2D u_pressure;
uniform sampler2D u_velocity;
uniform vec2 u_texelSize;
void main() {
  float L = texture(u_pressure, v_uv - vec2(u_texelSize.x, 0.0)).x;
  float R = texture(u_pressure, v_uv + vec2(u_texelSize.x, 0.0)).x;
  float T = texture(u_pressure, v_uv + vec2(0.0, u_texelSize.y)).x;
  float B = texture(u_pressure, v_uv - vec2(0.0, u_texelSize.y)).x;
  vec2 vel = texture(u_velocity, v_uv).xy - 0.5 * vec2(R - L, T - B);
  fragColor = vec4(vel, 0.0, 1.0);
}`;

const CLEAR_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;
uniform sampler2D u_texture;
uniform float u_value;
void main() {
  fragColor = u_value * texture(u_texture, v_uv);
}`;

const DISPLAY_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;
uniform sampler2D u_dye;
uniform vec2 u_texelSize;
uniform vec3 u_bg;
uniform vec3 u_fg;
uniform vec3 u_sec;
uniform int u_mode; // 0: contours/ink, 1: bands/mercury, 2: solid/marble
uniform int u_levels;
uniform int u_transparent;
void main() {
  vec3 raw = max(texture(u_dye, v_uv).rgb, vec3(0.0));
  // Soft filmic tone-mapping prevents additive white blowouts
  vec3 c = raw / (vec3(1.0) + raw * 0.92);
  float density = clamp(max(raw.r, max(raw.g, raw.b)), 0.0, 2.5);
  float mapped = 1.0 - exp(-density * 1.15);
  float dL = length(texture(u_dye, v_uv - vec2(u_texelSize.x, 0.0)).rgb);
  float dR = length(texture(u_dye, v_uv + vec2(u_texelSize.x, 0.0)).rgb);
  float dB = length(texture(u_dye, v_uv - vec2(0.0, u_texelSize.y)).rgb);
  float dT = length(texture(u_dye, v_uv + vec2(0.0, u_texelSize.y)).rgb);
  vec3 n = normalize(vec3((dL - dR) * 2.2, (dB - dT) * 2.2, 0.55));
  vec3 lightDir = normalize(vec3(0.45, 0.65, 0.85));
  float spec = pow(max(dot(n, lightDir), 0.0), 22.0);
  float diff = clamp(dot(n, lightDir) * 0.5 + 0.5, 0.0, 1.0);

  vec3 col = u_bg;
  float alpha = 1.0;

  if (u_mode == 0) {
    // Velvety ink plumes with delicate topographic isolines
    float contour = abs(fract(mapped * float(max(2, u_levels)) * 1.15) - 0.5);
    float line = 1.0 - smoothstep(0.0, 0.045, contour);
    vec3 inkTint = mix(u_sec, u_fg, smoothstep(0.15, 0.9, mapped));
    vec3 plume = mix(c * 1.15, inkTint, 0.25) * (0.68 + diff * 0.48) + vec3(spec * 0.22);
    col = mix(u_bg, plume, smoothstep(0.03, 0.72, mapped));
    col = mix(col, mix(u_fg, u_sec, 0.3), line * smoothstep(0.1, 0.4, mapped) * 0.42);
    alpha = u_transparent == 1 ? smoothstep(0.02, 0.25, mapped) : 1.0;
  } else if (u_mode == 1) {
    // Liquid mercury / chrome bands
    float band = sin(mapped * float(max(2, u_levels)) * 3.14159) * 0.5 + 0.5;
    vec3 metal = mix(u_sec * 0.5, u_fg, band * 0.72 + spec * 0.5);
    col = mix(u_bg, metal * (0.55 + diff * 0.65) + vec3(spec * 0.45), mapped);
    alpha = u_transparent == 1 ? mapped : 1.0;
  } else {
    // Architectural marbling
    vec3 marbled = mix(u_bg, c * (0.8 + diff * 0.38), smoothstep(0.02, 0.45, mapped));
    col = marbled + vec3(spec * 0.14) * smoothstep(0.1, 0.6, mapped);
    alpha = u_transparent == 1 ? smoothstep(0.02, 0.22, mapped) : 1.0;
  }

  fragColor = vec4(clamp(col, 0.0, 1.0), alpha);
}`;

/** Real-time WebGL2 incompressible Navier-Stokes fluid simulator with vorticity confinement. */
export class LiquidEngine implements LiveEngine {
  readonly backend = 'webgl2' as const;
  readonly isStateful = true;
  readonly isPeriodic = false;

  private gl: WebGL2RenderingContext | null = null;
  private quad: FullscreenQuad | null = null;
  private programs: Record<string, CompiledProgram> = {};
  private velocity: DoubleTarget | null = null;
  private dye: DoubleTarget | null = null;
  private pressure: DoubleTarget | null = null;
  private curl: RenderTarget | null = null;
  private divergence: RenderTarget | null = null;
  private simSize = 0;
  private dyeSize = 0;
  private seeded = false;
  private lastSeed = -1;
  private simTime = 0;
  private canvas: HTMLCanvasElement | null = null;
  private useHalfFloat = false;

  mount(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
    });
    if (!gl) throw new Error('WebGL2 unavailable for fluid simulation');
    this.gl = gl;

    // Must enable on THIS context (not a separate probe) for RGBA16F FBO rendering.
    this.useHalfFloat = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    gl.getExtension('OES_texture_float_linear');
    gl.getExtension('OES_texture_half_float_linear');
    void detectCapabilities;
    this.quad = createFullscreenQuad(gl);

    this.programs = {
      splat: createProgram(gl, FULLSCREEN_VERTEX, SPLAT_FRAG, 'fluid:splat'),
      advect: createProgram(gl, FULLSCREEN_VERTEX, ADVECT_FRAG, 'fluid:advect'),
      curl: createProgram(gl, FULLSCREEN_VERTEX, CURL_FRAG, 'fluid:curl'),
      vorticity: createProgram(gl, FULLSCREEN_VERTEX, VORTICITY_FRAG, 'fluid:vorticity'),
      divergence: createProgram(gl, FULLSCREEN_VERTEX, DIVERGENCE_FRAG, 'fluid:divergence'),
      pressure: createProgram(gl, FULLSCREEN_VERTEX, PRESSURE_FRAG, 'fluid:pressure'),
      gradient: createProgram(gl, FULLSCREEN_VERTEX, GRADIENT_FRAG, 'fluid:gradient'),
      clear: createProgram(gl, FULLSCREEN_VERTEX, CLEAR_FRAG, 'fluid:clear'),
      display: createProgram(gl, FULLSCREEN_VERTEX, DISPLAY_FRAG, 'fluid:display'),
    };
  }

  private allocateTargets(simRes: number) {
    const gl = this.gl!;
    this.disposeTargets();
    const dyeRes = Math.min(768, simRes * 2);
    this.simSize = simRes;
    this.dyeSize = dyeRes;

    const tryBuild = (useFloat: boolean) => {
      const floatOpts = useFloat
        ? {
            internalFormat: gl.RGBA16F,
            format: gl.RGBA,
            type: gl.HALF_FLOAT,
            filter: gl.LINEAR,
            wrap: gl.CLAMP_TO_EDGE,
          }
        : {
            internalFormat: gl.RGBA8,
            format: gl.RGBA,
            type: gl.UNSIGNED_BYTE,
            filter: gl.LINEAR,
            wrap: gl.CLAMP_TO_EDGE,
          };
      const nearestOpts = { ...floatOpts, filter: gl.NEAREST };
      this.velocity = createDoubleTarget(gl, simRes, simRes, floatOpts);
      this.pressure = createDoubleTarget(gl, simRes, simRes, nearestOpts);
      this.curl = createRenderTarget(gl, simRes, simRes, nearestOpts);
      this.divergence = createRenderTarget(gl, simRes, simRes, nearestOpts);
      this.dye = createDoubleTarget(gl, dyeRes, dyeRes, floatOpts);
    };

    try {
      tryBuild(this.useHalfFloat);
    } catch {
      this.disposeTargets();
      this.useHalfFloat = false;
      tryBuild(false);
    }
    this.seeded = false;
  }

  private disposeTargets() {
    this.velocity?.dispose();
    this.dye?.dispose();
    this.pressure?.dispose();
    this.curl?.dispose();
    this.divergence?.dispose();
    this.velocity = null;
    this.dye = null;
    this.pressure = null;
    this.curl = null;
    this.divergence = null;
  }

  private splat(
    target: DoubleTarget,
    x: number,
    y: number,
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    aspect: number
  ) {
    const gl = this.gl!;
    const prog = this.programs.splat;
    gl.useProgram(prog.program);
    gl.viewport(0, 0, target.width, target.height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.write.fbo);
    gl.uniform1i(prog.uniform('u_target'), target.read.attach(0));
    gl.uniform1f(prog.uniform('u_aspect'), aspect);
    gl.uniform2f(prog.uniform('u_point'), x, y);
    gl.uniform3f(prog.uniform('u_color'), cx, cy, cz);
    gl.uniform1f(prog.uniform('u_radius'), radius);
    this.quad!.draw();
    target.swap();
  }

  private seedPlumes(seed: number, fg: [number, number, number], sec: [number, number, number], radius: number) {
    const rng = random(seed);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + rng() * 0.5;
      const dist = 0.14 + rng() * 0.22;
      const x = 0.5 + Math.cos(a) * dist;
      const y = 0.5 + Math.sin(a) * dist;
      const vx = Math.cos(a + 1.3) * 18;
      const vy = Math.sin(a + 1.3) * 18;
      const c = i % 2 === 0 ? fg : sec;
      this.splat(this.velocity!, x, y, vx, vy, 0, radius * 0.015 + 0.004, 1);
      this.splat(this.dye!, x, y, c[0] * 1.15, c[1] * 1.15, c[2] * 1.15, radius * 0.02 + 0.005, 1);
    }
    this.seeded = true;
    this.lastSeed = seed;
  }

  reset() {
    this.seeded = false;
    this.simTime = 0;
  }

  render(state: RenderContextState) {
    const gl = this.gl;
    if (!gl || !this.quad || !this.canvas) return;
    const { params, width, height, dt, pointer, quality } = state;

    const targetSim =
      quality === 'low'
        ? Math.min(128, params.fluidResolution)
        : quality === 'medium'
        ? Math.min(192, params.fluidResolution)
        : params.fluidResolution;

    if (this.simSize !== targetSim) {
      this.allocateTargets(targetSim);
    }

    const fg = hexToRgb(params.foreground);
    const sec = hexToRgb(params.secondary);
    const bg = hexToRgb(params.background);
    const aspect = width / Math.max(1, height);

    if (!this.seeded || this.lastSeed !== params.seed) {
      this.seedPlumes(params.seed, fg, sec, params.fluidBrushRadius);
    }

    const stepDt = Math.min(Math.max(dt, 0.008), 0.033) * Math.max(0.25, params.speed || 0.001);
    const shouldStep = state.playing || pointer.down || pointer.moved || this.simTime < 0.08;

    if (shouldStep && this.velocity && this.dye && this.pressure && this.curl && this.divergence) {
      this.simTime += stepDt;

      // Ambient harmonic emitters so the fluid feels continuously alive
      const emitterCount = Math.max(2, Math.min(5, Math.round(params.count / 2)));
      const turb = params.fluidTurbulence / 100;
      const flowAngle = (params.fluidFlowAngle * Math.PI) / 180;
      const speedMul = Math.max(0.15, params.speed);

      if (state.playing || this.simTime < 0.08) {
        for (let i = 0; i < emitterCount; i++) {
          const idPhase = (i / emitterCount) * Math.PI * 2 + params.seed * 0.13;
          const ex = 0.5 + Math.cos(this.simTime * (0.45 + i * 0.08) + idPhase) * (0.22 + turb * 0.14);
          const ey = 0.5 + Math.sin(this.simTime * (0.37 + i * 0.09) + idPhase * 1.3) * (0.22 + turb * 0.14);
          const va = flowAngle + Math.sin(this.simTime * 0.9 + idPhase) * (1.2 + turb * 2.2);
          const vMag = (6 + turb * 16) * speedMul;
          const c = i % 2 === 0 ? fg : sec;
          const r = 0.0018 + params.fluidBrushRadius * 0.0068;
          this.splat(this.velocity, ex, ey, Math.cos(va) * vMag, Math.sin(va) * vMag, 0, r * 1.4, aspect);
          this.splat(this.dye, ex, ey, c[0] * 0.085, c[1] * 0.085, c[2] * 0.085, r, aspect);
        }
      }

      // Interactive pointer splat
      if (pointer.inside && (pointer.down || (pointer.moved && Math.hypot(pointer.dx, pointer.dy) > 0.001))) {
        const px = pointer.x;
        const py = 1 - pointer.y;
        const vx = pointer.dx * (pointer.down ? 950 : 380);
        const vy = -pointer.dy * (pointer.down ? 950 : 380);
        const brush = 0.0025 + params.fluidBrushRadius * 0.018;
        const c = pointer.shift ? sec : fg;
        this.splat(this.velocity, px, py, vx, vy, 0, brush, aspect);
        if (pointer.down) {
          this.splat(this.dye, px, py, c[0] * 0.95, c[1] * 0.95, c[2] * 0.95, brush * 1.15, aspect);
        }
      }

      const simTexel = [1 / this.simSize, 1 / this.simSize];
      const dyeTexel = [1 / this.dyeSize, 1 / this.dyeSize];

      // 1. Curl
      const curlProg = this.programs.curl;
      gl.useProgram(curlProg.program);
      gl.viewport(0, 0, this.simSize, this.simSize);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.curl.fbo);
      gl.uniform2f(curlProg.uniform('u_texelSize'), simTexel[0], simTexel[1]);
      gl.uniform1i(curlProg.uniform('u_velocity'), this.velocity.read.attach(0));
      this.quad.draw();

      // 2. Vorticity confinement + gravity
      const vortProg = this.programs.vorticity;
      gl.useProgram(vortProg.program);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.velocity.write.fbo);
      gl.uniform2f(vortProg.uniform('u_texelSize'), simTexel[0], simTexel[1]);
      gl.uniform1i(vortProg.uniform('u_velocity'), this.velocity.read.attach(0));
      gl.uniform1i(vortProg.uniform('u_curl'), this.curl.attach(1));
      gl.uniform1f(vortProg.uniform('u_curlStrength'), params.fluidVorticity);
      gl.uniform1f(vortProg.uniform('u_dt'), stepDt);
      gl.uniform2f(vortProg.uniform('u_force'), Math.cos(flowAngle) * turb * 2.5, -params.fluidGravity * 8.0);
      this.quad.draw();
      this.velocity.swap();

      // 3. Divergence
      const divProg = this.programs.divergence;
      gl.useProgram(divProg.program);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.divergence.fbo);
      gl.uniform2f(divProg.uniform('u_texelSize'), simTexel[0], simTexel[1]);
      gl.uniform1i(divProg.uniform('u_velocity'), this.velocity.read.attach(0));
      this.quad.draw();

      // 4. Clear / damp pressure
      const clearProg = this.programs.clear;
      gl.useProgram(clearProg.program);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.pressure.write.fbo);
      gl.uniform1i(clearProg.uniform('u_texture'), this.pressure.read.attach(0));
      gl.uniform1f(clearProg.uniform('u_value'), 0.8);
      this.quad.draw();
      this.pressure.swap();

      // 5. Jacobi pressure solve
      const pressProg = this.programs.pressure;
      gl.useProgram(pressProg.program);
      gl.uniform2f(pressProg.uniform('u_texelSize'), simTexel[0], simTexel[1]);
      gl.uniform1i(pressProg.uniform('u_divergence'), this.divergence.attach(1));
      const iterations = quality === 'low' ? 6 : quality === 'medium' ? 10 : 16;
      for (let i = 0; i < iterations; i++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.pressure.write.fbo);
        gl.uniform1i(pressProg.uniform('u_pressure'), this.pressure.read.attach(0));
        this.quad.draw();
        this.pressure.swap();
      }

      // 6. Subtract pressure gradient
      const gradProg = this.programs.gradient;
      gl.useProgram(gradProg.program);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.velocity.write.fbo);
      gl.uniform2f(gradProg.uniform('u_texelSize'), simTexel[0], simTexel[1]);
      gl.uniform1i(gradProg.uniform('u_pressure'), this.pressure.read.attach(0));
      gl.uniform1i(gradProg.uniform('u_velocity'), this.velocity.read.attach(1));
      this.quad.draw();
      this.velocity.swap();

      // 7. Advect velocity (viscosity acts as velocity damping)
      const advProg = this.programs.advect;
      gl.useProgram(advProg.program);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.velocity.write.fbo);
      gl.uniform2f(advProg.uniform('u_texelSize'), simTexel[0], simTexel[1]);
      gl.uniform1i(advProg.uniform('u_velocity'), this.velocity.read.attach(0));
      gl.uniform1i(advProg.uniform('u_source'), this.velocity.read.attach(0));
      gl.uniform1f(advProg.uniform('u_dt'), stepDt * 3.0);
      gl.uniform1f(advProg.uniform('u_dissipation'), Math.max(0.85, params.fluidDissipation - params.fluidViscosity * 0.08));
      this.quad.draw();
      this.velocity.swap();

      // 8. Advect dye
      gl.viewport(0, 0, this.dyeSize, this.dyeSize);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.dye.write.fbo);
      gl.uniform2f(advProg.uniform('u_texelSize'), dyeTexel[0], dyeTexel[1]);
      gl.uniform1i(advProg.uniform('u_velocity'), this.velocity.read.attach(0));
      gl.uniform1i(advProg.uniform('u_source'), this.dye.read.attach(1));
      gl.uniform1f(advProg.uniform('u_dt'), stepDt * 3.0);
      gl.uniform1f(advProg.uniform('u_dissipation'), params.fluidDiffusion);
      this.quad.draw();
      this.dye.swap();
    }

    // 9. Display with lighting, contours, or liquid mercury shading
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const disp = this.programs.display;
    gl.useProgram(disp.program);
    gl.uniform1i(disp.uniform('u_dye'), this.dye!.read.attach(0));
    gl.uniform2f(disp.uniform('u_texelSize'), 1 / this.dyeSize, 1 / this.dyeSize);
    gl.uniform3f(disp.uniform('u_bg'), bg[0], bg[1], bg[2]);
    gl.uniform3f(disp.uniform('u_fg'), fg[0], fg[1], fg[2]);
    gl.uniform3f(disp.uniform('u_sec'), sec[0], sec[1], sec[2]);
    gl.uniform1i(disp.uniform('u_mode'), params.liquidMode === 'contours' ? 0 : params.liquidMode === 'bands' ? 1 : 2);
    gl.uniform1i(disp.uniform('u_levels'), params.layers);
    gl.uniform1i(disp.uniform('u_transparent'), params.transparent ? 1 : 0);
    this.quad.draw();
  }

  dispose() {
    this.disposeTargets();
    Object.values(this.programs).forEach((p) => p.dispose());
    this.programs = {};
    this.quad?.dispose();
    this.quad = null;
    this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
    this.gl = null;
  }
}
