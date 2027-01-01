/**
 * Shared Multi-Layer Scene Compositor
 *
 * Evaluates every visible layer bottom-to-top into a target Canvas2D context at exact
 * `(width, height, time, frame, dt, pointer, playing)`. Reused verbatim by:
 *   - Editor live preview
 *   - Focused tools (Poster Motion, Logo Motion, Type Clock, Launch Timer)
 *   - Offline Export Studio (images, GIF, MP4, WebM, ZIP sequences)
 *
 * Supports:
 *   - Layer kinds: 'engine' (all 19 generators), 'type', 'media', 'shape', 'background', 'adjustment'
 *   - Independent transforms (x, y, scaleX, scaleY, rotation), opacity, blend modes
 *   - Adjustment layers processing ONLY the accumulated layers below them (multiple independent copies allowed)
 *   - Alpha / luminance / inverted-alpha masking (including clipping video to type or logo outlines)
 *   - Pooled offscreen canvases and mounted live WebGL2/Canvas2D engine instances with clean disposal
 */
import type { Params } from '../model';
import type { Raster } from '../ditherArt';
import type { LiveEngine, PointerState } from './types';
import { createLiveEngine, hasLiveEngine } from './liveRegistry';
import { applyMaterialOverlay } from './materials';
import { applyCanvasEffect } from '../effects/canvasEffects';
import { renderSceneObject } from '../effects/sceneObjects';
import { renderBackground } from '../effects/backgrounds';
import { DEFAULT_TYPE_CONFIG, renderTypeScene, type TypeConfig } from '../typography/typeEngine';
import { getCachedImage, getCachedSvgText, getCachedVideo } from '../assets/assetStore';
import { tintSvg } from '../assets/svgSanitizer';
import { loadRenderer } from '../renderer';
import { evaluateParamsAtTime, type MotionTrack, type ProceduralModifier } from '../motion/evaluator';

export type LayerKind = 'engine' | 'type' | 'media' | 'shape' | 'background' | 'adjustment';

export interface CompositorLayer {
  id: string;
  name: string;
  kind?: LayerKind;
  engineId: Params['tool'];
  enabled: boolean;
  locked?: boolean;
  opacity: number;
  blendMode: string;
  transform: {
    x: number;
    y: number;
    scale: number;
    scaleX?: number;
    scaleY?: number;
    rotation: number;
  };
  maskMode?: 'none' | 'alpha' | 'luminance' | 'alpha-inv';
  maskLayerId?: string;
  params: Params;
  keyframes: MotionTrack[];
  modifiers?: ProceduralModifier[];
  typeConfig?: Partial<TypeConfig>;
  adjustmentVariant?: string;
  adjustmentAmount?: number;
  backgroundVariant?: string;
  objectVariant?: string;
  shapeKind?: 'circle' | 'ring' | 'square' | 'triangle' | 'hex' | 'star' | 'cross' | 'arch';
  mediaAssetId?: string;
  mediaTint?: string;
  mediaPreserveColor?: boolean;
  mediaFit?: 'fit' | 'fill' | 'stretch';
}

export interface CompositorSceneInput {
  width: number;
  height: number;
  background: string;
  transparent?: boolean;
  layers: CompositorLayer[];
}

export interface CompositorRenderArgs {
  time: number;
  frame: number;
  dt: number;
  playing: boolean;
  pointer: PointerState;
  raster?: Raster;
  quality?: 'high' | 'medium' | 'low';
  modifierSpeedScale?: number;
  overrideMedia?: HTMLImageElement | HTMLVideoElement | null;
}

const BLEND_MAP: Record<string, GlobalCompositeOperation> = {
  'source-over': 'source-over',
  normal: 'source-over',
  multiply: 'multiply',
  screen: 'screen',
  overlay: 'overlay',
  darken: 'darken',
  lighten: 'lighten',
  'color-dodge': 'color-dodge',
  'color-burn': 'color-burn',
  'hard-light': 'hard-light',
  'soft-light': 'soft-light',
  difference: 'difference',
  exclusion: 'exclusion',
  hue: 'hue',
  saturation: 'saturation',
  color: 'color',
  luminosity: 'luminosity',
};

function ensureCanvas(map: Map<string, HTMLCanvasElement>, key: string, w: number, h: number): HTMLCanvasElement {
  let c = map.get(key);
  if (!c) {
    c = document.createElement('canvas');
    map.set(key, c);
  }
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  return c;
}

export class SceneCompositor {
  private layerCanvases = new Map<string, HTMLCanvasElement>();
  private maskCanvases = new Map<string, HTMLCanvasElement>();
  private engines = new Map<string, { tool: Params['tool']; engine: LiveEngine }>();
  private svgRenderers = new Map<Params['tool'], (p: Params, t: number, r?: Raster) => string>();
  private svgImgCache = new Map<string, { key: string; img: HTMLImageElement }>();
  private scratch: HTMLCanvasElement | null = null;
  private disposed = false;

