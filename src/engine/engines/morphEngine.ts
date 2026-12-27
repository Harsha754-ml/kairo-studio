import type { LiveEngine, RenderContextState } from '../types';

/** Real-time Canvas2D 3D-projected procedural mesh deformation engine with orbital perspective. */
export class MorphEngine implements LiveEngine {
  readonly backend = 'canvas2d' as const;
  readonly isPeriodic = true;

  private ctx: CanvasRenderingContext2D | null = null;

  mount(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas2D unavailable for Morph engine');
    this.ctx = ctx;
  }

  private project(
    x: number,
    y: number,
    z: number,
    yaw: number,
    pitch: number,
    cx: number,
    cy: number,
    scale: number
  ): [number, number, number] {
    const cyw = Math.cos(yaw), syw = Math.sin(yaw);
    const cpt = Math.cos(pitch), spt = Math.sin(pitch);
    const rx = x * cyw - z * syw;
    const rz = x * syw + z * cyw;
    const ry = y * cpt - rz * spt;
    const fz = y * spt + rz * cpt;
    const fov = 3.6 / (3.6 + fz);
    return [cx + rx * scale * fov, cy + ry * scale * fov, fz];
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

    const cx = width * 0.5;
    const cy = height * 0.5;
    const scale = Math.min(width, height) * 0.34;
    const t = (time / 10) * Math.PI * 2;
    const yaw = (params.rotation * Math.PI) / 180 + t * 0.5 + (pointer.inside ? (pointer.x - 0.5) * 1.6 : 0);
    const pitch = 0.55 + Math.sin(t) * 0.16 + (pointer.inside ? (pointer.y - 0.5) * 1.1 : 0);
    const rows = Math.max(12, Math.min(64, Math.round(params.count * 0.85)));
    const cols = 48;
    const amp = params.amplitude / 100;
    const distort = params.distortion / 100;
    const freq = params.frequency;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(0.8, Math.min(width, height) * 0.0014);

    if (params.morphMode === 'shell') {
      for (let i = 0; i < rows; i++) {
        const u = i / (rows - 1);
        const phi = (u - 0.5) * Math.PI * 0.92;
        ctx.beginPath();
        let avgZ = 0;
        for (let j = 0; j <= cols; j++) {
          const v = j / cols;
          const theta = v * Math.PI * 2;
          const disp =
            Math.sin(theta * freq + t) * Math.cos(phi * freq - t) * amp * 0.36 +
            Math.sin(theta * (freq + 2) - phi * 3 + t * 2) * distort * 0.22;
          const r = 1.0 + disp;
          const x = r * Math.cos(phi) * Math.cos(theta);
          const y = r * Math.sin(phi);
          const z = r * Math.cos(phi) * Math.sin(theta);
          const [px, py, pz] = this.project(x, y, z, yaw, pitch, cx, cy, scale);
          avgZ += pz;
          if (j === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        avgZ /= cols + 1;
        const depth = Math.max(0.18, Math.min(0.95, 0.55 - avgZ * 0.38));
        ctx.strokeStyle = i % Math.max(2, Math.round(10 / params.layers)) === 0 ? params.secondary : params.foreground;
        ctx.globalAlpha = depth;
        ctx.stroke();
      }
    } else if (params.morphMode === 'terrain') {
      for (let i = 0; i < rows; i++) {
        const u = i / (rows - 1);
        const z = (u - 0.5) * 2.1;
        ctx.beginPath();
        for (let j = 0; j <= cols; j++) {
          const v = j / cols;
          const x = (v - 0.5) * 2.2;
          const d = Math.hypot(x, z);
          const y =
            (Math.sin(x * freq * 2.1 + t) * Math.cos(z * freq * 1.9 - t) * 0.36 * amp +
              Math.cos(d * freq * 3.2 - t) * 0.24 * distort) *
            Math.exp(-d * 0.42);
          const [px, py] = this.project(x, -y + 0.1, z, yaw, pitch, cx, cy, scale * 0.92);
          if (j === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = u > 0.65 || u < 0.25 ? params.secondary : params.foreground;
        ctx.globalAlpha = 0.28 + u * 0.68;
        ctx.stroke();
      }
    } else if (params.morphMode === 'ribbon') {
      const ribbons = Math.max(4, Math.min(20, params.layers * 2 + 2));
      for (let k = 0; k < ribbons; k++) {
        const q = k / Math.max(1, ribbons - 1);
        const offset = (q - 0.5) * 0.65;
        ctx.beginPath();
        for (let j = 0; j <= 100; j++) {
          const s = (j / 100) * Math.PI * 2;
          const r = 0.95 + Math.cos(s * freq + t) * 0.28 * amp;
          const twist = s * 1.5 + t;
          const x = Math.cos(s) * r + Math.cos(twist) * offset * (0.6 + distort);
          const y = Math.sin(s * 2 + t) * 0.38 * amp + Math.sin(twist) * offset;
          const z = Math.sin(s) * r;
          const [px, py] = this.project(x, y, z, yaw, pitch, cx, cy, scale * 0.95);
          if (j === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = k % 3 === 0 ? params.secondary : params.foreground;
        ctx.globalAlpha = 0.35 + q * 0.55;
        ctx.stroke();
      }
    } else {
      // Double helix ladder
      const steps = Math.max(18, Math.min(90, Math.round(params.count * 1.2)));
      for (let i = 0; i < steps; i++) {
        const q = i / (steps - 1);
        const y = (q - 0.5) * 2.25;
        const angle = q * Math.PI * 2 * (freq * 0.5) + t;
        const rad = 0.58 + Math.sin(q * Math.PI * 2 + t) * 0.2 * distort;
        const x1 = Math.cos(angle) * rad;
        const z1 = Math.sin(angle) * rad;
        const x2 = Math.cos(angle + Math.PI) * rad;
        const z2 = Math.sin(angle + Math.PI) * rad;
        const p1 = this.project(x1, y, z1, yaw, pitch, cx, cy, scale);
        const p2 = this.project(x2, y, z2, yaw, pitch, cx, cy, scale);
        ctx.strokeStyle = params.secondary;
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.moveTo(p1[0], p1[1]);
        ctx.lineTo(p2[0], p2[1]);
        ctx.stroke();

        ctx.fillStyle = params.foreground;
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.arc(p1[0], p1[1], Math.max(2, scale * 0.015), 0, Math.PI * 2);
        ctx.arc(p2[0], p2[1], Math.max(2, scale * 0.015), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.globalAlpha = 1;
  }

  dispose() {
    this.ctx = null;
  }
}
