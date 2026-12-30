/**
 * Kairo Typography Font Registry & OpenType fvar/outline inspector.
 * Supports bundled Kairo Display (Bodoni Moda OFL), system fallbacks,
 * and local WOFF/WOFF2/TTF/OTF font imports persisted in IndexedDB.
 */
import { assetId, listAssets, saveAsset, type StoredAsset } from '../assets/assetStore';

export interface FontAxis {
  tag: string; // e.g. 'wght', 'wdth', 'opsz', 'ital', 'slnt'
  name: string;
  min: number;
  def: number;
  max: number;
}

export interface FontDescriptor {
  id: string;
  family: string;
  label: string;
  category: 'Display' | 'Sans' | 'Serif' | 'Mono' | 'User';
  license: string;
  source: 'bundled' | 'system' | 'user';
  variable: boolean;
  axes: FontAxis[];
  outlineCapable: boolean;
  assetId?: string;
  note?: string;
}

export const AXIS_LABELS: Record<string, string> = {
  wght: 'Weight',
  wdth: 'Width',
  opsz: 'Optical size',
  ital: 'Italic',
  slnt: 'Slant',
  GRAD: 'Grade',
  CASL: 'Casual',
  MONO: 'Monospace',
  CRSV: 'Cursive',
  SOFT: 'Softness',
  WONK: 'Wonky',
};

export const BUILTIN_FONTS: FontDescriptor[] = [
  {
    id: 'kairo-display',
    family: '"Kairo Display", "Bodoni Moda", Georgia, serif',
    label: 'Kairo Display',
    category: 'Display',
    license: 'SIL OFL 1.1 (Bodoni Moda Project Authors)',
    source: 'bundled',
    variable: false,
    axes: [{ tag: 'wght', name: 'Weight', min: 400, def: 700, max: 900 }],
    outlineCapable: true,
    note: 'Bundled locally for reliable offline export.',
  },
  {
    id: 'inter',
    family: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    label: 'Inter / System Sans',
    category: 'Sans',
    license: 'SIL OFL 1.1 (when available) / OS fallback',
    source: 'system',
    variable: true,
    axes: [{ tag: 'wght', name: 'Weight', min: 100, def: 700, max: 900 }],
    outlineCapable: true,
  },
  {
    id: 'space-grotesk',
    family: '"Space Grotesk", Inter, system-ui, sans-serif',
    label: 'Space Grotesk',
    category: 'Display',
    license: 'SIL OFL 1.1 (Florian Karsten) / OS fallback',
    source: 'system',
    variable: true,
    axes: [{ tag: 'wght', name: 'Weight', min: 300, def: 700, max: 700 }],
    outlineCapable: true,
  },
  {
    id: 'ibm-plex-mono',
    family: '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    label: 'IBM Plex Mono',
    category: 'Mono',
    license: 'SIL OFL 1.1 (IBM) / OS fallback',
    source: 'system',
    variable: false,
    axes: [{ tag: 'wght', name: 'Weight', min: 300, def: 500, max: 700 }],
    outlineCapable: true,
  },
  {
    id: 'georgia',
    family: 'Georgia, "Times New Roman", serif',
    label: 'Georgia Serif',
    category: 'Serif',
    license: 'System font',
    source: 'system',
    variable: false,
    axes: [{ tag: 'wght', name: 'Weight', min: 400, def: 700, max: 700 }],
    outlineCapable: true,
  },
  {
    id: 'helvetica-neue',
    family: '"Helvetica Neue", Helvetica, Arial, sans-serif',
    label: 'Helvetica / Grotesque',
    category: 'Sans',
    license: 'System font',
    source: 'system',
    variable: false,
    axes: [{ tag: 'wght', name: 'Weight', min: 300, def: 700, max: 900 }],
    outlineCapable: true,
  },
  {
    id: 'system-ui',
    family: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    label: 'System UI (RTL/CJK/Emoji)',
    category: 'Sans',
    license: 'Operating system default',
    source: 'system',
    variable: true,
    axes: [{ tag: 'wght', name: 'Weight', min: 200, def: 600, max: 900 }],
    outlineCapable: false,
    note: 'Best coverage for accented, RTL, CJK, and emoji scripts via OS fallback.',
  },
];

/**
 * Inspect raw TrueType / OpenType binary bytes for real variable axes (fvar table)
 * and outline table presence (glyf / CFF / CFF2).
 * WOFF/WOFF2 are compressed wrappers; browser FontFace still renders them cleanly.
 */