  async prepare(scene: CompositorSceneInput): Promise<void> {
    if (this.disposed) return;
    const aliveIds = new Set(scene.layers.map((l) => l.id));

    // Dispose removed layers
    for (const [id, entry] of [...this.engines.entries()]) {
      if (!aliveIds.has(id)) {
        entry.engine.dispose();
        this.engines.delete(id);
        this.layerCanvases.delete(id);
        this.maskCanvases.delete(id);
        this.svgImgCache.delete(id);
      }
    }

    for (const layer of scene.layers) {
      if (!layer.enabled) continue;
      const kind: LayerKind = layer.kind ?? 'engine';
      if (kind !== 'engine') continue;
      const tool = layer.engineId;

      if (hasLiveEngine(tool)) {
        const cur = this.engines.get(layer.id);
        if (!cur || cur.tool !== tool) {
          cur?.engine.dispose();
          const eng = await createLiveEngine(tool);
          if (this.disposed) {
            eng?.dispose();
            return;
          }
          if (eng) {
            const c = ensureCanvas(this.layerCanvases, layer.id, scene.width, scene.height);
            try {
              eng.mount(c);
              this.engines.set(layer.id, { tool, engine: eng });
            } catch {
              eng.dispose();
            }
          }
        }
      }

      if (!this.svgRenderers.has(tool)) {
        const draw = await loadRenderer(tool).catch(() => null);
        if (draw && !this.disposed) this.svgRenderers.set(tool, draw);
      }
    }
  }

  private async rasterizeSvgLayer(
    layer: CompositorLayer,
    params: Params,
    w: number,
    h: number,
    time: number,
    raster?: Raster
  ): Promise<HTMLCanvasElement> {
    const c = ensureCanvas(this.layerCanvases, layer.id, w, h);
    const ctx = c.getContext('2d')!;
    const draw = this.svgRenderers.get(layer.engineId);
    if (!draw) return c;
    const svg = draw(params, time, raster);
    const cacheKey = `${w}x${h}:${svg.length}:${svg.slice(0, 120)}:${svg.slice(-80)}`;
    const prev = this.svgImgCache.get(layer.id);
    if (prev && prev.key === cacheKey && prev.img.complete) {
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(prev.img, 0, 0, w, h);
      return c;
    }
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    try {
      const img = new Image();
      await new Promise<void>((res, rej) => {
        img.onload = () => res();
        img.onerror = () => rej();
        img.src = url;
      });
      this.svgImgCache.set(layer.id, { key: cacheKey, img });
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
    } finally {
      URL.revokeObjectURL(url);
    }
    return c;
  }

  private async renderLayerBuffer(
    layer: CompositorLayer,
    scene: CompositorSceneInput,
    args: CompositorRenderArgs
  ): Promise<HTMLCanvasElement | null> {
    const w = scene.width;
    const h = scene.height;
    const kind: LayerKind = layer.kind ?? 'engine';

    const resolvedParams = evaluateParamsAtTime(
      layer.params as unknown as Record<string, unknown>,
      layer.keyframes ?? [],
      layer.modifiers ?? [],
      args.time,
      args.modifierSpeedScale ?? 1
    ) as unknown as Params;

    if (kind === 'type') {
      const c = ensureCanvas(this.layerCanvases, layer.id, w, h);
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, w, h);
      const tc: TypeConfig = {
        ...DEFAULT_TYPE_CONFIG,
        text: resolvedParams.text || 'KAIRO',
        size: resolvedParams.size || 132,
        foreground: resolvedParams.foreground,
        secondary: resolvedParams.secondary,
        background: resolvedParams.background,
        fill: resolvedParams.fill,
        count: resolvedParams.count,
        spacing: resolvedParams.spacing,
        amplitude: resolvedParams.amplitude,
        frequency: resolvedParams.frequency,
        distortion: resolvedParams.distortion,
        speed: resolvedParams.speed,
        rotation: 0,
        seed: resolvedParams.seed,
        ...(layer.typeConfig ?? {}),
        transparent: true,
      };
      renderTypeScene(ctx, w, h, tc, args.time, args.pointer);
      return c;
    }

