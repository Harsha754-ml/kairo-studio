/**
 * Unified Export Render Pipeline (fixes alpha sequences, fit/fill/stretch framing,
 * still preview-frame capture, MIME verification, and pre-allocation safety limits).
 * Both immediate Download and queued Add to Queue execute this exact same
 * immutable request specification.
 */
import { SceneCompositor, type CompositorSceneInput } from '../engine/compositor';
import { applyDpiToPngBlob } from './pngMetadata';
import { drawWithFraming, EXPORT_LIMITS, type FitMode } from './framing';
import { encodeAnimatedGif } from '../engine/gifEncoder';
import { resolveLoopTime, type ExtendedLoopMode } from '../motion/evaluator';
import type { InteractionEvent } from '../projectModel';
import type { PointerState } from '../engine/types';
import type { Raster } from '../ditherArt';

export interface UnifiedExportSpec {
  projectId?: string;
  sceneId?: string;
  scene: CompositorSceneInput;
  /** Logical composition size (source aspect ratio) before applying fit/fill/stretch */
  sourceWidth?: number;
  sourceHeight?: number;
  format: 'png' | 'jpeg' | 'webp' | 'gif' | 'png-sequence' | 'jpeg-sequence' | 'webp-sequence' | 'mp4' | 'webm';
  width: number;
  height: number;
  fit?: FitMode;
  dpi: number;
  quality: number;
  fps: number;
  duration: number;
  /** Exact selected preview time/frame for still image export (independent of rangeStart!) */
  stillTime?: number;
  stillFrame?: number;
  rangeStart: number;
  rangeEnd: number;
  loopMode: ExtendedLoopMode;
  bitrateMbps: number;
  transparent: boolean;
  matteColor: string;
  codec?: 'avc' | 'vp8' | 'vp9' | null;
  raster?: Raster;
  interactionLog?: InteractionEvent[];
  signal: AbortSignal;
  progress: (current: number, total: number, stage?: string) => void;
}

export function formatSupportsAlpha(format: UnifiedExportSpec['format']): boolean {
  return format === 'png' || format === 'webp' || format === 'png-sequence' || format === 'webp-sequence';
}

function pointerAtTime(log: InteractionEvent[] | undefined, time: number): PointerState {
  const neutral: PointerState = {
    x: 0.5, y: 0.5, prevX: 0.5, prevY: 0.5, dx: 0, dy: 0,
    down: false, inside: false, button: 0, shift: false, moved: false,
  };
  if (!log || log.length === 0) return neutral;
  for (let i = log.length - 1; i >= 0; i--) {
    if (log[i].t <= time + 0.05) {
      const m = log[i];
      return {
        x: m.x, y: m.y, prevX: m.x - m.dx, prevY: m.y - m.dy,
        dx: m.dx, dy: m.dy, down: m.down, inside: true, button: 0,
        shift: m.shift, moved: Math.abs(m.dx) > 0 || Math.abs(m.dy) > 0,
      };
    }
  }
  return neutral;
}

function validateSpec(spec: UnifiedExportSpec): number {
  const { width, height, fps, duration, format } = spec;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 64 || height < 64) {
    throw new Error('Export dimensions must be integers >= 64 px.');
  }
  if (width > EXPORT_LIMITS.maxDimension || height > EXPORT_LIMITS.maxDimension || width * height > EXPORT_LIMITS.maxPixels) {
    throw new Error(`Export exceeds max supported size (${EXPORT_LIMITS.maxDimension}px edge / 16 MP).`);
  }
  const isStill = format === 'png' || format === 'jpeg' || format === 'webp';
  const totalFrames = isStill ? 1 : Math.max(1, Math.round(duration * fps));
  if (format === 'gif' && (totalFrames > EXPORT_LIMITS.gif.maxFrames || width > EXPORT_LIMITS.gif.maxDimension || height > EXPORT_LIMITS.gif.maxDimension)) {
    throw new Error(`GIF supports up to ${EXPORT_LIMITS.gif.maxDimension}px and ${EXPORT_LIMITS.gif.maxFrames} frames.`);
  }
  if (
    (format === 'png-sequence' || format === 'jpeg-sequence' || format === 'webp-sequence') &&
    (totalFrames > EXPORT_LIMITS.sequence.maxFrames || width > EXPORT_LIMITS.sequence.maxDimension || height > EXPORT_LIMITS.sequence.maxDimension)
  ) {
    throw new Error(`ZIP sequences support up to ${EXPORT_LIMITS.sequence.maxDimension}px and ${EXPORT_LIMITS.sequence.maxFrames} frames.`);
  }
  if ((format === 'mp4' || format === 'webm') && duration > EXPORT_LIMITS.video.maxDuration) {
    throw new Error(`Video duration exceeds ${EXPORT_LIMITS.video.maxDuration}s limit.`);
  }
  return totalFrames;
}

