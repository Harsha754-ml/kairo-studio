import React, { useEffect, useMemo, useRef, useState } from 'react';
import { applyTracks, readTracks, type Tracks } from './keyframes';
import { setExportSnapshot } from './exportSnapshot';
import { advanceWorkFrame, readTransport } from './motionClock';
import { KairoMark } from './KairoMark';
import { loadRenderer } from './renderer';
import { ThemeControl } from './ThemeControl';
import { routeFor, tools } from './registry';
import type { Raster } from './ditherArt';
import { defaults, presets, type EffectKind, type Params } from './model';
import {
  exportProjectJson,
  importProjectJson,
  loadUserPresets,
  restoreParams,
  save,
  saveUserPresets,
  useStore,
  type UserPreset,
} from './store';
import { CanvasStage, type CanvasStageHandle } from './components/CanvasStage';
import { Inspector } from './components/Inspector';
import { hasLiveEngine, INTERACTIVE_TOOLS } from './engine/liveRegistry';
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
  toolId,
  navigate,
}: {
  toolId: Params['tool'];
  navigate: (path: string) => void;
}) {
  const {
    p,
    past,
    future,
    locks,
    projectName,
    set,
    commitGesture,
    toggleLock,
    setProjectName,
    undo,
    redo,
    load,
  } = useStore();

  const stageRef = useRef<CanvasStageHandle | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const isStatic = ['DITHER', 'HALFTONE', 'DISTORT'].includes(p.tool);
  const liveCapable = hasLiveEngine(p.tool);

  const [playing, setPlaying] = useState(() => !['DITHER', 'HALFTONE', 'DISTORT', 'CHROMA'].includes(toolId) && hasLiveEngine(toolId));
  const [frame, setFrame] = useState(0);
  const [notice, setNotice] = useState('');
  const [leftTab, setLeftTab] = useState<'presets' | 'tools'>('presets');
  const [showLeft, setShowLeft] = useState(true);
  const [showRight, setShowRight] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [showDiag, setShowDiag] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showWorkArea, setShowWorkArea] = useState(false);
  const [quality, setQuality] = useState<QualityLevel>('auto');
  const [diag, setDiag] = useState<RenderDiagnostics | null>(null);
  const [activeBackend, setActiveBackend] = useState<'webgl2' | 'canvas2d' | 'svg'>('svg');

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const panning = useRef<{ active: boolean; sx: number; sy: number; ox: number; oy: number }>({
    active: false,
    sx: 0,
    sy: 0,
    ox: 0,
    oy: 0,
  });

  const [tracks, setTracks] = useState<Tracks>(() => readTracks(toolId));
  const [userPresets, setUserPresets] = useState<UserPreset[]>(() => loadUserPresets());
  const [raster, setRaster] = useState<Raster | undefined>(() => sessionRaster);
  const [colorImage, setColorImage] = useState<HTMLImageElement | null>(() => sessionColorImage);
  const [effectToAdd, setEffectToAdd] = useState<EffectKind>('dispersion');
  const [ready, setReady] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'loading' | 'saving' | 'saved' | 'error'>('loading');
  const dirty = useRef(false);

  const initialTransport = useRef(readTransport()).current;
  const [fps, setFps] = useState(initialTransport.fps);
  const [duration, setDuration] = useState(initialTransport.duration);
  const [loop, setLoop] = useState<'loop' | 'once' | 'pingpong'>(initialTransport.loop);
  const [playbackRate, setPlaybackRate] = useState(initialTransport.rate);
  const [workStart, setWorkStart] = useState(initialTransport.workStart);
  const [workEnd, setWorkEnd] = useState(initialTransport.workEnd);
  const direction = useRef(1);

  const [renderer, setRenderer] = useState<{
    tool: Params['tool'];
    draw: Awaited<ReturnType<typeof loadRenderer>>;
  } | null>(null);

  // Persist tracks & transport
  useEffect(() => {
    try {
      localStorage.setItem(`kairo.tracks.${toolId}`, JSON.stringify(tracks));
    } catch {
      setNotice('Could not persist animation tracks.');
    }
  }, [tracks, toolId]);

  useEffect(() => {
    try {
      localStorage.setItem(
        'kairo.transport',
        JSON.stringify({ fps, duration, loop, rate: playbackRate, workStart, workEnd })
      );
    } catch {
      // ignore
    }
  }, [fps, duration, loop, playbackRate, workStart, workEnd]);

  // Load SVG fallback renderer in parallel with IndexedDB restore for instant switching
  useEffect(() => {
    let active = true;
    loadRenderer(toolId)
      .then((draw) => {
        if (active) setRenderer({ tool: toolId, draw });
      })
      .catch(() => setNotice('Could not load the rendering engine.'));
    return () => {
      active = false;
    };
  }, [toolId]);

  // Restore saved project for toolId
  const latest = useRef({ p, projectName });
  latest.current = { p, projectName };
  const wasReady = useRef(false);

  useEffect(() => {
    let active = true;
    restoreParams(toolId)
      .then((r) => {
        if (!active) return;
        const first = presets.find((x) => x.tool === toolId);
        load(r?.data ?? { ...defaults, ...first?.patch, tool: toolId }, r?.name ?? `${toolId.charAt(0) + toolId.slice(1).toLowerCase()} study`);
      })
      .catch(() => {
        if (active) {
          setNotice('Could not restore local project.');
          setSaveStatus('error');
        }
      })
      .finally(() => {
        if (active) {
          setReady(true);
          wasReady.current = true;
        }
      });
    return () => {
      active = false;
      if (wasReady.current) void save(latest.current.p, latest.current.projectName).catch(() => {});
    };
  }, [load, toolId]);

  // Autosave debounced
  useEffect(() => {
    if (!ready) return;
    dirty.current = true;
    setSaveStatus('saving');
    let active = true;
    const t = setTimeout(
      () =>
        save(p, projectName)
          .then(() => {
            if (active) {
              dirty.current = false;
              setSaveStatus('saved');
            }
          })
          .catch(() => {
            if (active) {
              setSaveStatus('error');
              setNotice('Local save failed. Check browser storage.');
            }
          }),
      450
    );
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [p, projectName, ready]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  // Playback clock for frame counter & SVG engines
  useEffect(() => {
    if (!playing || isStatic) return;
    let id = 0;
    let last = performance.now();
    let acc = 0;
    const tick = (now: number) => {
      acc += Math.min(Math.max(0, now - last), 250) * playbackRate;
      last = now;
      const interval = 1000 / fps;
      if (acc >= interval) {
        const steps = Math.floor(acc / interval);
        acc -= steps * interval;
        setFrame((f) => {
          const end = Math.min(Math.round(duration * fps) - 1, Math.max(1, Math.round(workEnd * fps) - 1));
          const start = Math.min(end - 1, Math.max(0, Math.round(workStart * fps)));
          const res = advanceWorkFrame(f, steps, start, end, loop, direction.current);
          direction.current = res.direction;
          if (res.stopped) queueMicrotask(() => setPlaying(false));
          return res.frame;
        });
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, playbackRate, fps, duration, loop, isStatic, workStart, workEnd]);

  // Clear toast after 3.5s
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(id);
  }, [notice]);

  const time = (frame / fps) * p.speed;
  const effectiveParams = useMemo(() => applyTracks(p, tracks, frame / fps), [p, tracks, frame, fps]);
  const svg = useMemo(
    () => (renderer?.tool === p.tool && (!liveCapable || activeBackend === 'svg') ? renderer.draw(effectiveParams, time, raster) : ''),
    [renderer, p.tool, liveCapable, activeBackend, effectiveParams, time, raster]
  );

  const builtInPresets = useMemo(
    () =>
      presets
        .filter((x) => x.tool === p.tool)
        .map((x) => ({
          ...x,
          preview: renderer?.tool === p.tool ? renderer.draw({ ...defaults, ...x.patch, tool: x.tool }, 0.8, raster) : '',
        })),
    [p.tool, raster, renderer]
  );

  const toolUserPresets = useMemo(
    () => userPresets.filter((x) => x.tool === p.tool).sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.updatedAt - a.updatedAt),
    [userPresets, p.tool]
  );

  // Respect selective parameter locks during shuffle!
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
    set(candidate, true);
    setFrame(0);
    stageRef.current?.resetSimulation();
  };

  // User preset CRUD
  const saveCurrentAsPreset = () => {
    const label = window.prompt('Preset name', `${p.tool.charAt(0) + p.tool.slice(1).toLowerCase()} variation`);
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

  const duplicatePreset = (item: UserPreset) => {
    const copy: UserPreset = {
      ...item,
      id: `up-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${item.name} copy`.slice(0, 48),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const next = [copy, ...userPresets];
    setUserPresets(next);
    saveUserPresets(next);
  };

  const renamePreset = (item: UserPreset) => {
    const name = window.prompt('Rename preset', item.name);
    if (!name || !name.trim()) return;
    const next = userPresets.map((x) => (x.id === item.id ? { ...x, name: name.trim().slice(0, 48), updatedAt: Date.now() } : x));
    setUserPresets(next);
    saveUserPresets(next);
  };

  const toggleFavPreset = (id: string) => {
    const next = userPresets.map((x) => (x.id === id ? { ...x, favorite: !x.favorite } : x));
    setUserPresets(next);
    saveUserPresets(next);
  };

  const deletePreset = (id: string) => {
    const next = userPresets.filter((x) => x.id !== id);
    setUserPresets(next);
    saveUserPresets(next);
  };

  const handleLoadImage = async (f: File) => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type) || f.size > 12_000_000) {
      setNotice('Choose a PNG, JPEG, or WebP under 12 MB.');
      return;
    }
    try {
      const bitmap = await createImageBitmap(f);
      // Full color image for persistent WebGL2 CHROMA pipeline
      const url = URL.createObjectURL(f);
      const img = new Image();
      img.onload = () => {
        sessionColorImage = img;
        setColorImage(img);
      };
      img.src = url;

      // Grayscale downsampled raster for SVG DITHER / HALFTONE / DISTORT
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
      setNotice('Image loaded locally for this session.');
    } catch {
      setNotice('Could not read image file.');
    }
  };

  const openExport = () => {
    setPlaying(false);
    setExportSnapshot({
      params: structuredClone(p),
      tracks: structuredClone(tracks),
      raster,
      frame,
      fps,
      duration,
      workStart,
      workEnd,
    });
    navigate(`${routeFor(toolId)}/export`);
  };

  // Keyboard shortcuts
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
      } else if (e.key.toLowerCase() === 's' && !e.metaKey && !e.ctrlKey) {
        randomize();
      } else if (e.key === 'ArrowLeft' && !isStatic) {
        setPlaying(false);
        setFrame((f) => Math.max(0, f - 1));
      } else if (e.key === 'ArrowRight' && !isStatic) {
        setPlaying(false);
        setFrame((f) => Math.min(Math.round(duration * fps) - 1, f + 1));
      } else if (e.key === '[') {
        setShowLeft((v) => !v);
      } else if (e.key === ']') {
        setShowRight((v) => !v);
      } else if (e.key === '?') {
        setShowShortcuts((v) => !v);
      } else if (e.key === 'Escape') {
        setShowShortcuts(false);
        setFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isStatic, duration, fps, undo, redo]);

  if (!ready || p.tool !== toolId || renderer?.tool !== toolId) {
    return (
      <div className="editor-loading">
        <KairoMark />
        <span>Initializing {toolId} engine…</span>
      </div>
    );
  }

  const maxFrame = Math.max(1, Math.round(duration * fps) - 1);
  const currentToolInfo = tools.find((t) => t.id === p.tool);

  return (
    <div className={`studio${fullscreen ? ' fullscreen' : ''}`}>
      {/* Header Toolbar */}
      <header className="studio-header">
        <button
          type="button"
          className="studio-back"
          onClick={() => navigate(import.meta.env.BASE_URL)}
          title="Back to Instruments"
        >
          <IconBack />
          <span>Lab</span>
        </button>

        <div className="studio-brand">
          <KairoMark />
          <strong>KAIRO</strong>
        </div>

        <label className="sr-only" htmlFor="tool-switcher">Switch instrument</label>
        <select
          id="tool-switcher"
          className="studio-tool-select"
          aria-label="Switch tool"
          value={toolId}
          onChange={(e) => navigate(routeFor(e.target.value as Params['tool']))}
        >
          {tools.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>

        <div className="studio-project">
          <span className={`studio-project-dot${saveStatus === 'saving' ? ' saving' : saveStatus === 'error' ? ' error' : ''}`} />
          <input
            className="studio-project-name"
            aria-label="Composition name"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
          />
          <span className="studio-save-text">
            {saveStatus === 'saved' ? 'saved' : saveStatus === 'saving' ? 'saving…' : saveStatus === 'error' ? 'error' : '…'}
          </span>
        </div>

        <div className="studio-spacer" />

        <div className="studio-head-group">
          <button
            type="button"
            className={`ui-icon-btn${showLeft ? ' active' : ''}`}
            title="Toggle left panel ([)"
            aria-label="Toggle presets panel"
            onClick={() => setShowLeft((v) => !v)}
          >
            <IconSidebarLeft />
          </button>
          <button
            type="button"
            className={`ui-icon-btn${showRight ? ' active' : ''}`}
            title="Toggle inspector (])"
            aria-label="Toggle inspector panel"
            onClick={() => setShowRight((v) => !v)}
          >
            <IconSidebarRight />
          </button>
          <span className="studio-sep" />
          <button
            type="button"
            className="ui-icon-btn"
            disabled={past.length === 0}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            onClick={undo}
          >
            <IconUndo />
          </button>
          <button
            type="button"
            className="ui-icon-btn"
            disabled={future.length === 0}
            title="Redo (Ctrl+Shift+Z)"
            aria-label="Redo"
            onClick={redo}
          >
            <IconRedo />
          </button>
          <button
            type="button"
            className={`ui-icon-btn${showDiag ? ' active' : ''}`}
            title="Performance diagnostics (D)"
            aria-label="Toggle diagnostics"
            onClick={() => setShowDiag((v) => !v)}
          >
            <IconActivity />
          </button>
          <button
            type="button"
            className="ui-icon-btn"
            title="Keyboard shortcuts (?)"
            aria-label="Keyboard shortcuts"
            onClick={() => setShowShortcuts((v) => !v)}
          >
            <IconKeyboard />
          </button>
          <button
            type="button"
            className="ui-icon-btn"
            title="Fullscreen preview (F)"
            aria-label="Toggle fullscreen preview"
            onClick={() => setFullscreen((v) => !v)}
          >
            {fullscreen ? <IconMinimize /> : <IconMaximize />}
          </button>
          <span className="studio-sep" />
          <ThemeControl />
          <button
            type="button"
            className="ui-btn"
            title="Shuffle composition respecting locked parameters (S)"
            onClick={randomize}
          >
            <IconShuffle />
            <span>Shuffle</span>
          </button>
          <button type="button" className="ui-btn ui-btn-primary" onClick={openExport}>
            <IconExport />
            <span>Export</span>
          </button>
        </div>
      </header>

      {/* Main 3-Pane Body */}
      <div className={`studio-body${!showLeft ? ' no-left' : ''}${!showRight ? ' no-right' : ''}`}>
        {/* Left Sidebar */}
        {showLeft && (
          <aside className="studio-left">
            <div className="studio-tabs">
              <button
                type="button"
                className={leftTab === 'presets' ? 'active' : ''}
                onClick={() => setLeftTab('presets')}
              >
                Presets
              </button>
              <button
                type="button"
                className={leftTab === 'tools' ? 'active' : ''}
                onClick={() => setLeftTab('tools')}
              >
                Engines ({tools.length})
              </button>
            </div>

            {leftTab === 'presets' ? (
              <>
                <div className="preset-toolbar">
                  <button type="button" className="ui-btn" onClick={saveCurrentAsPreset} title="Save current parameters as a preset">
                    <IconSave />
                    Save
                  </button>
                  <button
                    type="button"
                    className="ui-btn"
                    title="Export project JSON"
                    onClick={() => downloadText(exportProjectJson(p, projectName), `kairo-${p.tool.toLowerCase()}.json`)}
                  >
                    <IconExport />
                    JSON
                  </button>
                  <button
                    type="button"
                    className="ui-btn"
                    title="Import project JSON"
                    onClick={() => importInputRef.current?.click()}
                  >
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
                        const imported = importProjectJson(await f.text());
                        load(imported.params, imported.name);
                        if (imported.params.tool !== toolId) {
                          navigate(routeFor(imported.params.tool));
                        }
                        setNotice(`Imported “${imported.name}”`);
                      } catch {
                        setNotice('Invalid project JSON file.');
                      }
                    }}
                  />
                </div>

                <div className="preset-scroll">
                  {toolUserPresets.length > 0 && (
                    <>
                      <div className="preset-section-title">Saved ({toolUserPresets.length})</div>
                      <div className="user-preset-list">
                        {toolUserPresets.map((up) => (
                          <div className="user-preset-row" key={up.id}>
                            <button
                              type="button"
                              className="user-preset-apply"
                              onClick={() => {
                                set(up.params, true);
                                stageRef.current?.resetSimulation();
                              }}
                            >
                              {up.name}
                            </button>
                            <div className="user-preset-actions">
                              <button
                                type="button"
                                className={up.favorite ? 'active' : ''}
                                aria-label="Favorite preset"
                                onClick={() => toggleFavPreset(up.id)}
                              >
                                <IconHeart filled={up.favorite} />
                              </button>
                              <button type="button" aria-label="Rename preset" onClick={() => renamePreset(up)}>
                                <IconEdit />
                              </button>
                              <button type="button" aria-label="Duplicate preset" onClick={() => duplicatePreset(up)}>
                                <IconCopy />
                              </button>
                              <button type="button" aria-label="Delete preset" onClick={() => deletePreset(up.id)}>
                                <IconTrash />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}

                  <div className="preset-section-title">Curated ({builtInPresets.length})</div>
                  <div className="preset-grid">
                    {builtInPresets.map((x) => (
                      <button
                        type="button"
                        className="preset-card"
                        key={x.name}
                        onClick={() => {
                          set({ ...defaults, ...x.patch, tool: x.tool }, true);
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
            ) : (
              <div className="preset-scroll">
                <div className="quick-tools">
                  {tools.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={`quick-tool-btn${t.id === toolId ? ' active' : ''}`}
                      onClick={() => navigate(routeFor(t.id))}
                    >
                      <span>{t.name}</span>
                      <span className="quick-tool-backend">{t.backend === 'webgl2' ? 'GPU' : t.backend === 'canvas2d' ? '2D' : 'SVG'}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </aside>
        )}

        {/* Central Canvas Stage */}
        <main className="studio-center">
          <div className="stage-top-bar">
            <div className="stage-top-left">
              <span className="stage-backend-pill">
                {liveCapable ? activeBackend.toUpperCase() : 'SVG VECTOR'}
              </span>
              <span>{currentToolInfo?.description}</span>
            </div>
            <div className="stage-zoom-controls">
              <button
                type="button"
                title="Reset simulation"
                aria-label="Reset simulation"
                onClick={() => {
                  stageRef.current?.resetSimulation();
                  setFrame(0);
                }}
              >
                <IconReset />
              </button>
              <button type="button" title="Zoom out" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.15).toFixed(2))))}>
                <IconZoomOut />
              </button>
              <button type="button" title="Reset view (R)" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}>
                {Math.round(zoom * 100)}%
              </button>
              <button type="button" title="Zoom in" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(3.5, Number((z + 0.15).toFixed(2))))}>
                <IconZoomIn />
              </button>
              <button type="button" title="Fit to view" aria-label="Fit to view" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}>
                <IconFit />
              </button>
            </div>
          </div>

          <div
            className="stage-viewport"
            onWheel={(e) => {
              if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                setZoom((z) => Math.max(0.4, Math.min(3.5, Number((z - e.deltaY * 0.002).toFixed(2)))));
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
                  <span>DIAGNOSTICS</span>
                  <span>{diag?.quality.toUpperCase() ?? quality.toUpperCase()}</span>
                </div>
                <div className="diag-row"><span>FPS</span><span>{playing ? (diag?.fps ?? '—') : 'IDLE'}</span></div>
                <div className="diag-row"><span>Frame time</span><span>{diag ? `${diag.frameTimeMs} ms` : '—'}</span></div>
                <div className="diag-row"><span>Backend</span><span>{(liveCapable ? activeBackend : 'svg').toUpperCase()}</span></div>
                <div className="diag-row"><span>Resolution</span><span>{diag ? `${diag.width}×${diag.height}` : '1000×1000'}</span></div>
                <div className="diag-row"><span>DPR</span><span>{diag?.dpr ?? 1}</span></div>
                {diag?.particleCount !== undefined && (
                  <div className="diag-row"><span>Particles</span><span>{diag.particleCount}</span></div>
                )}
                <div className="diag-quality" role="group" aria-label="Render quality">
                  {(['auto', 'high', 'medium', 'low'] as QualityLevel[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      className={quality === q ? 'active' : ''}
                      onClick={() => setQuality(q)}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div
              className="stage-frame"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              }}
            >
              {liveCapable ? (
                <CanvasStage
                  ref={stageRef}
                  params={effectiveParams}
                  playing={playing}
                  time={time}
                  frame={frame}
                  raster={raster}
                  colorImage={colorImage}
                  quality={quality}
                  svgFallback={svg}
                  onDiagnostics={setDiag}
                  onBackendChange={(b) => setActiveBackend(b)}
                />
              ) : (
                <div className="stage-surface">
                  <div className="stage-svg" dangerouslySetInnerHTML={{ __html: svg }} />
                </div>
              )}
            </div>

            {INTERACTIVE_TOOLS[p.tool] && (
              <div className="stage-hint">{INTERACTIVE_TOOLS[p.tool]}</div>
            )}
          </div>

          {/* Transport Bar */}
          <div className="studio-transport">
            <div className="transport-btns">
              <button
                type="button"
                className="transport-play"
                disabled={isStatic}
                aria-label={playing ? 'Pause' : 'Play'}
                title={playing ? 'Pause (Space)' : 'Play (Space)'}
                onClick={() => setPlaying((v) => !v)}
              >
                {playing ? <IconPause /> : <IconPlay />}
              </button>
              <button
                type="button"
                className="ui-icon-btn"
                disabled={isStatic}
                aria-label="Go to start"
                onClick={() => {
                  setPlaying(false);
                  setFrame(0);
                  stageRef.current?.resetSimulation();
                }}
              >
                <IconToStart />
              </button>
              <button
                type="button"
                className="ui-icon-btn"
                disabled={isStatic}
                aria-label="Previous frame"
                onClick={() => {
                  setPlaying(false);
                  setFrame((f) => Math.max(0, f - 1));
                }}
              >
                <IconStepBack />
              </button>
              <button
                type="button"
                className="ui-icon-btn"
                disabled={isStatic}
                aria-label="Next frame"
                onClick={() => {
                  setPlaying(false);
                  setFrame((f) => Math.min(maxFrame, f + 1));
                }}
              >
                <IconStepForward />
              </button>
              <button
                type="button"
                className="ui-icon-btn"
                disabled={isStatic}
                aria-label="Go to end"
                onClick={() => {
                  setPlaying(false);
                  setFrame(maxFrame);
                }}
              >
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
              {(frame / fps).toFixed(2)}s <small>/ {duration}s · f{String(frame).padStart(3, '0')}</small>
            </span>

            <label className="transport-field">
              FPS
              <select
                aria-label="Frame rate"
                value={fps}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setFrame((f) => Math.min(Math.round(duration * next) - 1, Math.round((f / fps) * next)));
                  setFps(next);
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
                max={60}
                value={duration}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (v >= 1 && v <= 60) {
                    setDuration(v);
                    setWorkEnd((end) => (end === duration ? v : Math.min(end, v)));
                    setWorkStart((s) => Math.min(s, Math.max(0, v - 2 / fps)));
                    setFrame((f) => Math.min(f, Math.round(v * fps) - 1));
                  }
                }}
              />
            </label>

            <label className="transport-field">
              Rate
              <select
                aria-label="Playback speed"
                value={playbackRate}
                onChange={(e) => setPlaybackRate(Number(e.target.value))}
              >
                <option value={0.5}>0.5×</option>
                <option value={1}>1×</option>
                <option value={2}>2×</option>
              </select>
            </label>

            <label className="transport-field">
              Mode
              <select
                aria-label="Playback mode"
                value={loop}
                onChange={(e) => setLoop(e.target.value as typeof loop)}
              >
                <option value="loop">Loop</option>
                <option value="once">Once</option>
                <option value="pingpong">Ping-pong</option>
              </select>
            </label>

            <button
              type="button"
              className="ui-btn ui-btn-ghost"
              style={{ height: 24, fontSize: 10, padding: '0 6px' }}
              onClick={() => setShowWorkArea((v) => !v)}
            >
              In/Out
            </button>

            {showWorkArea && (
              <div className="work-area-drawer">
                <label className="transport-field">
                  In (s)
                  <input
                    aria-label="Work area in"
                    type="number"
                    min={0}
                    max={workEnd - 2 / fps}
                    step={0.1}
                    value={workStart}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v >= 0 && v <= workEnd - 2 / fps) setWorkStart(v);
                    }}
                  />
                </label>
                <label className="transport-field">
                  Out (s)
                  <input
                    aria-label="Work area out"
                    type="number"
                    min={workStart + 2 / fps}
                    max={duration}
                    step={0.1}
                    value={workEnd}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v >= workStart + 2 / fps && v <= duration) setWorkEnd(v);
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="ui-btn"
                  style={{ height: 22, fontSize: 10 }}
                  onClick={() => {
                    setWorkStart(0);
                    setWorkEnd(duration);
                  }}
                >
                  Full range
                </button>
              </div>
            )}
          </div>
        </main>

        {/* Right Inspector */}
        {showRight && (
          <aside className="studio-right">
            <Inspector
              p={p}
              locks={locks}
              tracks={tracks}
              frame={frame}
              fps={fps}
              duration={duration}
              effectToAdd={effectToAdd}
              onChooseEffect={setEffectToAdd}
              onSet={(patch, rec) => set(patch, rec)}
              onCommit={commitGesture}
              onToggleLock={toggleLock}
              onSetTracks={setTracks}
              onSeekFrame={(f) => {
                setPlaying(false);
                setFrame(f);
              }}
              onLoadImage={handleLoadImage}
              onResetAll={() => {
                const first = presets.find((x) => x.tool === p.tool);
                set({ ...defaults, ...(first?.patch ?? {}), tool: p.tool }, true);
                stageRef.current?.resetSimulation();
                setNotice('Reset parameters to default');
              }}
            />
          </aside>
        )}
      </div>

      {/* Keyboard Shortcuts Modal */}
      {showShortcuts && (
        <div className="shortcuts-backdrop" onClick={() => setShowShortcuts(false)}>
          <div className="shortcuts-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Keyboard shortcuts">
            <header>
              <h3>Keyboard shortcuts</h3>
              <button type="button" className="ui-icon-btn" onClick={() => setShowShortcuts(false)} aria-label="Close">
                <IconClose />
              </button>
            </header>
            <div className="shortcut-list">
              {[
                ['Play / Pause', 'Space'],
                ['Step previous / next frame', '← / →'],
                ['Undo / Redo', 'Ctrl + Z / Shift + Z'],
                ['Shuffle (respects locks)', 'S'],
                ['Fullscreen preview', 'F'],
                ['Toggle diagnostics HUD', 'D'],
                ['Toggle left / right panel', '[ / ]'],
                ['Reset zoom & pan', 'R'],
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
      )}

      {notice && (
        <button type="button" className="studio-notice" onClick={() => setNotice('')}>
          <span>{notice}</span>
          <IconClose style={{ width: 12, height: 12 }} />
        </button>
      )}
    </div>
  );
}
