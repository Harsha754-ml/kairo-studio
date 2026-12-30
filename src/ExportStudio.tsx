import React, { useEffect, useMemo, useRef, useState } from 'react';
import { applyTracks } from './keyframes';
import { renderPngSequence } from './sequenceExport';
import { compositionTime, type RangeMode } from './exportTiming';
import { renderVideo, supportedVideoCodec } from './videoExport';
import { createProject, getActiveLayer, getActiveScene, serializeProjectV3, type InteractionEvent } from './projectModel';
import { listProjects, loadProjectById } from './projectStore';
import { exportProjectJson } from './store';
import { loadRenderer } from './renderer';
import { getExportSnapshot, getProjectExportSnapshot, type ExportSnapshot } from './exportSnapshot';
import { getToolInfo, projectRoute, routeFor, type ToolId } from './registry';
import { ThemeControl } from './ThemeControl';
import { createLiveEngine, hasLiveEngine } from './engine/liveRegistry';
import { isScenePureVector, type CompositorLayer, type CompositorSceneInput } from './engine/compositor';
import { applyMaterialOverlay } from './engine/materials';
import { encodeAnimatedGif } from './engine/gifEncoder';
import { detectCapabilities } from './engine/capabilities';
import { applyDpiToPngBlob } from './export/pngMetadata';
import { buildAnimatedSvg } from './export/animatedSvg';
import { exportProjectBundle } from './assets/projectBundle';
import { renderQueue, type RenderJob } from './export/renderQueue';
import { runUnifiedSceneExport } from './export/unifiedRender';
import { CompositorStage } from './components/CompositorStage';
import { IconBack, IconExport, IconStepBack, IconStepForward } from './components/Icons';
import { trackEvent } from './privacy/consent';
import type { LiveEngine, PointerState } from './engine/types';
import './exportStudio.css';

type Format = 'png' | 'jpeg' | 'webp' | 'svg' | 'animated-svg' | 'gif' | 'mp4' | 'webm' | 'png-sequence' | 'jpeg-sequence' | 'webp-sequence' | 'svg-sequence' | 'json' | 'bundle';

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
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function pointerAtTime(log: InteractionEvent[] | undefined, time: number): PointerState {
  const neutral: PointerState = {
    x: 0.5, y: 0.5, prevX: 0.5, prevY: 0.5, dx: 0, dy: 0,
    down: false, inside: false, button: 0, shift: false, moved: false,
  };
  if (!log || log.length === 0) return neutral;
  let match: InteractionEvent | undefined;
  for (let i = log.length - 1; i >= 0; i--) {
    if (log[i].t <= time + 0.05) {
      match = log[i];
      break;
    }
  }
  if (!match) return neutral;
  return {
    x: match.x,
    y: match.y,
    prevX: match.x - match.dx,
    prevY: match.y - match.dy,
    dx: match.dx,
    dy: match.dy,
    down: match.down,
    inside: true,
    button: 0,
    shift: match.shift,
    moved: Math.abs(match.dx) > 0 || Math.abs(match.dy) > 0,
  };
}

