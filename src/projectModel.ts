import { z } from 'zod';
import { defaults, presets, schema as paramsSchema, TOOL_IDS, type Params } from './model';
import { getToolInfo, type ToolId } from './registry';

export const BLEND_MODES = [
  'source-over',
  'multiply',
  'screen',
  'overlay',
  'lighten',
  'darken',
  'color-dodge',
  'color-burn',
  'hard-light',
  'soft-light',
  'difference',
  'exclusion',
  'hue',
  'saturation',
  'color',
  'luminosity',
] as const;

export type BlendMode = typeof BLEND_MODES[number];

export const LAYER_KINDS = [
  'engine',
  'type',
  'media',
  'shape',
  'background',
  'adjustment',
] as const;

export type LayerKind = typeof LAYER_KINDS[number];

export const LOOP_MODES = [
  'periodic',
  'restart',
  'reverse',
  'pingpong',
  'freeze',
  'stretch',
  'crossfade',
] as const;

export type LoopMode = typeof LOOP_MODES[number];

export const interactionEventSchema = z.object({
  t: z.number().min(0),
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  dx: z.number(),
  dy: z.number(),
  down: z.boolean(),
  shift: z.boolean().default(false),
});

export type InteractionEvent = z.infer<typeof interactionEventSchema>;

export const keyframeEntrySchema = z.object({
  id: z.string().optional(),
  time: z.number().min(0),
  value: z.union([z.number(), z.string(), z.boolean()]),
});

export const keyframeTrackSchema = z.object({
  key: z.string(),
  kind: z.enum(['number', 'color', 'discrete']).optional(),
  ease: z.enum(['linear', 'hold', 'ease-in', 'ease-out', 'ease-in-out', 'bezier']).default('linear'),
  bezier: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
  muted: z.boolean().optional(),
  keys: z.array(keyframeEntrySchema),
});

export type SerializedTrack = z.infer<typeof keyframeTrackSchema>;

export const modifierSchema = z.object({
  id: z.string(),
  param: z.string(),
  kind: z.enum(['sine', 'triangle', 'saw', 'noise', 'pulse', 'spring']).default('sine'),
  mode: z.enum(['add', 'multiply', 'replace']).default('add'),
  enabled: z.boolean().default(true),
  speed: z.number().min(0).max(10).default(1),
  frequency: z.number().min(0.05).max(20).default(1),
  amplitude: z.number().min(0).max(500).default(20),
  phase: z.number().min(0).max(360).default(0),
  min: z.number().optional(),
  max: z.number().optional(),
  seed: z.number().int().default(42),
});

export type SerializedModifier = z.infer<typeof modifierSchema>;

export const dimensionsSchema = z.object({
  width: z.number().int().min(64).max(8192).default(1080),
  height: z.number().int().min(64).max(8192).default(1080),
  aspectLock: z.boolean().default(true),
  dpi: z.number().int().min(36).max(1200).optional(),
});

export type SceneDimensions = z.infer<typeof dimensionsSchema>;

export const layerTransformSchema = z.object({
  x: z.number().min(-2).max(2).default(0),
  y: z.number().min(-2).max(2).default(0),
  scale: z.number().min(0.05).max(8).default(1),
  scaleX: z.number().min(0.05).max(8).optional(),
  scaleY: z.number().min(0.05).max(8).optional(),
  rotation: z.number().min(-360).max(360).default(0),
});

export type LayerTransform = z.infer<typeof layerTransformSchema>;