async function encodeCanvasStrictly(
  canvas: HTMLCanvasElement,
  mime: 'image/png' | 'image/jpeg' | 'image/webp',
  quality: number
): Promise<Blob> {
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, mime, quality));
  if (!blob) {
    throw new Error(`${mime.replace('image/', '').toUpperCase()} encoding is unavailable in this browser.`);
  }
  // Never silently save PNG bytes under a .webp or .jpg extension if the browser fell back
  if (blob.type && blob.type !== mime) {
    throw new Error(`Browser encoded ${blob.type} instead of requested ${mime}. Choose PNG or another supported format.`);
  }
  return blob;
}

/** Compute compositor render buffer size preserving source composition aspect ratio. */
function computeSourceBuffer(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  fit: FitMode
): { bufW: number; bufH: number } {
  if (fit === 'stretch') {
    return { bufW: dstW, bufH: dstH };
  }
  const aspect = Math.max(1, srcW) / Math.max(1, srcH);
  const scale = fit === 'fill' ? Math.max(dstW / Math.max(1, srcW), dstH / Math.max(1, srcH)) : Math.min(dstW / Math.max(1, srcW), dstH / Math.max(1, srcH));
  const bufW = Math.min(EXPORT_LIMITS.maxDimension, Math.max(64, Math.round(Math.max(1, srcW) * scale)));
  const bufH = Math.min(EXPORT_LIMITS.maxDimension, Math.max(64, Math.round(bufW / aspect)));
  return { bufW, bufH };
}

