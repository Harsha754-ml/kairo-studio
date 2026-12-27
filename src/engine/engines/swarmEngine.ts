import { random } from '../../model';
import type { LiveEngine, RenderContextState } from '../types';

interface Boid {
  x: number;
  y: number;
  vx: number;
  vy: number;
  tone: number;
  history: Float32Array;
  head: number;
  len: number;
}

const MAX_TRAIL = 28;

/** Real-time Canvas2D stateful boids + curl-noise particle system with interactive force field. */
export class SwarmEngine implements LiveEngine {
  readonly backend = 'canvas2d' as const;
  readonly isStateful = true;
  readonly isPeriodic = false;

  private ctx: CanvasRenderingContext2D | null = null;
  private boids: Boid[] = [];
  private lastSeed = -1;
  private lastCount = -1;
  private t = 0;

  mount(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas2D unavailable for Swarm engine');
    this.ctx = ctx;
  }

  private init(count: number, seed: number) {
    const rng = random(seed);
    this.boids = Array.from({ length: count }, () => {
      const a = rng() * Math.PI * 2;
      const spd = 1.6 + rng() * 1.4;
      const x = 0.1 + rng() * 0.8;
      const y = 0.1 + rng() * 0.8;
      const history = new Float32Array(MAX_TRAIL * 2);
      for (let i = 0; i < MAX_TRAIL; i++) {
        history[i * 2] = x;
        history[i * 2 + 1] = y;
      }
      return {
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        tone: rng(),
        history,
        head: 0,
        len: 1,
      };
    });
    this.lastSeed = seed;
    this.lastCount = count;
    // Warm up 18 steps so trails look lush immediately on frame 0
    for (let i = 0; i < 18; i++) {
      this.step(0.016, 0.12, 0.55, 0.5, 'flock', 'contain', 0.3, 1, null, 'attract');
    }
  }

  private step(
    dt: number,
    radius: number,
    alignWeight: number,
    sepWeight: number,
    mode: string,
    boundary: string,
    curlWeight: number,
    speedMul: number,
    pointer: { x: number; y: number; down: boolean; inside: boolean } | null,
    pointerMode: string
  ) {
    const n = this.boids.length;
    const r2 = radius * radius;
    const sepR2 = Math.pow(radius * 0.42, 2);
    const dv = new Float32Array(n * 2);
    this.t += dt;

    for (let i = 0; i < n; i++) {
      const b = this.boids[i];
      let sx = 0, sy = 0, ax = 0, ay = 0, cx = 0, cy = 0, neighbors = 0;
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const o = this.boids[j];
        const dx = o.x - b.x;
        const dy = o.y - b.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < r2 && d2 > 1e-7) {
          neighbors++;
          ax += o.vx;
          ay += o.vy;
          cx += o.x;
          cy += o.y;
          if (d2 < sepR2) {
            const inv = 1 / Math.sqrt(d2);
            sx -= dx * inv * (1 - Math.sqrt(d2) / Math.sqrt(sepR2));
            sy -= dy * inv * (1 - Math.sqrt(d2) / Math.sqrt(sepR2));
          }
        }
      }

      let fx = 0, fy = 0;
      if (neighbors > 0) {
        fx += (ax / neighbors - b.vx) * alignWeight * 2.2;
        fy += (ay / neighbors - b.vy) * alignWeight * 2.2;
        fx += (cx / neighbors - b.x) * 3.8;
        fy += (cy / neighbors - b.y) * 3.8;
      }
      fx += sx * sepWeight * 4.5;
      fy += sy * sepWeight * 4.5;

      // Curl-noise flow field drift
      if (curlWeight > 0.01) {
        const s = 4.2;
        const cxn = Math.cos(b.y * s + this.t * 0.5) * Math.sin(b.x * s * 0.8);
        const cyn = -Math.sin(b.y * s + this.t * 0.5) * Math.cos(b.x * s * 0.8);
        fx += cxn * curlWeight * 2.8;
        fy += cyn * curlWeight * 2.8;
      }

      // Global mode force
      const ox = 0.5 - b.x;
      const oy = 0.5 - b.y;
      const od = Math.max(0.01, Math.hypot(ox, oy));
      if (mode === 'orbit') {
        fx += (-oy / od) * 1.9 + (ox / od) * (od > 0.28 ? 1.2 : -0.4);
        fy += (ox / od) * 1.9 + (oy / od) * (od > 0.28 ? 1.2 : -0.4);
      } else if (mode === 'disperse') {
        fx -= (ox / od) * 1.1;
        fy -= (oy / od) * 1.1;
      }

      // Interactive pointer force field
      if (pointer && pointer.inside) {
        const px = pointer.x - b.x;
        const py = pointer.y - b.y;
        const pd = Math.max(0.02, Math.hypot(px, py));
        if (pd < 0.36) {
          const strength = (pointer.down ? 12 : 4.2) * (1 - pd / 0.36);
          if (pointerMode === 'repel') {
            fx -= (px / pd) * strength;
            fy -= (py / pd) * strength;
          } else if (pointerMode === 'swirl') {
            fx += (-py / pd) * strength;
            fy += (px / pd) * strength;
          } else {
            fx += (px / pd) * strength;
            fy += (py / pd) * strength;
          }
        }
      }