export function inspectFontBinary(buffer: ArrayBuffer): {
  format: 'ttf' | 'otf' | 'woff' | 'woff2' | 'unknown';
  axes: FontAxis[];
  hasOutlines: boolean;
} {
  if (buffer.byteLength < 12) return { format: 'unknown', axes: [], hasOutlines: false };
  const view = new DataView(buffer);
  const sig = String.fromCharCode(
    view.getUint8(0),
    view.getUint8(1),
    view.getUint8(2),
    view.getUint8(3)
  );
  if (sig === 'wOFF') return { format: 'woff', axes: [], hasOutlines: false };
  if (sig === 'wOF2') return { format: 'woff2', axes: [], hasOutlines: false };

  const sfnt = view.getUint32(0, false);
  const isOtf = sig === 'OTTO';
  const isTtf = sfnt === 0x00010000 || sig === 'true';
  if (!isOtf && !isTtf) return { format: 'unknown', axes: [], hasOutlines: false };

  const numTables = view.getUint16(4, false);
  const tables = new Map<string, { offset: number; length: number }>();
  for (let i = 0; i < numTables; i++) {
    const rec = 12 + i * 16;
    if (rec + 16 > buffer.byteLength) break;
    const tag = String.fromCharCode(
      view.getUint8(rec),
      view.getUint8(rec + 1),
      view.getUint8(rec + 2),
      view.getUint8(rec + 3)
    );
    const offset = view.getUint32(rec + 8, false);
    const length = view.getUint32(rec + 12, false);
    tables.set(tag, { offset, length });
  }

  const hasOutlines = tables.has('glyf') || tables.has('CFF ') || tables.has('CFF2');
  const axes: FontAxis[] = [];
  const fvar = tables.get('fvar');
  if (fvar && fvar.offset + 16 <= buffer.byteLength) {
    const axesOffset = view.getUint16(fvar.offset + 4, false);
    const axisCount = view.getUint16(fvar.offset + 8, false);
    const axisSize = view.getUint16(fvar.offset + 10, false);
    const readFixed = (pos: number) => view.getInt32(pos, false) / 65536;

    for (let i = 0; i < Math.min(axisCount, 16); i++) {
      const pos = fvar.offset + axesOffset + i * axisSize;
      if (pos + 20 > buffer.byteLength) break;
      const tag = String.fromCharCode(
        view.getUint8(pos),
        view.getUint8(pos + 1),
        view.getUint8(pos + 2),
        view.getUint8(pos + 3)
      );
      const min = readFixed(pos + 4);
      const def = readFixed(pos + 8);
      const max = readFixed(pos + 12);
      axes.push({
        tag,
        name: AXIS_LABELS[tag] ?? tag,
        min: Number(min.toFixed(2)),
        def: Number(def.toFixed(2)),
        max: Number(max.toFixed(2)),
      });
    }
  }

  return { format: isOtf ? 'otf' : 'ttf', axes, hasOutlines };
}

export async function importLocalFont(file: File): Promise<FontDescriptor> {
  if (!/\.(woff2?|ttf|otf)$/i.test(file.name)) {
    throw new Error('Choose a WOFF, WOFF2, TTF, or OTF font file.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Font file exceeds the 10 MB limit.');
  }
  const buf = await file.arrayBuffer();
  const info = inspectFontBinary(buf);
  const cleanName = file.name.replace(/\.(woff2?|ttf|otf)$/i, '').replace(/[^\w\s-]+/g, '').trim() || 'User Font';
  const id = assetId();
  const familyName = `KairoUser_${cleanName.replace(/\s+/g, '_')}_${id.slice(-4)}`;

  if (typeof FontFace !== 'undefined') {
    const face = new FontFace(familyName, buf);
    await face.load();
    (document.fonts as unknown as { add?: (f: FontFace) => void }).add?.(face);
  }

  const axes: FontAxis[] =
    info.axes.length > 0
      ? info.axes
      : [{ tag: 'wght', name: 'Weight', min: 100, def: 400, max: 900 }];

  const asset: StoredAsset = {
    id,
    name: file.name,
    kind: 'font',
    mime: file.type || `font/${info.format === 'unknown' ? 'woff2' : info.format}`,
    blob: file,
    size: file.size,
    fontFamily: familyName,
    axes,
    createdAt: Date.now(),
  };
  await saveAsset(asset);

  return {
    id: `user-${id}`,
    family: `"${familyName}", sans-serif`,
    label: cleanName,
    category: 'User',
    license: 'User-provided local font (verify license before redistributing)',
    source: 'user',
    variable: info.axes.length > 0,
    axes,
    outlineCapable: info.hasOutlines,
    assetId: id,
    note:
      info.format === 'woff' || info.format === 'woff2'
        ? 'Loaded locally. Compressed WOFF/WOFF2 axis metadata uses standard weight slider unless unpacked.'
        : info.axes.length > 0
        ? `Variable font (${info.axes.map((a) => a.tag).join(', ')}) detected.`
        : 'Static font loaded locally.',
  };
}

export async function listUserFonts(): Promise<FontDescriptor[]> {
  try {
    const assets = await listAssets();
    return assets
      .filter((a) => a.kind === 'font' && a.fontFamily)
      .map((a) => ({
        id: `user-${a.id}`,
        family: `"${a.fontFamily}", sans-serif`,
        label: a.name.replace(/\.(woff2?|ttf|otf)$/i, ''),
        category: 'User' as const,
        license: 'User-provided local font',
        source: 'user' as const,
        variable: (a.axes?.length ?? 0) > 1 || (a.axes?.[0]?.tag !== 'wght' && (a.axes?.length ?? 0) > 0),
        axes: a.axes ?? [{ tag: 'wght', name: 'Weight', min: 100, def: 400, max: 900 }],
        outlineCapable: true,
        assetId: a.id,
      }));
  } catch {
    return [];
  }
}

export function resolveFontFamily(fontId: string, userFonts: FontDescriptor[] = []): FontDescriptor {
  return (
    userFonts.find((f) => f.id === fontId || f.family === fontId) ??
    BUILTIN_FONTS.find((f) => f.id === fontId || f.family === fontId) ??
    BUILTIN_FONTS[0]
  );
}
