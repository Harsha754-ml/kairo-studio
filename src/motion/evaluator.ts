/**
 * Shared Motion Evaluator — Single source of truth for preview, scrubbing,
 * simulation replay, and offline export.
 *
 * Supports numeric, color (hex), and discrete keyframe interpolation with
 * linear, hold, named curves, and cubic-bezier easing, plus ordered procedural
 * modifiers (add / multiply / replace) with bounds and baking.
 */

export type EasingName =
  | 'linear'
  | 'hold'
  | 'ease-in'
  | 'ease-out'
  | 'ease-in-out'
  | 'bezier';

export interface KeyframeItem {
  id?: string;
  time: number;
  value: number | string | boolean;
}

export interface MotionTrack {
  key: string;
  kind?: 'number' | 'color' | 'discrete';
  ease: EasingName;
  bezier?: [number, number, number, number];
  muted?: boolean;
  keys: KeyframeItem[];
}

export type ModifierKind = 'sine' | 'triangle' | 'saw' | 'noise' | 'pulse' | 'spring';
export type ModifierMode = 'add' | 'multiply' | 'replace';

export interface ProceduralModifier {
  id: string;
  param: string;
  kind: ModifierKind;
  mode: ModifierMode;
  enabled: boolean;
  speed: number;
  frequency: number;
  amplitude: number;
  phase: number;
  min?: number;
  max?: number;
  seed: number;
}

export type ExtendedLoopMode =
  | 'periodic'
  | 'restart'
  | 'reverse'
  | 'pingpong'
  | 'freeze'
  | 'stretch'
  | 'crossfade';

/** Solve cubic-bezier(x1, y1, x2, y2) for y at progress x in [0, 1]. */
export function evaluateCubicBezier(
  x: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;

  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sampleDX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;

  let t = x;
  for (let i = 0; i < 6; i++) {
    const err = sampleX(t) - x;
    if (Math.abs(err) < 1e-5) break;
    const dx = sampleDX(t);
    if (Math.abs(dx) < 1e-6) break;
    t -= err / dx;
  }
  t = Math.max(0, Math.min(1, t));
  return sampleY(t);
}

export function evaluateEasing(
  t: number,
  ease: EasingName,
  bezier?: [number, number, number, number]
): number {
  const u = Math.max(0, Math.min(1, t));
  switch (ease) {
    case 'hold':
      return 0;
    case 'ease-in':
      return u * u * u;
    case 'ease-out':
      return 1 - Math.pow(1 - u, 3);
    case 'ease-in-out':
      return u * u * (3 - 2 * u);
    case 'bezier': {
      const [x1, y1, x2, y2] = bezier ?? [0.42, 0, 0.58, 1];
      return evaluateCubicBezier(u, x1, y1, x2, y2);
    }
    case 'linear':
    default:
      return u;
  }
}