    if (kind === 'background') {
      const c = ensureCanvas(this.layerCanvases, layer.id, w, h);
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, w, h);
      const mediaEl =
        args.overrideMedia ??
        (layer.mediaAssetId
          ? getCachedVideo(layer.mediaAssetId) ?? getCachedImage(layer.mediaAssetId) ?? null
          : null);
      renderBackground(ctx, w, h, {
        variant: layer.backgroundVariant ?? 'linear',
        colorA: resolvedParams.background,
        colorB: resolvedParams.secondary,
        colorC: resolvedParams.foreground,
        speed: resolvedParams.speed,
        seed: resolvedParams.seed,
        time: args.time,
        heightMap: args.raster,
        mediaEl,
        fit: layer.mediaFit ?? 'fill',
      });
      return c;
    }

    if (kind === 'shape') {
      const c = ensureCanvas(this.layerCanvases, layer.id, w, h);
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, w, h);
      renderSceneObject(ctx, w, h, {
        variant: layer.objectVariant ?? 'shape',
        shapeKind: layer.shapeKind ?? 'hex',
        size: resolvedParams.size,
        count: resolvedParams.count,
        rotation: resolvedParams.rotation,
        speed: resolvedParams.speed,
        seed: resolvedParams.seed,
        foreground: resolvedParams.foreground,
        secondary: resolvedParams.secondary,
        fill: resolvedParams.fill,
        strokeWidth: 3,
        time: args.time,
        pointer: args.pointer,
      });
      return c;
    }

    if (kind === 'media') {
      const c = ensureCanvas(this.layerCanvases, layer.id, w, h);
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, w, h);
      if (layer.mediaAssetId && !layer.mediaPreserveColor && layer.mediaTint) {
        const rawSvg = getCachedSvgText(layer.mediaAssetId);
        if (rawSvg) {
          const tinted = tintSvg(rawSvg, layer.mediaTint);
          const url = URL.createObjectURL(new Blob([tinted], { type: 'image/svg+xml' }));
          try {
            const img = new Image();
            await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(); img.src = url; });
            const s = Math.min(w / Math.max(1, img.naturalWidth), h / Math.max(1, img.naturalHeight)) * 0.72;
            const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
            ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
            return c;
          } finally {
            URL.revokeObjectURL(url);
          }
        }
      }
      const el =
        args.overrideMedia ??
        (layer.mediaAssetId ? getCachedVideo(layer.mediaAssetId) ?? getCachedImage(layer.mediaAssetId) : null);
      if (el) {
        const mw = el instanceof HTMLVideoElement ? el.videoWidth : el.naturalWidth;
        const mh = el instanceof HTMLVideoElement ? el.videoHeight : el.naturalHeight;
        if (mw > 0 && mh > 0) {
          const fit = layer.mediaFit ?? 'fit';
          if (fit === 'stretch') ctx.drawImage(el, 0, 0, w, h);
          else {
            const s = fit === 'fill' ? Math.max(w / mw, h / mh) : Math.min(w / mw, h / mh);
            const dw = mw * s, dh = mh * s;
            ctx.drawImage(el, (w - dw) / 2, (h - dh) / 2, dw, dh);
          }
        }
      }
      return c;
    }

    // Engine layer (all 19 existing generators)
    const mounted = this.engines.get(layer.id);
    if (mounted && mounted.tool === layer.engineId) {
      const c = ensureCanvas(this.layerCanvases, layer.id, w, h);
      mounted.engine.render({
        width: w,
        height: h,
        dpr: 1,
        time: args.time * (resolvedParams.speed ?? 1),
        dt: args.dt,
        frame: args.frame,
        playing: args.playing,
        pointer: args.pointer,
        params: resolvedParams,
        raster: args.raster,
        quality: args.quality ?? 'high',
      });
      if (resolvedParams.material && resolvedParams.material !== 'none') {
        const s = ensureCanvas(this.maskCanvases, `mat:${layer.id}`, w, h);
        const sctx = s.getContext('2d')!;
        sctx.clearRect(0, 0, w, h);
        sctx.drawImage(c, 0, 0);
        applyMaterialOverlay(sctx, w, h, resolvedParams, args.time * (resolvedParams.speed ?? 1));
        return s;
      }
      return c;
    }

    return this.rasterizeSvgLayer(layer, resolvedParams, w, h, args.time * (resolvedParams.speed ?? 1), args.raster);
  }

  /**
   * Render the entire layer stack into `targetCanvas` bottom-to-top.
   * Adjustment layers process ONLY the accumulated buffer drawn below them!
   */
  async render(
    targetCanvas: HTMLCanvasElement,
    scene: CompositorSceneInput,
    args: CompositorRenderArgs
  ): Promise<void> {
    if (this.disposed) return;
    const w = Math.max(1, scene.width);
    const h = Math.max(1, scene.height);
    if (targetCanvas.width !== w || targetCanvas.height !== h) {
      targetCanvas.width = w;
      targetCanvas.height = h;
    }
    const ctx = targetCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    await this.prepare(scene);

    ctx.clearRect(0, 0, w, h);
    if (!scene.transparent) {
      ctx.fillStyle = scene.background || '#111111';
      ctx.fillRect(0, 0, w, h);
    }

    // Build lookup for any layer referenced as a mask
    const maskCache = new Map<string, HTMLCanvasElement>();

    for (const layer of scene.layers) {
      if (!layer.enabled || layer.opacity <= 0.001) continue;
      const kind: LayerKind = layer.kind ?? 'engine';

      // Adjustment layer processes ONLY the accumulated scene below it!
      if (kind === 'adjustment') {
        applyCanvasEffect(targetCanvas, {
          variant: layer.adjustmentVariant ?? 'grain',
          amount: layer.adjustmentAmount ?? 0.5,
          opacity: layer.opacity,
          time: args.time,
          seed: layer.params.seed,
          foreground: layer.params.foreground,
          secondary: layer.params.secondary,
          background: scene.background,
        });
        continue;
      }

      const buf = await this.renderLayerBuffer(layer, scene, args);
      if (!buf) continue;
      maskCache.set(layer.id, buf);

      // Apply alpha / luminance mask if configured
      let sourceCanvas: HTMLCanvasElement = buf;
      if (layer.maskMode && layer.maskMode !== 'none' && layer.maskLayerId) {
        const maskSrc = maskCache.get(layer.maskLayerId);
        if (maskSrc) {
          if (!this.scratch) this.scratch = document.createElement('canvas');
          if (this.scratch.width !== w || this.scratch.height !== h) {
            this.scratch.width = w;
            this.scratch.height = h;
          }
          const mctx = this.scratch.getContext('2d', { willReadFrequently: true })!;
          mctx.clearRect(0, 0, w, h);
          mctx.drawImage(buf, 0, 0);
          if (layer.maskMode === 'alpha') {
            mctx.globalCompositeOperation = 'destination-in';
            mctx.drawImage(maskSrc, 0, 0);
            mctx.globalCompositeOperation = 'source-over';
          } else if (layer.maskMode === 'alpha-inv') {
            mctx.globalCompositeOperation = 'destination-out';
            mctx.drawImage(maskSrc, 0, 0);
            mctx.globalCompositeOperation = 'source-over';
          } else if (layer.maskMode === 'luminance') {
            const dst = mctx.getImageData(0, 0, w, h);
            const mdata = maskSrc.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h).data;
            for (let i = 0; i < dst.data.length; i += 4) {
              const lum = (mdata[i] * 0.2126 + mdata[i + 1] * 0.7152 + mdata[i + 2] * 0.0722) / 255;
              dst.data[i + 3] = Math.round(dst.data[i + 3] * lum * (mdata[i + 3] / 255));
            }
            mctx.putImageData(dst, 0, 0);
          }
          sourceCanvas = this.scratch;
        }
      }

      const sx = layer.transform.scaleX ?? layer.transform.scale ?? 1;
      const sy = layer.transform.scaleY ?? layer.transform.scale ?? 1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity));
      ctx.globalCompositeOperation = BLEND_MAP[layer.blendMode] ?? 'source-over';
      ctx.translate(w / 2 + layer.transform.x * w, h / 2 + layer.transform.y * h);
      ctx.rotate(((layer.transform.rotation || 0) * Math.PI) / 180);
      ctx.scale(sx, sy);
      ctx.drawImage(sourceCanvas, -w / 2, -h / 2, w, h);
      ctx.restore();
    }
  }

  /** Reset simulation state for all mounted engines. */
  reset(): void {
    for (const entry of this.engines.values()) entry.engine.reset?.();
  }

  /** Dispose all GPU/CPU resources cleanly. */
  dispose(): void {
    this.disposed = true;
    for (const entry of this.engines.values()) entry.engine.dispose();
    this.engines.clear();
    this.layerCanvases.clear();
    this.maskCanvases.clear();
    this.svgImgCache.clear();
    this.scratch = null;
  }
}

/** Check if a scene can honestly be exported as pure vector SVG (no raster/adjustment/video/mask/WebGL2 layers). */
export function isScenePureVector(scene: CompositorSceneInput): boolean {
  const visible = scene.layers.filter((l) => l.enabled && l.opacity > 0.001);
  if (visible.length === 0) return false;
  return visible.every((l) => {
    const k = l.kind ?? 'engine';
    if (k === 'adjustment' || k === 'media' || k === 'type') return false;
    if (l.maskMode && l.maskMode !== 'none') return false;
    if (k === 'background') return ['solid', 'transparent', 'linear', 'radial', 'grid', 'motifs'].includes(l.backgroundVariant ?? 'solid');
    if (k === 'shape') return (l.objectVariant ?? 'shape') === 'shape';
    return !hasLiveEngine(l.engineId) && !['DITHER', 'HALFTONE', 'DISTORT'].includes(l.engineId);
  });
}
