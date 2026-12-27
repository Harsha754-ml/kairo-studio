import type { Params } from '../model';
import type { Raster } from '../ditherArt';

export type EngineBackend = 'webgl2' | 'canvas2d' | 'svg';

export type QualityLevel = 'auto' | 'high' | 'medium' | 'low';

export interface PointerState {
  x: number; // normalized 0..1
  y: number; // normalized 0..1 (top = 0)
  prevX: number;
  prevY: number;
  dx: number;
  dy: number;
  down: boolean;
  inside: boolean;
  button: number;
  shift: boolean;
  moved: boolean;
}

export interface RenderContextState {
  width: number;
  height: number;
  dpr: number;
  time: number; // seconds
  dt: number; // seconds
  frame: number;
  playing: boolean;
  pointer: PointerState;
  params: Params;
  raster?: Raster;
  quality: Exclude<QualityLevel, 'auto'>;
  colorImage?: HTMLImageElement | HTMLCanvasElement | null;
}

export interface RenderDiagnostics {
  fps: number;
  frameTimeMs: number;
  backend: EngineBackend;
  width: number;
  height: number;
  dpr: number;
  quality: Exclude<QualityLevel, 'auto'>;
  particleCount?: number;
  error?: string;
}

export interface LiveEngine {
  readonly backend: EngineBackend;
  readonly isStateful?: boolean;
  readonly isPeriodic?: boolean;
  mount(canvas: HTMLCanvasElement): void;
  render(state: RenderContextState): void;
  reset?(): void;
  resize?(width: number, height: number): void;
  getParticleCount?(): number;
  dispose(): void;
}

export interface GpuCapabilities {
  webgl2: boolean;
  halfFloat: boolean;
  floatLinear: boolean;
  maxTextureSize: number;
  offscreenCanvas: boolean;
  webCodecs: boolean;
  reducedMotion: boolean;
  isMobile: boolean;
  devicePixelRatio: number;
}
