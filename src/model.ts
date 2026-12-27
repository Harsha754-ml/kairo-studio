import { z } from 'zod';

export const TOOL_IDS = [
  'FORM',
  'WAVE',
  'TYPE',
  'GRID',
  'FLOW',
  'DITHER',
  'HALFTONE',
  'DISTORT',
  'FRACTAL',
  'VORONOI',
  'SWARM',
  'LIQUID',
  'REACTION',
  'CHROMA',
  'OPTICS',
  'CAUSTICS',
  'KALEIDO',
  'MORPH',
  'SAND',
] as const;

export const MATERIAL_KINDS = [
  'none',
  'paper',
  'film',
  'frosted',
  'glass',
  'metal',
  'iridescent',
  'ceramic',
  'ink',
  'sand',
  'fabric',
  'organic',
] as const;

export const EFFECT_KINDS = [
  'blur',
  'grain',
  'pixelate',
  'posterize',
  'contrast',
  'vignette',
  'dispersion',
  'halftone',
  'dither',
  'swirl',
] as const;

export const schema = z.object({
  tool: z.enum(TOOL_IDS),
  count: z.number().min(3).max(500),
  size: z.number().min(2).max(180),
  spacing: z.number().min(0).max(100),
  rotation: z.number().min(0).max(360),
  variation: z.number().min(0).max(100),
  seed: z.number().int().min(0).max(99999),
  frequency: z.number().min(1).max(12),
  amplitude: z.number().min(0).max(180),
  speed: z.number().min(0).max(3),
  shape: z.enum(['circle', 'polygon', 'line', 'star', 'curve']),
  distribution: z.enum(['radial', 'spiral', 'grid', 'concentric', 'noise']),
  effects: z
    .array(
      z.object({
        kind: z.enum(EFFECT_KINDS),
        amount: z.number().min(0).max(1),
        opacity: z.number().min(0).max(1),
        enabled: z.boolean(),
      })
    )
    .max(8)
    .default([
      { kind: 'contrast', amount: 0.52, opacity: 1, enabled: true },
      { kind: 'dispersion', amount: 0.28, opacity: 0.85, enabled: true },
      { kind: 'grain', amount: 0.22, opacity: 0.5, enabled: true },
    ]),

  // Existing engine modes
  reactionMode: z.enum(['spots', 'stripes', 'coral']).default('spots'),
  feed: z.number().min(0.01).max(0.08).default(0.037),
  kill: z.number().min(0.03).max(0.075).default(0.06),
  liquidMode: z.enum(['contours', 'bands', 'solid']).default('contours'),
  swarmMode: z.enum(['flock', 'orbit', 'disperse']).default('flock'),
  cellMode: z.enum(['cells', 'rings', 'mosaic']).default('cells'),
  fractalMode: z.enum(['mandelbrot', 'julia', 'ship']).default('mandelbrot'),
  centerX: z.number().min(-2).max(2).default(-0.5),
  centerY: z.number().min(-2).max(2).default(0),
  distortMode: z.enum(['wave', 'radial', 'swirl']).default('wave'),
  halfMode: z.enum(['dot', 'line', 'diamond']).default('dot'),
  ditherMode: z.enum(['ordered', 'diffusion', 'threshold']).default('ordered'),
  flowMode: z.enum(['curl', 'vortex', 'attractor']).default('curl'),
  gridMode: z.enum(['square', 'triangle', 'hex', 'radial']).default('square'),
  text: z.string().max(32).default('KAIRO'),
  typeMode: z.enum(['stack', 'radial', 'ribbon']).default('stack'),
  formMode: z.enum(['rosette', 'orbit', 'weave']).default('rosette'),
  layers: z.number().int().min(1).max(12).default(5),
  symmetry: z.number().int().min(2).max(18).default(8),
  waveMode: z.enum(['interference', 'sine', 'cosine', 'lissajous', 'polar']).default('interference'),
  phase: z.number().min(0).max(360).default(0),
  distortion: z.number().min(0).max(100).default(0),

  // Upgraded fluid simulation parameters (LIQUID WebGL2 engine)
  fluidViscosity: z.number().min(0).max(1).default(0.18),
  fluidVorticity: z.number().min(0).max(60).default(28),
  fluidDissipation: z.number().min(0.9).max(0.999).default(0.985),
  fluidDiffusion: z.number().min(0.9).max(0.999).default(0.99),
  fluidTurbulence: z.number().min(0).max(100).default(45),
  fluidGravity: z.number().min(-1).max(1).default(0),
  fluidFlowAngle: z.number().min(0).max(360).default(35),
  fluidBrushRadius: z.number().min(0.05).max(1).default(0.28),
  fluidResolution: z.number().int().min(64).max(512).default(256),

  // Upgraded Voronoi parameters
  voronoiSmooth: z.number().min(0).max(1).default(0.25),
  voronoiWarp: z.number().min(0).max(1).default(0.3),
  voronoiDist: z.enum(['random', 'grid', 'spiral', 'ring']).default('random'),

  // Upgraded Swarm parameters
  swarmShape: z.enum(['streak', 'arrow', 'circle', 'diamond']).default('streak'),
  swarmBoundary: z.enum(['wrap', 'bounce', 'contain']).default('contain'),
  swarmTrail: z.number().min(0).max(100).default(62),
  swarmCurl: z.number().min(0).max(100).default(28),
  swarmPointerMode: z.enum(['attract', 'repel', 'swirl']).default('attract'),

  // New engines modes
  opticsMode: z.enum(['torus', 'cluster', 'droplet', 'lens']).default('torus'),
  causticsMode: z.enum(['ripple', 'chladni', 'caustic', 'moire']).default('ripple'),
  kaleidoMode: z.enum(['warp', 'lattice', 'cellular', 'prism']).default('warp'),
  morphMode: z.enum(['ribbon', 'shell', 'terrain', 'helix']).default('shell'),
  sandMode: z.enum(['sand', 'ochre', 'obsidian', 'water', 'stone']).default('sand'),

  // Procedural material & texture overlay system
  material: z.enum(MATERIAL_KINDS).default('none'),
  materialIntensity: z.number().min(0).max(1).default(0.45),
  materialScale: z.number().min(0.2).max(4).default(1),
  materialRoughness: z.number().min(0).max(1).default(0.4),
  materialGrain: z.number().min(0).max(1).default(0.3),
  materialOpacity: z.number().min(0).max(1).default(0.65),

  // Palette & colors
  foreground: z.string().regex(/^#[0-9a-f]{6}$/i),
  secondary: z.string().regex(/^#[0-9a-f]{6}$/i).default('#d85b3a'),
  background: z.string().regex(/^#[0-9a-f]{6}$/i),
  fill: z.boolean(),
  transparent: z.boolean(),
});

export type Params = z.infer<typeof schema>;
export type MaterialKind = typeof MATERIAL_KINDS[number];
export type EffectKind = typeof EFFECT_KINDS[number];

export const defaults: Params = {
  tool: 'FORM',
  effects: [
    { kind: 'contrast', amount: 0.52, opacity: 1, enabled: true },
    { kind: 'dispersion', amount: 0.28, opacity: 0.85, enabled: true },
    { kind: 'grain', amount: 0.22, opacity: 0.5, enabled: true },
  ],
  reactionMode: 'spots',
  feed: 0.037,
  kill: 0.06,
  liquidMode: 'contours',
  swarmMode: 'flock',
  cellMode: 'cells',
  fractalMode: 'mandelbrot',
  centerX: -0.5,
  centerY: 0,
  distortMode: 'wave',
  halfMode: 'dot',
  ditherMode: 'ordered',
  flowMode: 'curl',
  gridMode: 'square',
  text: 'KAIRO',
  typeMode: 'stack',
  formMode: 'rosette',
  layers: 6,
  symmetry: 8,
  waveMode: 'interference',
  phase: 0,
  distortion: 25,

  fluidViscosity: 0.18,
  fluidVorticity: 28,
  fluidDissipation: 0.985,
  fluidDiffusion: 0.99,
  fluidTurbulence: 45,
  fluidGravity: 0,
  fluidFlowAngle: 35,
  fluidBrushRadius: 0.28,
  fluidResolution: 256,

  voronoiSmooth: 0.25,
  voronoiWarp: 0.3,
  voronoiDist: 'random',

  swarmShape: 'streak',
  swarmBoundary: 'contain',
  swarmTrail: 62,
  swarmCurl: 28,
  swarmPointerMode: 'attract',

  opticsMode: 'torus',
  causticsMode: 'ripple',
  kaleidoMode: 'warp',
  morphMode: 'shell',
  sandMode: 'sand',

  material: 'none',
  materialIntensity: 0.45,
  materialScale: 1,
  materialRoughness: 0.4,
  materialGrain: 0.3,
  materialOpacity: 0.65,

  count: 48,
  size: 72,
  spacing: 52,
  rotation: 0,
  variation: 38,
  seed: 42,
  frequency: 3,
  amplitude: 66,
  speed: 1,
  shape: 'circle',
  distribution: 'radial',
  foreground: '#ede6d9',
  secondary: '#d85b3a',
  background: '#111214',
  fill: false,
  transparent: false,
};

export interface PresetItem {
  name: string;
  tool: Params['tool'];
  patch: Partial<Params>;
}

export const presets: PresetItem[] = [
  // FORM (10 presets preserved)
  { name: 'Helios', tool: 'FORM', patch: { formMode: 'rosette', symmetry: 8, layers: 7, distortion: 25, foreground: '#ede4d3', secondary: '#d85b3a', background: '#111213' } },
  { name: 'Tidal bloom', tool: 'FORM', patch: { formMode: 'rosette', symmetry: 5, layers: 8, size: 92, distortion: 56, foreground: '#c8e4df', secondary: '#4576a8', background: '#0e1620' } },
  { name: 'Sulfur study', tool: 'FORM', patch: { formMode: 'rosette', symmetry: 13, layers: 4, size: 46, variation: 65, foreground: '#e6d89e', secondary: '#b85c43', background: '#171514' } },
  { name: 'Chromatic orbit', tool: 'FORM', patch: { formMode: 'orbit', distribution: 'radial', shape: 'circle', count: 65, size: 50, layers: 5, foreground: '#f0b88f', secondary: '#c74c45', background: '#161113' } },
  { name: 'Quiet constellation', tool: 'FORM', patch: { formMode: 'orbit', distribution: 'noise', shape: 'circle', fill: true, count: 90, size: 12, spacing: 56, layers: 3, foreground: '#e8dec5', secondary: '#8094b2', background: '#10161f' } },
  { name: 'Arcology', tool: 'FORM', patch: { formMode: 'orbit', distribution: 'grid', shape: 'polygon', count: 64, size: 34, spacing: 54, layers: 3, foreground: '#e5b8a4', secondary: '#8f5f6d', background: '#1a1316' } },
  { name: 'Solar lattice', tool: 'FORM', patch: { formMode: 'weave', symmetry: 9, layers: 7, frequency: 4, distortion: 30, foreground: '#f2cb94', secondary: '#d95338', background: '#171211' } },
  { name: 'Ice filament', tool: 'FORM', patch: { formMode: 'weave', symmetry: 5, layers: 9, frequency: 2, distortion: 65, foreground: '#c9e8e3', secondary: '#5f7eb5', background: '#0e1520' } },
  { name: 'Petal machine', tool: 'FORM', patch: { formMode: 'rosette', symmetry: 4, layers: 10, size: 115, distortion: 65, foreground: '#dfd3cb', secondary: '#a85a50', background: '#181416' } },
  { name: 'Spiral garden', tool: 'FORM', patch: { formMode: 'orbit', distribution: 'spiral', shape: 'star', count: 85, size: 19, spacing: 48, layers: 4, foreground: '#e8d094', secondary: '#c45249', background: '#151213' } },

  // WAVE (10 presets preserved)
  { name: 'Interference silk', tool: 'WAVE', patch: { waveMode: 'interference', count: 55, frequency: 3, amplitude: 95, distortion: 26, layers: 6, foreground: '#ebd2b4', secondary: '#c85a48', background: '#121213' } },
  { name: 'Contour tide', tool: 'WAVE', patch: { waveMode: 'sine', count: 55, frequency: 2, amplitude: 110, distortion: 50, layers: 5, foreground: '#c4e0d8', secondary: '#537ea8', background: '#0d1820' } },
  { name: 'Ribbon studies', tool: 'WAVE', patch: { waveMode: 'cosine', count: 28, frequency: 4, amplitude: 105, variation: 70, layers: 6, foreground: '#e5bfb0', secondary: '#7d809c', background: '#14151b' } },
  { name: 'Phase portrait', tool: 'WAVE', patch: { waveMode: 'lissajous', count: 40, frequency: 3, amplitude: 80, distortion: 12, layers: 7, foreground: '#cfe0ba', secondary: '#5b8f86', background: '#101815' } },
  { name: 'Polar current', tool: 'WAVE', patch: { waveMode: 'polar', count: 55, frequency: 6, amplitude: 100, distortion: 36, layers: 8, foreground: '#ebcaa3', secondary: '#c95647', background: '#191214' } },
  { name: 'Slow frequency', tool: 'WAVE', patch: { waveMode: 'sine', count: 32, frequency: 1, amplitude: 140, rotation: 32, layers: 3, foreground: '#e6dcc2', secondary: '#b87654', background: '#131615' } },
  { name: 'Optical field', tool: 'WAVE', patch: { waveMode: 'interference', count: 85, frequency: 7, amplitude: 55, distortion: 55, variation: 80, layers: 8, foreground: '#eadca8', secondary: '#c47449', background: '#1a1614' } },
  { name: 'Slate orbit', tool: 'WAVE', patch: { waveMode: 'lissajous', count: 32, frequency: 5, amplitude: 110, rotation: 35, layers: 8, foreground: '#d5dde8', secondary: '#a46b65', background: '#11141a' } },
  { name: 'Rose window', tool: 'WAVE', patch: { waveMode: 'polar', count: 42, frequency: 9, amplitude: 125, distortion: 58, layers: 8, foreground: '#edd5c2', secondary: '#b85c60', background: '#1a1316' } },
  { name: 'Indigo rain', tool: 'WAVE', patch: { waveMode: 'cosine', count: 70, frequency: 5, amplitude: 50, distortion: 70, rotation: 70, layers: 4, foreground: '#c2dae6', secondary: '#677ea8', background: '#0e141f' } },

  // TYPE
  { name: 'Echo chamber', tool: 'TYPE', patch: { text: 'KAIRO', typeMode: 'stack', count: 14, size: 105, spacing: 42, distortion: 28, foreground: '#ede0ca', secondary: '#d85b3a', background: '#111214' } },
  { name: 'Around the sun', tool: 'TYPE', patch: { text: 'ORBIT', typeMode: 'radial', count: 16, size: 52, spacing: 42, rotation: 0, foreground: '#e8e0b8', secondary: '#c47b4f', background: '#141715' } },
  { name: 'Signal line', tool: 'TYPE', patch: { text: 'SIGNAL', typeMode: 'ribbon', count: 12, size: 68, amplitude: 110, frequency: 3, foreground: '#c9e0de', secondary: '#647da3', background: '#10151c' } },
  { name: 'Editorial motion', tool: 'TYPE', patch: { text: 'MOTION', typeMode: 'stack', count: 9, size: 125, spacing: 60, distortion: 48, foreground: '#f0dfd0', secondary: '#c2544a', background: '#181314' } },

  // GRID
  { name: 'Pulse matrix', tool: 'GRID', patch: { gridMode: 'square', count: 100, size: 42, amplitude: 100, frequency: 3, distortion: 35, foreground: '#e8cda8', secondary: '#c95642', background: '#121213' } },
  { name: 'Honeycomb', tool: 'GRID', patch: { gridMode: 'hex', count: 110, size: 34, amplitude: 125, frequency: 2, distortion: 20, foreground: '#bedbd4', secondary: '#5c82ad', background: '#0f171b' } },
  { name: 'Prism field', tool: 'GRID', patch: { gridMode: 'triangle', count: 100, size: 38, amplitude: 110, frequency: 5, distortion: 40, foreground: '#ebd2b4', secondary: '#b85c6b', background: '#161318' } },
  { name: 'Radiant tiles', tool: 'GRID', patch: { gridMode: 'radial', count: 80, size: 27, amplitude: 90, frequency: 3, distortion: 35, foreground: '#d5dfad', secondary: '#b87654', background: '#121714' } },

  // FLOW
  { name: 'Silk currents', tool: 'FLOW', patch: { flowMode: 'curl', count: 140, frequency: 3, amplitude: 100, spacing: 58, distortion: 35, seed: 42, foreground: '#ecd5b8', secondary: '#c95e4a', background: '#111113' } },
  { name: 'Vortex', tool: 'FLOW', patch: { flowMode: 'vortex', count: 160, frequency: 4, amplitude: 120, spacing: 75, distortion: 35, seed: 19, foreground: '#c7dfdb', secondary: '#50809c', background: '#0e171b' } },
  { name: 'Gravity well', tool: 'FLOW', patch: { flowMode: 'attractor', count: 130, frequency: 2, amplitude: 90, spacing: 80, distortion: 50, seed: 7, foreground: '#ebd5b0', secondary: '#c96249', background: '#171212' } },
  { name: 'Archival drift', tool: 'FLOW', patch: { flowMode: 'curl', count: 180, frequency: 5, amplitude: 65, spacing: 85, distortion: 70, seed: 73, foreground: '#191917', secondary: '#b84023', background: '#f2efe7' } },

  // DITHER / HALFTONE / DISTORT / CHROMA
  { name: 'Ordered ink', tool: 'DITHER', patch: { ditherMode: 'ordered', amplitude: 90, foreground: '#ece4d6', background: '#141315' } },
  { name: 'Diffused silver', tool: 'DITHER', patch: { ditherMode: 'diffusion', amplitude: 90, foreground: '#efe6d8', background: '#101417' } },
  { name: 'High contrast', tool: 'DITHER', patch: { ditherMode: 'threshold', amplitude: 110, foreground: '#151513', background: '#f0ece2' } },
  { name: 'Newsprint', tool: 'HALFTONE', patch: { halfMode: 'dot', frequency: 4, amplitude: 90, foreground: '#e8dcc7', background: '#141314' } },
  { name: 'Engraved', tool: 'HALFTONE', patch: { halfMode: 'line', frequency: 6, amplitude: 90, foreground: '#e3c7ad', background: '#131216' } },
  { name: 'Diamond screen', tool: 'HALFTONE', patch: { halfMode: 'diamond', frequency: 3, amplitude: 100, foreground: '#c7ddd4', background: '#10171b' } },
  { name: 'Wave displacement', tool: 'DISTORT', patch: { distortMode: 'wave', frequency: 4, distortion: 50, foreground: '#e8d5bd', background: '#131214' } },
  { name: 'Optical lens', tool: 'DISTORT', patch: { distortMode: 'radial', frequency: 3, distortion: 70, foreground: '#c7ddd5', background: '#10171a' } },
  { name: 'Vortex warp', tool: 'DISTORT', patch: { distortMode: 'swirl', frequency: 4, distortion: 70, foreground: '#eac7b0', background: '#171216' } },
  { name: 'Film dispersion', tool: 'CHROMA', patch: { effects: [{ kind: 'contrast', amount: 0.56, opacity: 1, enabled: true }, { kind: 'dispersion', amount: 0.32, opacity: 0.9, enabled: true }, { kind: 'grain', amount: 0.25, opacity: 0.55, enabled: true }] } },
  { name: 'Halftone print', tool: 'CHROMA', patch: { effects: [{ kind: 'halftone', amount: 0.45, opacity: 0.95, enabled: true }, { kind: 'contrast', amount: 0.62, opacity: 0.85, enabled: true }] } },
  { name: 'Bayer study', tool: 'CHROMA', patch: { effects: [{ kind: 'dither', amount: 0.55, opacity: 1, enabled: true }, { kind: 'vignette', amount: 0.4, opacity: 0.7, enabled: true }] } },
  { name: 'Soft lens', tool: 'CHROMA', patch: { effects: [{ kind: 'swirl', amount: 0.35, opacity: 0.9, enabled: true }, { kind: 'blur', amount: 0.28, opacity: 0.65, enabled: true }, { kind: 'vignette', amount: 0.55, opacity: 0.85, enabled: true }] } },

  // FRACTAL
  { name: 'Mandelbrot', tool: 'FRACTAL', patch: { fractalMode: 'mandelbrot', centerX: -0.5, centerY: 0, size: 32, count: 90, foreground: '#ecd2ad', secondary: '#c95638', background: '#0e0f12' } },
  { name: 'Julia bloom', tool: 'FRACTAL', patch: { fractalMode: 'julia', centerX: 0, centerY: 0, size: 35, count: 95, phase: 210, foreground: '#c7dfe3', secondary: '#4578a8', background: '#0b121b' } },
  { name: 'Burning ship', tool: 'FRACTAL', patch: { fractalMode: 'ship', centerX: -0.52, centerY: -0.52, size: 48, count: 100, foreground: '#f0c49e', secondary: '#a84232', background: '#140f0e' } },

  // VORONOI
  { name: 'Organic membranes', tool: 'VORONOI', patch: { cellMode: 'cells', count: 32, voronoiSmooth: 0.35, voronoiWarp: 0.35, voronoiDist: 'random', seed: 42, foreground: '#ede0cc', secondary: '#d85b3a', background: '#101214' } },
  { name: 'Topographic cells', tool: 'VORONOI', patch: { cellMode: 'rings', count: 24, layers: 6, voronoiSmooth: 0.45, voronoiWarp: 0.42, voronoiDist: 'spiral', seed: 17, foreground: '#c8e0db', secondary: '#4d7da8', background: '#0c141a' } },
  { name: 'Terracotta shard', tool: 'VORONOI', patch: { cellMode: 'mosaic', count: 40, voronoiSmooth: 0.05, voronoiWarp: 0.12, voronoiDist: 'grid', seed: 31, foreground: '#e8ceb0', secondary: '#a84e3d', background: '#161110' } },
  { name: 'Bone ceramic', tool: 'VORONOI', patch: { cellMode: 'cells', count: 28, voronoiSmooth: 0.6, voronoiWarp: 0.25, voronoiDist: 'ring', seed: 8, foreground: '#1c1b19', secondary: '#c44a2a', background: '#ede9e0' } },

  // SWARM
  { name: 'Ink flock', tool: 'SWARM', patch: { swarmMode: 'flock', swarmShape: 'streak', swarmBoundary: 'contain', swarmTrail: 68, swarmCurl: 30, count: 140, amplitude: 90, variation: 58, distortion: 48, seed: 42, foreground: '#ebe3d3', secondary: '#d85b3a', background: '#101113' } },
  { name: 'Orbital current', tool: 'SWARM', patch: { swarmMode: 'orbit', swarmShape: 'arrow', swarmBoundary: 'wrap', swarmTrail: 58, swarmCurl: 18, count: 180, amplitude: 110, variation: 52, distortion: 44, seed: 13, foreground: '#c4e0d8', secondary: '#4f7ea8', background: '#0c1419' } },
  { name: 'Dispersal field', tool: 'SWARM', patch: { swarmMode: 'disperse', swarmShape: 'diamond', swarmBoundary: 'bounce', swarmTrail: 45, swarmCurl: 42, count: 120, amplitude: 95, variation: 65, distortion: 55, seed: 72, foreground: '#181816', secondary: '#c94322', background: '#efece3' } },

  // LIQUID (Real-time Navier-Stokes GPU Fluid!)
  { name: 'Vermilion ink', tool: 'LIQUID', patch: { liquidMode: 'contours', fluidViscosity: 0.14, fluidVorticity: 32, fluidDissipation: 0.986, fluidDiffusion: 0.991, fluidTurbulence: 48, fluidGravity: 0, fluidFlowAngle: 32, fluidBrushRadius: 0.3, count: 6, size: 75, layers: 6, distortion: 50, seed: 42, foreground: '#f0dfd0', secondary: '#d85231', background: '#0c0d0f' } },
  { name: 'Deep mercury', tool: 'LIQUID', patch: { liquidMode: 'bands', fluidViscosity: 0.35, fluidVorticity: 22, fluidDissipation: 0.99, fluidDiffusion: 0.992, fluidTurbulence: 34, fluidGravity: -0.05, fluidFlowAngle: 120, fluidBrushRadius: 0.36, count: 7, size: 90, layers: 7, distortion: 42, seed: 17, foreground: '#dce5eb', secondary: '#557999', background: '#0a0d11' } },
  { name: 'Archival marbling', tool: 'LIQUID', patch: { liquidMode: 'solid', fluidViscosity: 0.25, fluidVorticity: 44, fluidDissipation: 0.993, fluidDiffusion: 0.994, fluidTurbulence: 62, fluidGravity: 0.08, fluidFlowAngle: 210, fluidBrushRadius: 0.24, count: 8, size: 65, layers: 4, distortion: 62, seed: 8, foreground: '#d9c3a3', secondary: '#9e4730', background: '#141210' } },

  // REACTION
  { name: 'Mitosis', tool: 'REACTION', patch: { reactionMode: 'spots', count: 100, feed: 0.0367, kill: 0.0649, seed: 42, foreground: '#ede3d1', secondary: '#c95335', background: '#111214' } },
  { name: 'Labyrinth', tool: 'REACTION', patch: { reactionMode: 'stripes', count: 120, feed: 0.029, kill: 0.057, seed: 17, foreground: '#c7dfd8', secondary: '#4d7f9e', background: '#0d1519' } },
  { name: 'Coral growth', tool: 'REACTION', patch: { reactionMode: 'coral', count: 115, feed: 0.0545, kill: 0.062, seed: 7, foreground: '#ebd5c2', secondary: '#b34b38', background: '#161110' } },
  { name: 'Fingerprint', tool: 'REACTION', patch: { reactionMode: 'stripes', count: 100, feed: 0.037, kill: 0.06, seed: 91, foreground: '#191816', secondary: '#c94322', background: '#eeeae0' } },

  // OPTICS (NEW — Ray-marched glass, Fresnel, dispersion)
  { name: 'Glass torus', tool: 'OPTICS', patch: { opticsMode: 'torus', frequency: 3, amplitude: 85, distortion: 38, rotation: 25, size: 70, foreground: '#f0eee8', secondary: '#d85b3a', background: '#0d0e10' } },
  { name: 'Prism cluster', tool: 'OPTICS', patch: { opticsMode: 'cluster', frequency: 4, amplitude: 95, distortion: 52, rotation: 110, size: 65, foreground: '#dce9f2', secondary: '#4b86b8', background: '#090d14' } },
  { name: 'Mercury droplet', tool: 'OPTICS', patch: { opticsMode: 'droplet', frequency: 2, amplitude: 75, distortion: 65, rotation: 60, size: 80, foreground: '#ebe8e0', secondary: '#b8764a', background: '#100f0e' } },
  { name: 'Optical lens', tool: 'OPTICS', patch: { opticsMode: 'lens', frequency: 5, amplitude: 90, distortion: 45, rotation: 0, size: 72, foreground: '#171715', secondary: '#c94322', background: '#eae6dc' } },

  // CAUSTICS (NEW — Wave interference & standing plates)
  { name: 'Ripple field', tool: 'CAUSTICS', patch: { causticsMode: 'ripple', frequency: 4, amplitude: 85, distortion: 35, layers: 5, phase: 0, foreground: '#e8e0d0', secondary: '#d85b3a', background: '#0c0d0f' } },
  { name: 'Chladni plate', tool: 'CAUSTICS', patch: { causticsMode: 'chladni', frequency: 5, amplitude: 95, distortion: 22, layers: 6, phase: 45, foreground: '#ebe7dc', secondary: '#7a7870', background: '#111213' } },
  { name: 'Caustic pool', tool: 'CAUSTICS', patch: { causticsMode: 'caustic', frequency: 3, amplitude: 105, distortion: 55, layers: 4, phase: 120, foreground: '#d5edf0', secondary: '#3e7da3', background: '#08131a' } },
  { name: 'Moire plate', tool: 'CAUSTICS', patch: { causticsMode: 'moire', frequency: 7, amplitude: 70, distortion: 40, layers: 6, phase: 20, foreground: '#171715', secondary: '#c94322', background: '#f0ece3' } },

  // KALEIDO (NEW — Procedural kaleidoscope & domain warp)
  { name: 'Warped mirror', tool: 'KALEIDO', patch: { kaleidoMode: 'warp', symmetry: 6, frequency: 3, distortion: 48, size: 72, rotation: 0, foreground: '#ebe0cc', secondary: '#d85b3a', background: '#0e0f11' } },
  { name: 'Optical lattice', tool: 'KALEIDO', patch: { kaleidoMode: 'lattice', symmetry: 8, frequency: 4, distortion: 30, size: 60, rotation: 15, foreground: '#d4e6e6', secondary: '#4d7ea8', background: '#0c1218' } },
  { name: 'Cellular prism', tool: 'KALEIDO', patch: { kaleidoMode: 'cellular', symmetry: 5, frequency: 5, distortion: 60, size: 78, rotation: 40, foreground: '#edd4b8', secondary: '#b85038', background: '#14100f' } },
  { name: 'Paper cut', tool: 'KALEIDO', patch: { kaleidoMode: 'prism', symmetry: 10, frequency: 3, distortion: 42, size: 66, rotation: 0, foreground: '#181816', secondary: '#c94322', background: '#f0ece3' } },

  // MORPH (NEW — 3D projected procedural mesh deformation)
  { name: 'Acoustic shell', tool: 'MORPH', patch: { morphMode: 'shell', count: 42, frequency: 3, amplitude: 72, distortion: 45, rotation: 28, layers: 6, foreground: '#ede6d8', secondary: '#d85b3a', background: '#0e0f11' } },
  { name: 'Topographic mesh', tool: 'MORPH', patch: { morphMode: 'terrain', count: 38, frequency: 4, amplitude: 88, distortion: 52, rotation: 42, layers: 5, foreground: '#cce0da', secondary: '#4d82a3', background: '#0c1317' } },
  { name: 'Twisted ribbon', tool: 'MORPH', patch: { morphMode: 'ribbon', count: 48, frequency: 2, amplitude: 95, distortion: 38, rotation: 15, layers: 7, foreground: '#ebd2b4', secondary: '#b8543d', background: '#141110' } },
  { name: 'Double helix', tool: 'MORPH', patch: { morphMode: 'helix', count: 52, frequency: 5, amplitude: 68, distortion: 32, rotation: 0, layers: 4, foreground: '#191917', secondary: '#c94322', background: '#f1ede4' } },

  // SAND (NEW — Falling sand cellular automaton)
  { name: 'Mineral strata', tool: 'SAND', patch: { sandMode: 'sand', size: 22, amplitude: 80, fluidGravity: 0.8, seed: 42, foreground: '#d9be91', secondary: '#c95638', background: '#101112' } },
  { name: 'Ochre drift', tool: 'SAND', patch: { sandMode: 'ochre', size: 28, amplitude: 90, fluidGravity: 0.65, seed: 17, foreground: '#c78c52', secondary: '#6b4226', background: '#131110' } },
  { name: 'Obsidian basin', tool: 'SAND', patch: { sandMode: 'water', size: 24, amplitude: 75, fluidGravity: 0.9, seed: 7, foreground: '#5c93b5', secondary: '#d8cfb8', background: '#0b0e12' } },
];

export function random(seed: number) {
  let x = seed >>> 0;
  return () => {
    x = (x + 0x6d2b79f5) | 0;
    let t = Math.imul(x ^ (x >>> 15), 1 | x);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
