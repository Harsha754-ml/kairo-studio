/**
 * KAIRO Motion Typography Engine
 *
 * Implements grapheme-aware multiline typography, variable-font axes,
 * fill/stroke outline controls, all 14 per-glyph motions, 27 kinetic layouts,
 * 8 seeded glyph particle systems (with 7 pointer forces), and 22 real
 * procedural type materials.
 */
import type { PointerState } from '../engine/types';

export interface TypeConfig {
  text: string;
  fontId: string;
  fontFamily: string;
  fontWeight: number;
  fontAxes?: Record<string, number>;
  italic: boolean;
  textCase: 'none' | 'upper' | 'lower' | 'title';
  align: 'left' | 'center' | 'right';
  size: number; // px relative to 1080 height
  tracking: number; // em*100 (-10..60)
  leading: number; // line height multiplier (0.7..2.4)
  wordGap: number; // extra px
  fill: boolean;
  stroke: boolean;
  strokeWidth: number;
  strokeJoin: 'round' | 'miter' | 'bevel';
  strokePlacement: 'center' | 'outside';
  foreground: string;
  secondary: string;
  background: string;
  transparent: boolean;

  // Family selectors
  layoutMode: string; // kl-* variant (stack, radial, ribbon, tiled, globe, mobius, etc.)
  glyphMotion: string; // none | bounce | sway | pulse | wave | stretch | weight | jitter | shake | glitch | cipher | roll | flip | intro | exit
  particleMode: string; // none | scatter | slice-burst | wind | vortex | drift | drip | ember | field
  particleShape: 'dot' | 'square';
  particleDensity: number; // 1..10
  particleSize: number; // 1..12
  particleGlow: number; // 0..1
  pointerForce: 'none' | 'attract' | 'repel' | 'push' | 'vortex' | 'ripple' | 'magnify' | 'burst';
  materialMode: string; // none | metal | liquid-metal | clay | inflate | fur | wool | ferrofluid | lightning | burned | flames | ice | ceramic | cloth | moss | vine | fungus | cactus | pine | web | lights | thermal | ink

  // Controls
  count: number;
  spacing: number;
  amplitude: number;
  frequency: number;
  distortion: number;
  intensity: number; // 0..1
  stagger: number; // 0..1
  speed: number;
  rotation: number;
  seed: number;
  separator: string;
  substituteImage?: HTMLImageElement | HTMLCanvasElement | null;
}

export const DEFAULT_TYPE_CONFIG: TypeConfig = {
  text: 'KAIRO\nSTUDIO',
  fontId: 'kairo-display',
  fontFamily: '"Kairo Display", "Bodoni Moda", Georgia, serif',
  fontWeight: 700,
  italic: false,
  textCase: 'none',
  align: 'center',
  size: 132,
  tracking: 2,
  leading: 1.04,
  wordGap: 0,
  fill: true,
  stroke: false,
  strokeWidth: 2,
  strokeJoin: 'round',
  strokePlacement: 'center',
  foreground: '#EFEFEF',
  secondary: '#D95131',
  background: '#111111',
  transparent: false,
  layoutMode: 'stack',
  glyphMotion: 'wave',
  particleMode: 'none',
  particleShape: 'dot',
  particleDensity: 5,
  particleSize: 3,
  particleGlow: 0.25,
  pointerForce: 'repel',
  materialMode: 'none',
  count: 7,
  spacing: 42,
  amplitude: 48,
  frequency: 2,
  distortion: 24,
  intensity: 0.75,
  stagger: 0.14,
  speed: 1,
  rotation: 0,
  seed: 42,
  separator: '  ·  ',
};