export const layerSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(64),
  kind: z.enum(LAYER_KINDS).optional(),
  engineId: z.enum(TOOL_IDS),
  enabled: z.boolean().default(true),
  locked: z.boolean().optional(),
  opacity: z.number().min(0).max(1).default(1),
  blendMode: z.enum(BLEND_MODES).default('source-over'),
  transform: layerTransformSchema.default({ x: 0, y: 0, scale: 1, rotation: 0 }),
  maskMode: z.enum(['none', 'alpha', 'luminance', 'alpha-inv']).optional(),
  maskLayerId: z.string().optional(),
  adjustmentVariant: z.string().optional(),
  adjustmentAmount: z.number().min(0).max(1).optional(),
  backgroundVariant: z.string().optional(),
  objectVariant: z.string().optional(),
  shapeKind: z.enum(['circle', 'ring', 'square', 'triangle', 'hex', 'star', 'cross', 'arch']).optional(),
  mediaAssetId: z.string().optional(),
  mediaTint: z.string().optional(),
  mediaPreserveColor: z.boolean().optional(),
  mediaFit: z.enum(['fit', 'fill', 'stretch']).optional(),
  typeConfig: z.record(z.string(), z.unknown()).optional(),
  params: paramsSchema,
  keyframes: z.array(keyframeTrackSchema).default([]),
  modifiers: z.array(modifierSchema).optional(),
  interactionLog: z.array(interactionEventSchema).max(2000).default([]),
  assetRefs: z.array(z.string()).default([]),
});

export type Layer = z.infer<typeof layerSchema>;

export const timelineSchema = z.object({
  fps: z.number().int().min(1).max(120).default(30),
  duration: z.number().min(0.5).max(3600).default(10),
  workStart: z.number().min(0).default(0),
  workEnd: z.number().min(0.1).default(10),
  loopMode: z.enum(LOOP_MODES).default('periodic'),
  playbackRate: z.number().min(0.1).max(4).default(1),
  modifierSpeed: z.number().min(0).max(4).optional(),
  snapToFrames: z.boolean().optional(),
});

export type SceneTimeline = z.infer<typeof timelineSchema>;

export const exportSettingsSchema = z.object({
  format: z
    .enum(['png', 'jpeg', 'webp', 'svg', 'animated-svg', 'gif', 'mp4', 'webm', 'png-sequence', 'jpeg-sequence', 'webp-sequence', 'svg-sequence', 'json', 'bundle'])
    .default('png'),
  quality: z.number().min(0.1).max(1).default(0.92),
  bitrateMbps: z.number().min(0.5).max(50).default(8),
  fit: z.enum(['fit', 'fill', 'stretch']).default('fit'),
  transparent: z.boolean().default(false),
  matteColor: z.string().regex(/^#[0-9a-f]{6}$/i).default('#111111'),
});

export type SceneExportSettings = z.infer<typeof exportSettingsSchema>;

export const sceneSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(64),
  dimensions: dimensionsSchema.default({ width: 1080, height: 1080, aspectLock: true }),
  background: z.string().regex(/^#[0-9a-f]{6}$/i).default('#111111'),
  layers: z.array(layerSchema).min(1),
  activeLayerId: z.string().min(1),
  timeline: timelineSchema.default({
    fps: 30,
    duration: 10,
    workStart: 0,
    workEnd: 10,
    loopMode: 'periodic',
    playbackRate: 1,
  }),
  exportSettings: exportSettingsSchema.default({
    format: 'png',
    quality: 0.92,
    bitrateMbps: 8,
    fit: 'fit',
    transparent: false,
    matteColor: '#111111',
  }),
});

export type Scene = z.infer<typeof sceneSchema>;

export const projectSchema = z.object({
  id: z.string().min(1),
  schemaVersion: z.literal(3),
  name: z.string().min(1).max(80),
  createdAt: z.number(),
  updatedAt: z.number(),
  scenes: z.array(sceneSchema).min(1),
  activeSceneId: z.string().min(1),
  assets: z.array(z.object({ id: z.string(), name: z.string(), mime: z.string() })).default([]),
});

export type Project = z.infer<typeof projectSchema>;

export function makeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export interface DimensionPreset {
  id: string;
  label: string;
  ratioLabel: string;
  width: number;
  height: number;
  dpi?: number;
  group: 'Ratio' | 'Screen' | 'Social' | 'Print';
}

