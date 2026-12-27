import type { MaterialKind, Params } from '../model';
import { random } from '../model';

export const MATERIAL_META: Record<
  MaterialKind,
  { label: string; description: string; blend: GlobalCompositeOperation }
> = {
  none: { label: 'None', description: 'Clean digital render', blend: 'source-over' },
  paper: { label: 'Paper', description: 'Cotton fiber tooth & warm grain', blend: 'soft-light' },
  film: { label: 'Film Grain', description: '35mm silver halide noise & vignette', blend: 'overlay' },
  frosted: { label: 'Frosted Glass', description: 'Diffuse micro-etched scatter', blend: 'screen' },
  glass: { label: 'Clear Glass', description: 'Optical diagonal sheen & rim', blend: 'screen' },
  metal: { label: 'Brushed Metal', description: 'Anisotropic brushed hairline sheen', blend: 'overlay' },
  iridescent: { label: 'Iridescent', description: 'Thin-film spectral interference', blend: 'soft-light' },
  ceramic: { label: 'Matte Ceramic', description: 'Speckled mineral glaze', blend: 'soft-light' },
  ink: { label: 'Ink Bleed', description: 'Mottled pooling edge texture', blend: 'multiply' },
  sand: { label: 'Mineral Sand', description: 'Fine quartz micro-granules', blend: 'overlay' },
  fabric: { label: 'Linen Weave', description: 'Crossed warp & weft threads', blend: 'soft-light' },
  organic: { label: 'Organic Noise', description: 'Layered mottled surface drift', blend: 'soft-light' },
};

const tileCache = new Map<string, HTMLCanvasElement>();

