import { random } from '../../model';
import type { LiveEngine, RenderContextState } from '../types';

/** Real-time Canvas2D smooth vector-field particle flow engine with tapering ribbons. */
export class FlowEngine implements LiveEngine {
  readonly backend = 'canvas2d' as const;
  readonly isPeriodic = true;

  private ctx: CanvasRenderingContext2D | null = null;
  private count = 0;

  mount(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas2D unavailable for Flow engine');
    this.ctx = ctx;
  }

  getParticleCount() {
    return this.count;
  }

  render(state: RenderContextState) {
    const ctx = this.ctx;
    if (!ctx) return;
    const { params, width, height, time, pointer } = state;

    ctx.clearRect(0, 0, width, height);
    if (!params.transparent) {
      ctx.fillStyle = params.background;
      ctx.fillRect(0, 0, width, height);
    }

    const rng = random(params.seed);
    const n = Math.max(12, Math.min(400, Math.round(params.count)));
    this.count = n;
    const steps = 16 + Math.round(params.spacing * 0.7);
    const phase = (time / 10) * Math.PI * 2;
    const scale = params.frequency / 420;
    const sx = width / 1000;
    const sy = height / 1000;
    const curlAmt = params.distortion / 100;
    const stepLen = 2.0 + params.amplitude / 22;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 0; i < n; i++) {
      let x = 60 + rng() * 880;
      let y = 60 + rng() * 880;
      const tone = i % 4 === 0 ? params.secondary : params.foreground;
      ctx.strokeStyle = tone;
      ctx.globalAlpha = i % 4 === 0 ? 0.72 : 0.48;
      ctx.lineWidth = Math.max(0.7, (i % 5 === 0 ? 1.85 : 1.15) * Math.min(sx, sy));
      ctx.beginPath();
      ctx.moveTo(x * sx, y * sy);

      for (let j = 0; j < steps; j++) {
        const dx = x - 500;
        const dy = y - 500;
        const dist = Math.max(30, Math.hypot(dx, dy));
        let vx = 0;
        let vy = 0;
        if (params.flowMode === 'vortex') {
          vx = -dy / dist;
          vy = dx / dist;
        } else if (params.flowMode === 'attractor') {
          vx = -dx / dist - (dy / dist) * 0.42;
          vy = -dy / dist + (dx / dist) * 0.42;
        } else {
          vx = Math.cos(y * scale + phase) * Math.cos(x * scale * 0.7);
          vy = 0.72 * Math.sin(y * scale + phase) * Math.sin(x * scale * 0.7);
        }
        vx += Math.sin(y * scale * 1.3 + phase) * curlAmt * 0.45;
        vy += Math.cos(x * scale * 1.2 - phase) * curlAmt * 0.45;

        if (pointer.inside) {
          const px = pointer.x * 1000 - x;
          const py = pointer.y * 1000 - y;
          const pd = Math.hypot(px, py);
          if (pd < 240 && pd > 1) {
            const w = (1 - pd / 240) * (pointer.down ? 2.4 : 0.9);
            vx += (-py / pd) * w;
            vy += (px / pd) * w;
          }
        }

        const norm = Math.max(0.15, Math.hypot(vx, vy));
        x += (vx / norm) * stepLen;
        y += (vy / norm) * stepLen;
        ctx.lineTo(x * sx, y * sy);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  dispose() {
    this.ctx = null;
  }
}
