import type { GpuCapabilities, QualityLevel } from './types';

let cached: GpuCapabilities | null = null;

/** Detect runtime WebGL2, float render target, codec, and hardware capabilities once. */
export function detectCapabilities(): GpuCapabilities {
  if (cached) return cached;
  const hasWindow = typeof window !== 'undefined' && typeof document !== 'undefined';
  if (!hasWindow) {
    return {
      webgl2: false,
      halfFloat: false,
      floatLinear: false,
      maxTextureSize: 0,
      offscreenCanvas: false,
      webCodecs: false,
      reducedMotion: false,
      isMobile: false,
      devicePixelRatio: 1,
    };
  }

  let webgl2 = false;
  let halfFloat = false;
  let floatLinear = false;
  let maxTextureSize = 2048;

  try {
    const probe = document.createElement('canvas');
    probe.width = 2;
    probe.height = 2;
    const gl = probe.getContext('webgl2', { antialias: false, failIfMajorPerformanceCaveat: false });
    if (gl) {
      webgl2 = true;
      maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048;
      halfFloat = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
      floatLinear = !!gl.getExtension('OES_texture_float_linear') || !!gl.getExtension('OES_texture_half_float_linear');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    webgl2 = false;
  }

  const reducedMotion =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false;

  const isMobile =
    typeof navigator !== 'undefined' &&
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

  cached = {
    webgl2,
    halfFloat,
    floatLinear,
    maxTextureSize,
    offscreenCanvas: typeof OffscreenCanvas !== 'undefined',
    webCodecs: typeof window !== 'undefined' && 'VideoEncoder' in window,
    reducedMotion,
    isMobile,
    devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2),
  };
  return cached;
}

export function resolveQuality(
  requested: QualityLevel,
  caps: GpuCapabilities
): Exclude<QualityLevel, 'auto'> {
  if (requested !== 'auto') return requested;
  if (caps.isMobile) return 'medium';
  return 'high';
}

export function dprForQuality(quality: Exclude<QualityLevel, 'auto'>, caps: GpuCapabilities): number {
  const base = Math.max(1, caps.devicePixelRatio);
  if (quality === 'low') return 1;
  if (quality === 'medium') return Math.min(base, 1.5);
  return Math.min(base, 2);
}