export default function ExportStudio({
  projectId,
  toolId,
  navigate,
}: {
  projectId?: string;
  toolId?: ToolId;
  navigate: (path: string) => void;
}) {
  const initialSnap = projectId ? getProjectExportSnapshot(projectId) : toolId ? getExportSnapshot(toolId) : undefined;
  const [snapshot, setSnapshot] = useState<ExportSnapshot | undefined>(initialSnap);
  const [draw, setDraw] = useState<Awaited<ReturnType<typeof loadRenderer>> | null>(null);
  const [loadedProject, setLoadedProject] = useState<Awaited<ReturnType<typeof loadProjectById>>>(null);

  const [format, setFormat] = useState<Format>('png');
  const [width, setWidth] = useState(initialSnap?.width ?? 1080);
  const [height, setHeight] = useState(initialSnap?.height ?? 1080);
  const [fit, setFit] = useState<'fit' | 'fill' | 'stretch'>('fit');
  const [bgMode, setBgMode] = useState<'original' | 'transparent' | 'solid'>('original');
  const [matteColor, setMatteColor] = useState(initialSnap?.background ?? '#111111');
  const [quality, setQuality] = useState(0.92);
  const [filename, setFilename] = useState(
    (initialSnap?.sceneName ?? initialSnap?.params.tool ?? toolId ?? 'kairo').toLowerCase().replace(/[^a-z0-9]+/g, '-')
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [frame, setFrame] = useState(initialSnap?.frame ?? 0);

  const [videoFps, setVideoFps] = useState(initialSnap?.fps ?? 30);
  const [videoDuration, setVideoDuration] = useState(
    Math.min(600, Math.max(0.5, initialSnap ? initialSnap.workEnd - initialSnap.workStart : 5))
  );
  const [rangeStart, setRangeStart] = useState(initialSnap?.workStart ?? 0);
  const [rangeEnd, setRangeEnd] = useState(initialSnap?.workEnd ?? 10);
  const [rangeMode, setRangeMode] = useState<RangeMode>('repeat');
  const [bitrate, setBitrate] = useState(8);
  const [dpi, setDpi] = useState(initialSnap?.width && initialSnap.width >= 2400 ? 300 : 72);
  const [jobs, setJobs] = useState<RenderJob[]>([]);
  const [codec, setCodec] = useState<Awaited<ReturnType<typeof supportedVideoCodec>>>(null);
  const [checkingCodec, setCheckingCodec] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => renderQueue.subscribe(setJobs), []);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewEngineRef = useRef<LiveEngine | null>(null);
  const caps = useMemo(() => detectCapabilities(), []);

  // Load project or fallback tool strictly matching the current route identity (fixes K04)
  useEffect(() => {
    let active = true;
    const hydrate = async () => {
      if (projectId) {
        const proj = await loadProjectById(projectId).catch(() => null);
        if (!active) return;
        if (!proj) {
          setSnapshot(undefined);
          setLoadedProject(null);
          setError(`Project “${projectId}” was not found in local storage.`);
          return;
        }
        setLoadedProject(proj);
        const snapValid = snapshot?.projectId === proj.id && snapshot?.sceneUpdatedAt === proj.updatedAt;
        if (!snapValid) {
          const sc = getActiveScene(proj);
          const ly = getActiveLayer(sc);
          setSnapshot({
            params: ly.params,
            tracks: ly.keyframes.map((t) => ({
              key: t.key as never,
              ease: (['linear', 'hold', 'ease-in-out'].includes(t.ease) ? t.ease : 'linear') as 'linear' | 'hold' | 'ease-in-out',
              keys: t.keys.filter((k) => typeof k.value === 'number').map((k) => ({ time: k.time, value: Number(k.value) })),
            })),
            frame: 0,
            fps: sc.timeline.fps,
            duration: sc.timeline.duration,
            workStart: sc.timeline.workStart,
            workEnd: sc.timeline.workEnd,
            projectId: proj.id,
            projectName: proj.name,
            sceneId: sc.id,
            sceneName: sc.name,
            sceneUpdatedAt: proj.updatedAt,
            scene: structuredClone(sc),
            width: sc.dimensions.width,
            height: sc.dimensions.height,
            background: sc.background,
            loopMode: sc.timeline.loopMode,
            interactionLog: ly.interactionLog,
          });
          setWidth(sc.dimensions.width);
          setHeight(sc.dimensions.height);
          setMatteColor(sc.background);
          setFilename((sc.name || proj.name).toLowerCase().replace(/[^a-z0-9]+/g, '-'));
          setVideoFps(sc.timeline.fps);
          setRangeStart(sc.timeline.workStart);
          setRangeEnd(sc.timeline.workEnd);
          setVideoDuration(Math.max(0.5, sc.timeline.workEnd - sc.timeline.workStart));
        }
      } else if (toolId && !snapshot) {
        const all = await listProjects().catch(() => []);
        const match = all.find((pr) => getActiveLayer(getActiveScene(pr)).engineId === toolId) ?? createProject(toolId);
        if (active) {
          const sc = getActiveScene(match);
          const ly = getActiveLayer(sc);
          setLoadedProject(match);
          setSnapshot({
            params: ly.params,
            tracks: ly.keyframes.map((t) => ({
              key: t.key as never,
              ease: (['linear', 'hold', 'ease-in-out'].includes(t.ease) ? t.ease : 'linear') as 'linear' | 'hold' | 'ease-in-out',
              keys: t.keys.filter((k) => typeof k.value === 'number').map((k) => ({ time: k.time, value: Number(k.value) })),
            })),
            frame: 0,
            fps: sc.timeline.fps,
            duration: sc.timeline.duration,
            workStart: sc.timeline.workStart,
            workEnd: sc.timeline.workEnd,
            projectId: match.id,
            projectName: match.name,
            sceneId: sc.id,
            sceneName: sc.name,
            sceneUpdatedAt: match.updatedAt,
            scene: structuredClone(sc),
            width: sc.dimensions.width,
            height: sc.dimensions.height,
            background: sc.background,
            loopMode: sc.timeline.loopMode,
            interactionLog: ly.interactionLog,
          });
          setWidth(sc.dimensions.width);
          setHeight(sc.dimensions.height);
          setMatteColor(sc.background);
          setVideoFps(sc.timeline.fps);
          setRangeStart(sc.timeline.workStart);
          setRangeEnd(sc.timeline.workEnd);
          setVideoDuration(Math.max(0.5, sc.timeline.workEnd - sc.timeline.workStart));
        }
      }
    };
    void hydrate();
    return () => {
      active = false;
    };
  }, [projectId, toolId]);

  const activeTool: ToolId = snapshot?.params.tool ?? toolId ?? 'FORM';
  const info = getToolInfo(activeTool);
  const isLive = hasLiveEngine(activeTool);
  const canAnimate = info.caps.animated;
  const canAlpha = info.caps.transparency;
  const isPeriodic = info.caps.periodicLoop;

  useEffect(() => {
    let active = true;
    loadRenderer(activeTool)
      .then((fn) => {
        if (active) setDraw(() => fn);
      })
      .catch(() => setError('Could not load renderer.'));
    return () => {
      active = false;
    };
  }, [activeTool]);

  const isVideo = format === 'mp4' || format === 'webm';
  const isSequence = format === 'png-sequence' || format === 'jpeg-sequence' || format === 'webp-sequence' || format === 'svg-sequence';
  const isGif = format === 'gif';
  const isBundle = format === 'bundle';
  const isAnimatedSvg = format === 'animated-svg';
  const isJson = format === 'json' || isBundle;
  const isStill = format === 'png' || format === 'jpeg' || format === 'webp';
  const temporal = isVideo || isSequence || isGif || isAnimatedSvg;

  useEffect(() => {
    if (!isVideo) {
      setCodec(null);
      return;
    }
    let active = true;
    setCodec(null);
    setCheckingCodec(true);
    supportedVideoCodec(format, width, height, videoFps)
      .then((v) => {
        if (active) {
          setCodec(v);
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

  const fps = snapshot?.fps ?? 30;
  const duration = snapshot?.duration ?? 10;

  const rawSvg = useMemo(() => {
    if (!draw || !snapshot || isLive) return '';
    try {
      return draw(
        applyTracks(
          {
            ...snapshot.params,
            transparent: canAlpha ? (bgMode === 'original' ? snapshot.params.transparent : bgMode === 'transparent') : false,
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
  }, [draw, snapshot, bgMode, frame, fps, canAlpha, isLive]);

  const compositorInput = useMemo<CompositorSceneInput | null>(() => {
    const sc = snapshot?.scene;
    if (!sc) return null;
    return {
      width,
      height,
      background: bgMode === 'solid' ? matteColor : sc.background,
      transparent: canAlpha && bgMode === 'transparent',
      layers: sc.layers as unknown as CompositorLayer[],
    };
  }, [snapshot?.scene, width, height, bgMode, matteColor, canAlpha]);

  const useCompositor = useMemo(() => {
    if (!compositorInput) return false;
    return (
      compositorInput.layers.length > 1 ||
      compositorInput.layers.some(
        (l) =>
          (l.kind && l.kind !== 'engine') ||
          (l.maskMode && l.maskMode !== 'none') ||
          l.transform.x !== 0 ||
          l.transform.y !== 0 ||
          l.transform.scale !== 1 ||
          (l.transform.scaleX !== undefined && l.transform.scaleX !== 1) ||
          (l.transform.scaleY !== undefined && l.transform.scaleY !== 1) ||
          l.transform.rotation !== 0 ||
          (l.modifiers && l.modifiers.length > 0)
      )
    );
  }, [compositorInput]);

  const vectorCompatible =
    !useCompositor && !isLive && rawSvg !== '' && !/<image\b/i.test(rawSvg) && info.caps.vectorExport &&
    (!compositorInput || isScenePureVector(compositorInput));
  const effectiveBg =
    bgMode === 'solid'
      ? matteColor
      : (format === 'jpeg' || isVideo || isGif) && (bgMode === 'transparent' || snapshot?.params.transparent)
      ? matteColor
      : bgMode === 'original'
      ? snapshot?.params.transparent
        ? null
        : snapshot?.background ?? snapshot?.params.background ?? '#111111'
      : null;

  const outputSvg = useMemo(() => (rawSvg ? framed(rawSvg, width, height, fit, effectiveBg) : ''), [rawSvg, width, height, fit, effectiveBg]);

  // Mount live preview engine when we don't have a captured still or when user scrubs
  useEffect(() => {
    if (!isLive || !snapshot || !previewCanvasRef.current || snapshot.capturedFrameDataUrl) return;
    let disposed = false;
    const canvas = previewCanvasRef.current;

    createLiveEngine(activeTool)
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
        const aspect = width / Math.max(1, height);
        const pw = aspect >= 1 ? Math.min(720, width) : Math.max(160, Math.round(Math.min(720, height) * aspect));
        const ph = aspect >= 1 ? Math.max(160, Math.round(pw / aspect)) : Math.min(720, height);
        canvas.width = pw;
        canvas.height = ph;
        const p = applyTracks(snapshot.params, snapshot.tracks, frame / fps);
        const warm = eng.isStateful ? 16 : 1;
        for (let i = 0; i < warm; i++) {
          eng.render({
            width: pw,
            height: ph,
            dpr: 1,
            time: (frame / fps) * p.speed + i * 0.025,
            dt: 0.025,
            frame,
            playing: Boolean(eng.isStateful),
            pointer: pointerAtTime(snapshot.interactionLog, (frame / fps) + i * 0.025),
            params: { ...p, transparent: canAlpha && bgMode === 'transparent' },
            raster: snapshot.raster,
            quality: 'high',
          });
        }
      })
      .catch(() => {});

    return () => {
      disposed = true;
      previewEngineRef.current?.dispose();
      previewEngineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLive, activeTool, snapshot, width, height, bgMode]);

  const totalFrames = Math.max(1, Math.round(videoDuration * videoFps));
  const maxTex = caps.maxTextureSize || 4096;
  const validDims =
    Number.isInteger(width) &&
    Number.isInteger(height) &&
    width >= 64 &&
    height >= 64 &&
    width <= Math.min(4096, maxTex) &&
    height <= Math.min(4096, maxTex) &&
    width * height <= 16_777_216;
  const validDuration = Number.isFinite(videoDuration) && videoDuration >= 0.2 && videoDuration <= 600;
  const validRange = Number.isFinite(rangeStart) && Number.isFinite(rangeEnd) && rangeStart >= 0 && rangeEnd <= duration && rangeEnd > rangeStart;
  const validGif = !isGif || (totalFrames <= 150 && width <= 1024 && height <= 1024);
  const validSequence = !isSequence || (totalFrames <= 120 && width <= 2048 && height <= 2048);
  const validExport =
    isJson ||
    (validDims &&
      ((format !== 'svg' && format !== 'animated-svg' && format !== 'svg-sequence') || vectorCompatible) &&
      (!temporal || (validDuration && validRange && validGif && validSequence && (!isVideo || Boolean(codec)))));

  const estSize = useMemo(() => {
    if (isJson) {
      return formatBytes(
        loadedProject ? serializeProjectV3(loadedProject).length : snapshot ? exportProjectJson(snapshot.params, filename).length : 1024
      );
    }
    if (format === 'svg') return formatBytes(outputSvg.length);
    const px = width * height;
    if (format === 'png') return formatBytes(Math.round(px * 0.62));
    if (format === 'jpeg') return formatBytes(Math.round(px * (0.08 + quality * 0.2)));
    if (format === 'webp') return formatBytes(Math.round(px * (0.05 + quality * 0.14)));
    if (isGif) return formatBytes(Math.round(px * 0.16 * totalFrames));
    if (isSequence) return formatBytes(Math.round(px * 0.45 * totalFrames));
    if (isVideo) return formatBytes(Math.round((bitrate * 1_000_000 * videoDuration) / 8));
    return '—';
  }, [format, isJson, isGif, isSequence, isVideo, width, height, quality, bitrate, videoDuration, totalFrames, outputSvg.length, loadedProject, snapshot, filename]);

  const applyMultiplier = (mul: number) => {
    const bw = snapshot?.width ?? 1080;
    const bh = snapshot?.height ?? 1080;
    setWidth(Math.min(4096, Math.max(64, Math.round(bw * mul))));
    setHeight(Math.min(4096, Math.max(64, Math.round(bh * mul))));
  };

  const applyResolutionPreset = (edge: number) => {
    const landscape = width >= height;
    const aspect = width / Math.max(1, height);
    if (landscape) {
      const h = edge;
      const w = Math.min(4096, Math.round((h * aspect) / 2) * 2);
      setWidth(w);
      setHeight(h);
    } else {
      const w = edge;
      const h = Math.min(4096, Math.round((w / aspect) / 2) * 2);
      setWidth(w);
      setHeight(h);
    }
  };

  const exportFile = async () => {
    setError('');
    if (!snapshot) return;
    const safeName = filename.trim().replace(/[^a-z0-9._-]+/gi, '-').replace(/^\.+/, '') || 'kairo-artwork';

    if (isBundle) {
      if (!loadedProject) {
        setError('Open a saved project to export a self-contained ZIP bundle.');
        return;
      }
      setBusy(true);
      try {
        const res = await exportProjectBundle(loadedProject);
        trigger(res.blob, `${safeName}.kairo.zip`);
        if (res.missingAssets.length) {
          setError(`Bundle exported; missing local assets: ${res.missingAssets.join(', ')}`);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Bundle export failed.');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (isJson) {
      const body = loadedProject
        ? serializeProjectV3(loadedProject)
        : exportProjectJson(snapshot.params, safeName);
      trigger(new Blob([body], { type: 'application/json' }), `${safeName}.json`);
      return;
    }

    if (!validExport) {
      setError('Invalid export settings. Check resolution, format compatibility, or codec availability.');
      return;
    }

    setBusy(true);
    try {
      // Unified multi-layer / type / adjustment / object compositor export (K05)
      if (useCompositor && compositorInput && format !== 'svg' && format !== 'animated-svg' && format !== 'svg-sequence') {
        const controller = new AbortController();
        abortRef.current = controller;
        const blob = await runUnifiedSceneExport({
          scene: compositorInput,
          format: format as Parameters<typeof runUnifiedSceneExport>[0]['format'],
          width,
          height,
          dpi,
          quality,
          fps: videoFps,
          duration: videoDuration,
          rangeStart,
          rangeEnd,
          loopMode: rangeMode === 'repeat' ? 'periodic' : rangeMode === 'pingpong' ? 'pingpong' : rangeMode === 'stretch' ? 'stretch' : 'freeze',
          bitrateMbps: bitrate,
          transparent: canAlpha && bgMode === 'transparent',
          matteColor: effectiveBg ?? matteColor,
          codec,
          raster: snapshot.raster,
          interactionLog: snapshot.interactionLog,
          signal: controller.signal,
          progress: (current, total) => setProgress({ current, total }),
        });
        const ext = format === 'jpeg' ? 'jpg' : format.includes('sequence') ? 'zip' : format;
        trigger(blob, `${safeName}.${ext}`);
        return;
      }

      if (format === 'svg') {
        trigger(new Blob([outputSvg], { type: 'image/svg+xml' }), `${safeName}.svg`);
        return;
      }

      if (format === 'animated-svg') {
        const animSvg = await buildAnimatedSvg({
          params: snapshot.params,
          width,
          height,
          duration: videoDuration,
          fps: videoFps,
          samples: Math.min(24, Math.max(6, Math.round(videoDuration * 2))),
          background: effectiveBg,
          fit,
        });
        trigger(new Blob([animSvg], { type: 'image/svg+xml' }), `${safeName}-animated.svg`);
        return;
      }

      // Direct still-image fidelity using captured frame when available for stateful engines!
      if (isStill && isLive && snapshot.capturedFrameDataUrl && info.caps.stateReplay) {
        const img = new Image();
        await new Promise<void>((res, rej) => {
          img.onload = () => res();
          img.onerror = () => rej(Error('Could not load captured frame'));
          img.src = snapshot.capturedFrameDataUrl!;
        });
        const out = document.createElement('canvas');
        out.width = width;
        out.height = height;
        const ctx = out.getContext('2d')!;
        if (effectiveBg || format === 'jpeg') {
          ctx.fillStyle = effectiveBg ?? matteColor;
          ctx.fillRect(0, 0, width, height);
        }
        ctx.drawImage(img, 0, 0, width, height);
        let blob = await new Promise<Blob | null>((res) => out.toBlob(res, `image/${format}`, quality));
        if (!blob) throw Error(`${format.toUpperCase()} encoding failed.`);
        if (format === 'png') blob = await applyDpiToPngBlob(blob, dpi);
        trigger(blob, `${safeName}.${format === 'jpeg' ? 'jpg' : format}`);
        return;
      }

      // GIF export
      if (isGif) {
        const controller = new AbortController();
        abortRef.current = controller;
        const framesData: Uint8ClampedArray[] = [];
        const c = document.createElement('canvas');
        c.width = width;
        c.height = height;
        const ctx = c.getContext('2d')!;
        const eng = isLive ? await createLiveEngine(activeTool) : null;
        if (eng) eng.mount(c);
        try {
          for (let i = 0; i < totalFrames; i++) {
            if (controller.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
            const compTime = compositionTime(i, videoFps, rangeStart, rangeEnd, totalFrames, rangeMode);
            const p = applyTracks(snapshot.params, snapshot.tracks, compTime);
            if (eng) {
              eng.render({
                width, height, dpr: 1, time: compTime * p.speed, dt: 1 / videoFps, frame: i, playing: true,
                pointer: pointerAtTime(snapshot.interactionLog, compTime),
                params: { ...p, transparent: false }, raster: snapshot.raster, quality: 'high',
              });
            } else if (draw) {
              const svg = framed(draw(p, compTime * p.speed, snapshot.raster), width, height, fit, effectiveBg ?? '#111111');
              const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
              try {
                const img = new Image();
                await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(Error('Frame render failed')); img.src = url; });
                ctx.fillStyle = effectiveBg ?? '#111111';
                ctx.fillRect(0, 0, width, height);
                ctx.drawImage(img, 0, 0, width, height);
              } finally {
                URL.revokeObjectURL(url);
              }
            }
            framesData.push(ctx.getImageData(0, 0, width, height).data);
            setProgress({ current: i + 1, total: totalFrames });
            await new Promise((r) => setTimeout(r, 0));
          }
          trigger(encodeAnimatedGif(width, height, framesData, videoFps), `${safeName}.gif`);
        } finally {
          eng?.dispose();
        }
        return;
      }

      // PNG sequence ZIP
      if (format === 'png-sequence' && !isLive && draw) {
        const controller = new AbortController();
        abortRef.current = controller;
        const blob = await renderPngSequence({
          width, height, fps: videoFps, duration: videoDuration, rangeStart, rangeEnd, rangeMode,
          params: { ...snapshot.params, transparent: canAlpha ? (bgMode === 'original' ? snapshot.params.transparent : bgMode === 'transparent') : false },
          tracks: snapshot.tracks, raster: snapshot.raster, draw,
          wrap: (svg) => framed(svg, width, height, fit, effectiveBg),
          signal: controller.signal,
          progress: (current, total) => setProgress({ current, total }),
        });
        trigger(blob, `${safeName}.zip`);
        return;
      }

      // Video MP4/WebM (SVG path)
      if (isVideo && codec && draw && !isLive) {
        const controller = new AbortController();
        abortRef.current = controller;
        const blob = await renderVideo({
          format, codec, width, height, fps: videoFps, duration: videoDuration, rangeStart, rangeEnd, rangeMode,
          bitrate: bitrate * 1_000_000,
          params: { ...snapshot.params, transparent: canAlpha ? (bgMode === 'original' ? snapshot.params.transparent : bgMode === 'transparent') : false },
          tracks: snapshot.tracks, raster: snapshot.raster, draw,
          wrap: (svg) => framed(svg, width, height, fit, effectiveBg),
          signal: controller.signal,
          progress: (current, total) => setProgress({ current, total }),
        });
        trigger(blob, `${safeName}.${format}`);
        return;
      }

      // Live GPU / Canvas2D still capture (stateless or non-cached)
      if (isStill && isLive) {
        const gpuCanvas = document.createElement('canvas');
        gpuCanvas.width = width;
        gpuCanvas.height = height;
        const eng = await createLiveEngine(activeTool);
        if (!eng) throw Error('Renderer unavailable.');
        try {
          eng.mount(gpuCanvas);
          const p = applyTracks(snapshot.params, snapshot.tracks, frame / fps);
          const warm = eng.isStateful ? 24 : 1;
          for (let i = 0; i < warm; i++) {
            eng.render({
              width, height, dpr: 1, time: (frame / fps) * p.speed + i * 0.025, dt: 0.025, frame,
              playing: Boolean(eng.isStateful),
              pointer: pointerAtTime(snapshot.interactionLog, frame / fps),
              params: { ...p, transparent: canAlpha && bgMode === 'transparent' },
              raster: snapshot.raster, quality: 'high',
            });
          }
          const out = document.createElement('canvas');
          out.width = width;
          out.height = height;
          const octx = out.getContext('2d')!;
          if (effectiveBg || format === 'jpeg') {
            octx.fillStyle = effectiveBg ?? matteColor;
            octx.fillRect(0, 0, width, height);
          }
          octx.drawImage(gpuCanvas, 0, 0, width, height);
          if (p.material !== 'none') applyMaterialOverlay(octx, width, height, p, (frame / fps) * p.speed);
          let blob = await new Promise<Blob | null>((res) => out.toBlob(res, `image/${format}`, quality));
          if (!blob) throw Error(`${format.toUpperCase()} encoding failed.`);
          if (format === 'png') blob = await applyDpiToPngBlob(blob, dpi);
          trigger(blob, `${safeName}.${format === 'jpeg' ? 'jpg' : format}`);
        } finally {
          eng.dispose();
        }
        return;
      }

      // Live GPU Video (MP4 / WebM) — supports long durations via incremental CanvasSource encoding
      if (isVideo && codec && isLive) {
        const { BufferTarget, CanvasSource, Output, Mp4OutputFormat, WebMOutputFormat, Quality } = await import('mediabunny');
        const controller = new AbortController();
        abortRef.current = controller;
        const gpuCanvas = document.createElement('canvas');
        gpuCanvas.width = width;
        gpuCanvas.height = height;
        const eng = await createLiveEngine(activeTool);
        if (!eng) throw Error('GPU video renderer unavailable.');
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
              width, height, dpr: 1, time: compTime * p.speed, dt: 1 / videoFps, frame: i, playing: true,
              pointer: pointerAtTime(snapshot.interactionLog, compTime),
              params: { ...p, transparent: false }, raster: snapshot.raster, quality: 'high',
            });
            octx.fillStyle = effectiveBg ?? matteColor;
            octx.fillRect(0, 0, width, height);
            octx.drawImage(gpuCanvas, 0, 0, width, height);
            if (p.material !== 'none') applyMaterialOverlay(octx, width, height, p, compTime * p.speed);
            await source.add(i / videoFps, 1 / videoFps);
            setProgress({ current: i + 1, total: totalFrames });
          }
          await output.finalize();
          if (!target.buffer) throw Error('Encoder produced no output.');
          trigger(new Blob([target.buffer], { type: format === 'mp4' ? 'video/mp4' : 'video/webm' }), `${safeName}.${format}`);
        } finally {
          eng.dispose();
        }
        return;
      }

      // Live PNG sequence ZIP
      if (format === 'png-sequence' && isLive) {
        const { zipSync } = await import('fflate');
        const controller = new AbortController();
        abortRef.current = controller;
        const gpuCanvas = document.createElement('canvas');
        gpuCanvas.width = width;
        gpuCanvas.height = height;
        const eng = await createLiveEngine(activeTool);
        if (!eng) throw Error('Sequence renderer unavailable.');
        const files: Record<string, Uint8Array> = {};
        try {
          eng.mount(gpuCanvas);
          for (let i = 0; i < totalFrames; i++) {
            if (controller.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
            const compTime = compositionTime(i, videoFps, rangeStart, rangeEnd, totalFrames, rangeMode);
            const p = applyTracks(snapshot.params, snapshot.tracks, compTime);
            eng.render({
              width, height, dpr: 1, time: compTime * p.speed, dt: 1 / videoFps, frame: i, playing: true,
              pointer: pointerAtTime(snapshot.interactionLog, compTime),
              params: { ...p, transparent: canAlpha && bgMode === 'transparent' },
              raster: snapshot.raster, quality: 'high',
            });
            const blob = await new Promise<Blob | null>((res) => gpuCanvas.toBlob(res, 'image/png'));
            if (!blob) throw Error('PNG encoding failed');
            files[`frame-${String(i + 1).padStart(5, '0')}.png`] = new Uint8Array(await blob.arrayBuffer());
            setProgress({ current: i + 1, total: totalFrames });
          }
          trigger(new Blob([zipSync(files, { level: 0 }) as BlobPart], { type: 'application/zip' }), `${safeName}.zip`);
        } finally {
          eng.dispose();
        }
        return;
      }

      // SVG / JPEG / WebP sequence ZIP
      if (format === 'svg-sequence' || format === 'jpeg-sequence' || format === 'webp-sequence') {
        const { zipSync } = await import('fflate');
        const controller = new AbortController();
        abortRef.current = controller;
        const files: Record<string, Uint8Array> = {};
        const enc = new TextEncoder();
        const c = document.createElement('canvas');
        c.width = width;
        c.height = height;
        const ctx = c.getContext('2d')!;
        const eng = isLive ? await createLiveEngine(activeTool) : null;
        if (eng) eng.mount(c);
        try {
          for (let i = 0; i < totalFrames; i++) {
            if (controller.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
            const compTime = compositionTime(i, videoFps, rangeStart, rangeEnd, totalFrames, rangeMode);
            const p = applyTracks(snapshot.params, snapshot.tracks, compTime);
            const idxName = `frame-${String(i + 1).padStart(5, '0')}`;
            if (format === 'svg-sequence' && draw) {
              const svg = framed(draw(p, compTime * p.speed, snapshot.raster), width, height, fit, effectiveBg);
              files[`${idxName}.svg`] = enc.encode(svg);
            } else {
              if (eng) {
                eng.render({
                  width, height, dpr: 1, time: compTime * p.speed, dt: 1 / videoFps, frame: i, playing: true,
                  pointer: pointerAtTime(snapshot.interactionLog, compTime),
                  params: { ...p, transparent: false }, raster: snapshot.raster, quality: 'high',
                });
              } else if (draw) {
                const svg = framed(draw(p, compTime * p.speed, snapshot.raster), width, height, fit, effectiveBg ?? matteColor);
                const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
                try {
                  const img = new Image();
                  await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(Error('Sequence frame failed')); img.src = url; });
                  ctx.fillStyle = effectiveBg ?? matteColor;
                  ctx.fillRect(0, 0, width, height);
                  ctx.drawImage(img, 0, 0, width, height);
                } finally {
                  URL.revokeObjectURL(url);
                }
              }
              const mime = format === 'jpeg-sequence' ? 'image/jpeg' : 'image/webp';
              const ext = format === 'jpeg-sequence' ? 'jpg' : 'webp';
              const b = await new Promise<Blob | null>((res) => c.toBlob(res, mime, quality));
              if (!b) throw Error(`${ext.toUpperCase()} encoding failed.`);
              files[`${idxName}.${ext}`] = new Uint8Array(await b.arrayBuffer());
            }
            setProgress({ current: i + 1, total: totalFrames });
          }
          trigger(new Blob([zipSync(files, { level: 0 }) as BlobPart], { type: 'application/zip' }), `${safeName}.zip`);
        } finally {
          eng?.dispose();
        }
        return;
      }

      // Standard SVG -> Raster still export
      if (!outputSvg) throw Error('Preview is not ready.');
      const url = URL.createObjectURL(new Blob([outputSvg], { type: 'image/svg+xml' }));
      try {
        const img = new Image();
        await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(Error('Rasterization failed.')); img.src = url; });
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(img, 0, 0);
        if (snapshot.params.material !== 'none') applyMaterialOverlay(ctx, width, height, snapshot.params, (frame / fps) * snapshot.params.speed);
        let blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, `image/${format}`, quality));
        if (!blob) throw Error(`${format.toUpperCase()} encoding unavailable.`);
        if (format === 'png') blob = await applyDpiToPngBlob(blob, dpi);
        trigger(blob, `${safeName}.${format === 'jpeg' ? 'jpg' : format}`);
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch (e) {
      if ((e as DOMException)?.name !== 'AbortError') {
        trackEvent('export_failed', { format });
        setError(e instanceof Error ? e.message : 'Export failed.');
      }
    } finally {
      abortRef.current = null;
      setBusy(false);
      setProgress(null);
    }
  };

  const backPath = projectId ? projectRoute(projectId, snapshot?.sceneId) : routeFor(activeTool);

  return (
    <main className="export-studio">
      <header className="export-header">
        <button type="button" className="ui-btn" disabled={busy} onClick={() => navigate(backPath)}>
          <IconBack />
          Back
        </button>
        <div className="export-header-meta">
          <strong>Export</strong>
          <span>{snapshot?.projectName ? `${snapshot.projectName} / ` : ''}{snapshot?.sceneName ?? info.name}</span>
        </div>
        <ThemeControl />
      </header>

      <div className="export-content">
        <section className="export-stage">
          <div className="export-stage-head">
            <span className="mono">{width} × {height} · {format.toUpperCase()}</span>
            <span className={`export-loop-note${isPeriodic ? '' : ' warn'}`}>
              {isPeriodic ? 'Verified periodic 10s loop' : 'Stateful simulation — replay only'}
            </span>
          </div>

          <div className="export-preview">
            <div
              className="export-art"
              style={{
                aspectRatio: `${width} / ${height}`,
                ['--export-ar' as string]: width / Math.max(1, height),
              }}
            >
              {useCompositor && compositorInput ? (
                <CompositorStage
                  scene={compositorInput}
                  activeLayerId={snapshot?.scene?.activeLayerId ?? compositorInput.layers[0]?.id ?? ''}
                  time={frame / fps}
                  frame={frame}
                  playing={false}
                  raster={snapshot?.raster}
                  quality="high"
                />
              ) : isLive && snapshot?.capturedFrameDataUrl && isStill ? (
                <img src={snapshot.capturedFrameDataUrl} alt="Captured scene preview" />
              ) : isLive ? (
                <canvas ref={previewCanvasRef} />
              ) : outputSvg ? (
                <div dangerouslySetInnerHTML={{ __html: outputSvg }} />
              ) : (
                <span className="export-hint">{error || 'Preparing preview…'}</span>
              )}
            </div>
          </div>

          <div className="export-scrub-bar">
            <button type="button" className="ui-icon-btn" disabled={!canAnimate || frame <= 0} onClick={() => setFrame((f) => Math.max(0, f - 1))} aria-label="Previous frame">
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
            <button type="button" className="ui-icon-btn" disabled={!canAnimate || frame >= Math.round(duration * fps) - 1} onClick={() => setFrame((f) => f + 1)} aria-label="Next frame">
              <IconStepForward />
            </button>
            <span className="mono">f{String(frame).padStart(3, '0')} · {(frame / fps).toFixed(2)}s</span>
          </div>
        </section>

        <aside className="export-settings">
          <div className="export-settings-scroll">
            <h1>Export settings</h1>

            <fieldset className="export-fields" disabled={busy}>
              <label>
                Format
                <select value={format} onChange={(e) => setFormat(e.target.value as Format)}>
                  <optgroup label="Image">
                    <option value="png">PNG</option>
                    <option value="jpeg">JPEG</option>
                    <option value="webp">WebP</option>
                  </optgroup>
                  {canAnimate && (
                    <optgroup label="Video">
                      <option value="mp4">MP4 (H.264)</option>
                      <option value="webm">WebM (VP9 / VP8)</option>
                    </optgroup>
                  )}
                  {canAnimate && (
                    <optgroup label="Animation">
                      <option value="gif">GIF</option>
                      <option value="png-sequence">PNG sequence (ZIP)</option>
                      <option value="jpeg-sequence">JPEG sequence (ZIP)</option>
                      <option value="webp-sequence">WebP sequence (ZIP)</option>
                      {vectorCompatible && <option value="svg-sequence">SVG sequence (ZIP)</option>}
                    </optgroup>
                  )}
                  {vectorCompatible && (
                    <optgroup label="Vector">
                      <option value="svg">SVG (static pure vector)</option>
                      {canAnimate && <option value="animated-svg">SVG (animated SMIL vector)</option>}
                    </optgroup>
                  )}
                  <optgroup label="Project">
                    <option value="json">JSON configuration</option>
                    {loadedProject && <option value="bundle">Self-contained bundle (.kairo.zip)</option>}
                  </optgroup>
                </select>
              </label>

              {format === 'png' && (
                <label>
                  Print density (PNG pHYs)
                  <select value={dpi} onChange={(e) => setDpi(Number(e.target.value))}>
                    <option value={72}>72 DPI (Screen)</option>
                    <option value={150}>150 DPI (Draft print)</option>
                    <option value={300}>300 DPI (High-res print)</option>
                    <option value={600}>600 DPI (Archival print)</option>
                  </select>
                </label>
              )}

              {!isJson && (
                <>
                  <div className="export-presets-row">
                    <button type="button" onClick={() => applyMultiplier(1)}>1×</button>
                    <button type="button" onClick={() => applyMultiplier(2)}>2×</button>
                    <button type="button" onClick={() => applyResolutionPreset(1080)}>1080p</button>
                    <button type="button" onClick={() => applyResolutionPreset(2160)}>4K</button>
                  </div>

                  <div className="export-dimensions">
                    <label>
                      Width (px)
                      <input type="number" min={64} max={4096} value={width} onChange={(e) => setWidth(Number(e.target.value))} />
                    </label>
                    <label>
                      Height (px)
                      <input type="number" min={64} max={4096} value={height} onChange={(e) => setHeight(Number(e.target.value))} />
                    </label>
                  </div>

                  {!isLive && (
                    <label>
                      Framing
                      <select value={fit} onChange={(e) => setFit(e.target.value as typeof fit)}>
                        <option value="fit">Fit</option>
                        <option value="fill">Fill</option>
                        <option value="stretch">Stretch</option>
                      </select>
                    </label>
                  )}

                  {canAlpha && (
                    <label>
                      Background
                      <select value={bgMode} onChange={(e) => setBgMode(e.target.value as typeof bgMode)}>
                        <option value="original">Original</option>
                        <option value="transparent">Transparent</option>
                        <option value="solid">Solid color</option>
                      </select>
                    </label>
                  )}

                  {(bgMode === 'solid' || format === 'jpeg' || isVideo || isGif) && (
                    <label>
                      Matte color
                      <input type="color" value={matteColor} onChange={(e) => setMatteColor(e.target.value)} />
                    </label>
                  )}

                  {(format === 'jpeg' || format === 'webp') && (
                    <label>
                      Quality <span className="mono">{Math.round(quality * 100)}%</span>
                      <input type="range" min={0.1} max={1} step={0.01} value={quality} onChange={(e) => setQuality(Number(e.target.value))} />
                    </label>
                  )}
                </>
              )}

              {temporal && (
                <>
                  <div className="export-presets-row">
                    <button type="button" onClick={() => setVideoDuration(10)}>10s</button>
                    <button type="button" onClick={() => setVideoDuration(30)}>30s</button>
                    <button type="button" onClick={() => setVideoDuration(60)}>1m</button>
                    <button type="button" onClick={() => setVideoDuration(300)}>5m</button>
                  </div>

                  <div className="export-dimensions">
                    <label>
                      FPS
                      <select value={videoFps} onChange={(e) => setVideoFps(Number(e.target.value))}>
                        {[12, 15, 24, 30, 60].map((f) => (
                          <option key={f} value={f}>{f}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Duration (s)
                      <input type="number" min={0.2} max={600} step={0.5} value={videoDuration} onChange={(e) => setVideoDuration(Number(e.target.value))} />
                    </label>
                  </div>

                  <label>
                    Timing mode
                    <select value={rangeMode} onChange={(e) => setRangeMode(e.target.value as RangeMode)}>
                      <option value="repeat">{isPeriodic ? 'Periodic loop' : 'Restart loop'}</option>
                      <option value="pingpong">Ping-pong</option>
                      <option value="stretch">Stretch</option>
                      <option value="freeze">Freeze last frame</option>
                    </select>
                  </label>

                  {isVideo && (
                    <label>
                      Bitrate (Mbps)
                      <select value={bitrate} onChange={(e) => setBitrate(Number(e.target.value))}>
                        <option value={4}>4 Mbps</option>
                        <option value={8}>8 Mbps</option>
                        <option value={16}>16 Mbps</option>
                        <option value={24}>24 Mbps</option>
                      </select>
                    </label>
                  )}

                  {isVideo && (
                    <p className="export-hint">
                      {checkingCodec ? 'Checking encoder…' : codec ? `Encoder: ${codec.toUpperCase()}` : 'No compatible encoder for this resolution/FPS.'}
                    </p>
                  )}
                </>
              )}

              <label>
                Filename
                <input value={filename} maxLength={100} onChange={(e) => setFilename(e.target.value)} />
              </label>
            </fieldset>

            {!validDims && <p className="export-alert" role="alert">Dimensions must be 64–{Math.min(4096, maxTex)} px (max 16 MP).</p>}
            {isGif && !validGif && <p className="export-alert" role="alert">GIF supports up to 1024 px and 150 frames.</p>}
            {isSequence && !validSequence && <p className="export-alert" role="alert">PNG ZIP supports up to 2048 px and 120 frames.</p>}
            {error && <p className="export-alert" role="alert">{error}</p>}
          </div>

          <div className="export-settings-footer">
            <div className="export-summary">
              <div className="export-summary-row">
                <span>Output</span>
                <strong>{isJson ? 'Project JSON' : `${width} × ${height} ${format.toUpperCase()}`}</strong>
              </div>
              {temporal && (
                <div className="export-summary-row">
                  <span>Frames</span>
                  <strong>{totalFrames} · {videoFps} fps</strong>
                </div>
              )}
              <div className="export-summary-row">
                <span>Estimated size</span>
                <strong>~{estSize}</strong>
              </div>
            </div>

            {progress && (
              <div>
                <div className="export-summary-row mono" style={{ fontSize: 10, marginBottom: 4 }}>
                  <span>Rendering</span>
                  <span>{progress.current} / {progress.total}</span>
                </div>
                <div className="ui-progress">
                  <div className="ui-progress-fill" style={{ width: `${Math.round((progress.current / Math.max(1, progress.total)) * 100)}%` }} />
                </div>
              </div>
            )}

            <button type="button" className="export-submit" disabled={busy || !validExport} onClick={() => void exportFile()}>
              <IconExport style={{ width: 14, height: 14 }} />
              {busy ? 'Rendering…' : `Download ${format.toUpperCase()}`}
            </button>

            <button
              type="button"
              className="ui-btn"
              disabled={!validExport || isJson}
              onClick={() => {
                const safeName = filename.trim().replace(/[^a-z0-9._-]+/gi, '-').replace(/^\.+/, '') || 'kairo-artwork';
                renderQueue.enqueue({
                  name: snapshot?.sceneName ?? info.name,
                  format: format.toUpperCase(),
                  dimensions: `${width}×${height}`,
                  filename: `${safeName}.${format === 'jpeg' ? 'jpg' : format.includes('sequence') ? 'zip' : format === 'animated-svg' ? 'svg' : format}`,
                  total: temporal ? totalFrames : 1,
                  run: async ({ signal, progress: report }) => {
                    report(0, temporal ? totalFrames : 1, 'Rendering');
                    if (format === 'svg' && outputSvg) {
                      report(1, 1, 'Complete');
                      return new Blob([outputSvg], { type: 'image/svg+xml' });
                    }
                    if (format === 'animated-svg' && snapshot) {
                      const s = await buildAnimatedSvg({ params: snapshot.params, width, height, duration: videoDuration, fps: videoFps, background: effectiveBg, fit });
                      report(totalFrames, totalFrames, 'Complete');
                      return new Blob([s], { type: 'image/svg+xml' });
                    }
                    if (useCompositor && compositorInput && format !== 'svg-sequence') {
                      return runUnifiedSceneExport({
                        scene: compositorInput,
                        format: format as Parameters<typeof runUnifiedSceneExport>[0]['format'],
                        width,
                        height,
                        dpi,
                        quality,
                        fps: videoFps,
                        duration: videoDuration,
                        rangeStart,
                        rangeEnd,
                        loopMode: rangeMode === 'repeat' ? 'periodic' : rangeMode === 'pingpong' ? 'pingpong' : rangeMode === 'stretch' ? 'stretch' : 'freeze',
                        bitrateMbps: bitrate,
                        transparent: canAlpha && bgMode === 'transparent',
                        matteColor: effectiveBg ?? matteColor,
                        codec,
                        raster: snapshot?.raster,
                        interactionLog: snapshot?.interactionLog,
                        signal,
                        progress: report,
                      });
                    }
                    if (isStill && snapshot && compositorInput) {
                      return runUnifiedSceneExport({
                        scene: compositorInput,
                        format: format as 'png' | 'jpeg' | 'webp',
                        width,
                        height,
                        dpi,
                        quality,
                        fps: videoFps,
                        duration: videoDuration,
                        rangeStart: frame / fps,
                        rangeEnd: rangeEnd,
                        loopMode: 'freeze',
                        bitrateMbps: bitrate,
                        transparent: canAlpha && bgMode === 'transparent',
                        matteColor: effectiveBg ?? matteColor,
                        raster: snapshot.raster,
                        interactionLog: snapshot.interactionLog,
                        signal,
                        progress: report,
                      });
                    }
                    if ((isGif || isVideo || isSequence) && compositorInput && format !== 'svg-sequence') {
                      return runUnifiedSceneExport({
                        scene: compositorInput,
                        format: format as Parameters<typeof runUnifiedSceneExport>[0]['format'],
                        width,
                        height,
                        dpi,
                        quality,
                        fps: videoFps,
                        duration: videoDuration,
                        rangeStart,
                        rangeEnd,
                        loopMode: rangeMode === 'repeat' ? 'periodic' : rangeMode === 'pingpong' ? 'pingpong' : rangeMode === 'stretch' ? 'stretch' : 'freeze',
                        bitrateMbps: bitrate,
                        transparent: canAlpha && bgMode === 'transparent',
                        matteColor: effectiveBg ?? matteColor,
                        codec,
                        raster: snapshot?.raster,
                        interactionLog: snapshot?.interactionLog,
                        signal,
                        progress: report,
                      });
                    }
                    throw Error('Use the main Download button for this format.');
                  },
                });
              }}
            >
              Add to Queue
            </button>

            {busy && temporal && (
              <button type="button" className="ui-btn" onClick={() => abortRef.current?.abort()}>
                Cancel
              </button>
            )}

            {jobs.length > 0 && (
              <div className="rq-list" aria-label="Render queue">
                {jobs.map((job) => (
                  <div className="rq-item" key={job.id}>
                    <div className="rq-head">
                      <strong>{job.name} · {job.format}</strong>
                      <span className="mono">{job.status}</span>
                    </div>
                    <div className="rq-bar">
                      <div style={{ width: `${Math.round((job.current / Math.max(1, job.total)) * 100)}%` }} />
                    </div>
                    <div className="rq-head mono" style={{ fontSize: 10, color: 'var(--ink-secondary)' }}>
                      <span>{job.stage} {job.bytes ? `· ${formatBytes(job.bytes)}` : ''}</span>
                      <span>{job.etaMs !== null && job.status === 'running' ? `ETA ${(job.etaMs / 1000).toFixed(1)}s` : `${job.current}/${job.total}`}</span>
                    </div>
                    {job.error && <span style={{ color: 'var(--danger)' }}>{job.error}</span>}
                    <div className="rq-actions">
                      {job.status === 'running' || job.status === 'queued' ? (
                        <button type="button" className="ui-btn ui-btn-sm" onClick={() => renderQueue.cancel(job.id)}>Cancel</button>
                      ) : null}
                      {job.status === 'completed' && job.downloadUrl && (
                        <button type="button" className="ui-btn ui-btn-sm" onClick={() => renderQueue.download(job.id)}>Re-download</button>
                      )}
                      {job.status === 'failed' || job.status === 'cancelled' ? (
                        <button type="button" className="ui-btn ui-btn-sm" onClick={() => renderQueue.retry(job.id)}>Retry</button>
                      ) : null}
                      <button type="button" className="ui-btn ui-btn-sm" onClick={() => renderQueue.remove(job.id)}>Remove</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
