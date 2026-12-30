/**
 * Strict allowlist SVG sanitizer for uploaded files, pasted SVG markup,
 * and logo/glyph substitute imports. Removes active content, script tags,
 * event handlers, foreignObject, and external references.
 */

const ALLOWED_TAGS = new Set([
  'svg',
  'g',
  'path',
  'circle',
  'ellipse',
  'rect',
  'line',
  'polyline',
  'polygon',
  'defs',
  'clippath',
  'mask',
  'lineargradient',
  'radialgradient',
  'stop',
  'use',
  'title',
  'desc',
]);

const ALLOWED_ATTRS = new Set([
  'xmlns',
  'viewbox',
  'width',
  'height',
  'preserveaspectratio',
  'id',
  'd',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'points',
  'transform',
  'fill',
  'fill-rule',
  'fill-opacity',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-miterlimit',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-opacity',
  'opacity',
  'clip-path',
  'clip-rule',
  'mask',
  'offset',
  'stop-color',
  'stop-opacity',
  'gradientunits',
  'gradienttransform',
  'spreadmethod',
  'fx',
  'fy',
  'href',
  'xlink:href',
  'vector-effect',
]);

export interface SanitizedSvgResult {
  svg: string;
  width: number;
  height: number;
  viewBox: string;
  removedCount: number;
  warnings: string[];
}

const MAX_SVG_BYTES = 2 * 1024 * 1024;
const MAX_DIMENSION = 4096;

function isSafeAttrValue(name: string, value: string): boolean {
  const lower = value.toLowerCase().trim();
  if (lower.includes('javascript:') || lower.includes('vbscript:') || lower.includes('data:text/html')) {
    return false;
  }
  if (name === 'href' || name === 'xlink:href') {
    // Allow internal fragment references only (#id)
    return value.trim().startsWith('#');
  }
  if (lower.includes('url(')) {
    // Only allow internal fragment url(#id)
    const urls = [...lower.matchAll(/url\s*\(([^)]*)\)/g)];
    return urls.every((m) => {
      const ref = m[1].replace(/['"]/g, '').trim();
      return ref.startsWith('#');
    });
  }
  return true;
}

export function sanitizeSvg(raw: string): SanitizedSvgResult {
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new Error('SVG input is empty.');
  }
  if (raw.length > MAX_SVG_BYTES) {
    throw new Error('SVG exceeds the 2 MB size cap.');
  }

  // Strip XML processing instructions / DOCTYPE / entity declarations
  const cleaned = raw
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<!ENTITY[\s\S]*?>/gi, '')
    .replace(/<\?xml[\s\S]*?\?>/gi, '');

  const warnings: string[] = [];
  let removedCount = 0;

  // Browser DOMParser path
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(cleaned, 'image/svg+xml');
    const parseErr = doc.querySelector('parsererror');
    if (parseErr) {
      throw new Error('Invalid SVG XML syntax.');
    }
    const root = doc.documentElement;
    if (!root || root.tagName.toLowerCase() !== 'svg') {
      throw new Error('Root element must be <svg>.');
    }

    const walk = (el: Element) => {
      const children = Array.from(el.children);
      for (const child of children) {
        const tag = child.tagName.toLowerCase();
        if (!ALLOWED_TAGS.has(tag)) {
          child.remove();
          removedCount++;
          continue;
        }
        const attrs = Array.from(child.attributes);
        for (const attr of attrs) {
          const name = attr.name.toLowerCase();
          if (name.startsWith('on') || !ALLOWED_ATTRS.has(name) || !isSafeAttrValue(name, attr.value)) {
            child.removeAttribute(attr.name);
            removedCount++;
          }
        }
        walk(child);
      }
    };

    // Sanitize root attributes
    for (const attr of Array.from(root.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on') || !ALLOWED_ATTRS.has(name) || !isSafeAttrValue(name, attr.value)) {
        root.removeAttribute(attr.name);
        removedCount++;
      }
    }
    walk(root);

    root.setAttribute('xmlns', 'http://www.w3.org/2000/svg');

    let vb = root.getAttribute('viewBox') || '';
    let w = parseFloat(root.getAttribute('width') || '0');
    let h = parseFloat(root.getAttribute('height') || '0');
    if (vb) {
      const parts = vb.split(/[\s,]+/).map(Number);
      if (parts.length === 4 && parts.every(Number.isFinite) && parts[2] > 0 && parts[3] > 0) {
        if (!w || !Number.isFinite(w)) w = parts[2];
        if (!h || !Number.isFinite(h)) h = parts[3];
      }
    }
    w = Math.max(1, Math.min(MAX_DIMENSION, w || 512));
    h = Math.max(1, Math.min(MAX_DIMENSION, h || 512));
    if (!vb) {
      vb = `0 0 ${w} ${h}`;
      root.setAttribute('viewBox', vb);
    }
    root.setAttribute('width', String(Math.round(w)));
    root.setAttribute('height', String(Math.round(h)));

    if (removedCount > 0) {
      warnings.push(`Removed ${removedCount} disallowed element(s) or attribute(s).`);
    }
    return {
      svg: new XMLSerializer().serializeToString(root),
      width: Math.round(w),
      height: Math.round(h),
      viewBox: vb,
      removedCount,
      warnings,
    };
  }

  // Minimal non-DOM fallback (unit-test node env)
  const stripped = cleaned
    .replace(/<script[\s\S]*?<\/script>/gi, () => { removedCount++; return ''; })
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, () => { removedCount++; return ''; })
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, () => { removedCount++; return ''; })
    .replace(/<image\b[^>]*\/?>/gi, () => { removedCount++; return ''; })
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, () => { removedCount++; return ''; })
    .replace(/\s(?:xlink:)?href\s*=\s*(?:"(?!#)[^"]*"|'(?!#)[^']*')/gi, () => { removedCount++; return ''; })
    .replace(/javascript:/gi, () => { removedCount++; return ''; });

  if (!/<svg\b/i.test(stripped)) {
    throw new Error('Root element must be <svg>.');
  }
  const vbMatch = stripped.match(/viewBox\s*=\s*["']([^"']+)["']/i);
  const wMatch = stripped.match(/\bwidth\s*=\s*["']([\d.]+)/i);
  const hMatch = stripped.match(/\bheight\s*=\s*["']([\d.]+)/i);
  const parts = vbMatch ? vbMatch[1].split(/[\s,]+/).map(Number) : [];
  const w = Math.max(1, Math.min(MAX_DIMENSION, Number(wMatch?.[1] || parts[2] || 512)));
  const h = Math.max(1, Math.min(MAX_DIMENSION, Number(hMatch?.[1] || parts[3] || 512)));
  const viewBox = vbMatch?.[1] ?? `0 0 ${w} ${h}`;
  if (removedCount > 0) warnings.push(`Removed ${removedCount} disallowed element(s) or attribute(s).`);
  return { svg: stripped.trim(), width: Math.round(w), height: Math.round(h), viewBox, removedCount, warnings };
}

/** Apply tint or preserve original SVG colors by replacing non-none fills/strokes. */
export function tintSvg(svg: string, color: string): string {
  return svg
    .replace(/fill="(?!none|url\(#)[^"]*"/gi, `fill="${color}"`)
    .replace(/stroke="(?!none|url\(#)[^"]*"/gi, `stroke="${color}"`)
    .replace(/<svg\b([^>]*)>/i, (_, attrs: string) =>
      /fill=/.test(attrs) ? `<svg${attrs}>` : `<svg${attrs} fill="${color}">`
    );
}