export const DIMENSION_PRESETS: DimensionPreset[] = [
  { id: 'sq-1080', label: 'Square 1080', ratioLabel: '1:1', width: 1080, height: 1080, group: 'Social' },
  { id: 'ig-45', label: 'Portrait 4:5', ratioLabel: '4:5', width: 1080, height: 1350, group: 'Social' },
  { id: 'story-916', label: 'Vertical 9:16', ratioLabel: '9:16', width: 1080, height: 1920, group: 'Social' },
  { id: 'hd-1080', label: 'Full HD', ratioLabel: '16:9', width: 1920, height: 1080, group: 'Screen' },
  { id: 'qhd-1440', label: 'QHD 1440p', ratioLabel: '16:9', width: 2560, height: 1440, group: 'Screen' },
  { id: 'uhd-4k', label: '4K UHD', ratioLabel: '16:9', width: 3840, height: 2160, group: 'Screen' },
  { id: 'wide-219', label: 'Ultrawide', ratioLabel: '21:9', width: 2560, height: 1080, group: 'Screen' },
  { id: 'classic-43', label: 'Classic 4:3', ratioLabel: '4:3', width: 1440, height: 1080, group: 'Ratio' },
  { id: 'photo-32', label: 'Photo 3:2', ratioLabel: '3:2', width: 1620, height: 1080, group: 'Ratio' },
  { id: 'a4-300', label: 'A4 Print (300 DPI)', ratioLabel: '210×297mm', width: 2480, height: 3508, dpi: 300, group: 'Print' },
  { id: 'a3-150', label: 'A3 Poster (150 DPI)', ratioLabel: '297×420mm', width: 1754, height: 2480, dpi: 150, group: 'Print' },
  { id: 'letter-300', label: 'US Letter (300 DPI)', ratioLabel: '8.5×11in', width: 2550, height: 3300, dpi: 300, group: 'Print' },
  { id: 'card-300', label: 'Business Card (300 DPI)', ratioLabel: '3.5×2in', width: 1050, height: 600, dpi: 300, group: 'Print' },
];

export function computeAspectLabel(width: number, height: number): string {
  if (!width || !height) return '1:1';
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const d = gcd(Math.round(width), Math.round(height));
  const rx = Math.round(width / d);
  const ry = Math.round(height / d);
  if (rx <= 32 && ry <= 32) return `${rx}:${ry}`;
  return `${(width / height).toFixed(2)}:1`;
}

export function createLayer(engineId: ToolId, patch?: Partial<Params>, name?: string): Layer {
  const firstPreset = presets.find((x) => x.tool === engineId);
  const info = getToolInfo(engineId);
  const params: Params = paramsSchema.parse({
    ...defaults,
    ...(firstPreset?.patch ?? {}),
    ...(patch ?? {}),
    tool: engineId,
  });
  return {
    id: makeId('lay'),
    name: name ?? info.name,
    engineId,
    enabled: true,
    opacity: 1,
    blendMode: 'source-over',
    transform: { x: 0, y: 0, scale: 1, rotation: 0 },
    params,
    keyframes: [],
    interactionLog: [],
    assetRefs: [],
  };
}

export function createScene(
  engineId: ToolId,
  opts: {
    name?: string;
    width?: number;
    height?: number;
    patch?: Partial<Params>;
  } = {}
): Scene {
  const layer = createLayer(engineId, opts.patch);
  const caps = getToolInfo(engineId).caps;
  const width = opts.width ?? 1080;
  const height = opts.height ?? 1080;
  return {
    id: makeId('scn'),
    name: opts.name ?? getToolInfo(engineId).name,
    dimensions: { width, height, aspectLock: true },
    background: layer.params.background,
    layers: [layer],
    activeLayerId: layer.id,
    timeline: {
      fps: 30,
      duration: 10,
      workStart: 0,
      workEnd: 10,
      loopMode: caps.periodicLoop ? 'periodic' : 'restart',
      playbackRate: 1,
    },
    exportSettings: {
      format: 'png',
      quality: 0.92,
      bitrateMbps: 8,
      fit: 'fit',
      transparent: false,
      matteColor: layer.params.background,
    },
  };
}

export function createProject(
  engineId: ToolId = 'LIQUID',
  opts: { name?: string; width?: number; height?: number; patch?: Partial<Params> } = {}
): Project {
  const scene = createScene(engineId, opts);
  const now = Date.now();
  return {
    id: makeId('prj'),
    schemaVersion: 3,
    name: opts.name ?? 'Untitled project',
    createdAt: now,
    updatedAt: now,
    scenes: [scene],
    activeSceneId: scene.id,
    assets: [],
  };
}

