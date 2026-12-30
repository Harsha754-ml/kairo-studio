/**
 * Procedural Backgrounds renderer covering solid, transparent, linear/radial/mesh gradients,
 * architectural grids, repeating motifs, weather, flowing code, stars/constellations,
 * fireworks, optical illusions, and particle landscapes (ocean, desert, mountain, canyon,
 * volcano, lunar) with optional local height map raster support.
 */
import { renderFireworks } from './sceneObjects';

export interface BackgroundOptions {
  variant: string;
  colorA: string;
  colorB: string;
  colorC?: string;
  scale?: number;
  speed?: number;
  seed: number;
  time: number;
  heightMap?: { width: number; height: number; data: Uint8Array };
  mediaEl?: HTMLImageElement | HTMLVideoElement | null;
  fit?: 'fit' | 'fill' | 'stretch';
}

function hash(n: number): number {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

export function renderBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  o: BackgroundOptions
): void {
  const t = o.time * (o.speed ?? 1);
  const scale = o.scale ?? 1;
  ctx.save();

  switch (o.variant) {
    case 'transparent':
      ctx.clearRect(0, 0, w, h);
      break;

    case 'solid':
      ctx.fillStyle = o.colorA;
      ctx.fillRect(0, 0, w, h);
      break;

    case 'linear': {
      const g = ctx.createLinearGradient(0, 0, w * Math.cos(t * 0.2), h);
      g.addColorStop(0, o.colorA);
      g.addColorStop(1, o.colorB);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      break;
    }

    case 'radial': {
      const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.7);
      g.addColorStop(0, o.colorB);
      g.addColorStop(1, o.colorA);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      break;
    }

    case 'mesh': {
      ctx.fillStyle = o.colorA;
      ctx.fillRect(0, 0, w, h);
      const pts: Array<[number, number, string]> = [
        [0.2 + Math.sin(t * 0.6) * 0.16, 0.28 + Math.cos(t * 0.45) * 0.14, o.colorB],
        [0.8 + Math.cos(t * 0.5) * 0.16, 0.35 + Math.sin(t * 0.7) * 0.14, o.colorC ?? '#efefef'],
        [0.45 + Math.sin(t * 0.38 + 2) * 0.2, 0.8 + Math.cos(t * 0.52) * 0.12, o.colorB],
      ];
      ctx.globalCompositeOperation = 'screen';
      for (const [nx, ny, col] of pts) {
        const r = Math.max(w, h) * 0.68;
        const g = ctx.createRadialGradient(nx * w, ny * h, 0, nx * w, ny * h, r);
        g.addColorStop(0, col);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
      break;
    }

    case 'grid': {
      ctx.fillStyle = o.colorA;
      ctx.fillRect(0, 0, w, h);
      const step = Math.max(16, Math.round(40 / Math.max(0.25, scale)));
      ctx.strokeStyle = o.colorB;
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 1;
      for (let x = ((t * 16) % step); x < w; x += step) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      }
      for (let y = ((t * 16) % step); y < h; y += step) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
      break;
    }

    case 'motifs': {
      ctx.fillStyle = o.colorA;
      ctx.fillRect(0, 0, w, h);
      const step = Math.max(24, Math.round(52 / Math.max(0.25, scale)));
      ctx.strokeStyle = o.colorB;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1.6;
      for (let y = step / 2; y < h + step; y += step) {
        for (let x = step / 2; x < w + step; x += step) {
          const rot = Math.sin(t + (x + y) * 0.01) * 0.35;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(rot);
          ctx.beginPath();
          ctx.moveTo(-6, 0); ctx.lineTo(6, 0);
          ctx.moveTo(0, -6); ctx.lineTo(0, 6);
          ctx.stroke();
          ctx.restore();
        }
      }
      break;
    }

    case 'weather': {
      ctx.fillStyle = o.colorA;
      ctx.fillRect(0, 0, w, h);
      const drops = 140;
      for (let i = 0; i < drops; i++) {
        const sp = 0.45 + hash(o.seed + i * 3) * 0.9;
        const x = (hash(o.seed + i * 7) * w + t * 28) % w;
        const y = (hash(o.seed + i * 11) * h + t * 260 * sp) % h;
        ctx.strokeStyle = o.colorB;
        ctx.globalAlpha = 0.25 + hash(i) * 0.5;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 4, y + 14 * sp);
        ctx.stroke();
      }
      break;
    }

    case 'code': {
      ctx.fillStyle = o.colorA;
      ctx.fillRect(0, 0, w, h);
      const cols = Math.max(12, Math.floor(w / 18));
      const chars = '01KAIRO∆∑λ§/\\|*+';
      ctx.font = '500 13px ui-monospace, Menlo, monospace';
      for (let c = 0; c < cols; c++) {
        const sp = 1.2 + hash(o.seed + c * 5) * 2.4;
        const headY = ((hash(o.seed + c * 13) * h + t * 65 * sp) % (h + 240)) - 120;
        for (let k = 0; k < 14; k++) {
          const y = headY - k * 18;
          if (y < -20 || y > h + 20) continue;
          const ch = chars[Math.floor(hash(c * 97 + k + Math.floor(t * 4)) * chars.length)];
          ctx.fillStyle = k === 0 ? (o.colorC ?? '#efefef') : o.colorB;
          ctx.globalAlpha = Math.max(0.05, 1 - k / 14);
          ctx.fillText(ch, c * 18 + 6, y);
        }
      }
      break;
    }

    case 'stars': {
      ctx.fillStyle = o.colorA;
      ctx.fillRect(0, 0, w, h);
      const pts: Array<[number, number]> = [];
      for (let i = 0; i < 64; i++) {
        const px = (hash(o.seed + i * 7) * w + Math.sin(t * 0.25 + i) * 18 + w) % w;
        const py = (hash(o.seed + i * 11) * h + Math.cos(t * 0.2 + i) * 14 + h) % h;
        pts.push([px, py]);
      }
      ctx.strokeStyle = o.colorB;
      ctx.lineWidth = 0.8;
      for (let i = 0; i < pts.length; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
          if (d < Math.min(w, h) * 0.16) {
            ctx.globalAlpha = (1 - d / (Math.min(w, h) * 0.16)) * 0.4;
            ctx.beginPath();
            ctx.moveTo(pts[i][0], pts[i][1]);
            ctx.lineTo(pts[j][0], pts[j][1]);
            ctx.stroke();
          }
        }
      }
      for (let i = 0; i < pts.length; i++) {
        ctx.globalAlpha = 0.55 + Math.sin(t * 2 + i) * 0.35;
        ctx.fillStyle = i % 5 === 0 ? (o.colorC ?? '#efefef') : o.colorB;
        ctx.beginPath();
        ctx.arc(pts[i][0], pts[i][1], 1.2 + (i % 3) * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'fireworks':
      ctx.fillStyle = o.colorA;
      ctx.fillRect(0, 0, w, h);
      renderFireworks(ctx, w, h, t, o.seed, o.colorB, o.colorC ?? '#efefef');
      break;

    case 'illusion': {
      ctx.fillStyle = o.colorA;
      ctx.fillRect(0, 0, w, h);
      const cx = w / 2, cy = h / 2;
      const rings = 22;
      const maxR = Math.hypot(cx, cy);
      ctx.strokeStyle = o.colorB;
      for (let i = 0; i < rings; i++) {
        const r = ((i / rings + (t * 0.15)) % 1) * maxR;
        ctx.lineWidth = Math.max(2, (maxR / rings) * 0.42);
        ctx.beginPath();
        ctx.arc(cx + Math.sin(t + i * 0.4) * 14, cy + Math.cos(t * 0.8 + i * 0.4) * 14, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }

    case 'ocean':
    case 'desert':
    case 'mountain':
    case 'canyon':
    case 'volcano':
    case 'lunar': {
      ctx.fillStyle = o.colorA;
      ctx.fillRect(0, 0, w, h);
      const cols = 48;
      const rows = 26;
      const horizon = h * 0.24;
      for (let r = 0; r < rows; r++) {
        const depth = r / (rows - 1);
        const persp = 0.28 + Math.pow(depth, 1.45) * 0.92;
        const baseY = horizon + Math.pow(depth, 1.35) * (h - horizon * 1.1);
        for (let c = 0; c < cols; c++) {
          const nx = c / (cols - 1) - 0.5;
          let elev = 0;
          if (o.heightMap) {
            const hx = Math.min(o.heightMap.width - 1, Math.floor((c / cols) * o.heightMap.width));
            const hy = Math.min(o.heightMap.height - 1, Math.floor((r / rows) * o.heightMap.height));
            elev = (o.heightMap.data[hy * o.heightMap.width + hx] / 255) * 1.4;
          } else if (o.variant === 'ocean') {
            elev = Math.sin(nx * 10 + t * 2.1 + r * 0.45) * 0.35 + Math.cos(r * 0.7 - t * 1.5) * 0.25;
          } else if (o.variant === 'desert') {
            elev = Math.sin(nx * 5 + r * 0.3 + t * 0.3) * 0.55 + Math.sin(nx * 12) * 0.12;
          } else if (o.variant === 'mountain') {
            elev = Math.abs(Math.sin(nx * 6 + o.seed) * Math.cos(r * 0.28 + t * 0.1)) * 1.35;
          } else if (o.variant === 'canyon') {
            const raw = Math.abs(nx * 2.2) + Math.sin(r * 0.4 + o.seed) * 0.18;
            elev = Math.round(raw * 5) / 5;
          } else if (o.variant === 'volcano') {
            const dist = Math.hypot(nx * 2.2, (depth - 0.45) * 2.2);
            elev = Math.exp(-dist * dist * 4) * (dist < 0.22 ? 0.55 : 1.4);
          } else {
            // lunar craters
            const d1 = Math.hypot(nx - 0.12, depth - 0.5);
            const d2 = Math.hypot(nx + 0.24, depth - 0.65);
            elev = Math.sin(nx * 4 + r) * 0.08 - (d1 < 0.18 ? (0.18 - d1) * 2 : 0) - (d2 < 0.14 ? (0.14 - d2) * 1.8 : 0);
          }
          const x = w * 0.5 + nx * w * (1.25 * persp);
          const y = baseY - elev * h * 0.14 * persp;
          ctx.fillStyle =
            o.variant === 'volcano' && elev > 0.45 && elev < 0.72
              ? '#e85a30'
              : o.colorB;
          ctx.globalAlpha = 0.2 + depth * 0.75;
          ctx.beginPath();
          ctx.arc(x, y, 1.2 + depth * 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }

    case 'media':
    case 'camera': {
      ctx.fillStyle = o.colorA;
      ctx.fillRect(0, 0, w, h);
      const el = o.mediaEl;
      if (el) {
        const mw = el instanceof HTMLVideoElement ? el.videoWidth : el.naturalWidth;
        const mh = el instanceof HTMLVideoElement ? el.videoHeight : el.naturalHeight;
        if (mw > 0 && mh > 0) {
          const fit = o.fit ?? 'fill';
          if (fit === 'stretch') {
            ctx.drawImage(el, 0, 0, w, h);
          } else {
            const s = fit === 'fill' ? Math.max(w / mw, h / mh) : Math.min(w / mw, h / mh);
            const dw = mw * s, dh = mh * s;
            ctx.drawImage(el, (w - dw) / 2, (h - dh) / 2, dw, dh);
          }
        }
      }
      break;
    }

    default:
      ctx.fillStyle = o.colorA;
      ctx.fillRect(0, 0, w, h);
  }

  ctx.restore();
}
