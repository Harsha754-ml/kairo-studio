/**
 * CompositorStage — Real multi-layer preview canvas host powered by SceneCompositor.
 * Fixes K01 (mixed layers + middle adjustment-only-below + opacity/blend/mask)
 * and K02 (presets like Latitude Globe render identically in thumbnail, editor, and export).
 *
 * Selection handles, snap lines, and safe guides live on a separate DOM overlay
 * and are strictly excluded from captured/exported artwork pixels.
 */
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { SceneCompositor, type CompositorLayer, type CompositorSceneInput } from '../engine/compositor';
import type { PointerState, QualityLevel } from '../engine/types';
import type { Raster } from '../ditherArt';
import type { InteractionEvent } from '../projectModel';

export interface CompositorStageHandle {
  resetSimulation: () => void;
  captureDataUrl: () => string | null;
  getCanvas: () => HTMLCanvasElement | null;
}

interface CompositorStageProps {
  scene: CompositorSceneInput;
  activeLayerId: string;
  activeLayerLocked?: boolean;
  time: number;
  frame: number;
  playing: boolean;
  raster?: Raster;
  quality: QualityLevel;
  safeGuides?: boolean;
  gridSnap?: number;
  modifierSpeedScale?: number;
  showHandles?: boolean;
  fit?: 'fit' | 'fill' | 'stretch';
  onInteraction?: (ev: InteractionEvent) => void;
  onMoveLayer?: (dx: number, dy: number) => void;
  onCommitTransform?: () => void;
}

const neutralPointer = (): PointerState => ({
  x: 0.5, y: 0.5, prevX: 0.5, prevY: 0.5, dx: 0, dy: 0,
  down: false, inside: false, button: 0, shift: false, moved: false,
});