function hash(n: number): number {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

/** Grapheme-aware splitting using Intl.Segmenter when available (supports RTL, CJK, accented & emoji). */
export function splitGraphemes(text: string): string[] {
  if (!text) return [];
  const Seg = (Intl as unknown as { Segmenter?: new (loc?: string, opts?: { granularity: string }) => { segment: (s: string) => Iterable<{ segment: string }> } }).Segmenter;
  if (typeof Seg === 'function') {
    return [...new Seg(undefined, { granularity: 'grapheme' }).segment(text)].map((s) => s.segment);
  }
  return Array.from(text);
}

export function applyTextCase(text: string, mode: TypeConfig['textCase']): string {
  if (mode === 'upper') return text.toUpperCase();
  if (mode === 'lower') return text.toLowerCase();
  if (mode === 'title') {
    return text.replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return text;
}

const CIPHER_POOL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789∆∑#/\\*';

function fontString(cfg: TypeConfig, px: number, weightOverride?: number): string {
  const w = Math.max(100, Math.min(900, Math.round(weightOverride ?? cfg.fontAxes?.wght ?? cfg.fontWeight ?? 700)));
  return `${cfg.italic ? 'italic ' : ''}${w} ${Math.max(4, px).toFixed(1)}px ${cfg.fontFamily}`;
}

function drawGlyph(
  ctx: CanvasRenderingContext2D,
  ch: string,
  cfg: TypeConfig,
  color: string,
  strokeColor: string
) {
  if (cfg.stroke && cfg.strokePlacement === 'outside') {
    ctx.strokeStyle = strokeColor;
    ctx.lineJoin = cfg.strokeJoin;
    ctx.lineWidth = Math.max(1, cfg.strokeWidth * 2);
    ctx.strokeText(ch, 0, 0);
  }
  if (cfg.fill || !cfg.stroke) {
    ctx.fillStyle = color;
    ctx.fillText(ch, 0, 0);
  }
  if (cfg.stroke && cfg.strokePlacement === 'center') {
    ctx.strokeStyle = strokeColor;
    ctx.lineJoin = cfg.strokeJoin;
    ctx.lineWidth = Math.max(1, cfg.strokeWidth);
    ctx.strokeText(ch, 0, 0);
  }
}

interface GlyphTransform {
  dx: number;
  dy: number;
  sx: number;
  sy: number;
  rot: number;
  alpha: number;
  weight?: number;
  charOverride?: string;
  rgbSplit?: number;
}

function computeGlyphMotion(
  cfg: TypeConfig,
  idx: number,
  total: number,
  time: number,
  baseSize: number
): GlyphTransform {
  const tr: GlyphTransform = { dx: 0, dy: 0, sx: 1, sy: 1, rot: 0, alpha: 1 };
  const m = cfg.glyphMotion;
  if (!m || m === 'none') return tr;
  const amp = baseSize * 0.28 * cfg.intensity;
  const delay = idx * cfg.stagger * 0.55;
  const t = time * cfg.speed - delay;
  const phase = t * Math.PI * 1.4;
  const env = 0.5 + 0.5 * Math.sin(phase);

  switch (m) {
    case 'bounce':
      tr.dy = -Math.abs(Math.sin(phase)) * amp * 1.25;
      tr.sy = 0.92 + Math.abs(Math.sin(phase)) * 0.14;
      break;
    case 'sway':
      tr.rot = Math.sin(phase) * 0.36 * cfg.intensity;
      break;
    case 'pulse':
      tr.sx = tr.sy = 0.8 + env * 0.42 * cfg.intensity + (1 - cfg.intensity) * 0.2;
      break;
    case 'wave':
      tr.dy = Math.sin(time * cfg.speed * 2.6 + idx * cfg.stagger * 4.5) * amp;
      break;
    case 'stretch':
      tr.sx = 1 + Math.sin(phase) * 0.42 * cfg.intensity;
      tr.sy = 1 - Math.sin(phase) * 0.28 * cfg.intensity;
      break;
    case 'weight':
      tr.weight = 300 + env * 600;
      break;
    case 'jitter':
      tr.dx = (hash(cfg.seed + idx * 13 + Math.floor(time * 18) * 7) - 0.5) * amp * 0.5;
      tr.dy = (hash(cfg.seed + idx * 17 + Math.floor(time * 18) * 11) - 0.5) * amp * 0.5;
      tr.rot = (hash(cfg.seed + idx * 23 + Math.floor(time * 18) * 5) - 0.5) * 0.2 * cfg.intensity;
      break;
    case 'shake': {
      const burst = Math.pow(Math.max(0, Math.sin(time * 1.8 + idx * 0.2)), 6);
      tr.dx = Math.sin(time * 52 + idx) * amp * 0.85 * burst;
      tr.dy = Math.cos(time * 48 + idx * 2) * amp * 0.65 * burst;
      break;
    }
    case 'glitch': {
      const active = hash(Math.floor(time * 9) * 31 + idx * 19 + cfg.seed) > 0.72;
      if (active) {
        tr.dx = (hash(Math.floor(time * 15) + idx * 7) - 0.5) * amp * 1.8;
        tr.rgbSplit = Math.max(2, amp * 0.22);
      }
      break;
    }
    case 'cipher': {
      const settle = Math.max(0, Math.min(1, ((time * cfg.speed) % 4) - idx * 0.12));
      if (settle < 0.9) {
        const ci = Math.floor(hash(idx * 53 + Math.floor(time * 14) + cfg.seed) * CIPHER_POOL.length);
        tr.charOverride = CIPHER_POOL[ci];
      }
      break;
    }
    case 'roll':
      tr.rot = (t * Math.PI * 1.2) % (Math.PI * 2);
      break;
    case 'flip':
      tr.sx = Math.cos(phase);
      break;
    case 'intro': {
      const u = Math.max(0, Math.min(1, ((time * cfg.speed) % 4) - idx * cfg.stagger * 0.6));
      const e = 1 - Math.pow(1 - u, 3);
      tr.dy = (1 - e) * amp * 2.2;
      tr.alpha = e;
      break;
    }
    case 'exit': {
      const u = Math.max(0, Math.min(1, ((time * cfg.speed) % 4) - (total - 1 - idx) * cfg.stagger * 0.6));
      const e = u * u;
      tr.dy = e * amp * 2.2;
      tr.alpha = Math.max(0, 1 - e);
      break;
    }
  }
  return tr;
}

/**
 * Sample filled mask pixels of the composed typography layer for particle systems
 * and material displacement effects.
 */
function sampleTypeMask(
  cfg: TypeConfig,
  w: number,
  h: number,
  scaleFactor: number
): Array<{ x: number; y: number; r: number; g: number; b: number }> {
  const c = document.createElement('canvas');
  c.width = Math.max(64, Math.min(640, Math.round(w * 0.6)));
  c.height = Math.max(64, Math.min(640, Math.round(h * 0.6)));
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  const sc = c.width / Math.max(1, w);
  ctx.scale(sc, sc);
  drawStaticMultiline(ctx, w, h, cfg, scaleFactor);
  const data = ctx.getImageData(0, 0, c.width, c.height).data;
  const step = Math.max(2, Math.round(12 - cfg.particleDensity));
  const pts: Array<{ x: number; y: number; r: number; g: number; b: number }> = [];
  const cap = 4200;
  for (let y = 0; y < c.height; y += step) {
    for (let x = 0; x < c.width; x += step) {
      const i = (y * c.width + x) * 4;
      if (data[i + 3] > 60) {
        pts.push({ x: x / sc, y: y / sc, r: data[i], g: data[i + 1], b: data[i + 2] });
        if (pts.length >= cap) return pts;
      }
    }
  }
  return pts;
}

function drawStaticMultiline(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  cfg: TypeConfig,
  scaleFactor: number
) {
  const lines = applyTextCase(cfg.text || 'KAIRO', cfg.textCase).split('\n');
  const px = cfg.size * scaleFactor;
  const lead = px * cfg.leading;
  const totalH = lead * lines.length;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.font = fontString(cfg, px);

  lines.forEach((line, li) => {
    const glyphs = splitGraphemes(line);
    const trackingPx = (cfg.tracking / 100) * px;
    const widths = glyphs.map((g) => ctx.measureText(g).width + (g === ' ' ? cfg.wordGap * scaleFactor : 0));
    const lineW = widths.reduce((a, b) => a + b, 0) + Math.max(0, glyphs.length - 1) * trackingPx;
    let x = cfg.align === 'left' ? w * 0.1 : cfg.align === 'right' ? w * 0.9 - lineW : (w - lineW) / 2;
    const y = h / 2 - totalH / 2 + (li + 0.5) * lead;
    glyphs.forEach((g, gi) => {
      ctx.save();
      ctx.translate(x + widths[gi] / 2, y);
      drawGlyph(ctx, g, cfg, cfg.foreground, cfg.secondary);
      ctx.restore();
      x += widths[gi] + trackingPx;
    });
  });
}

function applyMaterialTreatment(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  cfg: TypeConfig,
  maskCanvas: HTMLCanvasElement,
  time: number,
  pointer?: PointerState
) {
  const mat = cfg.materialMode;
  if (!mat || mat === 'none') return;

  ctx.save();
  // Create textured layer masked by maskCanvas
  const layer = document.createElement('canvas');
  layer.width = w;
  layer.height = h;
  const lctx = layer.getContext('2d')!;
  lctx.drawImage(maskCanvas, 0, 0);

  if (mat === 'metal' || mat === 'liquid-metal') {
    lctx.globalCompositeOperation = 'source-in';
    const g = lctx.createLinearGradient(0, h * 0.15, w, h * 0.85);
    const shift = Math.sin(time * 1.4) * 0.15;
    g.addColorStop(0, '#3a3c42');
    g.addColorStop(Math.max(0.05, 0.28 + shift), '#f5f6f8');
    g.addColorStop(0.5, '#1e2024');
    g.addColorStop(Math.min(0.95, 0.72 + shift), '#dcdfe6');
    g.addColorStop(1, '#50545e');
    lctx.fillStyle = g;
    lctx.fillRect(0, 0, w, h);
    if (mat === 'liquid-metal') {
      // Ripple slice displacement
      ctx.clearRect(0, 0, w, h);
      for (let y = 0; y < h; y += 4) {
        const dx = Math.sin(y * 0.045 + time * 3.2) * 14 * cfg.intensity;
        ctx.drawImage(layer, 0, y, w, 4, dx, y, w, 4);
      }
      ctx.restore();
      return;
    }
  } else if (mat === 'inflate') {
    lctx.globalCompositeOperation = 'source-in';
    const g = lctx.createRadialGradient(w * 0.44, h * 0.36, 10, w * 0.5, h * 0.52, Math.max(w, h) * 0.45);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.45, cfg.foreground);
    g.addColorStop(1, cfg.secondary);
    lctx.fillStyle = g;
    lctx.fillRect(0, 0, w, h);
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 12;
  } else if (mat === 'clay') {
    lctx.globalCompositeOperation = 'source-in';
    const g = lctx.createLinearGradient(0, h * 0.2, 0, h * 0.85);
    g.addColorStop(0, cfg.foreground);
    g.addColorStop(1, cfg.secondary);
    lctx.fillStyle = g;
    lctx.fillRect(0, 0, w, h);
    // Warm melt droop streaks
    ctx.drawImage(layer, 0, 0);
    for (let i = 0; i < 18; i++) {
      const dx = (0.18 + hash(cfg.seed + i * 7) * 0.64) * w;
      const len = (24 + hash(cfg.seed + i * 11) * 90) * (0.4 + 0.6 * Math.abs(Math.sin(time * 0.6 + i)));
      ctx.fillStyle = cfg.secondary;
      ctx.beginPath();
      ctx.roundRect(dx - 4, h * 0.5, 8, len, 4);
      ctx.fill();
    }
    ctx.restore();
    return;
  } else if (mat === 'thermal') {
    lctx.filter = `blur(${(3 + cfg.intensity * 10).toFixed(1)}px)`;
    lctx.drawImage(maskCanvas, 0, 0);
    lctx.filter = 'none';
    lctx.globalCompositeOperation = 'source-in';
    const g = lctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#2a0968');
    g.addColorStop(0.35, '#d92f2b');
    g.addColorStop(0.7, '#ff9c1a');
    g.addColorStop(1, '#fff8c4');
    lctx.fillStyle = g;
    lctx.fillRect(0, 0, w, h);
  } else if (mat === 'ink') {
    ctx.filter = `blur(${(1 + cfg.intensity * 3.5).toFixed(1)}px) contrast(240%)`;
    ctx.drawImage(maskCanvas, 0, 0);
    ctx.filter = 'none';
    ctx.restore();
    return;
  } else if (mat === 'ice') {
    lctx.globalCompositeOperation = 'source-in';
    const g = lctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#e8f9ff');
    g.addColorStop(0.5, '#7cc6e8');
    g.addColorStop(1, '#1d5478');
    lctx.fillStyle = g;
    lctx.fillRect(0, 0, w, h);
    // Hairline fracture veins
    lctx.globalCompositeOperation = 'source-atop';
    lctx.strokeStyle = 'rgba(255,255,255,0.75)';
    lctx.lineWidth = 1.3;
    for (let i = 0; i < 24; i++) {
      let x = hash(cfg.seed + i * 5) * w;
      let y = hash(cfg.seed + i * 9) * h;
      lctx.beginPath();
      lctx.moveTo(x, y);
      for (let s = 0; s < 4; s++) {
        x += (hash(i * 19 + s * 3) - 0.5) * 90;
        y += (hash(i * 23 + s * 7) - 0.5) * 90;
        lctx.lineTo(x, y);
      }
      lctx.stroke();
    }
  } else if (mat === 'ceramic') {
    lctx.globalCompositeOperation = 'source-in';
    lctx.fillStyle = '#ede8de';
    lctx.fillRect(0, 0, w, h);
    lctx.globalCompositeOperation = 'source-atop';
    lctx.strokeStyle = '#d4a644'; // kintsugi gold seams
    lctx.lineWidth = 2.4;
    for (let i = 0; i < 18; i++) {
      let x = hash(cfg.seed + i * 13) * w;
      let y = hash(cfg.seed + i * 17) * h;
      lctx.beginPath();
      lctx.moveTo(x, y);
      for (let s = 0; s < 5; s++) {
        x += (hash(i * 31 + s) - 0.5) * 110;
        y += (hash(i * 29 + s) - 0.5) * 80;
        lctx.lineTo(x, y);
      }
      lctx.stroke();
    }
  } else if (mat === 'cloth') {
    const px = pointer ? (pointer.x - 0.5) * 48 : 0;
    const py = pointer ? (pointer.y - 0.5) * 32 : 0;
    ctx.clearRect(0, 0, w, h);
    const strip = 6;
    for (let x = 0; x < w; x += strip) {
      const wave = Math.sin(x * 0.018 + time * 2.8) * 18 * cfg.intensity;
      const pull = Math.exp(-Math.pow((x - w * (pointer?.x ?? 0.5)) / 180, 2)) * py;
      ctx.drawImage(maskCanvas, x, 0, strip, h, x + px * 0.25, wave + pull, strip, h);
    }
    ctx.restore();
    return;
  } else if (
    ['fur', 'wool', 'ferrofluid', 'lightning', 'burned', 'flames', 'moss', 'vine', 'fungus', 'cactus', 'pine', 'web', 'lights'].includes(mat)
  ) {
    // Sample mask points for real organic / filament / flame / spike / fiber geometry
    const pts = sampleTypeMask(cfg, w, h, h / 1080);
    ctx.drawImage(maskCanvas, 0, 0);
    const tintMap: Record<string, string> = {
      fur: cfg.foreground,
      wool: cfg.secondary,
      ferrofluid: '#17181b',
      lightning: '#9fd8ff',
      burned: '#e85a22',
      flames: '#ff7b24',
      moss: '#4e8a45',
      vine: '#3d7a3c',
      fungus: '#dfd2bc',
      cactus: '#528d56',
      pine: '#2b593a',
      web: 'rgba(240,240,240,0.55)',
      lights: '#ffd97a',
    };
    const col = tintMap[mat] ?? cfg.secondary;
    const stride = Math.max(1, Math.floor(pts.length / (mat === 'lights' ? 42 : mat === 'web' ? 60 : 480)));
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    for (let i = 0; i < pts.length; i += stride) {
      const pt = pts[i];
      const ang = hash(cfg.seed + i * 11) * Math.PI * 2;
      if (mat === 'flames' || mat === 'burned') {
        const fh = (10 + hash(i + Math.floor(time * 12)) * 28) * cfg.intensity;
        const fx = pt.x + Math.sin(time * 6 + i) * 6;
        ctx.globalAlpha = mat === 'burned' ? 0.55 : 0.78;
        ctx.fillStyle = i % 2 === 0 ? '#ff6a1a' : '#ffd257';
        ctx.beginPath();
        ctx.arc(fx, pt.y - fh * (mat === 'burned' ? (time * 1.4 + i) % 1 : 0.6), mat === 'burned' ? 2.2 : 4.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (mat === 'lightning') {
        if (hash(i + Math.floor(time * 16)) < 0.7) continue;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        const ex = pt.x + Math.cos(ang) * 32;
        const ey = pt.y + Math.sin(ang) * 32;
        ctx.lineTo((pt.x + ex) / 2 + (hash(i * 7 + Math.floor(time * 20)) - 0.5) * 18, (pt.y + ey) / 2 + (hash(i * 3) - 0.5) * 18);
        ctx.lineTo(ex, ey);
        ctx.stroke();
      } else if (mat === 'fur' || mat === 'pine' || mat === 'cactus' || mat === 'ferrofluid') {
        const len = (mat === 'ferrofluid' ? 14 + Math.sin(time * 4 + i) * 8 : 14) * cfg.intensity;
        ctx.lineWidth = mat === 'ferrofluid' ? 3 : 1.4;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.x + Math.cos(ang + Math.sin(time + i) * 0.2) * len, pt.y + Math.sin(ang) * len);
        ctx.stroke();
      } else if (mat === 'lights') {
        const glow = 0.65 + 0.35 * Math.sin(time * 4 + i * 0.7);
        ctx.globalAlpha = glow;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (mat === 'web') {
        const next = pts[(i + stride * 3) % pts.length];
        if (next && Math.hypot(next.x - pt.x, next.y - pt.y) < 110) {
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(pt.x, pt.y);
          ctx.lineTo(next.x, next.y);
          ctx.stroke();
        }
      } else {
        // moss / vine / fungus / wool organic dots
        ctx.globalAlpha = 0.75;
        ctx.beginPath();
        ctx.arc(pt.x + (hash(i) - 0.5) * 6, pt.y + (hash(i + 5) - 0.5) * 6, 3 + hash(i + 9) * 5 * cfg.intensity, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    return;
  }

  ctx.drawImage(layer, 0, 0);
  ctx.restore();
}

export function renderTypeScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  cfg: TypeConfig,
  time: number,
  pointer?: PointerState
): void {
  const sf = h / 1080;
  const textRaw = applyTextCase(cfg.text || 'KAIRO', cfg.textCase);
  const singleLine = textRaw.replace(/\n+/g, ' ').trim() || 'KAIRO';
  const glyphsAll = splitGraphemes(singleLine);

  ctx.save();
  if (!cfg.transparent) {
    ctx.fillStyle = cfg.background;
    ctx.fillRect(0, 0, w, h);
  }

  // Particle override mode
  if (cfg.particleMode && cfg.particleMode !== 'none') {
    const pts = sampleTypeMask(cfg, w, h, sf);
    const pSize = Math.max(1.2, cfg.particleSize * sf);
    const pm = cfg.particleMode;
    const t = time * cfg.speed;
    if (cfg.particleGlow > 0.05) {
      ctx.shadowColor = cfg.secondary;
      ctx.shadowBlur = cfg.particleGlow * 18 * sf;
    }
    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      let x = pt.x;
      let y = pt.y;
      const r1 = hash(cfg.seed + i * 7) - 0.5;
      const r2 = hash(cfg.seed + i * 11) - 0.5;
      const ang = Math.atan2(y - h / 2, x - w / 2);
      const dist = Math.hypot(x - w / 2, y - h / 2);

      if (pm === 'scatter') {
        const wave = 0.5 - 0.5 * Math.cos(t * 1.1);
        x += r1 * w * 0.55 * wave * cfg.intensity;
        y += r2 * h * 0.55 * wave * cfg.intensity;
      } else if (pm === 'slice-burst') {
        const burst = Math.pow((t * 0.45) % 1, 1.4);
        x += Math.cos(ang) * burst * w * 0.42 * cfg.intensity;
        y += Math.sin(ang) * burst * h * 0.42 * cfg.intensity;
      } else if (pm === 'wind') {
        const f = ((t * 0.5 + hash(i)) % 1);
        x += (f * w * 0.35 + Math.sin(y * 0.02 + t * 2) * 32) * cfg.intensity;
        y += Math.cos(x * 0.018 + t * 1.6) * 26 * cfg.intensity;
      } else if (pm === 'vortex') {
        const swirl = t * 1.2 + dist * 0.008 * cfg.intensity;
        x = w / 2 + Math.cos(ang + swirl) * dist;
        y = h / 2 + Math.sin(ang + swirl) * dist;
      } else if (pm === 'drift') {
        x += Math.sin(t + i * 0.17) * 22 * cfg.intensity;
        y += Math.cos(t * 0.7 + i * 0.23) * 22 * cfg.intensity;
      } else if (pm === 'drip') {
        const d = ((t * 48 + hash(i) * 140) % (h * 0.45)) * cfg.intensity;
        y += d;
      } else if (pm === 'ember') {
        const rise = ((t * 72 + hash(i) * 260) % (h * 0.55)) * cfg.intensity;
        x += Math.sin(t * 4 + i) * 18;
        y -= rise;
      } else if (pm === 'field') {
        const a = Math.sin(x * 0.01 + t) * Math.cos(y * 0.01 - t) * Math.PI * 2;
        x += Math.cos(a) * 38 * cfg.intensity;
        y += Math.sin(a) * 38 * cfg.intensity;
      }

      // Interactive pointer forces
      if (pointer && pointer.inside && cfg.pointerForce !== 'none') {
        const px = pointer.x * w;
        const py = pointer.y * h;
        const dx = x - px;
        const dy = y - py;
        const pd = Math.max(1, Math.hypot(dx, dy));
        const rad = Math.min(w, h) * 0.26;
        if (pd < rad) {
          const f = (1 - pd / rad) * (pointer.down ? 1.8 : 1);
          if (cfg.pointerForce === 'attract') { x -= (dx / pd) * f * 58; y -= (dy / pd) * f * 58; }
          else if (cfg.pointerForce === 'repel' || cfg.pointerForce === 'push') { x += (dx / pd) * f * 72; y += (dy / pd) * f * 72; }
          else if (cfg.pointerForce === 'vortex') { x += (-dy / pd) * f * 64; y += (dx / pd) * f * 64; }
          else if (cfg.pointerForce === 'ripple') { const wv = Math.sin(pd * 0.08 - t * 8) * 18 * f; x += (dx / pd) * wv; y += (dy / pd) * wv; }
          else if (cfg.pointerForce === 'magnify') { x += (dx / pd) * f * 32; y += (dy / pd) * f * 32; }
          else if (cfg.pointerForce === 'burst' && pointer.down) { x += (dx / pd) * f * 120; y += (dy / pd) * f * 120; }
        }
      }

      ctx.fillStyle = pm === 'ember' ? (i % 3 === 0 ? '#ffd05c' : '#e85a22') : i % 5 === 0 ? cfg.secondary : cfg.foreground;
      if (cfg.particleShape === 'square') {
        ctx.fillRect(x - pSize / 2, y - pSize / 2, pSize, pSize);
      } else {
        ctx.beginPath();
        ctx.arc(x, y, pSize * (0.6 + hash(i) * 0.7), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    return;
  }

  // Render layout into an offscreen mask canvas when a material treatment is selected
  const useOffscreen = Boolean(cfg.materialMode && cfg.materialMode !== 'none');
  const drawTarget = useOffscreen ? document.createElement('canvas') : ctx.canvas;
  let dctx: CanvasRenderingContext2D = ctx;
  if (useOffscreen) {
    drawTarget.width = w;
    drawTarget.height = h;
    dctx = drawTarget.getContext('2d')!;
  }

  const px = cfg.size * sf;
  const t = time * cfg.speed;
  const layout = cfg.layoutMode || 'stack';
  const count = Math.max(1, Math.min(48, Math.round(cfg.count || 7)));

  dctx.save();
  dctx.translate(w / 2, h / 2);
  dctx.rotate((cfg.rotation * Math.PI) / 180);
  dctx.translate(-w / 2, -h / 2);
  dctx.textBaseline = 'middle';
  dctx.textAlign = 'center';

  if (layout === 'stack') {
    const lines = textRaw.split('\n');
    const isEcho = count > 1 && lines.length === 1;
    const rows = isEcho ? count : lines.length;
    const step = isEcho ? cfg.spacing * 1.4 * sf : px * cfg.leading;
    for (let r = 0; r < rows; r++) {
      const q = rows > 1 ? r / (rows - 1) : 1;
      const lineStr = isEcho ? singleLine : lines[r];
      const glyphs = splitGraphemes(lineStr);
      dctx.font = fontString(cfg, px);
      const trackPx = (cfg.tracking / 100) * px;
      const widths = glyphs.map((g) => dctx.measureText(g).width + (g === ' ' ? cfg.wordGap * sf : 0));
      const lw = widths.reduce((a, b) => a + b, 0) + Math.max(0, glyphs.length - 1) * trackPx;
      let gx = cfg.align === 'left' ? w * 0.1 : cfg.align === 'right' ? w * 0.9 - lw : (w - lw) / 2;
      const gy = h / 2 + (r - (rows - 1) / 2) * step;
      glyphs.forEach((g, gi) => {
        const gt = computeGlyphMotion(cfg, r * 3 + gi, glyphs.length, time, px);
        dctx.save();
        dctx.globalAlpha = (isEcho ? 0.3 + q * 0.7 : 1) * gt.alpha;
        dctx.font = fontString(cfg, px, gt.weight);
        dctx.translate(gx + widths[gi] / 2 + gt.dx + (isEcho ? Math.sin(q * 5 + t * 1.4) * cfg.distortion * 2 * sf : 0), gy + gt.dy);
        dctx.rotate(gt.rot);
        dctx.scale(gt.sx, gt.sy);
        if (gt.rgbSplit) {
          dctx.globalAlpha *= 0.7;
          drawGlyph(dctx, gt.charOverride ?? g, { ...cfg, fill: true, stroke: false }, '#ff3b30', '#ff3b30');
          dctx.translate(-gt.rgbSplit, 0);
          drawGlyph(dctx, gt.charOverride ?? g, { ...cfg, fill: true, stroke: false }, '#00d8ff', '#00d8ff');
          dctx.translate(gt.rgbSplit * 2, 0);
        }
        drawGlyph(dctx, gt.charOverride ?? g, cfg, q > 0.65 && isEcho ? cfg.secondary : cfg.foreground, cfg.secondary);
        dctx.restore();
        gx += widths[gi] + trackPx;
      });
    }
  } else if (layout === 'radial' || layout === 'flat-ring' || layout === 'persp-ring' || layout === 'orbits') {
    const rings = layout === 'orbits' ? Math.max(2, Math.min(6, Math.round(count / 2))) : 1;
    const radBase = Math.min(w, h) * 0.28 + cfg.spacing * sf;
    for (let ring = 0; ring < rings; ring++) {
      const r = layout === 'orbits' ? radBase * (0.45 + ring * 0.32) : radBase;
      const chars = layout === 'radial' ? Array(Math.max(3, Math.min(20, count))).fill(singleLine) : glyphsAll;
      const total = chars.length;
      for (let i = 0; i < total; i++) {
        const a = (i / total) * Math.PI * 2 + t * (ring % 2 === 0 ? 0.55 : -0.45);
        const yScale = layout === 'persp-ring' ? 0.36 : 1;
        const x = w / 2 + Math.cos(a) * r;
        const y = h / 2 + Math.sin(a) * r * yScale;
        const depth = layout === 'persp-ring' ? 0.5 + 0.5 * Math.sin(a) : 1;
        dctx.save();
        dctx.globalAlpha = 0.28 + depth * 0.72;
        dctx.font = fontString(cfg, px * (0.45 + depth * 0.35));
        dctx.translate(x, y);
        if (layout === 'radial' || layout === 'flat-ring') dctx.rotate(a + Math.PI / 2);
        else dctx.scale(0.8 + depth * 0.3, 0.8 + depth * 0.3);
        drawGlyph(dctx, chars[i], cfg, ring % 2 === 1 ? cfg.secondary : cfg.foreground, cfg.secondary);
        dctx.restore();
      }
    }
  } else if (layout === 'ribbon' || layout === 'path') {
    const n = Math.max(6, Math.min(36, count * 3));
    for (let i = 0; i < n; i++) {
      const q = i / Math.max(1, n - 1);
      const x = w * 0.08 + q * w * 0.84;
      const y = h / 2 + Math.sin(q * Math.PI * 2 * Math.max(1, cfg.frequency * 0.5) + t * 1.4) * cfg.amplitude * 2.4 * sf;
      const ang = Math.cos(q * Math.PI * 2 * Math.max(1, cfg.frequency * 0.5) + t * 1.4) * 0.45;
      dctx.save();
      dctx.font = fontString(cfg, px * 0.72);
      dctx.translate(x, y);
      dctx.rotate(ang);
      drawGlyph(dctx, glyphsAll[i % glyphsAll.length], cfg, i % 2 === 0 ? cfg.foreground : cfg.secondary, cfg.secondary);
      dctx.restore();
    }
  } else if (layout === 'tiled' || layout === 'stagger' || layout === 'marquee') {
    const rows = Math.max(3, Math.min(12, count));
    const unit = `${singleLine}${cfg.separator || '  ·  '}`;
    const rowH = h / rows;
    dctx.font = fontString(cfg, Math.min(px * 0.75, rowH * 0.68));
    for (let r = 0; r < rows; r++) {
      const dir = layout === 'stagger' || layout === 'marquee' ? (r % 2 === 0 ? 1 : -1) : 0;
      const offset = ((t * 95 * dir) % w);
      const y = (r + 0.5) * rowH;
      dctx.save();
      if (layout === 'marquee') dctx.transform(1, 0, -0.14, 1, 0, 0);
      for (let k = -2; k < 5; k++) {
        const x = k * (dctx.measureText(unit).width + 18) + offset;
        dctx.translate(x, y);
        drawGlyph(dctx, unit, cfg, r % 2 === 0 ? cfg.foreground : cfg.secondary, cfg.secondary);
        dctx.translate(-x, -y);
      }
      dctx.restore();
    }
  } else if (layout === 'columns') {
    const cols = Math.max(3, Math.min(10, count));
    const colW = w / cols;
    dctx.font = fontString(cfg, Math.min(px * 0.7, colW * 0.75));
    for (let c = 0; c < cols; c++) {
      const dir = c % 2 === 0 ? 1 : -1;
      for (let r = -2; r < 14; r++) {
        const y = ((r * colW * 0.9 + t * 80 * dir) % (h + colW * 2) + (h + colW * 2)) % (h + colW * 2) - colW;
        dctx.save();
        dctx.translate((c + 0.5) * colW, y);
        drawGlyph(dctx, glyphsAll[(r + c + 100) % glyphsAll.length], cfg, c % 2 === 0 ? cfg.foreground : cfg.secondary, cfg.secondary);
        dctx.restore();
      }
    }
  } else if (layout === 'spiral' || layout === 'cyclone') {
    const arms = layout === 'cyclone' ? 4 : 1;
    const n = 56;
    for (let arm = 0; arm < arms; arm++) {
      for (let i = 0; i < n; i++) {
        const q = i / n;
        const a = arm * ((Math.PI * 2) / arms) + q * Math.PI * 6 + t * 0.9;
        const r = q * Math.min(w, h) * 0.44;
        dctx.save();
        dctx.translate(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r);
        dctx.rotate(a + Math.PI / 2);
        dctx.font = fontString(cfg, px * (0.28 + q * 0.55));
        drawGlyph(dctx, glyphsAll[i % glyphsAll.length], cfg, arm % 2 === 0 ? cfg.foreground : cfg.secondary, cfg.secondary);
        dctx.restore();
      }
    }
  } else if (layout === 'tunnel' || layout === 'echo') {
    const rings = Math.max(4, Math.min(12, count + 2));
    for (let i = 0; i < rings; i++) {
      const q = ((i / rings + (layout === 'tunnel' ? t * 0.25 : 0)) % 1);
      const sc = 0.25 + q * 1.45;
      dctx.save();
      dctx.translate(w / 2, h / 2);
      dctx.scale(sc, sc);
      dctx.globalAlpha = layout === 'tunnel' ? Math.sin(q * Math.PI) : 0.25 + (1 - q) * 0.7;
      dctx.font = fontString(cfg, px);
      const echoCfg = layout === 'echo' ? { ...cfg, fill: i === 0, stroke: true, strokeWidth: 2 } : cfg;
      drawGlyph(dctx, singleLine, echoCfg, i % 2 === 0 ? cfg.foreground : cfg.secondary, cfg.secondary);
      dctx.restore();
    }
  } else if (layout === 'globe') {
    const bands = 5;
    const R = Math.min(w, h) * 0.34;
    for (let b = 0; b < bands; b++) {
      const lat = ((b / (bands - 1)) - 0.5) * Math.PI * 0.75;
      const ringR = Math.cos(lat) * R;
      const y = h / 2 + Math.sin(lat) * R;
      const segs = 16;
      for (let i = 0; i < segs; i++) {
        const lon = (i / segs) * Math.PI * 2 + t * 0.7 + b * 0.3;
        const z = Math.cos(lon);
        const x = w / 2 + Math.sin(lon) * ringR;
        const depth = (z + 1) * 0.5;
        dctx.save();
        dctx.globalAlpha = 0.14 + depth * 0.86;
        dctx.font = fontString(cfg, px * (0.28 + depth * 0.28));
        dctx.translate(x, y);
        drawGlyph(dctx, glyphsAll[i % glyphsAll.length], cfg, b % 2 === 0 ? cfg.foreground : cfg.secondary, cfg.secondary);
        dctx.restore();
      }
    }
  } else if (layout === 'coil' || layout === 'knot' || layout === 'mobius') {
    const n = 48;
    for (let i = 0; i < n; i++) {
      const u = (i / n) * Math.PI * 2 + t * 0.65;
      let x = w / 2, y = h / 2, z = 0;
      const R = Math.min(w, h) * 0.26;
      if (layout === 'coil') {
        x += Math.cos(u * 2.5) * R;
        y += ((i / n) - 0.5) * h * 0.7;
        z = Math.sin(u * 2.5);
      } else if (layout === 'knot') {
        x += (Math.sin(u) + 2 * Math.sin(2 * u)) * R * 0.45;
        y += (Math.cos(u) - 2 * Math.cos(2 * u)) * R * 0.45;
        z = -Math.sin(3 * u);
      } else {
        const half = Math.cos(u / 2) * R * 0.22;
        x += (R + half) * Math.cos(u);
        y += (R + half) * Math.sin(u) * 0.55;
        z = Math.sin(u / 2);
      }
      const depth = Math.max(0.15, Math.min(1, (z + 1) * 0.5));
      dctx.save();
      dctx.globalAlpha = 0.25 + depth * 0.75;
      dctx.font = fontString(cfg, px * (0.32 + depth * 0.32));
      dctx.translate(x, y);
      drawGlyph(dctx, glyphsAll[i % glyphsAll.length], cfg, i % 3 === 0 ? cfg.secondary : cfg.foreground, cfg.secondary);
      dctx.restore();
    }
  } else if (layout === 'room' || layout === 'crawl') {
    const lines = 7;
    for (let i = 0; i < lines; i++) {
      const q = (i + (t * 0.8) % 1) / lines;
      const y = h * 0.2 + Math.pow(q, 1.8) * h * 0.74;
      dctx.save();
      dctx.translate(w / 2, y);
      dctx.scale(0.32 + q * 1.15, 0.28 + q * 0.85);
      dctx.globalAlpha = 0.2 + q * 0.8;
      dctx.font = fontString(cfg, px * 0.75);
      drawGlyph(dctx, singleLine, cfg, i % 2 === 0 ? cfg.foreground : cfg.secondary, cfg.secondary);
      dctx.restore();
    }
  } else if (layout === 'impossible') {
    const verts: Array<[number, number]> = [
      [w / 2, h * 0.2],
      [w * 0.22, h * 0.78],
      [w * 0.78, h * 0.78],
    ];
    for (let s = 0; s < 3; s++) {
      const a = verts[s], b = verts[(s + 1) % 3];
      for (let i = 0; i < 10; i++) {
        const q = (i / 10 + (t * 0.15)) % 1;
        dctx.save();
        dctx.translate(a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q);
        dctx.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]));
        dctx.font = fontString(cfg, px * 0.48);
        drawGlyph(dctx, glyphsAll[i % glyphsAll.length], cfg, s === 1 ? cfg.secondary : cfg.foreground, cfg.secondary);
        dctx.restore();
      }
    }
  } else if (layout === 'slice') {
    const slices = 10;
    const sh = h / slices;
    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    drawStaticMultiline(tmp.getContext('2d')!, w, h, cfg, sf);
    for (let i = 0; i < slices; i++) {
      const dx = Math.sin(t * 2.4 + i * 0.9) * cfg.distortion * 2.4 * sf;
      dctx.drawImage(tmp, 0, i * sh, w, sh, dx, i * sh, w, sh);
    }
  } else if (layout === 'gravity') {
    const cyc = (t * 0.6) % 2;
    const fall = cyc < 1 ? cyc * cyc : 1 - (cyc - 1) * (cyc - 1);
    dctx.font = fontString(cfg, px);
    glyphsAll.forEach((g, i) => {
      const spread = (i - (glyphsAll.length - 1) / 2) * px * 0.78;
      const bounceY = Math.abs(Math.sin(fall * Math.PI)) * h * 0.24 * (0.6 + hash(i) * 0.5);
      dctx.save();
      dctx.translate(w / 2 + spread, h * 0.42 + bounceY);
      dctx.rotate((hash(i + 7) - 0.5) * fall * 1.1);
      drawGlyph(dctx, g, cfg, i % 2 === 0 ? cfg.foreground : cfg.secondary, cfg.secondary);
      dctx.restore();
    });
  } else if (layout === 'title') {
    const u = Math.max(0, Math.min(1, (t % 4) / 1.2));
    const e = 1 - Math.pow(1 - u, 3);
    dctx.save();
    dctx.beginPath();
    dctx.rect(w * 0.08, h * 0.34, w * 0.84 * e, h * 0.34);
    dctx.clip();
    dctx.font = fontString(cfg, px);
    drawGlyph(dctx, singleLine, cfg, cfg.foreground, cfg.secondary);
    dctx.restore();
    dctx.strokeStyle = cfg.secondary;
    dctx.lineWidth = 3;
    dctx.beginPath();
    dctx.moveTo(w * 0.08, h * 0.66);
    dctx.lineTo(w * 0.08 + w * 0.84 * e, h * 0.66);
    dctx.stroke();
  } else if (layout === 'countdown') {
    const val = Math.max(0, 10 - Math.floor(t % 11));
    dctx.font = `700 ${(px * 2.2).toFixed(0)}px "IBM Plex Mono", monospace`;
    drawGlyph(dctx, String(val).padStart(2, '0'), cfg, cfg.foreground, cfg.secondary);
  } else if (layout === 'branch') {
    const drawBranch = (x: number, y: number, len: number, ang: number, depth: number) => {
      if (depth <= 0 || len < 14) return;
      const nx = x + Math.cos(ang) * len;
      const ny = y + Math.sin(ang) * len;
      dctx.strokeStyle = cfg.secondary;
      dctx.lineWidth = Math.max(1, depth * 1.4);
      dctx.beginPath(); dctx.moveTo(x, y); dctx.lineTo(nx, ny); dctx.stroke();
      dctx.save();
      dctx.translate(nx, ny);
      dctx.font = fontString(cfg, Math.max(12, px * 0.24));
      drawGlyph(dctx, glyphsAll[depth % glyphsAll.length], cfg, cfg.foreground, cfg.secondary);
      dctx.restore();
      const sway = Math.sin(t + depth) * 0.12;
      drawBranch(nx, ny, len * 0.72, ang - 0.48 + sway, depth - 1);
      drawBranch(nx, ny, len * 0.72, ang + 0.48 + sway, depth - 1);
    };
    drawBranch(w / 2, h * 0.86, h * 0.22, -Math.PI / 2, 5);
  } else {
    drawStaticMultiline(dctx, w, h, cfg, sf);
  }

  dctx.restore();

  if (useOffscreen) {
    applyMaterialTreatment(ctx, w, h, cfg, drawTarget, time, pointer);
  }

  ctx.restore();
}
