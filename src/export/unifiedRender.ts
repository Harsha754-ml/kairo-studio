/**
 * Unified Export Render Pipeline (fixes K05).
 * Both immediate Download and queued Add to Queue execute this exact same
 * SceneCompositor-powered job specification and frame loop so outputs match
 * the editor preview identically across multi-layer scenes, presets, and engines.
 */
import { SceneCompositor, type CompositorSceneInput } from '../engine/compositor';
import { applyDpiToPngBlob } from './pngMetadata';
import { encodeAnimatedGif } from '../engine/gifEncoder';
import { resolveLoopTime, type ExtendedLoopMode } from '../motion/evaluator';
import type { InteractionEvent } from '../projectModel';
import type { PointerState } from '../engine/types';
import type { Raster } from '../ditherArt';

export interface UnifiedExportSpec {
  scene: CompositorSceneInput;
  format: 'png' | 'jpeg' | 'webp' | 'gif' | 'png-sequence' | 'jpeg-sequence' | 'webp-sequence' | 'mp4' | 'webm';
  width: number;
  height: number;
  dpi: number;
  quality: number;
  fps: number;
  duration: number;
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

export async function runUnifiedSceneExport(spec: UnifiedExportSpec): Promise<Blob> {
  const { width, height, fps, duration, rangeStart, rangeEnd, loopMode, format, signal, progress } = spec;
  const totalFrames = format === 'png' || format === 'jpeg' || format === 'webp' ? 1 : Math.max(1, Math.round(duration * fps));
  const comp = new SceneCompositor();
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const octx = outCanvas.getContext('2d', { alpha: format === 'png' || format === 'webp' })!;

  const sizedScene: CompositorSceneInput = {
    ...spec.scene,
    width,
    height,
    transparent: spec.transparent && (format === 'png' || format === 'webp' || format === 'png-sequence' || format === 'webp-sequence'),
  };

  try {
    await comp.prepare(sizedScene);

    // Still image export
    if (format === 'png' || format === 'jpeg' || format === 'webp') {
      if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
      progress(0, 1, 'Compositing frame');
      await comp.render(canvas, sizedScene, {
        time: rangeStart,
        frame: Math.round(rangeStart * fps),
        dt: 1 / Math.max(1, fps),
        playing: false,
        pointer: pointerAtTime(spec.interactionLog, rangeStart),
        raster: spec.raster,
        quality: 'high',
      });
      octx.clearRect(0, 0, width, height);
      if (!sizedScene.transparent || format === 'jpeg') {
        octx.fillStyle = spec.matteColor || sizedScene.background;
        octx.fillRect(0, 0, width, height);
      }
      octx.drawImage(canvas, 0, 0, width, height);
      let blob = await new Promise<Blob | null>((res) => outCanvas.toBlob(res, `image/${format}`, spec.quality));
      if (!blob) throw new Error(`${format.toUpperCase()} encoding failed.`);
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
          time: resolved.time, frame: i, dt: 1 / Math.max(1, fps), playing: true,
          pointer: pointerAtTime(spec.interactionLog, resolved.time), raster: spec.raster, quality: 'high',
        });
        octx.fillStyle = spec.matteColor || sizedScene.background;
        octx.fillRect(0, 0, width, height);
        octx.drawImage(canvas, 0, 0, width, height);
        framesData.push(octx.getImageData(0, 0, width, height).data);
        progress(i + 1, totalFrames, 'Encoding GIF');
        await new Promise((r) => setTimeout(r, 0));
      }
      return encodeAnimatedGif(width, height, framesData, fps);
    }

    // PNG / JPEG / WebP ZIP sequences
    if (format === 'png-sequence' || format === 'jpeg-sequence' || format === 'webp-sequence') {
      const { zipSync } = await import('fflate');
      const files: Record<string, Uint8Array> = {};
      const imgFormat = format === 'jpeg-sequence' ? 'jpeg' : format === 'webp-sequence' ? 'webp' : 'png';
      const ext = imgFormat === 'jpeg' ? 'jpg' : imgFormat;
      for (let i = 0; i < totalFrames; i++) {
        if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
        const resolved = resolveLoopTime({ frame: i, fps, start: rangeStart, end: rangeEnd, outputFrames: totalFrames, mode: loopMode });
        await comp.render(canvas, sizedScene, {
          time: resolved.time, frame: i, dt: 1 / Math.max(1, fps), playing: true,
          pointer: pointerAtTime(spec.interactionLog, resolved.time), raster: spec.raster, quality: 'high',
        });
        octx.clearRect(0, 0, width, height);
        if (!sizedScene.transparent || imgFormat === 'jpeg') {
          octx.fillStyle = spec.matteColor || sizedScene.background;
          octx.fillRect(0, 0, width, height);
        }
        octx.drawImage(canvas, 0, 0, width, height);
        let b = await new Promise<Blob | null>((res) => outCanvas.toBlob(res, `image/${imgFormat}`, spec.quality));
        if (!b) throw new Error(`${ext.toUpperCase()} encoding failed.`);
        if (imgFormat === 'png') b = await applyDpiToPngBlob(b, spec.dpi);
        files[`frame-${String(i + 1).padStart(5, '0')}.${ext}`] = new Uint8Array(await b.arrayBuffer());
        progress(i + 1, totalFrames, 'Packing ZIP');
      }
      return new Blob([zipSync(files, { level: 0 }) as BlobPart], { type: 'application/zip' });
    }

    // MP4 / WebM via Mediabunny WebCodecs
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
          time: resolved.time, frame: i, dt: 1 / Math.max(1, fps), playing: true,
          pointer: pointerAtTime(spec.interactionLog, resolved.time), raster: spec.raster, quality: 'high',
        });
        octx.fillStyle = spec.matteColor || sizedScene.background;
        octx.fillRect(0, 0, width, height);
        octx.drawImage(canvas, 0, 0, width, height);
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