export async function runUnifiedSceneExport(spec: UnifiedExportSpec): Promise<Blob> {
  const totalFrames = validateSpec(spec);
  const { width, height, fps, rangeStart, rangeEnd, loopMode, format, signal, progress } = spec;
  const fit: FitMode = spec.fit ?? 'fit';
  const alphaAllowed = formatSupportsAlpha(format);
  const wantsAlpha = Boolean(spec.transparent && alphaAllowed);

  const srcW = spec.sourceWidth ?? spec.scene.width;
  const srcH = spec.sourceHeight ?? spec.scene.height;
  const { bufW, bufH } = computeSourceBuffer(srcW, srcH, width, height, fit);

  const comp = new SceneCompositor();
  const canvas = document.createElement('canvas');
  canvas.width = bufW;
  canvas.height = bufH;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const octx = outCanvas.getContext('2d', { alpha: alphaAllowed, willReadFrequently: format === 'gif' });
  if (!octx) {
    throw new Error('Could not initialize output 2D canvas context.');
  }

  // Deep-copy scene with buffer dimensions & exact transparency flag so queued jobs are immutable
  const sizedScene: CompositorSceneInput = {
    ...spec.scene,
    width: bufW,
    height: bufH,
    transparent: wantsAlpha,
    layers: spec.scene.layers.map((l) => ({
      ...l,
      params: { ...l.params, transparent: wantsAlpha ? true : l.params.transparent },
    })),
  };

  const compositeOutput = (matte: boolean) => {
    octx.clearRect(0, 0, width, height);
    if (matte || !wantsAlpha) {
      octx.fillStyle = spec.matteColor || sizedScene.background || '#111111';
      octx.fillRect(0, 0, width, height);
    }
    drawWithFraming(octx, canvas, bufW, bufH, width, height, fit);
  };

  try {
    await comp.prepare(sizedScene);

    // Still image export — uses selected preview frame (stillTime), NOT rangeStart!
    if (format === 'png' || format === 'jpeg' || format === 'webp') {
      if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
      const stillTime = spec.stillTime ?? rangeStart;
      const stillFrame = spec.stillFrame ?? Math.round(stillTime * fps);
      progress(0, 1, 'Compositing frame');
      await comp.render(canvas, sizedScene, {
        time: stillTime,
        frame: stillFrame,
        dt: 1 / Math.max(1, fps),
        playing: false,
        pointer: pointerAtTime(spec.interactionLog, stillTime),
        raster: spec.raster,
        quality: 'high',
      });
      if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
      compositeOutput(format === 'jpeg');
      let blob = await encodeCanvasStrictly(outCanvas, `image/${format}`, spec.quality);
      if (format === 'png') blob = await applyDpiToPngBlob(blob, spec.dpi);
      progress(1, 1, 'Complete');
      return blob;
    }

    // Animated GIF
    if (format === 'gif') {
      const framesData: Uint8ClampedArray[] = [];
      for (let i = 0; i < totalFrames; i++) {
        if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
        const resolved = resolveLoopTime({ frame: i, fps, start: rangeStart, end: rangeEnd, outputFrames: totalFrames, mode: loopMode });
        await comp.render(canvas, sizedScene, {
          time: resolved.time,
          frame: i,
          dt: 1 / Math.max(1, fps),
          playing: true,
          pointer: pointerAtTime(spec.interactionLog, resolved.time),
          raster: spec.raster,
          quality: 'high',
        });
        compositeOutput(true);
        framesData.push(octx.getImageData(0, 0, width, height).data);
        progress(i + 1, totalFrames, 'Encoding GIF');
        await new Promise((r) => setTimeout(r, 0));
      }
      if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
      return encodeAnimatedGif(width, height, framesData, fps);
    }

    // PNG / JPEG / WebP ZIP sequences — preserves true alpha on PNG & WebP sequences!
    if (format === 'png-sequence' || format === 'jpeg-sequence' || format === 'webp-sequence') {
      const { zipSync } = await import('fflate');
      const files: Record<string, Uint8Array> = {};
      const imgFormat = format === 'jpeg-sequence' ? 'jpeg' : format === 'webp-sequence' ? 'webp' : 'png';
      const ext = imgFormat === 'jpeg' ? 'jpg' : imgFormat;
      let totalBytes = 0;
      for (let i = 0; i < totalFrames; i++) {
        if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
        const resolved = resolveLoopTime({ frame: i, fps, start: rangeStart, end: rangeEnd, outputFrames: totalFrames, mode: loopMode });
        await comp.render(canvas, sizedScene, {
          time: resolved.time,
          frame: i,
          dt: 1 / Math.max(1, fps),
          playing: true,
          pointer: pointerAtTime(spec.interactionLog, resolved.time),
          raster: spec.raster,
          quality: 'high',
        });
        if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
        compositeOutput(imgFormat === 'jpeg');
        let b = await encodeCanvasStrictly(outCanvas, `image/${imgFormat}`, spec.quality);
        if (imgFormat === 'png') b = await applyDpiToPngBlob(b, spec.dpi);
        totalBytes += b.size;
        if (totalBytes > EXPORT_LIMITS.sequence.maxZipBytes) {
          throw new Error(`Sequence exceeds ${Math.round(EXPORT_LIMITS.sequence.maxZipBytes / 1024 / 1024)} MB in-memory limit. Reduce resolution or frame count.`);
        }
        files[`frame-${String(i + 1).padStart(5, '0')}.${ext}`] = new Uint8Array(await b.arrayBuffer());
        progress(i + 1, totalFrames, 'Packing ZIP');
      }
      if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
      return new Blob([zipSync(files, { level: 0 }) as BlobPart], { type: 'application/zip' });
    }

    // MP4 / WebM via dynamically-loaded Mediabunny WebCodecs
    if (!spec.codec) throw new Error(`No supported ${format.toUpperCase()} encoder for ${width}×${height} @ ${fps} fps.`);
    const { BufferTarget, CanvasSource, Output, Mp4OutputFormat, WebMOutputFormat, Quality } = await import('mediabunny');
    const target = new BufferTarget();
    const output = new Output({
      format: format === 'mp4' ? new Mp4OutputFormat() : new WebMOutputFormat(),
      target,
    });
    const source = new CanvasSource(outCanvas, {
      codec: spec.codec,
      quality: new Quality({ bitrate: spec.bitrateMbps * 1_000_000 }),
    });
    output.addVideoTrack(source, { frameRate: fps });
    try {
      await output.start();
      for (let i = 0; i < totalFrames; i++) {
        if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
        const resolved = resolveLoopTime({ frame: i, fps, start: rangeStart, end: rangeEnd, outputFrames: totalFrames, mode: loopMode });
        await comp.render(canvas, sizedScene, {
          time: resolved.time,
          frame: i,
          dt: 1 / Math.max(1, fps),
          playing: true,
          pointer: pointerAtTime(spec.interactionLog, resolved.time),
          raster: spec.raster,
          quality: 'high',
        });
        compositeOutput(true);
        if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
        await source.add(i / fps, 1 / fps);
        progress(i + 1, totalFrames, `Encoding ${format.toUpperCase()}`);
      }
      if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
      await output.finalize();
      if (!target.buffer) throw new Error('Encoder produced no output.');
      return new Blob([target.buffer], { type: format === 'mp4' ? 'video/mp4' : 'video/webm' });
    } catch (e) {
      if (output.state !== 'finalized' && output.state !== 'canceled') {
        await output.cancel().catch(() => {});
      }
      throw e;
    }
  } finally {
    comp.dispose();
  }
}