function parseHex(hex: string): [number, number, number] | null {
  const m = hex.trim().match(/^#([0-9a-f]{6})$/i);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(r: number, g: number, b: number): string {
  const c = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function interpolateColor(a: string, b: string, t: number): string {
  const pa = parseHex(a);
  const pb = parseHex(b);
  if (!pa || !pb) return t < 0.5 ? a : b;
  return toHex(
    pa[0] + (pb[0] - pa[0]) * t,
    pa[1] + (pb[1] - pa[1]) * t,
    pa[2] + (pb[2] - pa[2]) * t
  );
}

/** Deterministic hash noise in [-1, 1] */
function hashNoise(x: number, seed: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  const h = (n: number) => {
    let s = Math.imul(n ^ seed, 0x27d4eb2d);
    s = (s ^ (s >>> 15)) >>> 0;
    return (s / 4294967295) * 2 - 1;
  };
  return h(i) + (h(i + 1) - h(i)) * u;
}

export function evaluateModifierValue(
  mod: ProceduralModifier,
  time: number,
  modifierSpeedScale = 1
): number {
  const phase = time * mod.speed * modifierSpeedScale * mod.frequency + mod.phase / 360;
  const frac = ((phase % 1) + 1) % 1;
  let wave = 0;
  switch (mod.kind) {
    case 'sine':
      wave = Math.sin(phase * Math.PI * 2);
      break;
    case 'triangle':
      wave = 1 - 4 * Math.abs(frac - 0.5);
      break;
    case 'saw':
      wave = frac * 2 - 1;
      break;
    case 'pulse':
      wave = frac < 0.5 ? 1 : -1;
      break;
    case 'noise':
      wave = hashNoise(phase * 2, mod.seed);
      break;
    case 'spring':
      wave = Math.sin(phase * Math.PI * 2) * Math.exp(-frac * 3.2);
      break;
  }
  return wave * mod.amplitude;
}

export function evaluateTrackValue(
  track: MotionTrack,
  time: number
): number | string | boolean | undefined {
  if (track.muted || track.keys.length === 0) return undefined;
  const keys = [...track.keys].sort((a, b) => a.time - b.time);
  if (time <= keys[0].time) return keys[0].value;
  if (time >= keys[keys.length - 1].time) return keys[keys.length - 1].value;

  const idx = keys.findIndex((k) => k.time > time);
  const a = keys[idx - 1];
  const b = keys[idx];
  const span = Math.max(1e-6, b.time - a.time);
  const e = evaluateEasing((time - a.time) / span, track.ease, track.bezier);

  const kind =
    track.kind ??
    (typeof a.value === 'number' && typeof b.value === 'number'
      ? 'number'
      : typeof a.value === 'string' && a.value.startsWith('#')
      ? 'color'
      : 'discrete');

  if (kind === 'number' && typeof a.value === 'number' && typeof b.value === 'number') {
    return a.value + (b.value - a.value) * e;
  }
  if (kind === 'color' && typeof a.value === 'string' && typeof b.value === 'string') {
    return interpolateColor(a.value, b.value, e);
  }
  return e >= 1 ? b.value : a.value;
}

/**
 * Evaluate base values + keyframe tracks + ordered procedural modifiers into a resolved map.
 */
export function evaluateParamsAtTime<T extends Record<string, unknown>>(
  base: T,
  tracks: MotionTrack[],
  modifiers: ProceduralModifier[],
  time: number,
  modifierSpeedScale = 1
): T {
  const out: Record<string, unknown> = { ...base };

  for (const track of tracks) {
    const val = evaluateTrackValue(track, time);
    if (val !== undefined) {
      out[track.key] = val;
    }
  }

  for (const mod of modifiers) {
    if (!mod.enabled) continue;
    const current = out[mod.param];
    if (typeof current !== 'number') continue;
    const signal = evaluateModifierValue(mod, time, modifierSpeedScale);
    let next = current;
    if (mod.mode === 'add') next = current + signal;
    else if (mod.mode === 'multiply') next = current * (1 + signal);
    else next = signal;

    if (mod.min !== undefined) next = Math.max(mod.min, next);
    if (mod.max !== undefined) next = Math.min(mod.max, next);
    out[mod.param] = next;
  }

  return out as T;
}

/** Bake a procedural modifier into explicit keyframes over [start, end] at sampleRate Hz. */
export function bakeModifierToTrack(
  baseValue: number,
  mod: ProceduralModifier,
  start: number,
  end: number,
  sampleRate = 12
): MotionTrack {
  const count = Math.max(2, Math.min(240, Math.round((end - start) * sampleRate) + 1));
  const keys: KeyframeItem[] = [];
  for (let i = 0; i < count; i++) {
    const t = start + ((end - start) * i) / (count - 1);
    const signal = evaluateModifierValue(mod, t, 1);
    let v =
      mod.mode === 'add'
        ? baseValue + signal
        : mod.mode === 'multiply'
        ? baseValue * (1 + signal)
        : signal;
    if (mod.min !== undefined) v = Math.max(mod.min, v);
    if (mod.max !== undefined) v = Math.min(mod.max, v);
    keys.push({
      time: Number(t.toFixed(4)),
      value: Number(v.toFixed(4)),
    });
  }
  return {
    key: mod.param,
    kind: 'number',
    ease: 'linear',
    keys,
  };
}

/**
 * Resolve composition sample time for a given output frame index.
 * Supports whole-cycle periodic rate adjustment without mutating saved project data.
 */
export function resolveLoopTime(opts: {
  frame: number;
  fps: number;
  start: number;
  end: number;
  outputFrames: number;
  mode: ExtendedLoopMode;
  periodSeconds?: number;
}): { time: number; crossfadeAlpha?: number; crossfadeTime?: number } {
  const { frame, fps, start, end, outputFrames, mode, periodSeconds } = opts;
  const elapsed = frame / Math.max(1, fps);
  const length = Math.max(1 / Math.max(1, fps), end - start);

  switch (mode) {
    case 'reverse': {
      const pos = elapsed % length;
      return { time: end - pos };
    }
    case 'pingpong': {
      const phase = elapsed % (2 * length);
      return { time: start + (phase <= length ? phase : 2 * length - phase) };
    }
    case 'freeze': {
      return { time: Math.min(start + elapsed, Math.max(start, end - 1 / Math.max(1, fps))) };
    }
    case 'stretch': {
      return { time: start + (length * frame) / Math.max(1, outputFrames) };
    }
    case 'crossfade': {
      const fadeDur = Math.min(length * 0.25, 0.75);
      const pos = elapsed % length;
      if (pos >= length - fadeDur) {
        const u = (pos - (length - fadeDur)) / Math.max(1e-4, fadeDur);
        return {
          time: start + pos,
          crossfadeAlpha: u,
          crossfadeTime: start + (pos - (length - fadeDur)),
        };
      }
      return { time: start + pos };
    }
    case 'periodic': {
      if (periodSeconds && periodSeconds > 0) {
        const cycles = Math.max(1, Math.round(length / periodSeconds));
        const adjusted = (frame / Math.max(1, outputFrames)) * cycles * periodSeconds;
        return { time: start + (adjusted % periodSeconds) };
      }
      return { time: start + (elapsed % length) };
    }
    case 'restart':
    default:
      return { time: start + (elapsed % length) };
  }
}

/**
 * Measure normalized mean absolute pixel difference between two RGBA buffers
 * to honestly verify loop endpoint continuity (0 = exact match, 1 = inverse).
 */
export function measureFrameDelta(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let sum = 0;
  const stride = Math.max(4, Math.floor(len / (4 * 8000)) * 4);
  let samples = 0;
  for (let i = 0; i < len; i += stride) {
    sum +=
      Math.abs(a[i] - b[i]) +
      Math.abs(a[i + 1] - b[i + 1]) +
      Math.abs(a[i + 2] - b[i + 2]) +
      Math.abs(a[i + 3] - b[i + 3]);
    samples += 4;
  }
  return samples ? sum / (samples * 255) : 0;
}
