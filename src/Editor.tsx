import React, { useEffect, useMemo, useRef, useState } from 'react';
import { applyTracks, type AnimKey, type Ease, type Tracks } from './keyframes';
import { setExportSnapshot } from './exportSnapshot';
import { advanceWorkFrame } from './motionClock';
import { KairoMark } from './KairoMark';
import { loadRenderer } from './renderer';
import { ThemeControl } from './ThemeControl';
import { getToolInfo, projectRoute, routeFor, tools, type ToolId } from './registry';
import type { Raster } from './ditherArt';
import { defaults, presets, type EffectKind, type Params } from './model';
import {
  BLEND_MODES,
  computeAspectLabel,
  createProject,
  getActiveLayer,
  getActiveScene,
  LOOP_MODES,
  makeId,
  parseImportedProject,
  serializeProjectV3,
  type BlendMode,
  type LoopMode,
  type SceneDimensions,
} from './projectModel';
import { loadAsset, saveAsset } from './assets/assetStore';
import {
  loadProjectById,
  migrateLegacyProjectsOnce,
  persistProject,
  readWorkspacePrefs,
  useProjectStore,
  writeWorkspacePrefs,
} from './projectStore';
import {
  loadUserPresets,
  saveUserPresets,
  type UserPreset,
} from './store';
import { CanvasStage, type CanvasStageHandle } from './components/CanvasStage';
import { CompositorStage, type CompositorStageHandle } from './components/CompositorStage';
import { Timeline } from './components/Timeline';
import { CommandSearch } from './components/CommandSearch';
import { Inspector } from './components/Inspector';
import { ResizeHandle } from './components/ResizeHandle';
import { SceneDialog } from './components/SceneDialog';
import { hasLiveEngine } from './engine/liveRegistry';
import { isScenePureVector, type CompositorLayer, type CompositorSceneInput } from './engine/compositor';
import { EFFECT_REGISTRY } from './effects/registry';
import { BUILTIN_FONTS } from './typography/fontRegistry';
import { instantiatePresetScene, type KairoPreset } from './presets/kairoPresets';
import type { MotionTrack, ProceduralModifier } from './motion/evaluator';
import type { QualityLevel, RenderDiagnostics } from './engine/types';
import {
  IconActivity,
  IconBack,
  IconClose,
  IconCopy,
  IconEdit,
  IconExport,
  IconFit,
  IconHeart,
  IconImport,
  IconKeyboard,
  IconMaximize,
  IconMinimize,
  IconPause,
  IconPlay,
  IconPlus,
  IconRedo,
  IconReset,
  IconSave,
  IconShuffle,
  IconSidebarLeft,
  IconSidebarRight,
  IconStepBack,
  IconStepForward,
  IconToEnd,
  IconToStart,
  IconTrash,
  IconUndo,
  IconZoomIn,
  IconZoomOut,
} from './components/Icons';
import './style.css';

let sessionRaster: Raster | undefined;
let sessionColorImage: HTMLImageElement | null = null;