export const CompositorStage = forwardRef<CompositorStageHandle, CompositorStageProps>(
  function CompositorStage(
    {
      scene,
      activeLayerId,
      activeLayerLocked,
      time,
      frame,
      playing,
      raster,
      quality,
      safeGuides,
      gridSnap = 0,
      modifierSpeedScale = 1,
      showHandles = false,
      fit = 'fit',
      onInteraction,
      onMoveLayer,
      onCommitTransform,
    },
    ref
  ) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const compRef = useRef<SceneCompositor | null>(null);
    const pointerRef = useRef<PointerState>(neutralPointer());
    const dragRef = useRef<{ active: boolean; sx: number; sy: number }>({ active: false, sx: 0, sy: 0 });
    const [contextLost, setContextLost] = useState(false);
    const [snapGuide, setSnapGuide] = useState<{ x: boolean; y: boolean }>({ x: false, y: false });
    const [renderTick, setRenderTick] = useState(0);

    // Keep latest props in ref so async compositor loop never reads stale closure state
    const sceneRef = useRef(scene);
    sceneRef.current = scene;

    useImperativeHandle(ref, () => ({
      resetSimulation() {
        compRef.current?.reset();
        setRenderTick((n) => n + 1);
      },
      captureDataUrl() {
        const c = canvasRef.current;
        if (!c || c.width === 0 || c.height === 0) return null;
        try {
          return c.toDataURL('image/png');
        } catch {
          return null;
        }
      },
      getCanvas() {
        return canvasRef.current;
      },
    }));

    // Mount single shared SceneCompositor instance
    useEffect(() => {
      const comp = new SceneCompositor();
      compRef.current = comp;
      const el = canvasRef.current;
      const onLost = (e: Event) => {
        e.preventDefault();
        setContextLost(true);
      };
      const onRestored = () => {
        setContextLost(false);
        setRenderTick((n) => n + 1);
      };
      el?.addEventListener('webglcontextlost', onLost);
      el?.addEventListener('webglcontextrestored', onRestored);
      return () => {
        el?.removeEventListener('webglcontextlost', onLost);
        el?.removeEventListener('webglcontextrestored', onRestored);
        comp.dispose();
        compRef.current = null;
      };
    }, []);

    // Cap preview buffer size cleanly based on quality while strictly preserving composition aspect ratio
    const maxEdge = quality === 'low' ? 640 : quality === 'medium' ? 960 : 1280;
    const scale = Math.min(1, maxEdge / Math.max(1, scene.width, scene.height));
    const bufW = Math.max(64, Math.round(scene.width * scale));
    const bufH = Math.max(64, Math.round(scene.height * scale));

    const activeLayer = scene.layers.find((l) => l.id === activeLayerId);

    // Trigger deterministic compositor render on any scene/time/frame change
    useEffect(() => {
      const comp = compRef.current;
      const canvas = canvasRef.current;
      if (!comp || !canvas || contextLost) return;
      let cancelled = false;
      const effScene: CompositorSceneInput = {
        ...sceneRef.current,
        width: bufW,
        height: bufH,
      };
      const resolvedQ = quality === 'auto' ? 'high' : quality;
      comp
        .render(canvas, effScene, {
          time,
          frame,
          dt: 1 / 30,
          playing,
          pointer: { ...pointerRef.current },
          raster,
          quality: resolvedQ,
          modifierSpeedScale,
        })
        .catch(() => {
          // Non-fatal single-frame render error; next tick recovers
        })
        .finally(() => {
          if (!cancelled) {
            pointerRef.current.moved = false;
            pointerRef.current.dx = 0;
            pointerRef.current.dy = 0;
          }
        });
      return () => {
        cancelled = true;
      };
    }, [scene, bufW, bufH, time, frame, playing, raster, quality, modifierSpeedScale, contextLost, renderTick]);

    const updatePointer = (e: React.PointerEvent<HTMLDivElement>, extra?: Partial<PointerState>) => {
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
          t: Number(time.toFixed(3)),
          x: Number(nx.toFixed(4)),
          y: Number(ny.toFixed(4)),
          dx: Number(dx.toFixed(4)),
          dy: Number(dy.toFixed(4)),
          down: p.down,
          shift: p.shift,
        });
      }
      if (p.down) setRenderTick((n) => n + 1);
    };

    const handleOverlayDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (showHandles && !activeLayerLocked && onMoveLayer) {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        dragRef.current = { active: true, sx: e.clientX, sy: e.clientY };
        return;
      }
      e.currentTarget.setPointerCapture?.(e.pointerId);
      updatePointer(e, { down: true, inside: true });
    };

    const handleOverlayMove = (e: React.PointerEvent<HTMLDivElement>) => {
      if (dragRef.current.active && onMoveLayer) {
        const rect = e.currentTarget.getBoundingClientRect();
        let dx = (e.clientX - dragRef.current.sx) / Math.max(1, rect.width);
        let dy = (e.clientY - dragRef.current.sy) / Math.max(1, rect.height);
        dragRef.current.sx = e.clientX;
        dragRef.current.sy = e.clientY;
        if (gridSnap > 0) {
          const step = gridSnap / Math.max(1, scene.width);
          dx = Math.round(dx / step) * step;
          dy = Math.round(dy / step) * step;
        }
        const curX = (activeLayer?.transform.x ?? 0) + dx;
        const curY = (activeLayer?.transform.y ?? 0) + dy;
        setSnapGuide({ x: Math.abs(curX) < 0.015, y: Math.abs(curY) < 0.015 });
        onMoveLayer(dx, dy);
        return;
      }
      updatePointer(e);
    };

    const handleOverlayUp = (e: React.PointerEvent<HTMLDivElement>) => {
      if (dragRef.current.active) {
        dragRef.current.active = false;
        setSnapGuide({ x: false, y: false });
        onCommitTransform?.();
        return;
      }
      updatePointer(e, { down: false });
    };

    return (
      <div
        className="stage-surface"
        onPointerEnter={(e) => updatePointer(e, { inside: true })}
        onPointerMove={handleOverlayMove}
        onPointerDown={handleOverlayDown}
        onPointerUp={handleOverlayUp}
        onPointerCancel={() => {
          dragRef.current.active = false;
          pointerRef.current.down = false;
          setSnapGuide({ x: false, y: false });
        }}
        onPointerLeave={() => {
          pointerRef.current.inside = false;
          pointerRef.current.down = false;
        }}
      >
        <canvas
          ref={canvasRef}
          className="stage-canvas"
          data-testid="compositor-canvas"
          data-layer-count={scene.layers.filter((l: CompositorLayer) => l.enabled).length}
          style={{
            width: '100%',
            height: '100%',
            display: 'block',
            objectFit: fit === 'fill' ? 'cover' : fit === 'stretch' ? 'fill' : 'contain',
          }}
        />

        {/* Non-exported overlay: safe guides, snap-to-center lines, active transform badge */}
        {safeGuides && (
          <div className="stage-safe-guides" aria-hidden="true">
            <div className="safe-box" />
          </div>
        )}
        {snapGuide.x && (
          <div
            aria-hidden="true"
            style={{ position: 'absolute', top: 0, bottom: 0, left: '50%', width: 1, background: 'var(--accent)', pointerEvents: 'none' }}
          />
        )}
        {snapGuide.y && (
          <div
            aria-hidden="true"
            style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 1, background: 'var(--accent)', pointerEvents: 'none' }}
          />
        )}
        {contextLost && (
          <div className="stage-fallback-note" role="status">
            GPU context lost — attempting automatic recovery…
          </div>
        )}
      </div>
    );
  }
);
