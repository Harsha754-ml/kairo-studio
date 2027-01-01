/**
 * Shared framing math and periodic-loop validation used identically by
 * Export Studio preview, immediate Download, and Render Queue jobs.
 */
import type { CompositorSceneInput } from '../engine/compositor';
import { getToolInfo } from '../registry';

export type FitMode = 'fit' | 'fill' | 'stretch';

export interface DrawRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Compute destination draw rectangle for placing a `(srcW × srcH)` source
 * inside a `(dstW × dstH)` frame under `fit` / `fill` / `stretch`.
 */
export function computeFramedRect(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  fit: FitMode
): DrawRect {
  const sw = Math.max(1, srcW);
  const sh = Math.max(1, srcH);
  const dw = Math.max(1, dstW);
  const dh = Math.max(1, dstH);

  if (fit === 'stretch') {
    return { x: 0, y: 0, w: dw, h: dh };
  }
  const scale = fit === 'fill' ? Math.max(dw / sw, dh / sh) : Math.min(dw / sw, dh / sh);
  const w = sw * scale;
  const h = sh * scale;
  return {
    x: (dw - w) / 2,
    y: (dh - h) / 2,
    w,
    h,
  };
}

/**
 * Draw `source` onto `ctx` (target size `dstW × dstH`) using shared `fit` math.
 * Clips cleanly to target bounds so `fill` crops without overflowing or distorting.
 */
export function drawWithFraming(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  fit: FitMode
): DrawRect {
  const rect = computeFramedRect(srcW, srcH, dstW, dstH, fit);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, dstW, dstH);
  ctx.clip();
  ctx.drawImage(source, rect.x, rect.y, rect.w, rect.h);
  ctx.restore();
  return rect;
}

/** Map FitMode to CSS object-fit for preview parity. */
export function fitModeToObjectFit(fit: FitMode): 'contain' | 'cover' | 'fill' {
  if (fit === 'fill') return 'cover';
  if (fit === 'stretch') return 'fill';
  return 'contain';
}

/**
 * Honest periodic-loop eligibility check.
 * Only returns true when every visible layer is a deterministic, stateless periodic
 * engine (or pure static layer) with no unverified stateful simulations or non-integer
 * cycle modifiers.
 */
export function isSceneVerifiedPeriodic(
  scene: CompositorSceneInput | null | undefined,
  rangeStart: number,
  rangeEnd: number
): boolean {
  if (!scene || !Number.isFinite(rangeStart) || !Number.isFinite(rangeEnd) || rangeEnd <= rangeStart) {
    return false;
  }
  const visible = scene.layers.filter((l) => l.enabled && l.opacity > 0.001);
  if (visible.length === 0) return false;

  const span = rangeEnd - rangeStart;
  return visible.every((l) => {
    const kind = l.kind ?? 'engine';
    if (kind === 'media' || kind === 'adjustment') return true;
    if (kind === 'type') return false; // kinetic type periods vary per layout mode
    if (kind === 'shape' || kind === 'background') return true;
    const info = getToolInfo(l.engineId);
    if (!info.caps.periodicLoop) return false;
    // Keyframe tracks must match endpoints before claiming verified periodic
    if (l.keyframes && l.keyframes.length > 0) return false;
    if (l.modifiers && l.modifiers.some((m) => m.enabled && Math.abs((span * m.speed * m.frequency) % 1) > 0.02)) {
      return false;
    }
    const speed = l.params.speed ?? 1;
    return speed === 0 || Number.isFinite(speed);
  });
}

/** Format-specific safety limits checked before allocating buffers. */
export const EXPORT_LIMITS = {
  maxPixels: 16_777_216,
  maxDimension: 4096,
  gif: { maxFrames: 150, maxDimension: 1024 },
  sequence: { maxFrames: 120, maxDimension: 2048, maxZipBytes: 120 * 1024 * 1024 },
  animatedSvg: { maxSamples: 60, maxDuration: 60 },
  video: { maxDuration: 600 },
} as const;
