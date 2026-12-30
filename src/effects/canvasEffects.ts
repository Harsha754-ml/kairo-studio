/**
 * Real Canvas2D / ImageData implementations for all 26 Canvas & Adjustment Effects.
 * Used identically for per-layer effects, whole-scene-below adjustment layers,
 * live preview, and deterministic offline export.
 */

export interface CanvasEffectParams {
  variant: string;
  amount: number; // 0..1
  opacity: number; // 0..1
  time: number;
  seed: number;
  foreground?: string;
  secondary?: string;
  background?: string;
}

function hexRgb(hex = '#d95131'): [number, number, number] {
  const m = hex.match(/^#?([0-9a-f]{6})$/i);
  if (!m) return [217, 81, 49];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function hash(n: number): number {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function thermalColor(l: number): [number, number, number] {
  if (l < 0.25) {
    const t = l / 0.25;
    return [t * 48, t * 8, 40 + t * 110];
  }
  if (l < 0.5) {
    const t = (l - 0.25) / 0.25;
    return [48 + t * 165, 8 + t * 28, 150 - t * 65];
  }
  if (l < 0.78) {
    const t = (l - 0.5) / 0.28;
    return [213 + t * 42, 36 + t * 165, 85 - t * 75];
  }
  const t = (l - 0.78) / 0.22;
  return [255, 201 + t * 54, 10 + t * 240];
}

const BAYER4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
];

const ASCII_CHARS = ' .:-=+*#%@';

/**
 * Applies a single canvas effect in place to `target` canvas using a scratch canvas.
 * Only touches pixels already drawn in `target` (adjustment-layer semantics).
 */
export function applyCanvasEffect(
  target: HTMLCanvasElement,
  fx: CanvasEffectParams
): void {
  const w = target.width;
  const h = target.height;
  if (w === 0 || h === 0 || fx.opacity <= 0.001) return;
  const ctx = target.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  const amount = Math.max(0, Math.min(1, fx.amount));
  const opacity = Math.max(0, Math.min(1, fx.opacity));

  // Snapshot original for opacity blending if needed
  const snap = document.createElement('canvas');
  snap.width = w;
  snap.height = h;
  const sctx = snap.getContext('2d', { willReadFrequently: true })!;
  sctx.drawImage(target, 0, 0);

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const wctx = work.getContext('2d', { willReadFrequently: true })!;
  wctx.drawImage(snap, 0, 0);

  const fg = hexRgb(fx.foreground ?? '#efefef');
  const sec = hexRgb(fx.secondary ?? '#d95131');
  const t = fx.time;
  const seed = Math.round(fx.seed || 42);

  switch (fx.variant) {
    case 'gradient': {
      const g = wctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, `rgba(${sec[0]},${sec[1]},${sec[2]},${(0.55 * amount).toFixed(3)})`);
      g.addColorStop(1, `rgba(${fg[0]},${fg[1]},${fg[2]},${(0.35 * amount).toFixed(3)})`);
      wctx.globalCompositeOperation = 'overlay';
      wctx.fillStyle = g;
      wctx.fillRect(0, 0, w, h);
      break;
    }

    case 'mesh': {
      wctx.globalCompositeOperation = 'screen';
      const nodes = [
        [0.25 + Math.sin(t * 0.7) * 0.12, 0.3 + Math.cos(t * 0.5) * 0.1, sec],
        [0.75 + Math.cos(t * 0.6) * 0.12, 0.35 + Math.sin(t * 0.8) * 0.1, fg],
        [0.5 + Math.sin(t * 0.4 + 2) * 0.15, 0.75 + Math.cos(t * 0.6) * 0.1, sec],
      ] as const;
      for (const [nx, ny, col] of nodes) {
        const r = Math.max(w, h) * (0.42 + amount * 0.28);
        const rg = wctx.createRadialGradient(nx * w, ny * h, 0, nx * w, ny * h, r);
        rg.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},${(0.45 * amount).toFixed(3)})`);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        wctx.fillStyle = rg;
        wctx.fillRect(0, 0, w, h);
      }
      break;
    }

    case 'vignette': {
      const r = Math.hypot(w, h) * 0.52;
      const g = wctx.createRadialGradient(w / 2, h / 2, r * (0.48 - amount * 0.24), w / 2, h / 2, r);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, `rgba(0,0,0,${(0.3 + amount * 0.68).toFixed(3)})`);
      wctx.fillStyle = g;
      wctx.fillRect(0, 0, w, h);
      break;
    }

    case 'scanlines': {
      const step = Math.max(2, Math.round(4 - amount * 1.5));
      wctx.fillStyle = `rgba(0,0,0,${(0.18 + amount * 0.45).toFixed(3)})`;
      for (let y = 0; y < h; y += step * 2) {
        wctx.fillRect(0, y, w, step);
      }
      // subtle CRT roll bar
      const barY = ((t * 90) % (h + 120)) - 60;
      const bg = wctx.createLinearGradient(0, barY - 40, 0, barY + 40);
      bg.addColorStop(0, 'rgba(255,255,255,0)');
      bg.addColorStop(0.5, `rgba(255,255,255,${(0.08 * amount).toFixed(3)})`);
      bg.addColorStop(1, 'rgba(255,255,255,0)');
      wctx.fillStyle = bg;
      wctx.fillRect(0, barY - 40, w, 80);
      break;
    }

    case 'grain': {
      const img = wctx.getImageData(0, 0, w, h);
      const d = img.data;
      const amp = amount * 72;
      const frameSalt = Math.floor(t * 24) * 7919 + seed;
      for (let i = 0; i < d.length; i += 4) {
        const n = (hash(i + frameSalt) - 0.5) * amp;
        d[i] = Math.max(0, Math.min(255, d[i] + n));
        d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
        d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
      }
      wctx.putImageData(img, 0, 0);
      break;
    }

    case 'thermal': {
      const img = wctx.getImageData(0, 0, w, h);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const lum = (d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722) / 255;
        const [tr, tg, tb] = thermalColor(Math.min(1, lum * (0.85 + amount * 0.5)));
        d[i] = d[i] + (tr - d[i]) * amount;
        d[i + 1] = d[i + 1] + (tg - d[i + 1]) * amount;
        d[i + 2] = d[i + 2] + (tb - d[i + 2]) * amount;
      }
      wctx.putImageData(img, 0, 0);
      break;
    }

    case 'posterize': {
      const levels = Math.max(2, Math.round(12 - amount * 10));
      const img = wctx.getImageData(0, 0, w, h);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        d[i] = Math.round((d[i] / 255) * (levels - 1)) * (255 / (levels - 1));
        d[i + 1] = Math.round((d[i + 1] / 255) * (levels - 1)) * (255 / (levels - 1));
        d[i + 2] = Math.round((d[i + 2] / 255) * (levels - 1)) * (255 / (levels - 1));
      }
      wctx.putImageData(img, 0, 0);
      break;
    }

    case 'dither': {
      const img = wctx.getImageData(0, 0, w, h);
      const d = img.data;
      const spread = 40 + amount * 110;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const lum = d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722;
          const thr = (BAYER4[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * spread + 128;
          const v = lum > thr ? 245 : 18;
          d[i] = d[i] + (v - d[i]) * amount;
          d[i + 1] = d[i + 1] + (v - d[i + 1]) * amount;
          d[i + 2] = d[i + 2] + (v - d[i + 2]) * amount;
        }
      }
      wctx.putImageData(img, 0, 0);
      break;
    }

    case 'pixelate': {
      const cell = Math.max(2, Math.round(3 + amount * 28));
      const sw = Math.max(1, Math.floor(w / cell));
      const sh = Math.max(1, Math.floor(h / cell));
      const tmp = document.createElement('canvas');
      tmp.width = sw;
      tmp.height = sh;
      tmp.getContext('2d')!.drawImage(snap, 0, 0, sw, sh);
      wctx.clearRect(0, 0, w, h);
      wctx.imageSmoothingEnabled = false;
      wctx.drawImage(tmp, 0, 0, w, h);
      wctx.imageSmoothingEnabled = true;
      break;
    }

    case 'ascii': {
      const cell = Math.max(8, Math.round(8 + amount * 14));
      const cols = Math.max(4, Math.floor(w / cell));
      const rows = Math.max(4, Math.floor(h / cell));
      const tmp = document.createElement('canvas');
      tmp.width = cols;
      tmp.height = rows;
      const tctx = tmp.getContext('2d', { willReadFrequently: true })!;
      tctx.drawImage(snap, 0, 0, cols, rows);
      const data = tctx.getImageData(0, 0, cols, rows).data;
      wctx.fillStyle = fx.background ?? '#0d0d0d';
      wctx.fillRect(0, 0, w, h);
      wctx.font = `600 ${Math.round(cell * 1.05)}px ui-monospace, Menlo, monospace`;
      wctx.textAlign = 'center';
      wctx.textBaseline = 'middle';
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const i = (r * cols + c) * 4;
          const lum = (data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722) / 255;
          const ch = ASCII_CHARS[Math.min(ASCII_CHARS.length - 1, Math.floor(lum * ASCII_CHARS.length))];
          if (ch === ' ') continue;
          wctx.fillStyle = `rgb(${data[i]},${data[i + 1]},${data[i + 2]})`;
          wctx.fillText(ch, (c + 0.5) * cell, (r + 0.5) * cell);
        }
      }
      break;
    }

    case 'dotmatrix':
    case 'tiles':
    case 'knit': {
      const cell = Math.max(6, Math.round(6 + amount * 20));
      const cols = Math.max(4, Math.ceil(w / cell));
      const rows = Math.max(4, Math.ceil(h / cell));
      const tmp = document.createElement('canvas');
      tmp.width = cols;
      tmp.height = rows;
      const tctx = tmp.getContext('2d', { willReadFrequently: true })!;
      tctx.drawImage(snap, 0, 0, cols, rows);
      const data = tctx.getImageData(0, 0, cols, rows).data;
      wctx.fillStyle = fx.background ?? '#111111';
      wctx.fillRect(0, 0, w, h);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const i = (r * cols + c) * 4;
          const cr = data[i], cg = data[i + 1], cb = data[i + 2];
          const lum = (cr * 0.2126 + cg * 0.7152 + cb * 0.0722) / 255;
          wctx.fillStyle = `rgb(${cr},${cg},${cb})`;
          const x = c * cell;
          const y = r * cell;
          if (fx.variant === 'dotmatrix') {
            const rad = Math.max(0.8, lum * cell * 0.48);
            wctx.beginPath();
            wctx.arc(x + cell / 2, y + cell / 2, rad, 0, Math.PI * 2);
            wctx.fill();
          } else if (fx.variant === 'tiles') {
            const pad = Math.max(1, cell * 0.1);
            wctx.fillRect(x + pad, y + pad, cell - pad * 2, cell - pad * 2);
            wctx.strokeStyle = 'rgba(255,255,255,0.14)';
            wctx.strokeRect(x + pad, y + pad, cell - pad * 2, cell - pad * 2);
          } else {
            // knit V-stitch
            wctx.strokeStyle = `rgb(${cr},${cg},${cb})`;
            wctx.lineWidth = Math.max(1.5, cell * 0.26);
            wctx.lineCap = 'round';
            wctx.beginPath();
            wctx.moveTo(x + cell * 0.15, y + cell * 0.2);
            wctx.lineTo(x + cell * 0.5, y + cell * 0.82);
            wctx.lineTo(x + cell * 0.85, y + cell * 0.2);
            wctx.stroke();
          }
        }
      }
      break;
    }

    case 'pixelsort': {
      const img = wctx.getImageData(0, 0, w, h);
      const d = img.data;
      const thr = 60 + (1 - amount) * 140;
      for (let y = 0; y < h; y += 2) {
        let start = -1;
        for (let x = 0; x <= w; x++) {
          const i = (y * w + x) * 4;
          const lum = x < w ? d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722 : 0;
          if (x < w && lum > thr && start === -1) start = x;
          else if ((x === w || lum <= thr) && start !== -1) {
            const len = x - start;
            if (len > 3 && len < w * 0.7) {
              const span: Array<[number, number, number, number, number]> = [];
              for (let k = start; k < x; k++) {
                const ki = (y * w + k) * 4;
                const kl = d[ki] * 0.2126 + d[ki + 1] * 0.7152 + d[ki + 2] * 0.0722;
                span.push([kl, d[ki], d[ki + 1], d[ki + 2], d[ki + 3]]);
              }
              span.sort((a, b) => a[0] - b[0]);
              for (let k = 0; k < span.length; k++) {
                const ki = (y * w + start + k) * 4;
                d[ki] = span[k][1];
                d[ki + 1] = span[k][2];
                d[ki + 2] = span[k][3];
                d[ki + 3] = span[k][4];
                if (y + 1 < h) {
                  const ki2 = ((y + 1) * w + start + k) * 4;
                  d[ki2] = span[k][1];
                  d[ki2 + 1] = span[k][2];
                  d[ki2 + 2] = span[k][3];
                }
              }
            }
            start = -1;
          }
        }
      }
      wctx.putImageData(img, 0, 0);
      break;
    }

    case 'glitch':
    case 'prism': {
      const shift = Math.max(1, Math.round(amount * Math.max(w, h) * 0.025));
      wctx.clearRect(0, 0, w, h);
      wctx.globalCompositeOperation = 'screen';
      wctx.drawImage(snap, -shift, 0);
      wctx.globalAlpha = 0.8;
      wctx.drawImage(snap, shift, fx.variant === 'prism' ? shift * 0.3 : 0);
      wctx.globalAlpha = 1;
      wctx.globalCompositeOperation = 'source-over';
      if (fx.variant === 'glitch') {
        const slices = Math.max(4, Math.round(amount * 16));
        const salt = Math.floor(t * 10) * 313 + seed;
        for (let i = 0; i < slices; i++) {
          const sy = Math.floor(hash(salt + i * 3) * h);
          const sh = Math.max(4, Math.floor(hash(salt + i * 3 + 1) * (h * 0.08)));
          const dx = Math.round((hash(salt + i * 3 + 2) - 0.5) * w * 0.14 * amount);
          wctx.drawImage(snap, 0, sy, w, sh, dx, sy, w, sh);
        }
      } else {
        // Tint subtle spectral split on edges
        const img = wctx.getImageData(0, 0, w, h);
        const src = sctx.getImageData(0, 0, w, h).data;
        const d = img.data;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const idx = (y * w + x) * 4;
            const rx = Math.max(0, Math.min(w - 1, x + shift));
            const bx = Math.max(0, Math.min(w - 1, x - shift));
            d[idx] = src[(y * w + rx) * 4];
            d[idx + 1] = src[idx + 1];
            d[idx + 2] = src[(y * w + bx) * 4 + 2];
            d[idx + 3] = src[idx + 3];
          }
        }
        wctx.putImageData(img, 0, 0);
      }
      break;
    }

    case 'lens':
    case 'wrap': {
      const src = sctx.getImageData(0, 0, w, h);
      const out = wctx.createImageData(w, h);
      const sd = src.data;
      const od = out.data;
      const k = (amount - 0.2) * 1.4;
      for (let y = 0; y < h; y++) {
        const ny = (y / h) * 2 - 1;
        for (let x = 0; x < w; x++) {
          const nx = (x / w) * 2 - 1;
          let sx = nx;
          let sy = ny;
          if (fx.variant === 'lens') {
            const r2 = nx * nx + ny * ny;
            const f = 1 + k * r2 * 0.65;
            sx = nx * f;
            sy = ny * f;
          } else {
            // cylindrical wrap
            const angle = nx * Math.PI * (0.55 + amount * 0.45);
            sx = Math.sin(angle);
            sy = ny / (0.85 + Math.cos(angle) * 0.15 + amount * 0.25);
          }
          const ix = Math.round(((sx + 1) * 0.5) * (w - 1));
          const iy = Math.round(((sy + 1) * 0.5) * (h - 1));
          const di = (y * w + x) * 4;
          if (ix >= 0 && ix < w && iy >= 0 && iy < h) {
            const si = (iy * w + ix) * 4;
            od[di] = sd[si];
            od[di + 1] = sd[si + 1];
            od[di + 2] = sd[si + 2];
            od[di + 3] = sd[si + 3];
          }
        }
      }
      wctx.putImageData(out, 0, 0);
      break;
    }

    case 'kaleido': {
      const folds = Math.max(3, Math.round(4 + amount * 10));
      const cx = w / 2;
      const cy = h / 2;
      const rad = Math.hypot(cx, cy);
      wctx.clearRect(0, 0, w, h);
      const step = (Math.PI * 2) / folds;
      for (let i = 0; i < folds; i++) {
        wctx.save();
        wctx.translate(cx, cy);
        wctx.rotate(i * step + t * 0.2);
        if (i % 2 === 1) wctx.scale(1, -1);
        wctx.beginPath();
        wctx.moveTo(0, 0);
        wctx.lineTo(rad, -Math.tan(step / 2) * rad * 1.1);
        wctx.lineTo(rad, Math.tan(step / 2) * rad * 1.1);
        wctx.closePath();
        wctx.clip();
        wctx.drawImage(snap, -cx, -cy);
        wctx.restore();
      }
      break;
    }

    case 'fracture':
    case 'fragments': {
      wctx.clearRect(0, 0, w, h);
      const count = fx.variant === 'fracture' ? 12 + Math.round(amount * 14) : 14 + Math.round(amount * 20);
      for (let i = 0; i < count; i++) {
        const px = hash(seed + i * 11) * w;
        const py = hash(seed + i * 11 + 1) * h;
        const sz = Math.max(24, (0.1 + hash(seed + i * 11 + 2) * 0.26) * Math.min(w, h));
        const dx = (hash(seed + i * 11 + 3) - 0.5) * amount * 90 + Math.sin(t + i) * 8 * amount;
        const dy = (hash(seed + i * 11 + 4) - 0.5) * amount * 90 + Math.cos(t * 0.8 + i) * 8 * amount;
        wctx.save();
        wctx.beginPath();
        if (fx.variant === 'fracture') {
          const pts = 4 + (i % 3);
          for (let k = 0; k < pts; k++) {
            const a = (k / pts) * Math.PI * 2 + hash(seed + i * 17 + k) * 0.5;
            const r = sz * (0.6 + hash(seed + i * 19 + k) * 0.5);
            const vx = px + Math.cos(a) * r;
            const vy = py + Math.sin(a) * r;
            if (k === 0) wctx.moveTo(vx, vy);
            else wctx.lineTo(vx, vy);
          }
          wctx.closePath();
        } else {
          wctx.rect(px - sz / 2 + dx, py - sz / 2 + dy, sz, sz * 0.72);
        }
        wctx.clip();
        wctx.drawImage(snap, dx, dy);
        wctx.strokeStyle = 'rgba(255,255,255,0.22)';
        wctx.lineWidth = 1;
        wctx.stroke();
        wctx.restore();
      }
      break;
    }

    case 'drops': {
      const count = 8 + Math.round(amount * 18);
      for (let i = 0; i < count; i++) {
        const x = hash(seed + i * 7) * w;
        const y = ((hash(seed + i * 7 + 1) * h + t * (18 + hash(seed + i) * 32)) % (h + 60)) - 30;
        const r = (0.018 + hash(seed + i * 7 + 2) * 0.045) * Math.min(w, h) * (0.6 + amount * 0.8);
        wctx.save();
        wctx.beginPath();
        wctx.arc(x, y, r, 0, Math.PI * 2);
        wctx.clip();
        wctx.drawImage(snap, x - r * 1.35, y - r * 1.35, r * 2.7, r * 2.7, x - r, y - r, r * 2, r * 2);
        const rim = wctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.05, x, y, r);
        rim.addColorStop(0, 'rgba(255,255,255,0.45)');
        rim.addColorStop(0.7, 'rgba(255,255,255,0.02)');
        rim.addColorStop(1, 'rgba(0,0,0,0.45)');
        wctx.fillStyle = rim;
        wctx.fillRect(x - r, y - r, r * 2, r * 2);
        wctx.restore();
      }
      break;
    }

    case 'caustics': {
      wctx.globalCompositeOperation = 'screen';
      wctx.strokeStyle = `rgba(${fg[0]},${fg[1]},${fg[2]},${(0.18 + amount * 0.35).toFixed(3)})`;
      wctx.lineWidth = 2;
      const lines = 14 + Math.round(amount * 16);
      for (let i = 0; i < lines; i++) {
        wctx.beginPath();
        for (let x = 0; x <= w; x += 24) {
          const y =
            (i / lines) * h +
            Math.sin(x * 0.014 + t * 1.4 + i * 0.7) * 28 * (0.4 + amount) +
            Math.cos(x * 0.025 - t * 0.9 + i * 1.3) * 16;
          if (x === 0) wctx.moveTo(x, y);
          else wctx.lineTo(x, y);
        }
        wctx.stroke();
      }
      break;
    }

    case 'blob': {
      const strip = 6;
      wctx.clearRect(0, 0, w, h);
      for (let y = 0; y < h; y += strip) {
        const dx =
          Math.sin(y * 0.022 + t * 2.1) * amount * 34 +
          Math.cos(y * 0.048 - t * 1.3) * amount * 14;
        wctx.drawImage(snap, 0, y, w, strip, dx, y, w, strip);
      }
      break;
    }

    case 'blur': {
      const px = (0.5 + amount * 14).toFixed(1);
      wctx.clearRect(0, 0, w, h);
      wctx.filter = `blur(${px}px)`;
      wctx.drawImage(snap, 0, 0);
      wctx.filter = 'none';
      break;
    }

    case 'inkbleed': {
      wctx.clearRect(0, 0, w, h);
      wctx.filter = `blur(${(0.8 + amount * 5.5).toFixed(1)}px) contrast(${(140 + amount * 180).toFixed(0)}%)`;
      wctx.drawImage(snap, 0, 0);
      wctx.filter = 'none';
      break;
    }
  }

  ctx.save();
  ctx.clearRect(0, 0, w, h);
  if (opacity < 0.999) {
    ctx.drawImage(snap, 0, 0);
    ctx.globalAlpha = opacity;
  }
  ctx.drawImage(work, 0, 0);
  ctx.restore();
}
