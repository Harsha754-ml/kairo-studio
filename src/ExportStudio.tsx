import React, { useEffect, useMemo, useRef, useState } from 'react';
import { applyTracks, readTracks } from './keyframes';
import { readTransport } from './motionClock';
import { renderPngSequence } from './sequenceExport';
import { compositionTime, type RangeMode } from './exportTiming';
import { renderVideo, supportedVideoCodec } from './videoExport';
import type { Params } from './model';
import { exportProjectJson, restoreParams } from './store';
import { loadRenderer } from './renderer';
import { getExportSnapshot, type ExportSnapshot } from './exportSnapshot';
import { routeFor } from './registry';
import { ThemeControl } from './ThemeControl';
import { createLiveEngine, hasLiveEngine, PERIODIC_TOOLS } from './engine/liveRegistry';
import { applyMaterialOverlay } from './engine/materials';
import { encodeAnimatedGif } from './engine/gifEncoder';
import { IconBack, IconExport, IconStepBack, IconStepForward } from './components/Icons';
import type { LiveEngine } from './engine/types';
import './exportStudio.css';

type Format = 'png' | 'jpeg' | 'webp' | 'svg' | 'gif' | 'mp4' | 'webm' | 'png-sequence' | 'json';

const STATIC_TOOLS = ['DITHER', 'HALFTONE', 'DISTORT'];
const OPAQUE_TOOLS = ['DISTORT', 'FRACTAL', 'REACTION', 'CHROMA', 'OPTICS', 'CAUSTICS', 'KALEIDO', 'SAND'];
const RATIOS: Record<string, number> = {
  '1:1': 1,
  '4:5': 4 / 5,
  '9:16': 9 / 16,
  '16:9': 16 / 9,
  '21:9': 21 / 9,
  '4:3': 4 / 3,
  '3:2': 3 / 2,
};