function downloadText(text: string, filename: string) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Editor({
  projectId,
  initialSceneId,
  toolId,
  navigate,
}: {
  projectId?: string;
  initialSceneId?: string;
  toolId?: ToolId;
  navigate: (path: string) => void;
}) {
  const {
    project,
    past,
    future,
    locks,
    loadProject,
    renameProject,
    commitGesture,
    undo,
    redo,
    toggleLock,
    selectScene,
    addScene,
    renameScene,
    duplicateScene,
    deleteScene,
    moveScene,
    updateSceneDimensions,
    updateSceneTimeline,
    selectLayer,
    addLayer,
    pasteLayer,
    duplicateLayer,
    deleteLayer,
    moveLayer,
    updateLayer,
    updateLayerTransform,
    updateActiveParams,
    setActiveTracks,
    setActiveModifiers,
    appendInteraction,
    clearInteractions,
  } = useProjectStore();

  const stageRef = useRef<CanvasStageHandle | null>(null);
  const compStageRef = useRef<CompositorStageHandle | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const initialPrefs = useRef(readWorkspacePrefs()).current;
  const [leftWidth, setLeftWidth] = useState(initialPrefs.leftWidth);
  const [rightWidth, setRightWidth] = useState(initialPrefs.rightWidth);
  const [showLeft, setShowLeft] = useState(initialPrefs.leftOpen);
  const [showRight, setShowRight] = useState(initialPrefs.rightOpen);
  const [showTimeline, setShowTimeline] = useState(initialPrefs.timelineOpen);
  const [safeGuides, setSafeGuides] = useState(initialPrefs.safeGuides);
  const [leftTab, setLeftTab] = useState<'scenes' | 'layers' | 'presets'>('presets');
  const [autoKey, setAutoKey] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [showHandles, setShowHandles] = useState(false);
  const [copiedLayer, setCopiedLayer] = useState<CompositorLayer | null>(null);

  const [ready, setReady] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'loading' | 'saving' | 'saved' | 'error'>('loading');
  const dirtyRef = useRef(false);

  const [playing, setPlaying] = useState(false);
  const [frame, setFrame] = useState(0);
  const [notice, setNotice] = useState('');
  const [fullscreen, setFullscreen] = useState(false);
  const [showDiag, setShowDiag] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [dialogMode, setDialogMode] = useState<null | 'new-scene' | 'resize-scene'>(null);

  const [quality, setQuality] = useState<QualityLevel>('auto');
  const [diag, setDiag] = useState<RenderDiagnostics | null>(null);
  const [activeBackend, setActiveBackend] = useState<'webgl2' | 'canvas2d' | 'svg'>('svg');

  const [vpSize, setVpSize] = useState({ width: 800, height: 600 });
  const [viewMode, setViewMode] = useState<'fit' | 'fill' | 'actual'>('fit');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const panning = useRef<{ active: boolean; sx: number; sy: number; ox: number; oy: number }>({
    active: false,
    sx: 0,
    sy: 0,
    ox: 0,
    oy: 0,
  });

  const [userPresets, setUserPresets] = useState<UserPreset[]>(() => loadUserPresets());
  const [raster, setRaster] = useState<Raster | undefined>(() => sessionRaster);
  const [colorImage, setColorImage] = useState<HTMLImageElement | null>(() => sessionColorImage);
  const [effectToAdd, setEffectToAdd] = useState<EffectKind>('dispersion');
  const direction = useRef(1);

  const scene = getActiveScene(project);
  const layer = getActiveLayer(scene);
  const p = layer.params;
  const info = getToolInfo(p.tool);
  const isStatic = !info.caps.animated && (layer.kind ?? 'engine') === 'engine' && scene.layers.length === 1;
  const liveCapable = hasLiveEngine(p.tool);
  const timeline = scene.timeline;
  const tracks: Tracks = layer.keyframes.map((t) => ({
    key: t.key as AnimKey,
    ease: (['linear', 'hold', 'ease-in-out'].includes(t.ease) ? t.ease : 'linear') as Ease,
    keys: t.keys
      .filter((k) => typeof k.value === 'number')
      .map((k) => ({ time: k.time, value: Number(k.value) })),
  }));
  const motionTracks: MotionTrack[] = layer.keyframes.map((t) => ({
    key: t.key,
    kind: t.kind,
    ease: t.ease,
    bezier: t.bezier,
    muted: t.muted,
    keys: t.keys,
  }));
  const layerModifiers: ProceduralModifier[] = (layer.modifiers ?? []) as ProceduralModifier[];

  // Use real SceneCompositor whenever scene has >1 layers, non-engine kinds (type/adjustment/bg/shape/media), masks, or transforms!
  const useCompositor = useMemo(
    () =>
      scene.layers.length > 1 ||
      scene.layers.some(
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
      ),
    [scene.layers]
  );

  const compositorInput = useMemo<CompositorSceneInput>(
    () => ({
      width: scene.dimensions.width,
      height: scene.dimensions.height,
      background: scene.background,
      transparent: p.transparent,
      layers: scene.layers as unknown as CompositorLayer[],
    }),
    [scene.dimensions.width, scene.dimensions.height, scene.background, scene.layers, p.transparent]
  );

  // Persist workspace preferences
  useEffect(() => {
    writeWorkspacePrefs({
      leftWidth,
      rightWidth,
      leftOpen: showLeft,
      rightOpen: showRight,
      timelineOpen: showTimeline,
      safeGuides,
    });
  }, [leftWidth, rightWidth, showLeft, showRight, showTimeline, safeGuides]);

  // Load project or tool route
  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        if (projectId) {
          const loaded = await loadProjectById(projectId);
          if (!active) return;
          if (loaded) {
            if (initialSceneId && loaded.scenes.some((s) => s.id === initialSceneId)) {
              loaded.activeSceneId = initialSceneId;
            }
            loadProject(loaded);
          } else {
            const fallback = createProject('LIQUID');
            loadProject(fallback);
          }
        } else if (toolId) {
          const all = await migrateLegacyProjectsOnce();
          if (!active) return;
          const match = all.find((pr) => getActiveLayer(getActiveScene(pr)).engineId === toolId);
          if (match) {
            loadProject(match);
          } else {
            const fresh = createProject(toolId, { name: `${getToolInfo(toolId).name} project` });
            await persistProject(fresh);
            loadProject(fresh);
          }
          setPlaying(getToolInfo(toolId).caps.animated && hasLiveEngine(toolId));
        }
      } catch {
        setNotice('Could not restore project from local storage.');
        setSaveStatus('error');
      } finally {
        if (active) {
          setReady(true);
          setSaveStatus('saved');
        }
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [projectId, initialSceneId, toolId, loadProject]);

  // Autosave debounced to IndexedDB v3 store (never per-frame)
  useEffect(() => {
    if (!ready) return;
    dirtyRef.current = true;
    setSaveStatus('saving');
    let active = true;
    const timer = setTimeout(() => {
      persistProject(project)
        .then(() => {
          if (active) {
            dirtyRef.current = false;
            setSaveStatus('saved');
          }
        })
        .catch(() => {
          if (active) {
            setSaveStatus('error');
            setNotice('Save failed. Check browser storage quota.');
          }
        });
    }, 450);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [project, ready]);

  // Measure viewport container with ResizeObserver
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setVpSize({ width: rect.width, height: rect.height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ready]);

  // Load SVG fallback renderer in parallel by active engine
  const [renderer, setRenderer] = useState<{
    tool: ToolId;
    draw: Awaited<ReturnType<typeof loadRenderer>>;
  } | null>(null);

  useEffect(() => {
    let active = true;
    loadRenderer(p.tool)
      .then((draw) => {
        if (active) setRenderer({ tool: p.tool, draw });
      })
      .catch(() => setNotice('Could not load fallback renderer.'));
    return () => {
      active = false;
    };
  }, [p.tool]);

  // Shared animation clock
  useEffect(() => {
    if (!playing || isStatic) return;
    let id = 0;
    let last = performance.now();
    let acc = 0;
    const tick = (now: number) => {
      acc += Math.min(Math.max(0, now - last), 250) * timeline.playbackRate;
      last = now;
      const interval = 1000 / timeline.fps;
      if (acc >= interval) {
        const steps = Math.floor(acc / interval);
        acc -= steps * interval;
        setFrame((f) => {
          const end = Math.min(Math.round(timeline.duration * timeline.fps) - 1, Math.max(1, Math.round(timeline.workEnd * timeline.fps) - 1));
          const start = Math.min(end - 1, Math.max(0, Math.round(timeline.workStart * timeline.fps)));
          const mode = timeline.loopMode === 'pingpong' ? 'pingpong' : timeline.loopMode === 'freeze' ? 'once' : 'loop';
          const res = advanceWorkFrame(f, steps, start, end, mode, direction.current);
          direction.current = res.direction;
          if (res.stopped) queueMicrotask(() => setPlaying(false));
          return res.frame;
        });
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, timeline.playbackRate, timeline.fps, timeline.duration, timeline.loopMode, timeline.workStart, timeline.workEnd, isStatic]);

  // Compute exact display frame dimensions strictly from logical composition & viewport!
  const frameBox = useMemo(() => {
    const cw = scene.dimensions.width;
    const ch = scene.dimensions.height;
    const padX = Math.max(24, vpSize.width - 40);
    const padY = Math.max(24, vpSize.height - 40);
    if (viewMode === 'actual') {
      return { width: cw, height: ch };
    }
    const scale =
      viewMode === 'fill'
        ? Math.max(padX / cw, padY / ch)
        : Math.min(padX / cw, padY / ch);
    return {
      width: Math.max(64, Math.round(cw * scale)),
      height: Math.max(64, Math.round(ch * scale)),
    };
  }, [scene.dimensions.width, scene.dimensions.height, vpSize.width, vpSize.height, viewMode]);

  const time = (frame / timeline.fps) * p.speed;
  const effectiveParams = useMemo(() => applyTracks(p, tracks, frame / timeline.fps), [p, tracks, frame, timeline.fps]);
  const svgFallback = useMemo(() => {
    if (renderer?.tool !== p.tool || (liveCapable && activeBackend !== 'svg')) return '';
    return renderer.draw(effectiveParams, time, raster);
  }, [renderer, p.tool, liveCapable, activeBackend, effectiveParams, time, raster]);

  const builtInPresets = useMemo(
    () =>
      presets
        .filter((x) => x.tool === p.tool)
        .map((x) => ({
          ...x,
          preview:
            renderer?.tool === p.tool
              ? renderer.draw({ ...defaults, ...x.patch, tool: x.tool }, 0.8, raster)
              : '',
        })),
    [p.tool, raster, renderer]
  );

  const toolUserPresets = useMemo(
    () => userPresets.filter((x) => x.tool === p.tool).sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.updatedAt - a.updatedAt),
    [userPresets, p.tool]
  );

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 3200);
    return () => clearTimeout(t);
  }, [notice]);

  const randomize = () => {
    const options = presets.filter((x) => x.tool === p.tool);
    const chosen = options[Math.floor(Math.random() * options.length)];
    const candidate: Partial<Params> = {
      ...defaults,
      ...(chosen?.patch ?? {}),
      tool: p.tool,
      seed: Math.floor(Math.random() * 100000),
      rotation: Math.floor(Math.random() * 36) * 10,
    };
    (Object.keys(locks) as (keyof Params)[]).forEach((k) => {
      if (locks[k]) {
        (candidate as Record<string, unknown>)[k] = p[k];
      }
    });
    updateActiveParams(candidate, true);
    clearInteractions();
    setFrame(0);
    stageRef.current?.resetSimulation();
  };

  const handleLoadImage = async (f: File) => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type) || f.size > 12_000_000) {
      setNotice('Choose a PNG, JPEG, or WebP under 12 MB.');
      return;
    }
    try {
      const bitmap = await createImageBitmap(f);
      const url = URL.createObjectURL(f);
      const img = new Image();
      img.onload = () => {
        sessionColorImage = img;
        setColorImage(img);
      };
      img.src = url;
      const scale = Math.min(72 / bitmap.width, 72 / bitmap.height);
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(bitmap.width * scale));
      c.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = c.getContext('2d');
      if (!ctx) throw Error();
      ctx.drawImage(bitmap, 0, 0, c.width, c.height);
      bitmap.close();
      const rgba = ctx.getImageData(0, 0, c.width, c.height).data;
      const gray = new Uint8Array(c.width * c.height);
      for (let i = 0; i < gray.length; i++) {
        gray[i] = Math.round(rgba[i * 4] * 0.2126 + rgba[i * 4 + 1] * 0.7152 + rgba[i * 4 + 2] * 0.0722);
      }
      sessionRaster = { width: c.width, height: c.height, data: gray };
      setRaster(sessionRaster);
      const assetId = makeId('ast');
      await saveAsset({
        id: assetId,
        name: f.name,
        kind: 'image',
        mime: f.type,
        blob: f,
        size: f.size,
        width: c.width,
        height: c.height,
        createdAt: Date.now(),
      });
      updateLayer(layer.id, { mediaAssetId: assetId });
      setNotice('Image saved locally to project assets.');
    } catch {
      setNotice('Could not read or store image.');
    }
  };

  // Rehydrate persisted layer image raster when switching projects/layers or reloading
  useEffect(() => {
    const assetId = layer.mediaAssetId;
    if (!assetId) return;
    let active = true;
    loadAsset(assetId)
      .then(async (asset) => {
        if (!active || !asset || asset.kind !== 'image') return;
        const bitmap = await createImageBitmap(asset.blob);
        if (!active) {
          bitmap.close();
          return;
        }
        const scale = Math.min(72 / bitmap.width, 72 / bitmap.height);
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(bitmap.width * scale));
        c.height = Math.max(1, Math.round(bitmap.height * scale));
        const ctx = c.getContext('2d');
        if (!ctx) {
          bitmap.close();
          return;
        }
        ctx.drawImage(bitmap, 0, 0, c.width, c.height);
        bitmap.close();
        const rgba = ctx.getImageData(0, 0, c.width, c.height).data;
        const gray = new Uint8Array(c.width * c.height);
        for (let i = 0; i < gray.length; i++) {
          gray[i] = Math.round(rgba[i * 4] * 0.2126 + rgba[i * 4 + 1] * 0.7152 + rgba[i * 4 + 2] * 0.0722);
        }
        if (active) {
          sessionRaster = { width: c.width, height: c.height, data: gray };
          setRaster(sessionRaster);
        }
      })
      .catch(() => {
        if (active) setNotice('Referenced layer image is missing from local storage.');
      });
    return () => {
      active = false;
    };
  }, [layer.id, layer.mediaAssetId]);

  const openExport = async () => {
    setPlaying(false);
    await persistProject(project).catch(() => {});
    const capturedFrameDataUrl = useCompositor
      ? compStageRef.current?.captureDataUrl() ?? undefined
      : liveCapable
      ? stageRef.current?.captureDataUrl() ?? undefined
      : undefined;
    setExportSnapshot({
      params: structuredClone(p),
      tracks: structuredClone(tracks),
      raster,
      frame,
      fps: timeline.fps,
      duration: timeline.duration,
      workStart: timeline.workStart,
      workEnd: timeline.workEnd,
      projectId: project.id,
      projectName: project.name,
      sceneId: scene.id,
      sceneName: scene.name,
      sceneUpdatedAt: project.updatedAt,
      scene: structuredClone(scene),
      width: scene.dimensions.width,
      height: scene.dimensions.height,
      background: scene.background,
      loopMode: timeline.loopMode,
      interactionLog: structuredClone(layer.interactionLog),
      capturedFrameDataUrl,
    });
    navigate(projectId ? `${projectRoute(project.id)}/export` : `${routeFor(p.tool)}/export`);
  };

  const applyParamUpdate = (patch: Partial<Params>, recordHistory = true) => {
    if (autoKey && !playing) {
      const tNow = Math.round((frame / timeline.fps) * 1000) / 1000;
      const nextTracks = [...layer.keyframes];
      for (const [k, v] of Object.entries(patch)) {
        if (typeof v !== 'number' && typeof v !== 'string') continue;
        if (typeof v === 'string' && !v.startsWith('#')) continue;
        const idx = nextTracks.findIndex((tr) => tr.key === k);
        const entry = { time: tNow, value: v };
        if (idx >= 0) {
          const keys = [...nextTracks[idx].keys.filter((x) => Math.abs(x.time - tNow) > 1e-4), entry].sort((a, b) => a.time - b.time);
          nextTracks[idx] = { ...nextTracks[idx], keys };
        } else {
          nextTracks.push({
            key: k,
            kind: typeof v === 'string' ? 'color' : 'number',
            ease: 'linear',
            keys: [entry],
          });
        }
      }
      setActiveTracks(nextTracks);
    }
    updateActiveParams(patch, recordHistory);
  };

  const handleApplyEffect = (effectId: string) => {
    const fx = EFFECT_REGISTRY.find((e) => e.id === effectId);
    if (!fx) return;
    if (fx.family === 'canvas-effect') {
      addLayer('CHROMA', 'adjustment', {
        name: fx.name,
        adjustmentVariant: fx.variant,
        adjustmentAmount: 0.5,
      });
      setLeftTab('layers');
      setNotice(`Added adjustment layer “${fx.name}”`);
    } else if (fx.family === 'background') {
      addLayer('FORM', 'background', { name: fx.name, backgroundVariant: fx.variant });
      setLeftTab('layers');
      setNotice(`Added background “${fx.name}”`);
    } else if (fx.family === 'scene-object') {
      addLayer('FORM', 'shape', { name: fx.name, objectVariant: fx.variant });
      setLeftTab('layers');
      setNotice(`Added object “${fx.name}”`);
    } else {
      const nextCfg = { ...(layer.typeConfig ?? {}) };
      if (fx.family === 'per-glyph') nextCfg.glyphMotion = fx.variant;
      if (fx.family === 'kinetic-layout') nextCfg.layoutMode = fx.variant;
      if (fx.family === 'glyph-particle') nextCfg.particleMode = fx.variant;
      if (fx.family === 'type-material') nextCfg.materialMode = fx.variant;
      updateLayer(layer.id, { kind: 'type', typeConfig: nextCfg });
      setNotice(`Applied “${fx.name}” to ${layer.name}`);
    }
  };

  const handleApplyFont = (fontId: string) => {
    const f = BUILTIN_FONTS.find((x) => x.id === fontId);
    if (!f) return;
    updateLayer(layer.id, {
      kind: 'type',
      typeConfig: { ...(layer.typeConfig ?? {}), fontId: f.id, fontFamily: f.family },
    });
    setNotice(`Font set to ${f.label}`);
  };

  const handleApplyKairoPreset = (pr: KairoPreset) => {
    const sc = instantiatePresetScene(pr);
    const updated = {
      ...project,
      name: pr.name,
      updatedAt: Date.now(),
      scenes: [...project.scenes.filter((s) => s.id !== scene.id), sc],
      activeSceneId: sc.id,
    };
    loadProject(updated);
    setFrame(0);
    setNotice(`Loaded preset “${pr.name}”`);
  };

  const saveCurrentAsPreset = () => {
    const label = window.prompt('Preset name', `${info.name} preset`);
    if (!label || !label.trim()) return;
    const item: UserPreset = {
      id: `up-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: label.trim().slice(0, 48),
      tool: p.tool,
      params: structuredClone(p),
      favorite: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const next = [item, ...userPresets];
    setUserPresets(next);
    saveUserPresets(next);
    setNotice(`Saved preset “${item.name}”`);
  };

  // Keyboard shortcuts (ignored when editing inputs)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (showHandles && !layer.locked && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        const step = e.shiftKey ? 0.02 : 0.002;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        updateLayerTransform(layer.id, { x: layer.transform.x + dx, y: layer.transform.y + dy });
        return;
      }
      if (e.key === ' ') {
        e.preventDefault();
        if (!isStatic) setPlaying((v) => !v);
      } else if (e.key.toLowerCase() === 'f') {
        setFullscreen((v) => !v);
      } else if (e.key.toLowerCase() === 'd') {
        setShowDiag((v) => !v);
      } else if (e.key.toLowerCase() === 'r') {
        setZoom(1);
        setPan({ x: 0, y: 0 });
        setViewMode('fit');
      } else if (e.key.toLowerCase() === 's' && !e.metaKey && !e.ctrlKey) {
        randomize();
      } else if (e.key === 'ArrowLeft' && !isStatic) {
        setPlaying(false);
        setFrame((f) => Math.max(0, f - 1));
      } else if (e.key === 'ArrowRight' && !isStatic) {
        setPlaying(false);
        setFrame((f) => Math.min(Math.round(timeline.duration * timeline.fps) - 1, f + 1));
      } else if (e.key === '[') {
        setShowLeft((v) => !v);
      } else if (e.key === ']') {
        setShowRight((v) => !v);
      } else if (e.key === '?') {
        setShowShortcuts((v) => !v);
      } else if (e.key === 'Escape') {
        setShowShortcuts(false);
        setSearchOpen(false);
        setDialogMode(null);
        setFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isStatic, timeline.duration, timeline.fps, undo, redo, showHandles, layer.id, layer.locked, layer.transform.x, layer.transform.y, updateLayerTransform]);

  if (!ready) {
    return (
      <div className="editor-loading">
        <KairoMark />
        <span>Loading workspace…</span>
      </div>
    );
  }

  const maxFrame = Math.max(1, Math.round(timeline.duration * timeline.fps) - 1);

  return (
    <div className={`studio${fullscreen ? ' fullscreen' : ''}`}>
      {/* Minimal Top Bar */}
      <header className="studio-header">
        <div className="studio-breadcrumb">
          <button
            type="button"
            className="studio-crumb-btn"
            onClick={() => navigate(import.meta.env.BASE_URL)}
            title="Back to Discover"
          >
            <IconBack />
            <KairoMark />
          </button>
          <span className="studio-crumb-sep">/</span>
          <input
            className="studio-name-input"
            aria-label="Project name"
            value={project.name}
            onChange={(e) => renameProject(e.target.value)}
          />
          <span className="studio-crumb-sep">/</span>
          <input
            className="studio-name-input"
            style={{ fontWeight: 500, color: 'var(--ink-secondary)' }}
            aria-label="Scene name"
            value={scene.name}
            onChange={(e) => renameScene(scene.id, e.target.value)}
          />
          <span
            className={`studio-save-dot${saveStatus === 'saving' ? ' saving' : saveStatus === 'error' ? ' error' : ''}`}
            title={saveStatus === 'saved' ? 'Saved locally' : saveStatus === 'saving' ? 'Saving…' : 'Save error'}
          />
        </div>

        <div className="studio-spacer" />

        <div className="studio-head-group">
          <button
            type="button"
            className={`ui-icon-btn${showLeft ? ' active' : ''}`}
            aria-label="Toggle left panel"
            title="Toggle left panel ([)"
            onClick={() => setShowLeft((v) => !v)}
          >
            <IconSidebarLeft />
          </button>
          <button
            type="button"
            className={`ui-icon-btn${showRight ? ' active' : ''}`}
            aria-label="Toggle inspector"
            title="Toggle inspector (])"
            onClick={() => setShowRight((v) => !v)}
          >
            <IconSidebarRight />
          </button>
          <span className="studio-sep" />
          <button type="button" className="ui-icon-btn" disabled={past.length === 0} aria-label="Undo" title="Undo (Ctrl+Z)" onClick={undo}>
            <IconUndo />
          </button>
          <button type="button" className="ui-icon-btn" disabled={future.length === 0} aria-label="Redo" title="Redo (Ctrl+Shift+Z)" onClick={redo}>
            <IconRedo />
          </button>
          <button
            type="button"
            className={`ui-icon-btn${showDiag ? ' active' : ''}`}
            aria-label="Performance diagnostics"
            title="Performance diagnostics (D)"
            onClick={() => setShowDiag((v) => !v)}
          >
            <IconActivity />
          </button>
          <button type="button" className="ui-icon-btn" aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)" onClick={() => setShowShortcuts(true)}>
            <IconKeyboard />
          </button>
          <button
            type="button"
            className="ui-icon-btn"
            aria-label="Fullscreen preview"
            title="Fullscreen preview (F)"
            onClick={() => setFullscreen((v) => !v)}
          >
            {fullscreen ? <IconMinimize /> : <IconMaximize />}
          </button>
          <span className="studio-sep" />
          <ThemeControl />
          <button type="button" className="ui-btn" onClick={randomize} title="Shuffle (S)">
            <IconShuffle />
            <span>Shuffle</span>
          </button>
          <button type="button" className="ui-btn ui-btn-primary" onClick={() => void openExport()}>
            <IconExport />
            <span>Export</span>
          </button>
        </div>
      </header>

      {/* Main Resizable Workbench */}
      <div className="studio-body">
        {showLeft && (
          <>
            <aside className="studio-left" style={{ width: leftWidth }}>
              <div className="ui-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={leftTab === 'scenes'}
                  className={leftTab === 'scenes' ? 'active' : ''}
                  onClick={() => setLeftTab('scenes')}
                >
                  Scenes
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={leftTab === 'layers'}
                  className={leftTab === 'layers' ? 'active' : ''}
                  onClick={() => setLeftTab('layers')}
                >
                  Layers
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={leftTab === 'presets'}
                  className={leftTab === 'presets' ? 'active' : ''}
                  onClick={() => setLeftTab('presets')}
                >
                  Presets
                </button>
              </div>

              {leftTab === 'scenes' && (
                <div className="left-panel-scroll">
                  <div className="left-bar-row">
                    <strong>Scenes</strong>
                    <button type="button" className="ui-btn ui-btn-sm" onClick={() => setDialogMode('new-scene')}>
                      <IconPlus />
                      Add
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    {project.scenes.map((sc, idx) => (
                      <div key={sc.id} className={`ui-tree-row${sc.id === scene.id ? ' selected' : ''}`}>
                        <button
                          type="button"
                          className="ui-tree-row-label"
                          onClick={() => {
                            selectScene(sc.id);
                            setFrame(0);
                          }}
                        >
                          {sc.name}
                          <span className="mono" style={{ display: 'block', fontSize: 9, color: 'var(--ink-faint)' }}>
                            {sc.dimensions.width}×{sc.dimensions.height}
                          </span>
                        </button>
                        <div className="ui-tree-row-actions">
                          <button type="button" className="ui-icon-btn" style={{ width: 20, height: 20 }} disabled={idx === 0} aria-label="Move up" onClick={() => moveScene(sc.id, -1)}>↑</button>
                          <button type="button" className="ui-icon-btn" style={{ width: 20, height: 20 }} disabled={idx === project.scenes.length - 1} aria-label="Move down" onClick={() => moveScene(sc.id, 1)}>↓</button>
                          <button type="button" className="ui-icon-btn" style={{ width: 20, height: 20 }} aria-label="Duplicate scene" onClick={() => duplicateScene(sc.id)}><IconCopy /></button>
                          {project.scenes.length > 1 && (
                            <button type="button" className="ui-icon-btn" style={{ width: 20, height: 20 }} aria-label="Delete scene" onClick={() => deleteScene(sc.id)}><IconTrash /></button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="ui-btn ui-btn-sm"
                    onClick={() => downloadText(serializeProjectV3(project), `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`)}
                  >
                    <IconExport />
                    Export project JSON
                  </button>
                </div>
              )}

              {leftTab === 'layers' && (
                <div className="left-panel-scroll">
                  <div className="left-bar-row">
                    <strong>Layers ({scene.layers.length})</strong>
                    <button type="button" className="ui-btn ui-btn-sm" onClick={() => setSearchOpen(true)} title="Add effect or layer (Ctrl+K)">
                      Search
                    </button>
                  </div>
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    <button type="button" className="ui-btn ui-btn-sm" onClick={() => addLayer('FORM', 'engine')}>+ Engine</button>
                    <button type="button" className="ui-btn ui-btn-sm" onClick={() => addLayer('TYPE', 'type')}>+ Type</button>
                    <button type="button" className="ui-btn ui-btn-sm" onClick={() => addLayer('CHROMA', 'adjustment')}>+ Adjust</button>
                    <button type="button" className="ui-btn ui-btn-sm" onClick={() => addLayer('FORM', 'shape')}>+ Shape</button>
                    <button type="button" className="ui-btn ui-btn-sm" onClick={() => addLayer('FORM', 'background')}>+ BG</button>
                    {copiedLayer && (
                      <button type="button" className="ui-btn ui-btn-sm" onClick={() => pasteLayer(copiedLayer as never)}>Paste</button>
                    )}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    {scene.layers.map((ly, idx) => (
                      <div key={ly.id} className={`ui-tree-row${ly.id === layer.id ? ' selected' : ''}`}>
                        <input
                          type="checkbox"
                          aria-label={`Toggle ${ly.name} visibility`}
                          checked={ly.enabled}
                          onChange={(e) => updateLayer(ly.id, { enabled: e.target.checked })}
                          style={{ accentColor: 'var(--accent)' }}
                        />
                        <button type="button" className="ui-tree-row-label" onClick={() => selectLayer(ly.id)}>
                          {ly.name}
                          <span className="mono" style={{ display: 'block', fontSize: 9, color: 'var(--ink-faint)' }}>
                            {ly.kind ?? 'engine'} · {Math.round(ly.opacity * 100)}%{ly.locked ? ' · locked' : ''}
                          </span>
                        </button>
                        <div className="ui-tree-row-actions">
                          <button type="button" className="ui-icon-btn" style={{ width: 20, height: 20 }} disabled={idx === 0} onClick={() => moveLayer(ly.id, -1)} aria-label="Move layer up">↑</button>
                          <button type="button" className="ui-icon-btn" style={{ width: 20, height: 20 }} disabled={idx === scene.layers.length - 1} onClick={() => moveLayer(ly.id, 1)} aria-label="Move layer down">↓</button>
                          <button type="button" className="ui-icon-btn" style={{ width: 20, height: 20 }} onClick={() => { setCopiedLayer(ly as unknown as CompositorLayer); setNotice(`Copied “${ly.name}”`); }} aria-label="Copy layer" title="Copy">C</button>
                          <button type="button" className="ui-icon-btn" style={{ width: 20, height: 20 }} onClick={() => duplicateLayer(ly.id)} aria-label="Duplicate layer"><IconCopy /></button>
                          {scene.layers.length > 1 && (
                            <button type="button" className="ui-icon-btn" style={{ width: 20, height: 20 }} onClick={() => deleteLayer(ly.id)} aria-label="Delete layer"><IconTrash /></button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="layer-props">
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11 }}>
                      <input
                        type="checkbox"
                        checked={Boolean(layer.locked)}
                        onChange={(e) => updateLayer(layer.id, { locked: e.target.checked })}
                      />
                      Lock layer transform
                    </label>

                    {(layer.kind ?? 'engine') === 'engine' && (
                      <label className="ctrl-field">
                        <span className="ctrl-label">Engine</span>
                        <select
                          className="ctrl-select"
                          aria-label="Active layer engine"
                          value={layer.engineId}
                          onChange={(e) => updateLayer(layer.id, { engineId: e.target.value as ToolId, name: getToolInfo(e.target.value as ToolId).name })}
                        >
                          {tools.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    {layer.kind === 'adjustment' && (
                      <>
                        <label className="ctrl-field">
                          <span className="ctrl-label">Adjustment effect (below only)</span>
                          <select
                            className="ctrl-select"
                            value={layer.adjustmentVariant ?? 'grain'}
                            onChange={(e) => updateLayer(layer.id, { adjustmentVariant: e.target.value })}
                          >
                            {EFFECT_REGISTRY.filter((e) => e.family === 'canvas-effect').map((fx) => (
                              <option key={fx.id} value={fx.variant}>{fx.name}</option>
                            ))}
                          </select>
                        </label>
                        <label className="ctrl-field">
                          <span className="ctrl-label">Amount <span className="mono">{Math.round((layer.adjustmentAmount ?? 0.5) * 100)}%</span></span>
                          <input
                            className="ctrl-range"
                            type="range"
                            min={0}
                            max={1}
                            step={0.01}
                            value={layer.adjustmentAmount ?? 0.5}
                            onChange={(e) => updateLayer(layer.id, { adjustmentAmount: Number(e.target.value) })}
                          />
                        </label>
                      </>
                    )}

                    {layer.kind === 'background' && (
                      <label className="ctrl-field">
                        <span className="ctrl-label">Background style</span>
                        <select
                          className="ctrl-select"
                          value={layer.backgroundVariant ?? 'linear'}
                          onChange={(e) => updateLayer(layer.id, { backgroundVariant: e.target.value })}
                        >
                          {EFFECT_REGISTRY.filter((e) => e.family === 'background').map((fx) => (
                            <option key={fx.id} value={fx.variant}>{fx.name}</option>
                          ))}
                        </select>
                      </label>
                    )}

                    {layer.kind === 'shape' && (
                      <label className="ctrl-field">
                        <span className="ctrl-label">Scene object</span>
                        <select
                          className="ctrl-select"
                          value={layer.objectVariant ?? 'planet'}
                          onChange={(e) => updateLayer(layer.id, { objectVariant: e.target.value })}
                        >
                          {EFFECT_REGISTRY.filter((e) => e.family === 'scene-object').map((fx) => (
                            <option key={fx.id} value={fx.variant}>{fx.name}</option>
                          ))}
                        </select>
                      </label>
                    )}

                    <label className="ctrl-field">
                      <span className="ctrl-label">Blend mode</span>
                      <select
                        className="ctrl-select"
                        value={layer.blendMode}
                        onChange={(e) => updateLayer(layer.id, { blendMode: e.target.value as BlendMode })}
                      >
                        {BLEND_MODES.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="ctrl-field">
                      <span className="ctrl-label">Opacity <span className="mono">{Math.round(layer.opacity * 100)}%</span></span>
                      <input
                        className="ctrl-range"
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={layer.opacity}
                        onChange={(e) => updateLayer(layer.id, { opacity: Number(e.target.value) })}
                      />
                    </label>

                    {scene.layers.length > 1 && (
                      <label className="ctrl-field">
                        <span className="ctrl-label">Mask</span>
                        <select
                          className="ctrl-select"
                          value={layer.maskMode ?? 'none'}
                          onChange={(e) =>
                            updateLayer(layer.id, {
                              maskMode: e.target.value as 'none' | 'alpha' | 'luminance' | 'alpha-inv',
                              maskLayerId: layer.maskLayerId ?? scene.layers.find((x) => x.id !== layer.id)?.id,
                            })
                          }
                        >
                          <option value="none">None</option>
                          <option value="alpha">Alpha mask</option>
                          <option value="luminance">Luminance mask</option>
                          <option value="alpha-inv">Inverted alpha</option>
                        </select>
                      </label>
                    )}

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                      <label className="ctrl-field">
                        <span className="ctrl-label">X <span className="mono">{(layer.transform.x * 100).toFixed(0)}%</span></span>
                        <input className="ctrl-range" type="range" min={-1} max={1} step={0.01} value={layer.transform.x} onChange={(e) => updateLayerTransform(layer.id, { x: Number(e.target.value) })} />
                      </label>
                      <label className="ctrl-field">
                        <span className="ctrl-label">Y <span className="mono">{(layer.transform.y * 100).toFixed(0)}%</span></span>
                        <input className="ctrl-range" type="range" min={-1} max={1} step={0.01} value={layer.transform.y} onChange={(e) => updateLayerTransform(layer.id, { y: Number(e.target.value) })} />
                      </label>
                      <label className="ctrl-field">
                        <span className="ctrl-label">Scale X <span className="mono">{(layer.transform.scaleX ?? layer.transform.scale).toFixed(2)}</span></span>
                        <input className="ctrl-range" type="range" min={0.2} max={3} step={0.05} value={layer.transform.scaleX ?? layer.transform.scale} onChange={(e) => updateLayerTransform(layer.id, { scaleX: Number(e.target.value) })} />
                      </label>
                      <label className="ctrl-field">
                        <span className="ctrl-label">Rotate <span className="mono">{Math.round(layer.transform.rotation)}°</span></span>
                        <input className="ctrl-range" type="range" min={-180} max={180} step={1} value={layer.transform.rotation} onChange={(e) => updateLayerTransform(layer.id, { rotation: Number(e.target.value) })} />
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {leftTab === 'presets' && (
                <>
                  <div className="preset-toolbar">
                    <button type="button" className="ui-btn" onClick={saveCurrentAsPreset}>
                      <IconSave />
                      Save
                    </button>
                    <button
                      type="button"
                      className="ui-btn"
                      onClick={() => downloadText(serializeProjectV3(project), `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`)}
                    >
                      <IconExport />
                      JSON
                    </button>
                    <button type="button" className="ui-btn" onClick={() => importInputRef.current?.click()}>
                      <IconImport />
                      Load
                    </button>
                    <input
                      ref={importInputRef}
                      type="file"
                      accept="application/json,.json"
                      className="sr-only"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        try {
                          const imported = parseImportedProject(await f.text());
                          loadProject(imported);
                          setNotice(`Loaded “${imported.name}”`);
                        } catch {
                          setNotice('Invalid project JSON file.');
                        }
                      }}
                    />
                  </div>

                  <div className="left-panel-scroll">
                    {toolUserPresets.length > 0 && (
                      <>
                        <div className="left-bar-row"><strong>Saved</strong></div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                          {toolUserPresets.map((up) => (
                            <div className="ui-tree-row" key={up.id}>
                              <button
                                type="button"
                                className="ui-tree-row-label"
                                onClick={() => {
                                  updateActiveParams(up.params, true);
                                  stageRef.current?.resetSimulation();
                                }}
                              >
                                {up.name}
                              </button>
                              <div className="ui-tree-row-actions">
                                <button
                                  type="button"
                                  className={`ui-icon-btn${up.favorite ? ' active' : ''}`}
                                  style={{ width: 20, height: 20 }}
                                  aria-label="Favorite preset"
                                  onClick={() => {
                                    const next = userPresets.map((x) => (x.id === up.id ? { ...x, favorite: !x.favorite } : x));
                                    setUserPresets(next);
                                    saveUserPresets(next);
                                  }}
                                >
                                  <IconHeart filled={up.favorite} />
                                </button>
                                <button
                                  type="button"
                                  className="ui-icon-btn"
                                  style={{ width: 20, height: 20 }}
                                  aria-label="Rename preset"
                                  onClick={() => {
                                    const name = window.prompt('Rename preset', up.name);
                                    if (!name || !name.trim()) return;
                                    const next = userPresets.map((x) => (x.id === up.id ? { ...x, name: name.trim().slice(0, 48), updatedAt: Date.now() } : x));
                                    setUserPresets(next);
                                    saveUserPresets(next);
                                  }}
                                >
                                  <IconEdit />
                                </button>
                                <button
                                  type="button"
                                  className="ui-icon-btn"
                                  style={{ width: 20, height: 20 }}
                                  aria-label="Delete preset"
                                  onClick={() => {
                                    const next = userPresets.filter((x) => x.id !== up.id);
                                    setUserPresets(next);
                                    saveUserPresets(next);
                                  }}
                                >
                                  <IconTrash />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </>
                    )}

                    <div className="preset-grid">
                      {builtInPresets.map((x) => (
                        <button
                          key={x.name}
                          type="button"
                          className="preset-card"
                          onClick={() => {
                            updateActiveParams({ ...defaults, ...x.patch, tool: x.tool }, true);
                            clearInteractions();
                            setFrame(0);
                            stageRef.current?.resetSimulation();
                          }}
                        >
                          <div className="preset-card-art" dangerouslySetInnerHTML={{ __html: x.preview }} />
                          <span className="preset-card-name">{x.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </aside>
            <ResizeHandle side="left" width={leftWidth} min={180} max={380} onResize={setLeftWidth} />
          </>
        )}

        {/* Center Aspect-Aware Stage */}
        <main className="studio-center">
          <div className="stage-top-bar">
            <div className="stage-top-left">
              <button
                type="button"
                className="stage-dim-btn"
                title="Change composition dimensions"
                onClick={() => setDialogMode('resize-scene')}
              >
                {scene.dimensions.width} × {scene.dimensions.height} · {computeAspectLabel(scene.dimensions.width, scene.dimensions.height)}
              </button>
            </div>
            <div className="stage-zoom-controls">
              <button
                type="button"
                className={safeGuides ? 'active' : ''}
                title="Toggle safe-area guides"
                onClick={() => setSafeGuides((v) => !v)}
              >
                Guides
              </button>
              <button
                type="button"
                className={viewMode === 'fit' ? 'active' : ''}
                onClick={() => { setViewMode('fit'); setZoom(1); setPan({ x: 0, y: 0 }); }}
              >
                Fit
              </button>
              <button
                type="button"
                className={viewMode === 'fill' ? 'active' : ''}
                onClick={() => { setViewMode('fill'); setZoom(1); setPan({ x: 0, y: 0 }); }}
              >
                Fill
              </button>
              <button
                type="button"
                className={viewMode === 'actual' ? 'active' : ''}
                onClick={() => { setViewMode('actual'); setZoom(1); setPan({ x: 0, y: 0 }); }}
              >
                1:1
              </button>
              <button type="button" title="Reset simulation" aria-label="Reset simulation" onClick={() => { stageRef.current?.resetSimulation(); clearInteractions(); setFrame(0); }}>
                <IconReset />
              </button>
              <button type="button" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.25, Number((z - 0.15).toFixed(2))))}>
                <IconZoomOut />
              </button>
              <button type="button" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}>
                {Math.round(zoom * 100)}%
              </button>
              <button type="button" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(4, Number((z + 0.15).toFixed(2))))}>
                <IconZoomIn />
              </button>
              <button type="button" aria-label="Reset view" onClick={() => { setViewMode('fit'); setZoom(1); setPan({ x: 0, y: 0 }); }}>
                <IconFit />
              </button>
            </div>
          </div>

          <div
            ref={viewportRef}
            className="stage-viewport"
            onWheel={(e) => {
              if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                setZoom((z) => Math.max(0.25, Math.min(4, Number((z - e.deltaY * 0.002).toFixed(2)))));
              }
            }}
            onPointerDown={(e) => {
              if (e.button === 1 || e.altKey) {
                panning.current = { active: true, sx: e.clientX, sy: e.clientY, ox: pan.x, oy: pan.y };
              }
            }}
            onPointerMove={(e) => {
              if (!panning.current.active) return;
              setPan({
                x: panning.current.ox + (e.clientX - panning.current.sx),
                y: panning.current.oy + (e.clientY - panning.current.sy),
              });
            }}
            onPointerUp={() => {
              panning.current.active = false;
            }}
          >
            {showDiag && (
              <div className="diag-hud" aria-label="Performance diagnostics">
                <div className="diag-head">
                  <span>Diagnostics</span>
                  <span>{diag?.quality ?? quality}</span>
                </div>
                <div className="diag-row"><span>FPS</span><span>{playing && diag?.fps ? diag.fps : 'Idle'}</span></div>
                <div className="diag-row"><span>Frame</span><span>{diag ? `${diag.frameTimeMs} ms` : '—'}</span></div>
                <div className="diag-row"><span>Backend</span><span>{liveCapable ? activeBackend : 'svg'}</span></div>
                <div className="diag-row"><span>Buffer</span><span>{diag ? `${diag.width}×${diag.height}` : `${scene.dimensions.width}×${scene.dimensions.height}`}</span></div>
                <div className="diag-row"><span>DPR</span><span>{diag?.dpr ?? 1}</span></div>
                {diag?.particleCount !== undefined && (
                  <div className="diag-row"><span>Particles</span><span>{diag.particleCount}</span></div>
                )}
                <div className="diag-quality">
                  {(['auto', 'high', 'medium', 'low'] as QualityLevel[]).map((q) => (
                    <button key={q} type="button" className={quality === q ? 'active' : ''} onClick={() => setQuality(q)}>
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div
              className="stage-frame"
              style={{
                width: frameBox.width,
                height: frameBox.height,
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                opacity: useCompositor ? 1 : layer.enabled ? layer.opacity : 0,
              }}
            >
              {useCompositor ? (
                <CompositorStage
                  ref={compStageRef}
                  scene={compositorInput}
                  activeLayerId={layer.id}
                  activeLayerLocked={Boolean(layer.locked)}
                  time={frame / timeline.fps}
                  frame={frame}
                  playing={playing}
                  raster={raster}
                  quality={quality}
                  safeGuides={safeGuides}
                  modifierSpeedScale={timeline.modifierSpeed ?? 1}
                  showHandles={showHandles}
                  onInteraction={info.caps.stateReplay ? appendInteraction : undefined}
                  onMoveLayer={(dx, dy) =>
                    updateLayerTransform(layer.id, {
                      x: Math.max(-2, Math.min(2, layer.transform.x + dx)),
                      y: Math.max(-2, Math.min(2, layer.transform.y + dy)),
                    })
                  }
                  onCommitTransform={commitGesture}
                />
              ) : liveCapable ? (
                <CanvasStage
                  ref={stageRef}
                  params={effectiveParams}
                  compositionWidth={scene.dimensions.width}
                  compositionHeight={scene.dimensions.height}
                  playing={playing}
                  time={time}
                  frame={frame}
                  raster={raster}
                  colorImage={colorImage}
                  quality={quality}
                  svgFallback={svgFallback}
                  safeGuides={safeGuides}
                  onDiagnostics={setDiag}
                  onBackendChange={(b) => setActiveBackend(b)}
                  onInteraction={info.caps.stateReplay ? appendInteraction : undefined}
                />
              ) : (
                <div className="stage-surface">
                  <div className="stage-svg" dangerouslySetInnerHTML={{ __html: svgFallback }} />
                  {safeGuides && (
                    <div className="stage-safe-guides" aria-hidden="true">
                      <div className="safe-box" />
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Connected Timeline, Graph Editor & Modifiers (K03) */}
          <Timeline
            open={showTimeline}
            onToggleOpen={() => setShowTimeline((v) => !v)}
            playing={playing}
            onTogglePlay={() => setPlaying((v) => !v)}
            frame={frame}
            timeline={timeline}
            isStatic={isStatic}
            isPeriodic={info.caps.periodicLoop && isScenePureVector(compositorInput)}
            tracks={motionTracks}
            modifiers={layerModifiers}
            autoKey={autoKey}
            onToggleAutoKey={() => setAutoKey((v) => !v)}
            onSeekFrame={(f) => {
              setPlaying(false);
              setFrame(Math.max(0, Math.min(maxFrame, f)));
            }}
            onUpdateTimeline={updateSceneTimeline}
            onSetTracks={(next) => setActiveTracks(next as never)}
            onSetModifiers={(next) => setActiveModifiers(next as never)}
            baseParamValue={(key) => Number((p as Record<string, unknown>)[key] ?? 0)}
          />
        </main>

        {/* Right Resizable Inspector */}
        {showRight && (
          <>
            <ResizeHandle side="right" width={rightWidth} min={230} max={420} onResize={setRightWidth} />
            <aside className="studio-right" style={{ width: rightWidth }}>
              <Inspector
                p={p}
                locks={locks}
                tracks={tracks}
                frame={frame}
                fps={timeline.fps}
                duration={timeline.duration}
                effectToAdd={effectToAdd}
                onChooseEffect={setEffectToAdd}
                onSet={applyParamUpdate}
                onCommit={commitGesture}
                onToggleLock={toggleLock}
                onSetTracks={(fn) => setActiveTracks(fn(tracks))}
                onSeekFrame={(f) => {
                  setPlaying(false);
                  setFrame(f);
                }}
                onLoadImage={handleLoadImage}
                onResetAll={() => {
                  const first = presets.find((x) => x.tool === p.tool);
                  updateActiveParams({ ...defaults, ...(first?.patch ?? {}), tool: p.tool }, true);
                  clearInteractions();
                  stageRef.current?.resetSimulation();
                  compStageRef.current?.resetSimulation();
                  setNotice('Parameters reset');
                }}
              />
            </aside>
          </>
        )}
      </div>

      {/* Scene / Composition Dimensions Dialog */}
      {dialogMode && (
        <SceneDialog
          mode={dialogMode}
          initialName={dialogMode === 'new-scene' ? `Scene ${project.scenes.length + 1}` : scene.name}
          initialEngine={dialogMode === 'new-scene' ? p.tool : layer.engineId}
          initialDimensions={scene.dimensions}
          onCancel={() => setDialogMode(null)}
          onConfirm={({ name, engineId, dimensions }: { name: string; engineId: ToolId; dimensions: SceneDimensions }) => {
            if (dialogMode === 'new-scene') {
              addScene(engineId, { name, width: dimensions.width, height: dimensions.height });
              setFrame(0);
            } else {
              updateSceneDimensions(dimensions);
            }
            setDialogMode(null);
          }}
        />
      )}

      {/* Command Search in Editor Context (K07) */}
      <CommandSearch
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        navigate={navigate}
        onApplyEffect={handleApplyEffect}
        onSelectFont={handleApplyFont}
        onApplyPreset={handleApplyKairoPreset}
        onOpenTool={(t) => {
          updateLayer(layer.id, { kind: 'engine', engineId: t, name: getToolInfo(t).name });
          setNotice(`Switched layer to ${getToolInfo(t).name}`);
        }}
      />

      {/* Shortcuts Dialog */}
      {showShortcuts && (
        <div className="ui-backdrop" onClick={() => setShowShortcuts(false)}>
          <div className="ui-dialog" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" onClick={(e) => e.stopPropagation()}>
            <div className="ui-dialog-head">
              <h3>Keyboard shortcuts</h3>
              <button type="button" className="ui-icon-btn" onClick={() => setShowShortcuts(false)} aria-label="Close">
                <IconClose />
              </button>
            </div>
            <div className="ui-dialog-body">
              <div className="shortcut-list">
                {[
                  ['Command Search', 'Ctrl+K'],
                  ['Play / Pause', 'Space'],
                  ['Step frame', '← / →'],
                  ['Undo / Redo', 'Ctrl+Z / Ctrl+Shift+Z'],
                  ['Shuffle', 'S'],
                  ['Fullscreen', 'F'],
                  ['Diagnostics', 'D'],
                  ['Toggle panels', '[ / ]'],
                  ['Reset view', 'R'],
                  ['Pan canvas', 'Alt + Drag'],
                  ['Nudge layer (Move mode)', 'Arrow keys (Shift ×10)'],
                ].map(([label, key]) => (
                  <div className="shortcut-item" key={label}>
                    <span>{label}</span>
                    <kbd>{key}</kbd>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {notice && (
        <button type="button" className="ui-toast" onClick={() => setNotice('')}>
          <span>{notice}</span>
          <IconClose style={{ width: 12, height: 12 }} />
        </button>
      )}
    </div>
  );
}