export interface ProjectTemplate {
  id: string;
  name: string;
  description: string;
  engineId: ToolId;
  width: number;
  height: number;
  patch?: Partial<Params>;
}

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  { id: 'starter-square-social', name: 'Square social post', description: '1080 × 1080 · FORM harmonic loop', engineId: 'FORM', width: 1080, height: 1080, patch: { foreground: '#EFEFEF', secondary: '#D95131', background: '#111111', speed: 1, count: 28, size: 110 } },
  { id: 'starter-portrait-story', name: 'Portrait story', description: '1080 × 1920 · WAVE contour loop', engineId: 'WAVE', width: 1080, height: 1920, patch: { foreground: '#EFEFEF', secondary: '#D95131', background: '#111111', speed: 1, count: 24, amplitude: 68 } },
  { id: 'starter-widescreen-title', name: 'Widescreen title', description: '1920 × 1080 · TYPE kinetic title', engineId: 'TYPE', width: 1920, height: 1080, patch: { text: 'KAIRO STUDIO', foreground: '#EFEFEF', secondary: '#D95131', background: '#111111', speed: 1, size: 132 } },
  { id: 'fluid-square', name: 'Fluid study', description: '1080 × 1080 Navier–Stokes ink', engineId: 'LIQUID', width: 1080, height: 1080 },
  { id: 'optics-hd', name: 'Optical sculpture', description: '1920 × 1080 ray-marched glass', engineId: 'OPTICS', width: 1920, height: 1080 },
  { id: 'form-poster', name: 'Harmonic poster', description: '1080 × 1350 vector contours', engineId: 'FORM', width: 1080, height: 1350 },
  { id: 'caustics-wide', name: 'Wave relief', description: '2560 × 1080 caustic plate', engineId: 'CAUSTICS', width: 2560, height: 1080 },
  { id: 'voronoi-story', name: 'Cellular story', description: '1080 × 1920 living Voronoi', engineId: 'VORONOI', width: 1080, height: 1920 },
  { id: 'type-hd', name: 'Kinetic title', description: '1920 × 1080 stacked type', engineId: 'TYPE', width: 1920, height: 1080 },
];

/** Safely migrate legacy v1/v2 or v3 payloads into a valid v3 Project without discarding data. */
export function migrateToProjectV3(raw: unknown): Project | null {
  if (!raw || typeof raw !== 'object') return null;

  // Already v3
  const v3 = projectSchema.safeParse(raw);
  if (v3.success) return v3.data;

  // Exported wrapper { format: 'kairo-studio-project', project: {...} }
  const wrapped = raw as { project?: unknown; params?: unknown; name?: string; updatedAt?: number };
  if (wrapped.project) {
    const inner = projectSchema.safeParse(wrapped.project);
    if (inner.success) return inner.data;
  }

  // Legacy v1 / v2 single-params payload
  const candidate = wrapped.params ?? raw;
  const parsed = paramsSchema.safeParse(candidate);
  if (!parsed.success) return null;
  const now = typeof wrapped.updatedAt === 'number' ? wrapped.updatedAt : Date.now();
  const project = createProject(parsed.data.tool, {
    name: typeof wrapped.name === 'string' && wrapped.name.trim() ? wrapped.name.trim() : `${getToolInfo(parsed.data.tool).name} project`,
    width: 1080,
    height: 1080,
    patch: parsed.data,
  });
  project.createdAt = now;
  project.updatedAt = now;
  return project;
}

export function serializeProjectV3(project: Project): string {
  return JSON.stringify(
    {
      format: 'kairo-studio-project',
      schemaVersion: 3,
      exportedAt: new Date().toISOString(),
      project,
    },
    null,
    2
  );
}

export function parseImportedProject(json: string): Project {
  const data = JSON.parse(json);
  const migrated = migrateToProjectV3(data);
  if (!migrated) throw new Error('Invalid Kairo project JSON.');
  return migrated;
}

export function getActiveScene(project: Project): Scene {
  return project.scenes.find((s) => s.id === project.activeSceneId) ?? project.scenes[0];
}

export function getActiveLayer(scene: Scene): Layer {
  return scene.layers.find((l) => l.id === scene.activeLayerId) ?? scene.layers[0];
}