function framed(svg: string, w: number, h: number, fit: string, bg: string | null) {
  const inner = svg.replace(
    /<svg\b([^>]*)>/,
    (_, attrs: string) =>
      `<svg${attrs.replace(/\s(?:width|height|preserveAspectRatio)="[^"]*"/g, '')} width="100%" height="100%" preserveAspectRatio="${
        fit === 'stretch' ? 'none' : fit === 'fill' ? 'xMidYMid slice' : 'xMidYMid meet'
      }">`
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${
    bg ? `<rect width="100%" height="100%" fill="${bg}"/>` : ''
  }${inner}</svg>`;
}

function trigger(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function ExportStudio({
  toolId,
  navigate,
}: {
  toolId: Params['tool'];
  navigate: (path: string) => void;
}) {
  const [snapshot, setSnapshot] = useState<ExportSnapshot | undefined>(() => getExportSnapshot(toolId));
  const [draw, setDraw] = useState<Awaited<ReturnType<typeof loadRenderer>> | null>(null);
  const [format, setFormat] = useState<Format>('png');
  const [ratio, setRatio] = useState('1:1');
  const [width, setWidth] = useState(1920);
  const [height, setHeight] = useState(1920);
  const [fit, setFit] = useState('fit');
  const [background, setBackground] = useState('original');
  const [color, setColor] = useState('#111214');
  const [quality, setQuality] = useState(0.92);
  const [filename, setFilename] = useState(`kairo-${toolId.toLowerCase()}`);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [frame, setFrame] = useState(() => getExportSnapshot(toolId)?.frame ?? 0);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewEngineRef = useRef<LiveEngine | null>(null);
  const isLive = hasLiveEngine(toolId);

  useEffect(() => {
    let active = true;
    loadRenderer(toolId)
      .then((fn) => {
        if (active) setDraw(() => fn);
      })
      .catch(() => setError('Could not load the rendering engine.'));

    if (!getExportSnapshot(toolId)) {
      restoreParams(toolId)
        .then((result) => {
          if (active && result) {
            const t = readTransport();
            setSnapshot({
              params: result.data,
              tracks: readTracks(toolId),
              frame: 0,
              fps: t.fps,
              duration: t.duration,
              workStart: t.workStart,
              workEnd: t.workEnd,
            });
          } else if (active) {
            setError('No saved composition found. Open the editor first.');
          }
        })
        .catch(() => setError('Could not restore the saved composition.'));
    }
    return () => {
      active = false;
    };
  }, [toolId]);

  const fps = snapshot?.fps ?? 30;
  const duration = snapshot?.duration ?? 10;
  const canAnimate = !STATIC_TOOLS.includes(toolId);
  const canAlpha = !OPAQUE_TOOLS.includes(toolId);
  const isPeriodic = PERIODIC_TOOLS.has(toolId);

  const [videoFps, setVideoFps] = useState(30);
  const [videoDuration, setVideoDuration] = useState(Math.min(snapshot?.duration ?? 10, 4));
  const [rangeStart, setRangeStart] = useState(snapshot?.workStart ?? 0);
  const [rangeEnd, setRangeEnd] = useState(snapshot?.workEnd ?? 10);
  const [rangeMode, setRangeMode] = useState<RangeMode>('repeat');
  const [bitrate, setBitrate] = useState(6);
  const [codec, setCodec] = useState<Awaited<ReturnType<typeof supportedVideoCodec>>>(null);
  const [checkingCodec, setCheckingCodec] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const isVideo = format === 'mp4' || format === 'webm';
  const isSequence = format === 'png-sequence';
  const isGif = format === 'gif';
  const isJson = format === 'json';
  const temporal = isVideo || isSequence || isGif;

  useEffect(() => {
    if (snapshot) {
      setRangeStart(snapshot.workStart);
      setRangeEnd(snapshot.workEnd);
      setVideoDuration(Math.min(isGif ? 5 : 30, Math.max(0.5, snapshot.workEnd - snapshot.workStart)));
    }
  }, [snapshot, isGif]);

  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    if (!isVideo) {
      setCodec(null);
      return;
    }
    let active = true;
    setCodec(null);
    setCheckingCodec(true);
    supportedVideoCodec(format, width, height, videoFps)
      .then((value) => {
        if (active) {
          setCodec(value);
          setCheckingCodec(false);
        }
      })
      .catch(() => {
        if (active) {
          setCodec(null);
          setCheckingCodec(false);
        }
      });
    return () => {
      active = false;
    };
  }, [format, isVideo, width, height, videoFps]);

  const rawSvg = useMemo(() => {
    if (!draw || !snapshot || isLive) return '';
    try {
      return draw(
        applyTracks(
          {
            ...snapshot.params,
            transparent: canAlpha
              ? background === 'original'
                ? snapshot.params.transparent
                : background === 'transparent'
              : false,
          },
          snapshot.tracks,
          frame / fps
        ),
        (frame / fps) * snapshot.params.speed,
        snapshot.raster
      );
    } catch {
      return '';
    }
  }, [draw, snapshot, background, frame, fps, canAlpha, isLive]);

  const vectorCompatible = !isLive && rawSvg !== '' && !/<image\b/i.test(rawSvg) && toolId !== 'CHROMA';
  const effectiveBg =
    background === 'solid'
      ? color
      : (format === 'jpeg' || isVideo || isGif) && (background === 'transparent' || snapshot?.params.transparent)
      ? color
      : background === 'original'
      ? snapshot?.params.transparent
        ? null
        : snapshot?.params.background ?? '#111214'
      : null;

  const valid =
    Number.isInteger(width) &&
    Number.isInteger(height) &&
    width >= 64 &&
    height >= 64 &&
    width <= 4096 &&
    height <= 4096 &&
    width * height <= 16777216;

  const outputSvg = useMemo(() => (rawSvg && valid ? framed(rawSvg, width, height, fit, effectiveBg) : ''), [rawSvg, width, height, fit, effectiveBg, valid]);

  // Mount live GPU/Canvas2D preview engine inside Export Studio
  useEffect(() => {
    if (!isLive || !snapshot || !previewCanvasRef.current) return;
    let disposed = false;
    const canvas = previewCanvasRef.current;

    createLiveEngine(toolId)
      .then((eng) => {
        if (disposed || !eng) {
          eng?.dispose();
          return;
        }
        try {
          eng.mount(canvas);
        } catch {
          eng.dispose();
          return;
        }
        previewEngineRef.current = eng;
        const pw = Math.min(720, Math.max(240, width));
        const ph = Math.min(720, Math.max(240, Math.round(pw * (height / Math.max(1, width)))));
        canvas.width = pw;
        canvas.height = ph;
        const p = applyTracks(snapshot.params, snapshot.tracks, frame / fps);
        // For stateful engines, step a few frames so preview looks rich immediately
        const warm = eng.isStateful ? 14 : 1;
        for (let i = 0; i < warm; i++) {
          eng.render({
            width: pw,
            height: ph,
            dpr: 1,
            time: (frame / fps) * p.speed + i * 0.03,
            dt: 0.025,
            frame,
            playing: Boolean(eng.isStateful),
            pointer: { x: 0.5, y: 0.5, prevX: 0.5, prevY: 0.5, dx: 0, dy: 0, down: false, inside: false, button: 0, shift: false, moved: false },
            params: { ...p, transparent: canAlpha && background === 'transparent' },
            raster: snapshot.raster,
            quality: 'high',
          });
        }
      })
      .catch(() => {
        // Preview gracefully stays empty if WebGL2 context is unavailable
      });

    return () => {
      disposed = true;
      previewEngineRef.current?.dispose();
      previewEngineRef.current = null;
    };
    // Re-render on frame or dimension ratio change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLive, toolId, snapshot, background]);

  useEffect(() => {
    const eng = previewEngineRef.current;
    const canvas = previewCanvasRef.current;
    if (!isLive || !eng || !canvas || !snapshot) return;
    const pw = Math.min(720, Math.max(240, width));
    const ph = Math.min(720, Math.max(240, Math.round(pw * (height / Math.max(1, width)))));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    const p = applyTracks(snapshot.params, snapshot.tracks, frame / fps);
    eng.render({
      width: pw,
      height: ph,
      dpr: 1,
      time: (frame / fps) * p.speed,
      dt: 0.016,
      frame,
      playing: false,
      pointer: { x: 0.5, y: 0.5, prevX: 0.5, prevY: 0.5, dx: 0, dy: 0, down: false, inside: false, button: 0, shift: false, moved: false },
      params: { ...p, transparent: canAlpha && background === 'transparent' },
      raster: snapshot.raster,
      quality: 'high',
    });
  }, [frame, width, height, background, isLive, snapshot, fps, canAlpha]);

  const changeRatio = (value: string) => {
    setRatio(value);
    if (RATIOS[value]) setHeight(Math.max(64, Math.round(width / RATIOS[value])));
  };
  const changeWidth = (n: number) => {
    setWidth(n);
    if (RATIOS[ratio] && n > 0) setHeight(Math.max(64, Math.round(n / RATIOS[ratio])));
  };
  const applyPresetRes = (w: number) => {
    setWidth(w);
    if (RATIOS[ratio]) setHeight(Math.max(64, Math.round(w / RATIOS[ratio])));
  };

  const totalFrames = Math.max(1, Math.round(videoDuration * videoFps));
  const validDuration = Number.isFinite(videoDuration) && videoDuration >= 0.2 && videoDuration <= 30;
  const validRange = Number.isFinite(rangeStart) && Number.isFinite(rangeEnd) && rangeStart >= 0 && rangeEnd <= duration && rangeEnd > rangeStart;
  const validSequence = !isSequence || (totalFrames <= 60 && width <= 2048 && height <= 2048);
  const validGif = !isGif || (totalFrames <= 120 && width <= 1024 && height <= 1024);
  const validTemporal = !temporal || (validDuration && validRange && (!isVideo || !!codec) && validSequence && validGif);

  // Honest rough output size estimate
  const estSize = useMemo(() => {
    if (isJson) return formatBytes(snapshot ? exportProjectJson(snapshot.params, toolId).length : 800);
    if (format === 'svg') return formatBytes(outputSvg.length);
    const px = width * height;
    if (format === 'png') return formatBytes(Math.round(px * 0.65));
    if (format === 'jpeg') return formatBytes(Math.round(px * (0.08 + quality * 0.22)));
    if (format === 'webp') return formatBytes(Math.round(px * (0.05 + quality * 0.16)));
    if (isGif) return formatBytes(Math.round(px * 0.18 * totalFrames));
    if (isSequence) return formatBytes(Math.round(px * 0.48 * totalFrames));
    if (isVideo) return formatBytes(Math.round((bitrate * 1_000_000 * videoDuration) / 8));
    return '—';
  }, [format, isJson, isGif, isSequence, isVideo, width, height, quality, bitrate, videoDuration, totalFrames, outputSvg.length, snapshot, toolId]);

  /** Render one frame to a 2D canvas regardless of SVG or live GPU backend. */
  const renderLiveFrameToCanvas = async (
    targetCanvas: HTMLCanvasElement,
    eng: LiveEngine,
    params: Params,
    timeSec: number,
    frameIdx: number
  ) => {
    const off = document.createElement('canvas');
    off.width = targetCanvas.width;
    off.height = targetCanvas.height;
    eng.render({
      width: off.width,
      height: off.height,
      dpr: 1,
      time: timeSec,
      dt: 1 / Math.max(1, videoFps),
      frame: frameIdx,
      playing: true,
      pointer: { x: 0.5, y: 0.5, prevX: 0.5, prevY: 0.5, dx: 0, dy: 0, down: false, inside: false, button: 0, shift: false, moved: false },
      params,
      raster: snapshot?.raster,
      quality: 'high',
    });
    const ctx = targetCanvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
    if (effectiveBg) {
      ctx.fillStyle = effectiveBg;
      ctx.fillRect(0, 0, targetCanvas.width, targetCanvas.height);
    }
    // Use the live canvas itself if it's the same element, else copy
    ctx.drawImage(targetCanvas, 0, 0);
  };

  const exportFile = async () => {
    setError('');
    if (!snapshot) return;
    const safeName = filename.trim().replace(/[^a-z0-9._-]+/gi, '-').replace(/^\.+/, '') || 'kairo-artwork';

    if (isJson) {
      trigger(new Blob([exportProjectJson(snapshot.params, safeName)], { type: 'application/json' }), `${safeName}.json`);
      return;
    }

    if (!valid) {
      setError('Dimensions must be 64–4096 px (max 16 megapixels).');
      return;
    }
    if (format === 'svg' && !vectorCompatible) {
      setError('This composition uses GPU/raster rendering and cannot be exported as pure vector SVG.');
      return;
    }

    setBusy(true);
    try {
      // Pure SVG export
      if (format === 'svg') {
        trigger(new Blob([outputSvg], { type: 'image/svg+xml' }), `${safeName}.svg`);
        return;
      }

      // Animated GIF export (works for both SVG & live WebGL2/Canvas2D engines!)
      if (isGif) {
        const controller = new AbortController();
        abortRef.current = controller;
        const framesData: Uint8ClampedArray[] = [];
        const c = document.createElement('canvas');
        c.width = width;
        c.height = height;
        const ctx = c.getContext('2d')!;
        let tempEngine: LiveEngine | null = null;
        if (isLive) {
          tempEngine = await createLiveEngine(toolId);
          if (tempEngine) tempEngine.mount(c);
        }
        try {
          for (let i = 0; i < totalFrames; i++) {
            if (controller.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
            const compTime = compositionTime(i, videoFps, rangeStart, rangeEnd, totalFrames, rangeMode);
            const p = applyTracks(snapshot.params, snapshot.tracks, compTime);
            if (tempEngine) {
              tempEngine.render({
                width,
                height,
                dpr: 1,
                time: compTime * p.speed,
                dt: 1 / videoFps,
                frame: i,
                playing: true,
                pointer: { x: 0.5, y: 0.5, prevX: 0.5, prevY: 0.5, dx: 0, dy: 0, down: false, inside: false, button: 0, shift: false, moved: false },
                params: { ...p, transparent: false },
                raster: snapshot.raster,
                quality: 'high',
              });
            } else if (draw) {
              const svg = framed(draw(p, compTime * p.speed, snapshot.raster), width, height, fit, effectiveBg ?? '#111214');
              const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
              try {
                const img = new Image();
                await new Promise<void>((res, rej) => {
                  img.onload = () => res();
                  img.onerror = () => rej(Error('Frame render failed'));
                  img.src = url;
                });
                ctx.fillStyle = effectiveBg ?? '#111214';
                ctx.fillRect(0, 0, width, height);
                ctx.drawImage(img, 0, 0, width, height);
              } finally {
                URL.revokeObjectURL(url);
              }
            }
            const imgData = ctx.getImageData(0, 0, width, height);
            framesData.push(imgData.data);
            setProgress({ current: i + 1, total: totalFrames });
            await new Promise((r) => setTimeout(r, 0));
          }
          const gifBlob = encodeAnimatedGif(width, height, framesData, videoFps);
          trigger(gifBlob, `${safeName}.gif`);
        } finally {
          tempEngine?.dispose();
        }
        return;
      }

      // PNG sequence ZIP (SVG path)
      if (isSequence && !isLive && draw) {
        const controller = new AbortController();
        abortRef.current = controller;
        const params = {
          ...snapshot.params,
          transparent: canAlpha ? (background === 'original' ? snapshot.params.transparent : background === 'transparent') : false,
        };
        const blob = await renderPngSequence({
          width,
          height,
          fps: videoFps,
          duration: videoDuration,
          rangeStart,
          rangeEnd,
          rangeMode,
          params,
          tracks: snapshot.tracks,
          raster: snapshot.raster,
          draw,
          wrap: (svg) => framed(svg, width, height, fit, effectiveBg),
          signal: controller.signal,
          progress: (current, total) => setProgress({ current, total }),
        });
        trigger(blob, `${safeName}.zip`);
        return;
      }

      // Video export (MP4 / WebM) — supports SVG engines via existing renderVideo pipeline
      if (isVideo && codec && draw && !isLive) {
        const controller = new AbortController();
        abortRef.current = controller;
        const params = {
          ...snapshot.params,
          transparent: canAlpha ? (background === 'original' ? snapshot.params.transparent : background === 'transparent') : false,
        };
        const blob = await renderVideo({
          format,
          codec,
          width,
          height,
          fps: videoFps,
          duration: videoDuration,
          rangeStart,
          rangeEnd,
          rangeMode,
          bitrate: bitrate * 1_000_000,
          params,
          tracks: snapshot.tracks,
          raster: snapshot.raster,
          draw,
          wrap: (svg) => framed(svg, width, height, fit, effectiveBg),
          signal: controller.signal,
          progress: (current, total) => setProgress({ current, total }),
        });
        trigger(blob, `${safeName}.${format}`);
        return;
      }

      // Live GPU / Canvas2D still capture (PNG / WebP / JPEG)
      if (isLive && (format === 'png' || format === 'jpeg' || format === 'webp')) {
        const gpuCanvas = document.createElement('canvas');
        gpuCanvas.width = width;
        gpuCanvas.height = height;
        const eng = await createLiveEngine(toolId);
        if (!eng) throw new Error('Unable to initialize export renderer.');
        try {
          eng.mount(gpuCanvas);
          const p = applyTracks(snapshot.params, snapshot.tracks, frame / fps);
          const warm = eng.isStateful ? 24 : 1;
          for (let i = 0; i < warm; i++) {
            eng.render({
              width,
              height,
              dpr: 1,
              time: (frame / fps) * p.speed + i * 0.025,
              dt: 0.025,
              frame,
              playing: Boolean(eng.isStateful),
              pointer: { x: 0.5, y: 0.5, prevX: 0.5, prevY: 0.5, dx: 0, dy: 0, down: false, inside: false, button: 0, shift: false, moved: false },
              params: { ...p, transparent: canAlpha && background === 'transparent' },
              raster: snapshot.raster,
              quality: 'high',
            });
          }
          // Composite onto 2D canvas with background + material overlay
          const out = document.createElement('canvas');
          out.width = width;
          out.height = height;
          const octx = out.getContext('2d')!;
          if (effectiveBg || format === 'jpeg') {
            octx.fillStyle = effectiveBg ?? color;
            octx.fillRect(0, 0, width, height);
          }
          octx.drawImage(gpuCanvas, 0, 0, width, height);
          if (p.material !== 'none') {
            applyMaterialOverlay(octx, width, height, p, (frame / fps) * p.speed);
          }
          const mime = `image/${format}`;
          const blob = await new Promise<Blob | null>((res) => out.toBlob(res, mime, quality));
          if (!blob) throw new Error(`${format.toUpperCase()} encoding failed.`);
          trigger(blob, `${safeName}.${format === 'jpeg' ? 'jpg' : format}`);
          void renderLiveFrameToCanvas;
        } finally {
          eng.dispose();
        }
        return;
      }

      // Live GPU MP4 / WebM or fallback via drawSVG
      if (isVideo && codec && isLive) {
        // Render frames directly from live engine into Mediabunny CanvasSource
        const { BufferTarget, CanvasSource, Output, Mp4OutputFormat, WebMOutputFormat, Quality } = await import('mediabunny');
        const controller = new AbortController();
        abortRef.current = controller;
        const gpuCanvas = document.createElement('canvas');
        gpuCanvas.width = width;
        gpuCanvas.height = height;
        const eng = await createLiveEngine(toolId);
        if (!eng) throw new Error('Unable to initialize GPU video renderer.');
        const outCanvas = document.createElement('canvas');
        outCanvas.width = width;
        outCanvas.height = height;
        const octx = outCanvas.getContext('2d', { alpha: false })!;
        const target = new BufferTarget();
        const output = new Output({ format: format === 'mp4' ? new Mp4OutputFormat() : new WebMOutputFormat(), target });
        const source = new CanvasSource(outCanvas, { codec, quality: new Quality({ bitrate: bitrate * 1_000_000 }) });
        output.addVideoTrack(source, { frameRate: videoFps });
        try {
          eng.mount(gpuCanvas);
          await output.start();
          for (let i = 0; i < totalFrames; i++) {
            if (controller.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
            const compTime = compositionTime(i, videoFps, rangeStart, rangeEnd, totalFrames, rangeMode);
            const p = applyTracks(snapshot.params, snapshot.tracks, compTime);
            eng.render({
              width,
              height,
              dpr: 1,
              time: compTime * p.speed,
              dt: 1 / videoFps,
              frame: i,
              playing: true,
              pointer: { x: 0.5, y: 0.5, prevX: 0.5, prevY: 0.5, dx: 0, dy: 0, down: false, inside: false, button: 0, shift: false, moved: false },
              params: { ...p, transparent: false },
              raster: snapshot.raster,
              quality: 'high',
            });
            octx.fillStyle = effectiveBg ?? color;
            octx.fillRect(0, 0, width, height);
            octx.drawImage(gpuCanvas, 0, 0, width, height);
            if (p.material !== 'none') applyMaterialOverlay(octx, width, height, p, compTime * p.speed);
            await source.add(i / videoFps, 1 / videoFps);
            setProgress({ current: i + 1, total: totalFrames });
          }
          await output.finalize();
          if (!target.buffer) throw new Error('Encoder produced no output.');
          trigger(new Blob([target.buffer], { type: format === 'mp4' ? 'video/mp4' : 'video/webm' }), `${safeName}.${format}`);
        } finally {
          eng.dispose();
        }
        return;
      }

      // Live PNG sequence ZIP
      if (isSequence && isLive) {
        const { zipSync } = await import('fflate');
        const controller = new AbortController();
        abortRef.current = controller;
        const gpuCanvas = document.createElement('canvas');
        gpuCanvas.width = width;
        gpuCanvas.height = height;
        const eng = await createLiveEngine(toolId);
        if (!eng) throw new Error('Unable to initialize sequence renderer.');
        const files: Record<string, Uint8Array> = {};
        try {
          eng.mount(gpuCanvas);
          for (let i = 0; i < totalFrames; i++) {
            if (controller.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
            const compTime = compositionTime(i, videoFps, rangeStart, rangeEnd, totalFrames, rangeMode);
            const p = applyTracks(snapshot.params, snapshot.tracks, compTime);
            eng.render({
              width,
              height,
              dpr: 1,
              time: compTime * p.speed,
              dt: 1 / videoFps,
              frame: i,
              playing: true,
              pointer: { x: 0.5, y: 0.5, prevX: 0.5, prevY: 0.5, dx: 0, dy: 0, down: false, inside: false, button: 0, shift: false, moved: false },
              params: { ...p, transparent: canAlpha && background === 'transparent' },
              raster: snapshot.raster,
              quality: 'high',
            });
            const blob = await new Promise<Blob | null>((res) => gpuCanvas.toBlob(res, 'image/png'));
            if (!blob) throw new Error('PNG encoding failed');
            files[`frame-${String(i + 1).padStart(5, '0')}.png`] = new Uint8Array(await blob.arrayBuffer());
            setProgress({ current: i + 1, total: totalFrames });
          }
          trigger(new Blob([zipSync(files, { level: 0 }) as BlobPart], { type: 'application/zip' }), `${safeName}.zip`);
        } finally {
          eng.dispose();
        }
        return;
      }

      // Standard SVG -> Raster still export (PNG / JPEG / WebP)
      if (!outputSvg) throw new Error('Preview is not ready.');
      const url = URL.createObjectURL(new Blob([outputSvg], { type: 'image/svg+xml' }));
      try {
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('The artwork could not be rasterized.'));
          img.src = url;
        });
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw Error('Canvas unavailable at this resolution.');
        ctx.drawImage(img, 0, 0);
        if (snapshot.params.material !== 'none') {
          applyMaterialOverlay(ctx, width, height, snapshot.params, (frame / fps) * snapshot.params.speed);
        }
        const mime = `image/${format}`;
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality));
        if (!blob) throw Error(`${format.toUpperCase()} encoding unavailable in this browser.`);
        trigger(blob, `${safeName}.${format === 'jpeg' ? 'jpg' : format}`);
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch (e) {
      if ((e as DOMException)?.name !== 'AbortError') {
        setError(e instanceof Error ? e.message : 'Export failed.');
      }
    } finally {
      abortRef.current = null;
      setBusy(false);
      setProgress(null);
    }
  };

  return (
    <main className="export-studio">
      <header className="export-header">
        <button type="button" className="ui-btn" disabled={busy} onClick={() => navigate(routeFor(toolId))}>
          <IconBack />
          <span>Back to Editor</span>
        </button>
        <div className="export-header-meta">
          <strong>EXPORT STUDIO</strong>
          <span>{toolId} · {isLive ? 'GPU / CANVAS DIRECT CAPTURE' : 'VECTOR PIPELINE'}</span>
        </div>
        <ThemeControl />
      </header>

      <div className="export-content">
        <section className="export-stage">
          <div className="export-stage-head">
            <span>
              PREVIEW · {valid ? `${width} × ${height} px` : 'Invalid'} · {format.toUpperCase()}
            </span>
            <span className={`export-loop-badge${isPeriodic ? '' : ' warn'}`}>
              {isPeriodic ? 'PERIODIC 10s LOOP' : 'SIMULATION REPLAY'}
            </span>
          </div>

          <div className="export-preview">
            <div
              className="export-art"
              style={{
                aspectRatio: valid ? `${width}/${height}` : '1',
                width: valid ? `min(100%, 580px, ${Math.round((62 * width) / height)}vh)` : 'min(100%, 580px)',
              }}
            >
              {isLive ? (
                <canvas ref={previewCanvasRef} />
              ) : outputSvg ? (
                <div dangerouslySetInnerHTML={{ __html: outputSvg }} />
              ) : (
                <span className="export-hint">Preparing preview…</span>
              )}
            </div>
          </div>

          <div className="export-scrub-bar">
            <button
              type="button"
              className="ui-icon-btn"
              disabled={!canAnimate || frame <= 0}
              onClick={() => setFrame((f) => Math.max(0, f - 1))}
              aria-label="Previous frame"
            >
              <IconStepBack />
            </button>
            <input
              aria-label="Preview frame"
              type="range"
              disabled={!canAnimate}
              min={0}
              max={Math.max(0, Math.round(duration * fps) - 1)}
              value={frame}
              onChange={(e) => setFrame(Number(e.target.value))}
            />
            <button
              type="button"
              className="ui-icon-btn"
              disabled={!canAnimate || frame >= Math.round(duration * fps) - 1}
              onClick={() => setFrame((f) => f + 1)}
              aria-label="Next frame"
            >
              <IconStepForward />
            </button>
            <span>
              f{String(frame).padStart(3, '0')} · {(frame / fps).toFixed(2)}s
            </span>
          </div>
        </section>

        <aside className="export-settings">
          <div className="export-intro">
            <small>OUTPUT CONFIGURATION</small>
            <h1>Export artwork</h1>
            <p>
              Frame-accurate local export. {vectorCompatible ? 'Pure SVG is available for this composition.' : 'Vector SVG is disabled for raster/GPU shaders.'}
            </p>
          </div>

          <fieldset className="export-fields" disabled={busy}>
            <label>
              Format
              <select
                value={format}
                onChange={(e) => {
                  const next = e.target.value as Format;
                  setFormat(next);
                  if (next === 'gif') {
                    setWidth((w) => Math.min(w, 640));
                    setHeight((h) => Math.min(h, 640));
                    setVideoFps((f) => Math.min(f, 20));
                    setVideoDuration((d) => Math.min(d, 4));
                  }
                }}
              >
                <option value="png">PNG · lossless raster</option>
                <option value="webp">WebP · compressed raster</option>
                <option value="jpeg">JPEG · compressed opaque</option>
                {vectorCompatible && <option value="svg">SVG · pure vector paths</option>}
                {canAnimate && (
                  <>
                    <option value="gif">GIF · animated loop</option>
                    <option value="mp4">MP4 · H.264 video</option>
                    <option value="webm">WebM · VP9 / VP8 video</option>
                    <option value="png-sequence">PNG sequence · ZIP</option>
                  </>
                )}
                <option value="json">JSON · project config</option>
              </select>
            </label>

            {!isJson && (
              <>
                <label>
                  Aspect ratio
                  <select value={ratio} onChange={(e) => changeRatio(e.target.value)}>
                    {Object.keys(RATIOS).map((x) => (
                      <option key={x} value={x}>{x}</option>
                    ))}
                    <option value="custom">Custom</option>
                  </select>
                </label>

                <div className="export-presets-row">
                  <button type="button" onClick={() => applyPresetRes(1280)}>720p</button>
                  <button type="button" onClick={() => applyPresetRes(1920)}>1080p</button>
                  <button type="button" onClick={() => applyPresetRes(2560)}>1440p</button>
                  <button type="button" onClick={() => applyPresetRes(3840)}>4K</button>
                </div>

                <div className="export-dimensions">
                  <label>
                    Width (px)
                    <input
                      aria-label="Width"
                      type="number"
                      min={64}
                      max={4096}
                      value={width}
                      onChange={(e) => changeWidth(Number(e.target.value))}
                    />
                  </label>
                  <label>
                    Height (px)
                    <input
                      aria-label="Height"
                      type="number"
                      min={64}
                      max={4096}
                      value={height}
                      onChange={(e) => {
                        setHeight(Number(e.target.value));
                        setRatio('custom');
                      }}
                    />
                  </label>
                </div>

                {!isLive && (
                  <label>
                    Framing
                    <select value={fit} onChange={(e) => setFit(e.target.value)}>
                      <option value="fit">Fit · show entire artwork</option>
                      <option value="fill">Fill · crop edges</option>
                      <option value="stretch">Stretch</option>
                    </select>
                  </label>
                )}

                {canAlpha && (
                  <label>
                    Background
                    <select value={background} onChange={(e) => setBackground(e.target.value)}>
                      <option value="original">Original</option>
                      <option value="transparent">Transparent</option>
                      <option value="solid">Solid color</option>
                    </select>
                  </label>
                )}

                {(background === 'solid' || format === 'jpeg' || isVideo || isGif) && (
                  <label>
                    Matte color
                    <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
                  </label>
                )}

                {(format === 'jpeg' || format === 'webp') && (
                  <label>
                    Quality · {Math.round(quality * 100)}%
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.01}
                      value={quality}
                      onChange={(e) => setQuality(Number(e.target.value))}
                    />
                  </label>
                )}
              </>
            )}

            {temporal && (
              <>
                <div className="export-dimensions">
                  <label>
                    FPS
                    <select value={videoFps} onChange={(e) => setVideoFps(Number(e.target.value))}>
                      {[10, 12, 15, 20, 24, 30, 60].map((x) => (
                        <option key={x} value={x}>{x} fps</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Duration (s)
                    <input
                      type="number"
                      min={0.2}
                      max={isGif ? 6 : 30}
                      step={0.2}
                      value={videoDuration}
                      onChange={(e) => setVideoDuration(Number(e.target.value))}
                    />
                  </label>
                </div>

                <div className="export-dimensions">
                  <label>
                    Range start (s)
                    <input
                      type="number"
                      min={0}
                      max={duration}
                      step={0.1}
                      value={rangeStart}
                      onChange={(e) => setRangeStart(Number(e.target.value))}
                    />
                  </label>
                  <label>
                    Range end (s)
                    <input
                      type="number"
                      min={0}
                      max={duration}
                      step={0.1}
                      value={rangeEnd}
                      onChange={(e) => setRangeEnd(Number(e.target.value))}
                    />
                  </label>
                </div>

                <label>
                  Loop behavior
                  <select value={rangeMode} onChange={(e) => setRangeMode(e.target.value as RangeMode)}>
                    <option value="repeat">Seamless repeat</option>
                    <option value="pingpong">Ping-pong</option>
                    <option value="stretch">Stretch to duration</option>
                    <option value="freeze">Freeze last frame</option>
                  </select>
                </label>

                {isVideo && (
                  <>
                    <label>
                      Bitrate
                      <select value={bitrate} onChange={(e) => setBitrate(Number(e.target.value))}>
                        <option value={2}>2 Mbps · draft</option>
                        <option value={6}>6 Mbps · standard</option>
                        <option value={12}>12 Mbps · high</option>
                      </select>
                    </label>
                    <p className="export-hint">
                      {checkingCodec
                        ? 'Checking WebCodecs encoder…'
                        : codec
                        ? `Encoder ready: ${codec.toUpperCase()}`
                        : 'No compatible WebCodecs encoder found for this size/FPS.'}
                    </p>
                  </>
                )}
              </>
            )}

            <label>
              Filename
              <input value={filename} maxLength={100} onChange={(e) => setFilename(e.target.value)} />
            </label>
          </fieldset>

          <div className="export-summary">
            <div className="export-summary-row">
              <span>Output</span>
              <strong>{isJson ? 'Config JSON' : `${width} × ${height} ${format.toUpperCase()}`}</strong>
            </div>
            {temporal && (
              <div className="export-summary-row">
                <span>Frames</span>
                <strong>{totalFrames} frames · {videoFps} fps</strong>
              </div>
            )}
            <div className="export-summary-row">
              <span>Estimated size</span>
              <strong>~{estSize}</strong>
            </div>
          </div>

          {isGif && !validGif && (
            <p className="export-alert" role="alert">
              GIF export supports up to 1024 px per side and 120 frames.
            </p>
          )}
          {isSequence && !validSequence && (
            <p className="export-alert" role="alert">
              PNG ZIP sequence supports up to 2048 px per side and 60 frames.
            </p>
          )}
          {error && (
            <p className="export-alert" role="alert">
              {error}
            </p>
          )}

          {progress && (
            <div className="export-progress" aria-live="polite">
              <span>Rendering frame {progress.current} / {progress.total}</span>
              <progress value={progress.current} max={progress.total} />
            </div>
          )}

          <button
            type="button"
            className="export-submit"
            disabled={busy || (!isJson && (!valid || !validTemporal))}
            onClick={() => void exportFile()}
          >
            <IconExport style={{ width: 15, height: 15 }} />
            <span>{busy ? 'Rendering…' : `Download ${format.toUpperCase()}`}</span>
          </button>

          {busy && temporal && (
            <button type="button" className="ui-btn" onClick={() => abortRef.current?.abort()}>
              Cancel render
            </button>
          )}
        </aside>
      </div>
    </main>
  );
}
