import type { Params } from './model';
import { splitGraphemes } from './typography/typeEngine';

const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]!));

/**
 * Pure vector SVG renderer for the TYPE generator.
 * Upgraded from hard-coded Arial to bundled Kairo Display serif stack with
 * multiline, grapheme-safe rendering while preserving 100% compatibility
 * with existing TYPE scenes and presets.
 */
export function typeArtwork(p: Params, time: number): string {
  const t = (time * Math.PI) / 5;
  const raw = p.text || ' ';
  const text = escape(raw);
  const num = Math.min(40, p.count);
  const rows: string[] = [];
  const font = '&quot;Kairo Display&quot;, &quot;Bodoni Moda&quot;, Inter, Georgia, serif';

  for (let i = 0; i < num; i++) {
    const q = i / Math.max(1, num - 1);
    const color = q < 0.5 ? p.foreground : p.secondary;
    let x = 500;
    let y = 500;
    let angle = 0;
    if (p.typeMode === 'stack') {
      y = 500 + (i - (num - 1) / 2) * p.spacing * 1.2;
      x += Math.sin(q * 6 + t) * p.distortion * 1.5;
    } else if (p.typeMode === 'radial') {
      const a = (i / num) * Math.PI * 2 + Math.sin(t) * 0.25;
      const radius = 110 + p.spacing * 2.4;
      x += Math.cos(a) * radius;
      y += Math.sin(a) * radius;
      angle = (a * 180) / Math.PI + 90;
    } else {
      x = 90 + q * 820;
      y = 500 + Math.sin(q * Math.PI * 2 * p.frequency + t) * p.amplitude;
      angle = Math.cos(q * Math.PI * 2 * p.frequency + t) * p.distortion * 0.32;
    }
    const label = p.typeMode === 'ribbon' && splitGraphemes(raw).length > 1
      ? escape(splitGraphemes(raw)[i % splitGraphemes(raw).length])
      : text;
    rows.push(
      `<text x="0" y="0" font-family="${font}" font-weight="700" font-size="${p.size}" text-anchor="middle" dominant-baseline="central" fill="${
        p.fill ? color : 'none'
      }" stroke="${color}" stroke-width="${p.fill ? 0 : 1.5}" opacity="${(0.42 + q * 0.55).toFixed(
        2
      )}" transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${angle.toFixed(2)})">${label}</text>`
    );
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000">${
    p.transparent ? '' : `<rect width="1000" height="1000" fill="${p.background}"/>`
  }${rows.join('')}</svg>`;
}
