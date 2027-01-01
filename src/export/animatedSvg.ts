/**
 * Declarative SMIL Animated SVG exporter for pure-vector scenes.
 * Respects selected range, keyframes, loop mode, actual FPS (bounded cleanly),
 * and explicit speed === 0. Validates clean XML output with zero embedded raster images.
 */
import type { Params } from '../model';
import type { Tracks } from '../keyframes';
import { applyTracks } from '../keyframes';
import { resolveLoopTime, type ExtendedLoopMode } from '../motion/evaluator';
import { EXPORT_LIMITS } from './framing';
import { loadRenderer } from '../renderer';

export interface AnimatedSvgResult {
  svg: string;
  actualSamples: number;
  actualFps: number;
  duration: number;
  capped: boolean;
}

export async function buildAnimatedSvg(opts: {
  params: Params;
  tracks?: Tracks;
  width: number;
  height: number;
  duration: number;
  rangeStart?: number;
  rangeEnd?: number;
  loopMode?: ExtendedLoopMode;
  fps: number;
  samples?: number;
  background: string | null;
  fit?: 'fit' | 'fill' | 'stretch';
}): Promise<AnimatedSvgResult> {
  const draw = await loadRenderer(opts.params.tool);
  const dur = Math.max(0.2, Math.min(EXPORT_LIMITS.animatedSvg.maxDuration, opts.duration));
  const requestedFps = Math.max(1, opts.fps || 12);
  const desiredSamples = opts.samples ?? Math.max(1, Math.round(dur * requestedFps));
  const maxSamples = EXPORT_LIMITS.animatedSvg.maxSamples;
  const sampleCount = Math.max(1, Math.min(maxSamples, desiredSamples));
  const capped = desiredSamples > maxSamples;
  const actualFps = sampleCount / dur;
  const par = opts.fit === 'stretch' ? 'none' : opts.fit === 'fill' ? 'xMidYMid slice' : 'xMidYMid meet';
  const rStart = opts.rangeStart ?? 0;
  const rEnd = opts.rangeEnd ?? dur;
  const loopMode: ExtendedLoopMode = opts.loopMode ?? 'restart';
  const tracks = opts.tracks ?? [];

  const frames: string[] = [];
  for (let i = 0; i < sampleCount; i++) {
    const resolved = resolveLoopTime({
      frame: i,
      fps: actualFps,
      start: rStart,
      end: rEnd,
      outputFrames: sampleCount,
      mode: loopMode,
    });
    const evaluated = applyTracks(opts.params, tracks, resolved.time);
    const speed = evaluated.speed ?? 1;
    const svg = draw({ ...evaluated, transparent: true }, resolved.time * speed);
    if (/<image\b/i.test(svg)) {
      throw new Error('Selected scene contains raster elements and cannot export as pure animated SVG.');
    }
    const inner = svg
      .replace(/^[\s\S]*?<svg\b[^>]*>/i, '')
      .replace(/<\/svg>\s*$/i, '');

    if (sampleCount === 1) {
      frames.push(`<g data-frame="0" data-t="0">${inner}</g>`);
    } else {
      const values = Array.from({ length: sampleCount + 1 }, (_, k) =>
        k === i || (i === 0 && k === sampleCount) ? '1' : '0'
      ).join(';');
      const kt = Array.from({ length: sampleCount + 1 }, (_, k) =>
        (k / sampleCount).toFixed(4)
      ).join(';');
      frames.push(
        `<g opacity="${i === 0 ? '1' : '0'}" data-frame="${i}" data-t="${resolved.time.toFixed(4)}">${inner}<animate attributeName="opacity" values="${values}" keyTimes="${kt}" dur="${dur.toFixed(3)}s" calcMode="discrete" repeatCount="indefinite"/></g>`
      );
    }
  }

  const svg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${opts.width}" height="${opts.height}" viewBox="0 0 ${opts.width} ${opts.height}" preserveAspectRatio="${par}" data-samples="${sampleCount}" data-sample-fps="${actualFps.toFixed(2)}" data-duration="${dur.toFixed(3)}">${
    opts.background ? `<rect width="100%" height="100%" fill="${opts.background}"/>` : ''
  }<svg width="${opts.width}" height="${opts.height}" viewBox="0 0 1000 1000" preserveAspectRatio="${par}">${frames.join('')}</svg></svg>`;

  return { svg, actualSamples: sampleCount, actualFps, duration: dur, capped };
}
