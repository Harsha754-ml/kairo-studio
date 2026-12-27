import { useEffect, useImperativeHandle, useRef, forwardRef, useState } from 'react';
import type { Params } from '../model';
import type { Raster } from '../ditherArt';
import type { InteractionEvent } from '../projectModel';
import { createLiveEngine } from '../engine/liveRegistry';
import { detectCapabilities, dprForQuality, resolveQuality } from '../engine/capabilities';
import { applyMaterialOverlay } from '../engine/materials';
import type { LiveEngine, PointerState, QualityLevel, RenderDiagnostics } from '../engine/types';

export interface CanvasStageHandle {
  resetSimulation: () => void;
  captureDataUrl: () => string | null;
  captureCanvas: (width: number, height: number) => HTMLCanvasElement | null;
}

interface CanvasStageProps {
  params: Params;
  compositionWidth: number;
  compositionHeight: number;
  playing: boolean;
  time: number;
  frame: number;
  raster?: Raster;
  colorImage?: HTMLImageElement | HTMLCanvasElement | null;
  quality: QualityLevel;
  svgFallback?: string;
  safeGuides?: boolean;
  onDiagnostics?: (diag: RenderDiagnostics) => void;
  onBackendChange?: (backend: 'webgl2' | 'canvas2d' | 'svg', error?: string) => void;
  onInteraction?: (ev: InteractionEvent) => void;
}

const makePointer = (): PointerState => ({
  x: 0.5,
  y: 0.5,
  prevX: 0.5,
  prevY: 0.5,
  dx: 0,
  dy: 0,
  down: false,
  inside: false,
  button: 0,
  shift: false,
  moved: false,
});

/**
 * Shared canvas host driving WebGL2 / Canvas2D engines outside React render cycles.
 * Separates logical composition dimensions from viewport & preview buffer DPR,
 * normalizes pointer coordinates cleanly under zoom/pan/aspect scaling,
 * and records interaction events for export replay fidelity.
 */
