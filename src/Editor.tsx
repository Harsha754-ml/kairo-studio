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
  parseImportedProject,
  serializeProjectV3,
  type BlendMode,
  type LoopMode,
  type SceneDimensions,
} from './projectModel';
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
import { Inspector } from './components/Inspector';
import { ResizeHandle } from './components/ResizeHandle';
import { SceneDialog } from './components/SceneDialog';
import { hasLiveEngine } from './engine/liveRegistry';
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
    duplicateLayer,
    deleteLayer,
    moveLayer,
    updateLayer,
    updateActiveParams,
    setActiveTracks,
    appendInteraction,
    clearInteractions,
  } = useProjectStore();

  const stageRef = useRef<CanvasStageHandle | null>(null);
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

  const [ready, setReady] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'loading' | 'saving' | 'saved' | 'error'>('loading');
  const dirtyRef = useRef(false);

  const [playing, setPlaying] = useState(false);
  const [frame, setFrame] = useState(0);
  const [notice, setNotice] = useState('');
  const [fullscreen, setFullscreen] = useState(false);
  const [showDiag, setShowDiag] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showWorkArea, setShowWorkArea] = useState(false);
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
  const isStatic = !info.caps.animated;
  const liveCapable = hasLiveEngine(p.tool);
  const timeline = scene.timeline;
  const tracks: Tracks = layer.keyframes.map((t) => ({
    key: t.key as AnimKey,
    ease: (['linear', 'hold', 'ease-in-out'].includes(t.ease) ? t.ease : 'linear') as Ease,
    keys: t.keys
      .filter((k) => typeof k.value === 'number')
      .map((k) => ({ time: k.time, value: Number(k.value) })),
  }));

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
      setNotice('Image loaded locally.');
    } catch {
      setNotice('Could not read image.');
    }
  };

  const openExport = async () => {
    setPlaying(false);
    await persistProject(project).catch(() => {});
    const capturedFrameDataUrl = liveCapable ? stageRef.current?.captureDataUrl() ?? undefined : undefined;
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
      width: scene.dimensions.width,
      height: scene.dimensions.height,
      background: scene.background,
      loopMode: timeline.loopMode,
      interactionLog: structuredClone(layer.interactionLog),
      capturedFrameDataUrl,
    });
    navigate(projectId ? `${projectRoute(project.id)}/export` : `${routeFor(p.tool)}/export`);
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
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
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
        setDialogMode(null);
        setFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isStatic, timeline.duration, timeline.fps, undo, redo]);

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
                    <strong>Layers</strong>
                    <button type="button" className="ui-btn ui-btn-sm" onClick={() => addLayer('FORM')}>
                      <IconPlus />
                      Add
                    </button>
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
                        </button>
                        <div className="ui-tree-row-actions">
                          <button type="button" className="ui-icon-btn" style={{ width: 20, height: 20 }} disabled={idx === 0} onClick={() => moveLayer(ly.id, -1)} aria-label="Move layer up">↑</button>
                          <button type="button" className="ui-icon-btn" style={{ width: 20, height: 20 }} onClick={() => duplicateLayer(ly.id)} aria-label="Duplicate layer"><IconCopy /></button>
                          {scene.layers.length > 1 && (
                            <button type="button" className="ui-icon-btn" style={{ width: 20, height: 20 }} onClick={() => deleteLayer(ly.id)} aria-label="Delete layer"><IconTrash /></button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="layer-props">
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
                opacity: layer.enabled ? layer.opacity : 0,
              }}
            >
              {liveCapable ? (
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

          {/* Collapsible Timeline */}
          <div className="studio-transport">
            <div className="transport-main">
              <div className="transport-btns">
                <button
                  type="button"
                  className="transport-play"
                  disabled={isStatic}
                  aria-label={playing ? 'Pause' : 'Play'}
                  onClick={() => setPlaying((v) => !v)}
                >
                  {playing ? <IconPause /> : <IconPlay />}
                </button>
                <button type="button" className="ui-icon-btn" disabled={isStatic} aria-label="Go to start" onClick={() => { setPlaying(false); setFrame(0); stageRef.current?.resetSimulation(); }}>
                  <IconToStart />
                </button>
                <button type="button" className="ui-icon-btn" disabled={isStatic} aria-label="Previous frame" onClick={() => { setPlaying(false); setFrame((f) => Math.max(0, f - 1)); }}>
                  <IconStepBack />
                </button>
                <button type="button" className="ui-icon-btn" disabled={isStatic} aria-label="Next frame" onClick={() => { setPlaying(false); setFrame((f) => Math.min(maxFrame, f + 1)); }}>
                  <IconStepForward />
                </button>
                <button type="button" className="ui-icon-btn" disabled={isStatic} aria-label="Go to end" onClick={() => { setPlaying(false); setFrame(maxFrame); }}>
                  <IconToEnd />
                </button>
              </div>

              <input
                className="transport-scrub"
                aria-label="Seek frame"
                disabled={isStatic}
                type="range"
                min={0}
                max={maxFrame}
                value={frame}
                onChange={(e) => setFrame(Number(e.target.value))}
              />

              <span className="transport-time">
                {(frame / timeline.fps).toFixed(2)}s <small>/ {timeline.duration}s · f{String(frame).padStart(3, '0')}</small>
              </span>

              <label className="transport-field">
                FPS
                <select
                  aria-label="Frame rate"
                  value={timeline.fps}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setFrame((f) => Math.min(Math.round(timeline.duration * next) - 1, Math.round((f / timeline.fps) * next)));
                    updateSceneTimeline({ fps: next });
                  }}
                >
                  <option value={24}>24</option>
                  <option value={30}>30</option>
                  <option value={60}>60</option>
                </select>
              </label>

              <label className="transport-field">
                Dur
                <input
                  aria-label="Duration in seconds"
                  type="number"
                  min={1}
                  max={600}
                  value={timeline.duration}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (v >= 1 && v <= 600) {
                      updateSceneTimeline({
                        duration: v,
                        workEnd: timeline.workEnd === timeline.duration ? v : Math.min(timeline.workEnd, v),
                      });
                    }
                  }}
                />
              </label>

              <label className="transport-field">
                Loop
                <select
                  aria-label="Loop mode"
                  value={timeline.loopMode}
                  onChange={(e) => updateSceneTimeline({ loopMode: e.target.value as LoopMode })}
                >
                  {LOOP_MODES.filter((m) => (m === 'periodic' ? info.caps.periodicLoop : true)).map((m) => (
                    <option key={m} value={m}>
                      {m === 'periodic' ? 'Periodic' : m === 'pingpong' ? 'Ping-pong' : m.charAt(0).toUpperCase() + m.slice(1)}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                className="ui-btn ui-btn-ghost ui-btn-sm"
                onClick={() => setShowWorkArea((v) => !v)}
              >
                Range
              </button>
            </div>

            {showWorkArea && (
              <div className="work-area-drawer">
                <label className="transport-field">
                  In (s)
                  <input
                    type="number"
                    min={0}
                    max={timeline.workEnd - 0.1}
                    step={0.1}
                    value={timeline.workStart}
                    onChange={(e) => updateSceneTimeline({ workStart: Math.max(0, Number(e.target.value)) })}
                  />
                </label>
                <label className="transport-field">
                  Out (s)
                  <input
                    type="number"
                    min={timeline.workStart + 0.1}
                    max={timeline.duration}
                    step={0.1}
                    value={timeline.workEnd}
                    onChange={(e) => updateSceneTimeline({ workEnd: Math.min(timeline.duration, Number(e.target.value)) })}
                  />
                </label>
                <button
                  type="button"
                  className="ui-btn ui-btn-sm"
                  onClick={() => updateSceneTimeline({ workStart: 0, workEnd: timeline.duration })}
                >
                  Full range
                </button>
                {!info.caps.periodicLoop && (
                  <span style={{ color: 'var(--warn)' }}>
                    Stateful simulation: restart does not guarantee a seamless loop.
                  </span>
                )}
              </div>
            )}
          </div>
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
                onSet={(patch, rec) => updateActiveParams(patch, rec)}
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
                  ['Play / Pause', 'Space'],
                  ['Step frame', '← / →'],
                  ['Undo / Redo', 'Ctrl+Z / Ctrl+Shift+Z'],
                  ['Shuffle', 'S'],
                  ['Fullscreen', 'F'],
                  ['Diagnostics', 'D'],
                  ['Toggle panels', '[ / ]'],
                  ['Reset view', 'R'],
                  ['Pan canvas', 'Alt + Drag'],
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
