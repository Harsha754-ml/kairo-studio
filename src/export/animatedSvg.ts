/**
 * Declarative SMIL Animated SVG exporter for pure-vector scenes.
 * Validates clean XML output with zero embedded raster images.
 */
import type { Params } from '../model';
import { loadRenderer } from '../renderer';

export async function buildAnimatedSvg(opts: {
  params: Params;
  width: number;
  height: number;
  duration: number;
  fps: number;
  samples?: number;
  background: string | null;
  fit?: 'fit' | 'fill' | 'stretch';
}): Promise<string> {
  const draw = await loadRenderer(opts.params.tool);
  const sampleCount = Math.max(4, Math.min(24, opts.samples ?? 12));
  const dur = Math.max(0.5, opts.duration);
  const par = opts.fit === 'stretch' ? 'none' : opts.fit === 'fill' ? 'xMidYMid slice' : 'xMidYMid meet';

  const frames: string[] = [];
  for (let i = 0; i < sampleCount; i++) {
    const t = (i / sampleCount) * dur * (opts.params.speed || 1);
    const svg = draw({ ...opts.params, transparent: true }, t);
    if (/<image\b/i.test(svg)) {
      throw new Error('Selected scene contains raster elements and cannot export as pure animated SVG.');
    }
    const inner = svg
      .replace(/^[\s\S]*?<svg\b[^>]*>/i, '')
      .replace(/<\/svg>\s*$/i, '');
    const keyTimesStart = i / sampleCount;
    const keyTimesEnd = (i + 1) / sampleCount;
    const values = Array.from({ length: sampleCount + 1 }, (_, k) =>
      k === i || (i === 0 && k === sampleCount) ? '1' : '0'
    ).join(';');
    const kt = Array.from({ length: sampleCount + 1 }, (_, k) =>
      (k / sampleCount).toFixed(4)
    ).join(';');
    frames.push(
      `<g opacity="${i === 0 ? '1' : '0'}" data-frame="${i}" data-t="${keyTimesStart.toFixed(3)}-${keyTimesEnd.toFixed(3)}">${inner}<animate attributeName="opacity" values="${values}" keyTimes="${kt}" dur="${dur.toFixed(2)}s" calcMode="discrete" repeatCount="indefinite"/></g>`
    );
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${opts.width}" height="${opts.height}" viewBox="0 0 ${opts.width} ${opts.height}" preserveAspectRatio="${par}">${
    opts.background ? `<rect width="100%" height="100%" fill="${opts.background}"/>` : ''
  }<svg width="${opts.width}" height="${opts.height}" viewBox="0 0 1000 1000" preserveAspectRatio="${par}">${frames.join('')}</svg></svg>`;
}