export const CanvasStage = forwardRef<CanvasStageHandle, CanvasStageProps>(function CanvasStage(
  {
    params,
    compositionWidth,
    compositionHeight,
    playing,
    time,
    frame,
    raster,
    colorImage,
    quality,
    svgFallback,
    safeGuides,
    onDiagnostics,
    onBackendChange,
    onInteraction,
  },
  ref
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<LiveEngine | null>(null);
  const pointerRef = useRef<PointerState>(makePointer());
  const latestRef = useRef({
    params,
    compositionWidth,
    compositionHeight,
    playing,
    time,
    frame,
    raster,
    colorImage,
    quality,
  });
  latestRef.current = {
    params,
    compositionWidth,
    compositionHeight,
    playing,
    time,
    frame,
    raster,
    colorImage,
    quality,
  };

  const [status, setStatus] = useState<'loading' | 'live' | 'fallback'>('loading');
  const [engineError, setEngineError] = useState<string | null>(null);

  useImperativeHandle(ref, () => ({
    resetSimulation() {
      engineRef.current?.reset?.();
    },
    captureDataUrl() {
      const src = engineCanvasRef.current;
      if (!src || src.width === 0 || src.height === 0) return null;
      const out = document.createElement('canvas');
      out.width = src.width;
      out.height = src.height;
      const ctx = out.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(src, 0, 0);
      if (latestRef.current.params.material !== 'none') {
        applyMaterialOverlay(ctx, out.width, out.height, latestRef.current.params, latestRef.current.time);
      }
      try {
        return out.toDataURL('image/png');
      } catch {
        return null;
      }
    },
    captureCanvas(w: number, h: number) {
      const src = engineCanvasRef.current;
      if (!src) return null;
      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      const ctx = out.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(src, 0, 0, w, h);
      if (latestRef.current.params.material !== 'none') {
        applyMaterialOverlay(ctx, w, h, latestRef.current.params, latestRef.current.time);
      }
      return out;
    },
  }));

  useEffect(() => {
    let disposed = false;
    let rafId = 0;
    const caps = detectCapabilities();
    let localEngine: LiveEngine | null = null;
    let adaptiveScale = 1;
    let lastTick = performance.now();
    let animClock = 0;
    let fpsAccum = 0;
    let fpsFrames = 0;
    let lastDiagTime = performance.now();
    let lastRenderedParams = '';
    let lastRenderedTime = -1;
    let lastSizeKey = '';
    let slowStreak = 0;

    setStatus('loading');
    setEngineError(null);

    const mountEngine = async () => {
      try {
        const eng = await createLiveEngine(params.tool);
        if (disposed) {
          eng?.dispose();
          return;
        }
        if (!eng) {
          setStatus('fallback');
          onBackendChange?.('svg');
          return;
        }
        const canvas = engineCanvasRef.current;
        if (!canvas) return;
        eng.mount(canvas);
        localEngine = eng;
        engineRef.current = eng;
        setStatus('live');
        onBackendChange?.(eng.backend);

        const tick = (now: number) => {
          if (disposed || !localEngine || !engineCanvasRef.current || !containerRef.current) return;
          const dt = Math.min(0.05, Math.max(0.001, (now - lastTick) / 1000));
          lastTick = now;

          if (document.hidden) {
            rafId = requestAnimationFrame(tick);
            return;
          }

          const state = latestRef.current;
          const resolvedQ = resolveQuality(state.quality, caps);
          const baseDpr = dprForQuality(resolvedQ, caps);
          const effDpr = Math.max(0.65, baseDpr * (state.quality === 'auto' ? adaptiveScale : 1));

          // Preserve logical composition aspect ratio strictly inside preview buffer!
          const aspect = state.compositionWidth / Math.max(1, state.compositionHeight);
          const rect = containerRef.current.getBoundingClientRect();
          const cssW = Math.max(120, Math.round(rect.width || 600));
          const cssH = Math.max(120, Math.round(rect.height || Math.round(cssW / aspect)));
          const maxEdge = resolvedQ === 'low' ? 768 : resolvedQ === 'medium' ? 1152 : 1600;
          let pxW = Math.round(cssW * effDpr);
          let pxH = Math.round(pxW / Math.max(0.05, aspect));
          if (pxH > cssH * effDpr) {
            pxH = Math.round(cssH * effDpr);
            pxW = Math.round(pxH * aspect);
          }
          if (Math.max(pxW, pxH) > maxEdge) {
            const s = maxEdge / Math.max(pxW, pxH);
            pxW = Math.max(64, Math.round(pxW * s));
            pxH = Math.max(64, Math.round(pxH * s));
          }

          const sizeKey = `${pxW}x${pxH}`;
          const canvasEl = engineCanvasRef.current;
          if (canvasEl.width !== pxW || canvasEl.height !== pxH) {
            canvasEl.width = pxW;
            canvasEl.height = pxH;
            localEngine.resize?.(pxW, pxH);
          }

          if (state.playing) {
            animClock += dt * (state.params.speed || 1);
          }

          const effectiveTime = state.playing ? state.time + animClock : state.time;
          const ptr = pointerRef.current;
          const paramKey =
            state.params.tool === 'CHROMA'
              ? JSON.stringify(state.params.effects)
              : `${state.params.seed}:${state.params.foreground}:${state.params.secondary}:${state.params.background}:${state.params.transparent}:${state.params.size}:${state.params.count}:${state.params.frequency}:${state.params.amplitude}:${state.params.distortion}:${state.params.rotation}:${state.params.layers}:${state.params.symmetry}:${state.params.phase}:${state.params.centerX}:${state.params.centerY}:${state.params.material}:${state.params.materialIntensity}:${state.params.materialScale}:${state.params.materialRoughness}:${state.params.materialGrain}:${state.params.materialOpacity}:${state.params.liquidMode}:${state.params.cellMode}:${state.params.swarmMode}:${state.params.swarmShape}:${state.params.swarmBoundary}:${state.params.swarmTrail}:${state.params.swarmCurl}:${state.params.swarmPointerMode}:${state.params.fractalMode}:${state.params.reactionMode}:${state.params.feed}:${state.params.kill}:${state.params.opticsMode}:${state.params.causticsMode}:${state.params.kaleidoMode}:${state.params.morphMode}:${state.params.sandMode}:${state.params.flowMode}:${state.params.voronoiSmooth}:${state.params.voronoiWarp}:${state.params.voronoiDist}:${state.params.fluidViscosity}:${state.params.fluidVorticity}:${state.params.fluidDissipation}:${state.params.fluidDiffusion}:${state.params.fluidTurbulence}:${state.params.fluidGravity}:${state.params.fluidFlowAngle}:${state.params.fluidBrushRadius}:${state.params.fluidResolution}`;

          const dirty =
            state.playing ||
            lastRenderedParams === '' ||
            sizeKey !== lastSizeKey ||
            ptr.down ||
            ptr.moved ||
            paramKey !== lastRenderedParams ||
            Math.abs(effectiveTime - lastRenderedTime) > 1e-4;

          if (dirty) {
            const t0 = performance.now();
            try {
              localEngine.render({
                width: pxW,
                height: pxH,
                dpr: effDpr,
                time: state.playing ? state.time : effectiveTime,
                dt,
                frame: state.frame,
                playing: state.playing,
                pointer: { ...ptr },
                params: state.params,
                raster: state.raster,
                quality: resolvedQ,
                colorImage: state.colorImage,
              });
            } catch (err) {
              const msg = err instanceof Error ? err.message : 'Renderer error';
              setEngineError(msg);
              setStatus('fallback');
              onBackendChange?.('svg', msg);
              return;
            }

            const ov = overlayCanvasRef.current;
            if (ov) {
              if (ov.width !== pxW || ov.height !== pxH) {
                ov.width = pxW;
                ov.height = pxH;
              }
              const octx = ov.getContext('2d');
              if (octx) {
                octx.clearRect(0, 0, pxW, pxH);
                if (state.params.material !== 'none') {
                  applyMaterialOverlay(octx, pxW, pxH, state.params, effectiveTime);
                }
              }
            }

            const renderMs = performance.now() - t0;
            fpsAccum += renderMs;
            fpsFrames++;
            lastRenderedParams = paramKey;
            lastRenderedTime = effectiveTime;
            lastSizeKey = sizeKey;

            if (state.quality === 'auto' && state.playing) {
              if (renderMs > 28) {
                slowStreak++;
                if (slowStreak > 12) {
                  adaptiveScale = Math.max(0.65, adaptiveScale - 0.1);
                  slowStreak = 0;
                }
              } else if (renderMs < 9) {
                slowStreak = 0;
                if (adaptiveScale < 1) adaptiveScale = Math.min(1, adaptiveScale + 0.05);
              }
            }
          }

          ptr.moved = false;
          ptr.dx = 0;
          ptr.dy = 0;

          if (now - lastDiagTime > 280) {
            const avgMs = fpsFrames > 0 ? fpsAccum / fpsFrames : 0;
            const estFps = state.playing && dt > 0 ? Math.min(120, Math.round(1 / dt)) : 0;
            onDiagnostics?.({
              fps: estFps,
              frameTimeMs: Number(avgMs.toFixed(1)),
              backend: localEngine.backend,
              width: pxW,
              height: pxH,
              dpr: Number(effDpr.toFixed(2)),
              quality: resolvedQ,
              particleCount: localEngine.getParticleCount?.(),
            });
            fpsAccum = 0;
            fpsFrames = 0;
            lastDiagTime = now;
          }

          rafId = requestAnimationFrame(tick);
        };

        rafId = requestAnimationFrame(tick);
      } catch (err) {
        if (!disposed) {
          const msg = err instanceof Error ? err.message : 'Unable to start live engine';
          setEngineError(msg);
          setStatus('fallback');
          onBackendChange?.('svg', msg);
        }
      }
    };

    void mountEngine();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      localEngine?.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.tool]);

  // Apply material overlay for SVG fallback mode
  useEffect(() => {
    if (status !== 'fallback') return;
    const ov = overlayCanvasRef.current;
    if (!ov) return;
    if (params.material === 'none') {
      ov.getContext('2d')?.clearRect(0, 0, ov.width, ov.height);
      return;
    }
    const aspect = compositionWidth / Math.max(1, compositionHeight);
    const w = aspect >= 1 ? 640 : Math.max(120, Math.round(640 * aspect));
    const h = aspect >= 1 ? Math.max(120, Math.round(640 / aspect)) : 640;
    if (ov.width !== w || ov.height !== h) {
      ov.width = w;
      ov.height = h;
    }
    const ctx = ov.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, w, h);
      applyMaterialOverlay(ctx, w, h, params, time);
    }
  }, [
    status,
    compositionWidth,
    compositionHeight,
    params.material,
    params.materialIntensity,
    params.materialScale,
    params.materialRoughness,
    params.materialGrain,
    params.materialOpacity,
    params.seed,
    time,
  ]);

  const updatePointer = (e: React.PointerEvent<HTMLDivElement>, extra?: Partial<PointerState>) => {
    // getBoundingClientRect() automatically accounts for CSS transform zoom, pan & aspect scaling!
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    const p = pointerRef.current;
    const dx = nx - p.x;
    const dy = ny - p.y;
    p.prevX = p.x;
    p.prevY = p.y;
    p.dx += dx;
    p.dy += dy;
    p.x = nx;
    p.y = ny;
    p.inside = true;
    p.moved = true;
    p.shift = e.shiftKey;
    if (extra) Object.assign(p, extra);

    if (onInteraction && (p.down || extra?.down !== undefined)) {
      onInteraction({
        t: Number(latestRef.current.time.toFixed(3)),
        x: Number(nx.toFixed(4)),
        y: Number(ny.toFixed(4)),
        dx: Number(dx.toFixed(4)),
        dy: Number(dy.toFixed(4)),
        down: p.down,
        shift: p.shift,
      });
    }
  };

  return (
    <div
      ref={containerRef}
      className="stage-surface"
      onPointerEnter={(e) => updatePointer(e, { inside: true })}
      onPointerMove={(e) => updatePointer(e)}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        updatePointer(e, { down: true, button: e.button, inside: true });
      }}
      onPointerUp={(e) => updatePointer(e, { down: false })}
      onPointerCancel={() => {
        pointerRef.current.down = false;
        pointerRef.current.inside = false;
      }}
      onPointerLeave={() => {
        pointerRef.current.inside = false;
        pointerRef.current.down = false;
      }}
    >
      <canvas
        ref={engineCanvasRef}
        className="stage-canvas"
        style={{ display: status === 'live' ? 'block' : 'none' }}
      />
      {status !== 'live' && svgFallback && (
        <div className="stage-svg" dangerouslySetInnerHTML={{ __html: svgFallback }} />
      )}
      <canvas ref={overlayCanvasRef} className="stage-material-overlay" />
      {safeGuides && (
        <div className="stage-safe-guides" aria-hidden="true">
          <div className="safe-box" />
        </div>
      )}
      {engineError && (
        <div className="stage-fallback-note" role="status">
          Fallback active: {engineError}
        </div>
      )}
    </div>
  );
});
