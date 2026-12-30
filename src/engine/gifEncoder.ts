/**
 * Zero-dependency pure TypeScript GIF89a animated encoder.
 * Uses 216-color uniform cube + grayscale / adaptive quantization via nearest RGB
 * and standard variable-code LZW compression for reliable looping GIF exports.
 */

function writeString(buf: number[], s: string) {
  for (let i = 0; i < s.length; i++) buf.push(s.charCodeAt(i));
}

function writeUint16(buf: number[], v: number) {
  buf.push(v & 0xff, (v >> 8) & 0xff);
}

/** Build a crisp 256-entry palette tailored to the sampled frame data (popularity + 6×6×6 fallback). */
function buildPalette(frames: Uint8ClampedArray[]): { palette: Uint8Array; mapPixel: (r: number, g: number, b: number) => number } {
  const counts = new Map<number, { r: number; g: number; b: number; n: number }>();
  const sampleStep = Math.max(1, Math.floor((frames[0]?.length || 4) / 4 / 8000));
  for (const data of frames) {
    for (let i = 0; i < data.length; i += 4 * sampleStep) {
      const r = data[i] & 0xf8;
      const g = data[i + 1] & 0xf8;
      const b = data[i + 2] & 0xf8;
      const key = (r << 16) | (g << 8) | b;
      const entry = counts.get(key);
      if (entry) entry.n++;
      else counts.set(key, { r: data[i], g: data[i + 1], b: data[i + 2], n: 1 });
    }
  }

  const top = [...counts.values()].sort((a, b) => b.n - a.n).slice(0, 256);
  const palette = new Uint8Array(256 * 3);
  for (let i = 0; i < top.length; i++) {
    palette[i * 3] = top[i].r;
    palette[i * 3 + 1] = top[i].g;
    palette[i * 3 + 2] = top[i].b;
  }
  // Fill remaining slots with uniform grays if fewer than 256 unique colors
  for (let i = top.length; i < 256; i++) {
    const v = Math.round(((i - top.length) / Math.max(1, 256 - top.length)) * 255);
    palette[i * 3] = v;
    palette[i * 3 + 1] = v;
    palette[i * 3 + 2] = v;
  }

  const cache = new Map<number, number>();
  const usedLen = Math.max(2, top.length);
  const mapPixel = (r: number, g: number, b: number) => {
    const key = ((r & 0xf8) << 16) | ((g & 0xf8) << 8) | (b & 0xf8);
    const hit = cache.get(key);
    if (hit !== undefined) return hit;
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < usedLen; i++) {
      const dr = r - palette[i * 3];
      const dg = g - palette[i * 3 + 1];
      const db = b - palette[i * 3 + 2];
      const d = dr * dr * 0.299 + dg * dg * 0.587 + db * db * 0.114;
      if (d < bestDist) {
        bestDist = d;
        best = i;
        if (d < 4) break;
      }
    }
    if (cache.size < 32768) cache.set(key, best);
    return best;
  };
  return { palette, mapPixel };
}

function lzwEncode(indices: Uint8Array, minCodeSize = 8): number[] {
  const clearCode = 1 << minCodeSize;
  const endCode = clearCode + 1;
  let codeSize = minCodeSize + 1;
  let nextCode = endCode + 1;
  let table = new Map<number, number>();

  const out: number[] = [];
  let bitBuf = 0;
  let bitCount = 0;
  const emit = (code: number) => {
    bitBuf |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      out.push(bitBuf & 0xff);
      bitBuf >>= 8;
      bitCount -= 8;
    }
  };

  const resetTable = () => {
    table = new Map<number, number>();
    codeSize = minCodeSize + 1;
    nextCode = endCode + 1;
  };

  emit(clearCode);
  let prefix = indices[0] ?? 0;

  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    const found = table.get(key);
    if (found !== undefined) {
      prefix = found;
    } else {
      emit(prefix);
      if (nextCode < 4096) {
        table.set(key, nextCode++);
        if (nextCode > (1 << codeSize) && codeSize < 12) codeSize++;
      } else {
        emit(clearCode);
        resetTable();
      }
      prefix = k;
    }
  }

  emit(prefix);
  emit(endCode);
  if (bitCount > 0) out.push(bitBuf & 0xff);
  return out;
}

export function encodeAnimatedGif(
  width: number,
  height: number,
  frames: Uint8ClampedArray[],
  fps: number
): Blob {
  const out: number[] = [];
  const delayCs = Math.max(2, Math.round(100 / Math.max(1, fps)));
  const { palette, mapPixel } = buildPalette(frames);

  // Header
  writeString(out, 'GIF89a');
  // Logical Screen Descriptor
  writeUint16(out, width);
  writeUint16(out, height);
  out.push(0xf7, 0, 0); // GCT flag, color res 7, 256 colors
  // Global Color Table
  for (let i = 0; i < palette.length; i++) out.push(palette[i]);

  // NETSCAPE 2.0 infinite loop extension
  out.push(0x21, 0xff, 0x0b);
  writeString(out, 'NETSCAPE2.0');
  out.push(0x03, 0x01, 0x00, 0x00, 0x00);

  const indices = new Uint8Array(width * height);
  for (const data of frames) {
    // Graphic Control Extension
    out.push(0x21, 0xf9, 0x04, 0x04);
    writeUint16(out, delayCs);
    out.push(0x00, 0x00);

    // Image Descriptor
    out.push(0x2c);
    writeUint16(out, 0);
    writeUint16(out, 0);
    writeUint16(out, width);
    writeUint16(out, height);
    out.push(0x00);

    // Map pixels
    for (let i = 0; i < width * height; i++) {
      indices[i] = mapPixel(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
    }

    // LZW sub-blocks
    const minCodeSize = 8;
    out.push(minCodeSize);
    const lzw = lzwEncode(indices, minCodeSize);
    for (let pos = 0; pos < lzw.length; pos += 255) {
      const len = Math.min(255, lzw.length - pos);
      out.push(len);
      for (let j = 0; j < len; j++) out.push(lzw[pos + j]);
    }
    out.push(0x00);
  }

  // Trailer
  out.push(0x3b);
  return new Blob([new Uint8Array(out)], { type: 'image/gif' });
}