      // Soft containment
      if (boundary === 'contain') {
        const m = 0.08;
        if (b.x < m) fx += (m - b.x) * 42;
        if (b.x > 1 - m) fx -= (b.x - (1 - m)) * 42;
        if (b.y < m) fy += (m - b.y) * 42;
        if (b.y > 1 - m) fy -= (b.y - (1 - m)) * 42;
      }

      dv[i * 2] = fx;
      dv[i * 2 + 1] = fy;
    }

    const step = dt * 0.14 * Math.max(0.15, speedMul);
    for (let i = 0; i < n; i++) {
      const b = this.boids[i];
      b.vx += dv[i * 2] * dt * 2.5;
      b.vy += dv[i * 2 + 1] * dt * 2.5;
      const spd = Math.hypot(b.vx, b.vy) || 1;
      const targetSpd = Math.min(3.2, Math.max(1.2, spd));
      b.vx = (b.vx / spd) * targetSpd;
      b.vy = (b.vy / spd) * targetSpd;
      b.x += b.vx * step;
      b.y += b.vy * step;

      if (boundary === 'wrap') {
        let wrapped = false;
        if (b.x < 0) { b.x += 1; wrapped = true; }
        if (b.x > 1) { b.x -= 1; wrapped = true; }
        if (b.y < 0) { b.y += 1; wrapped = true; }
        if (b.y > 1) { b.y -= 1; wrapped = true; }
        if (wrapped) b.len = 1;
      } else if (boundary === 'bounce') {
        if (b.x < 0.015) { b.x = 0.015; b.vx = Math.abs(b.vx); }
        if (b.x > 0.985) { b.x = 0.985; b.vx = -Math.abs(b.vx); }
        if (b.y < 0.015) { b.y = 0.015; b.vy = Math.abs(b.vy); }
        if (b.y > 0.985) { b.y = 0.985; b.vy = -Math.abs(b.vy); }
      }

      b.head = (b.head + 1) % MAX_TRAIL;
      b.history[b.head * 2] = b.x;
      b.history[b.head * 2 + 1] = b.y;
      b.len = Math.min(MAX_TRAIL, b.len + 1);
    }
  }

  getParticleCount() {
    return this.boids.length;
  }

  reset() {
    this.lastSeed = -1;
  }

  render(state: RenderContextState) {
    const ctx = this.ctx;
    if (!ctx) return;
    const { params, width, height, dt, pointer } = state;

    const targetCount = Math.max(10, Math.min(480, Math.round(params.count)));
    if (this.lastSeed !== params.seed || this.lastCount !== targetCount) {
      this.init(targetCount, params.seed);
    }

    if (state.playing || pointer.down) {
      this.step(
        Math.min(0.033, Math.max(0.008, dt)),
        0.045 + params.amplitude / 900,
        params.variation / 100,
        params.distortion / 100,
        params.swarmMode,
        params.swarmBoundary,
        params.swarmCurl / 100,
        params.speed,
        pointer,
        params.swarmPointerMode
      );
    }

    ctx.clearRect(0, 0, width, height);
    if (!params.transparent) {
      ctx.fillStyle = params.background;
      ctx.fillRect(0, 0, width, height);
    }

    const trailSteps = Math.max(2, Math.round((params.swarmTrail / 100) * (MAX_TRAIL - 1)));
    const scale = Math.min(width, height) / 1000;

    // Draw trails
    ctx.lineCap = 'round';
    for (const b of this.boids) {
      const steps = Math.min(b.len - 1, trailSteps);
      if (steps < 1) continue;
      ctx.strokeStyle = b.tone > 0.72 ? params.secondary : params.foreground;
      ctx.globalAlpha = b.tone > 0.72 ? 0.55 : 0.38;
      ctx.lineWidth = Math.max(0.8, 1.5 * scale);
      ctx.beginPath();
      for (let k = 0; k <= steps; k++) {
        const idx = (b.head - k + MAX_TRAIL) % MAX_TRAIL;
        const px = b.history[idx * 2] * width;
        const py = b.history[idx * 2 + 1] * height;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // Draw heads
    ctx.globalAlpha = 0.94;
    for (const b of this.boids) {
      const px = b.x * width;
      const py = b.y * height;
      const angle = Math.atan2(b.vy, b.vx);
      const sz = Math.max(2, (3 + params.size * 0.03) * scale);
      ctx.fillStyle = b.tone > 0.72 ? params.secondary : params.foreground;

      if (params.swarmShape === 'circle') {
        ctx.beginPath();
        ctx.arc(px, py, sz * 0.65, 0, Math.PI * 2);
        ctx.fill();
      } else if (params.swarmShape === 'diamond') {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(sz * 1.1, 0);
        ctx.lineTo(0, sz * 0.55);
        ctx.lineTo(-sz * 1.1, 0);
        ctx.lineTo(0, -sz * 0.55);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (params.swarmShape === 'arrow') {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(sz * 1.4, 0);
        ctx.lineTo(-sz, sz * 0.72);
        ctx.lineTo(-sz * 0.45, 0);
        ctx.lineTo(-sz, -sz * 0.72);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(angle);
        ctx.fillRect(-sz * 1.2, -Math.max(0.7, sz * 0.24), sz * 2.4, Math.max(1.4, sz * 0.48));
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  dispose() {
    this.boids = [];
    this.ctx = null;
  }
}