/** Mathematically synthesize a seamless tileable procedural texture on an offscreen canvas. */
export function buildMaterialTile(
  kind: MaterialKind,
  roughness: number,
  grain: number,
  seed = 17
): HTMLCanvasElement {
  const key = `${kind}:${Math.round(roughness * 10)}:${Math.round(grain * 10)}`;
  const cached = tileCache.get(key);
  if (cached) return cached;

  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const rng = random(seed + kind.length * 997);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const u = x / size;
      const v = y / size;
      const n = (rng() - 0.5) * 2;
      let r = 128, g = 128, b = 128, a = 255;

      switch (kind) {
        case 'paper': {
          const fiber = Math.sin(u * Math.PI * 16 + Math.sin(v * Math.PI * 8) * 1.6) * 0.15;
          const tooth = n * (22 + grain * 44) + fiber * 36 * roughness;
          r = 148 + tooth;
          g = 141 + tooth;
          b = 126 + tooth;
          break;
        }
        case 'film': {
          const gVal = 128 + n * (30 + grain * 65);
          r = gVal + 3;
          g = gVal;
          b = gVal - 3;
          break;
        }
        case 'frosted': {
          const frost = n * (24 + roughness * 38) + Math.sin(u * 40) * Math.cos(v * 40) * 12;
          r = 188 + frost;
          g = 194 + frost;
          b = 200 + frost;
          a = 155;
          break;
        }
        case 'glass': {
          const streak = Math.pow(Math.max(0, Math.sin((u + v * 0.65) * Math.PI * 2)), 4);
          const edge = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2;
          const lum = 80 + streak * 160 + edge * edge * 40 + n * grain * 18;
          r = lum;
          g = lum + 6;
          b = lum + 12;
          a = 95;
          break;
        }
        case 'metal': {
          // Anisotropic horizontal brushed metal streaks
          const streak =
            Math.sin(y * 0.85 + Math.sin(y * 0.17) * 4) * 18 +
            Math.sin(u * Math.PI * 2) * 32 * (0.4 + roughness * 0.6);
          const micro = (Math.sin(y * 3.1 + x * 0.04) * 0.5 + n * 0.5) * (16 + grain * 24);
          const lum = 136 + streak + micro;
          r = lum;
          g = lum + 1;
          b = lum + 3;
          break;
        }
        case 'iridescent': {
          // Thin-film cosine interference spectrum
          const t = u * 1.4 + v * 0.9 + Math.sin(u * 6.283 + v * 6.283) * 0.25 * roughness;
          r = 128 + Math.cos(Math.PI * 2 * (t + 0.0)) * 96;
          g = 128 + Math.cos(Math.PI * 2 * (t + 0.33)) * 88;
          b = 128 + Math.cos(Math.PI * 2 * (t + 0.67)) * 102;
          a = 175;
          break;
        }
        case 'ceramic': {
          const speckle = rng() > 0.985 - grain * 0.04 ? -75 : n * 16 * roughness;
          const glaze = Math.sin(u * Math.PI * 2) * Math.sin(v * Math.PI * 2) * 18;
          r = 152 + speckle + glaze;
          g = 148 + speckle + glaze;
          b = 142 + speckle + glaze;
          break;
        }
        case 'ink': {
          const pool =
            Math.sin(u * Math.PI * 6 + Math.cos(v * Math.PI * 4) * 1.5) *
            Math.cos(v * Math.PI * 6);
          const val = 175 + pool * (40 + roughness * 45) + n * grain * 28;
          r = val;
          g = val - 2;
          b = val - 4;
          a = 180;
          break;
        }
        case 'sand': {
          const grit = (rng() - 0.5) * (60 + grain * 90);
          r = 142 + grit;
          g = 132 + grit * 0.95;
          b = 114 + grit * 0.85;
          break;
        }
        case 'fabric': {
          const warp = Math.sin(x * (0.95 + roughness * 0.6)) * 0.5 + 0.5;
          const weft = Math.sin(y * (0.95 + roughness * 0.6)) * 0.5 + 0.5;
          const weave = (x + y) % 8 < 4 ? warp : weft;
          const val = 104 + weave * 56 + n * grain * 18;
          r = val + 4;
          g = val;
          b = val - 4;
          break;
        }
        case 'organic': {
          const w1 = Math.sin(u * 12.56 + Math.sin(v * 6.28) * 1.4);
          const w2 = Math.cos(v * 18.85 + Math.cos(u * 12.56) * 1.2);
          const m = (w1 + w2) * 26 * (0.4 + roughness * 0.8) + n * grain * 26;
          r = 132 + m;
          g = 130 + m;
          b = 126 + m;
          break;
        }
        default:
          break;
      }

      d[i] = Math.max(0, Math.min(255, Math.round(r)));
      d[i + 1] = Math.max(0, Math.min(255, Math.round(g)));
      d[i + 2] = Math.max(0, Math.min(255, Math.round(b)));
      d[i + 3] = Math.max(0, Math.min(255, Math.round(a)));
    }
  }

  ctx.putImageData(img, 0, 0);
  if (tileCache.size > 32) {
    const first = tileCache.keys().next().value;
    if (first) tileCache.delete(first);
  }
  tileCache.set(key, c);
  return c;
}

/** Composite the selected procedural material texture cleanly over any rendered canvas. */
export function applyMaterialOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  params: Params,
  time = 0
) {
  if (params.material === 'none' || params.materialIntensity <= 0.001 || params.materialOpacity <= 0.001) {
    return;
  }
  const tile = buildMaterialTile(
    params.material,
    params.materialRoughness,
    params.materialGrain,
    params.seed
  );
  const meta = MATERIAL_META[params.material];

  ctx.save();
  ctx.globalCompositeOperation = meta.blend;
  ctx.globalAlpha = Math.max(0, Math.min(1, params.materialIntensity * params.materialOpacity));

  const scale = Math.max(0.25, params.materialScale);
  const pattern = ctx.createPattern(tile, 'repeat');
  if (pattern) {
    const mat = new DOMMatrix();
    const ox = params.material === 'film' ? ((Math.floor(time * 24) * 53) % 256) : 0;
    const oy = params.material === 'film' ? ((Math.floor(time * 24) * 97) % 256) : 0;
    mat.translateSelf(ox, oy);
    mat.scaleSelf(1 / scale, 1 / scale);
    pattern.setTransform(mat);
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, width, height);
  }

  // Subtle physical vignette for film & frosted glass
  if (params.material === 'film' || params.material === 'frosted') {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = params.materialIntensity * 0.28;
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      Math.min(width, height) * 0.25,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.72
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, params.material === 'frosted' ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.65)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.restore();
}
