/**
 * Injects a CRC32-verified PNG pHYs (physical pixel dimensions) chunk
 * right after IHDR so print exports carry accurate DPI metadata (72 / 150 / 300 / 600 DPI).
 */

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function writeU32(out: Uint8Array, offset: number, val: number) {
  out[offset] = (val >>> 24) & 0xff;
  out[offset + 1] = (val >>> 16) & 0xff;
  out[offset + 2] = (val >>> 8) & 0xff;
  out[offset + 3] = val & 0xff;
}

export function injectPngDpi(pngBytes: Uint8Array, dpi: number): Uint8Array {
  // Validate PNG signature
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (pngBytes.length < 33 || !sig.every((b, i) => pngBytes[i] === b)) {
    return pngBytes;
  }
  const safeDpi = Math.max(18, Math.min(2400, Math.round(dpi || 72)));
  const ppm = Math.round(safeDpi / 0.0254); // pixels per meter

  // Build 21-byte pHYs chunk: 4 len + 4 type + 9 data + 4 crc
  const chunk = new Uint8Array(21);
  writeU32(chunk, 0, 9);
  chunk[4] = 0x70; // p
  chunk[5] = 0x48; // H
  chunk[6] = 0x59; // Y
  chunk[7] = 0x73; // s
  writeU32(chunk, 8, ppm);
  writeU32(chunk, 12, ppm);
  chunk[16] = 1; // unit = meter
  const crc = crc32(chunk.subarray(4, 17));
  writeU32(chunk, 17, crc);

  // Find end of IHDR (always first chunk at offset 8: 4 len + 4 type + 13 data + 4 crc = 25 bytes -> end = 33)
  const insertAt = 33;
  // Remove any existing pHYs chunk to avoid duplicates
  let src = pngBytes;
  let pos = insertAt;
  while (pos + 8 < src.length) {
    const len = ((src[pos] << 24) | (src[pos + 1] << 16) | (src[pos + 2] << 8) | src[pos + 3]) >>> 0;
    const type = String.fromCharCode(src[pos + 4], src[pos + 5], src[pos + 6], src[pos + 7]);
    if (type === 'pHYs') {
      const next = new Uint8Array(src.length - (len + 12));
      next.set(src.subarray(0, pos), 0);
      next.set(src.subarray(pos + len + 12), pos);
      src = next;
      break;
    }
    if (type === 'IDAT' || type === 'IEND') break;
    pos += len + 12;
  }

  const out = new Uint8Array(src.length + chunk.length);
  out.set(src.subarray(0, insertAt), 0);
  out.set(chunk, insertAt);
  out.set(src.subarray(insertAt), insertAt + chunk.length);
  return out;
}

export async function applyDpiToPngBlob(blob: Blob, dpi: number): Promise<Blob> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const withDpi = injectPngDpi(bytes, dpi);
  return new Blob([withDpi as BlobPart], { type: 'image/png' });
}

export function readPngDpi(pngBytes: Uint8Array): number | null {
  let pos = 8;
  while (pos + 8 < pngBytes.length) {
    const len =
      ((pngBytes[pos] << 24) |
        (pngBytes[pos + 1] << 16) |
        (pngBytes[pos + 2] << 8) |
        pngBytes[pos + 3]) >>>
      0;
    const type = String.fromCharCode(
      pngBytes[pos + 4],
      pngBytes[pos + 5],
      pngBytes[pos + 6],
      pngBytes[pos + 7]
    );
    if (type === 'pHYs' && len === 9 && pngBytes[pos + 16] === 1) {
      const ppm =
        ((pngBytes[pos + 8] << 24) |
          (pngBytes[pos + 9] << 16) |
          (pngBytes[pos + 10] << 8) |
          pngBytes[pos + 11]) >>>
        0;
      return Math.round(ppm * 0.0254);
    }
    if (type === 'IEND') break;
    pos += len + 12;
  }
  return null;
}
