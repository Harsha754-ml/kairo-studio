import type { Params } from './model';
import type { EngineBackend } from './engine/types';

export type ToolId = Params['tool'];

export type Category =
  | 'Geometry'
  | 'Simulation'
  | 'Optics & Form'
  | 'Typography'
  | 'Image Effects';

export interface EngineCapabilities {
  backend: EngineBackend;
  vectorExport: boolean;
  transparency: boolean;
  animated: boolean;
  directManipulation: boolean;
  deterministic: boolean;
  stateReplay: boolean;
  periodicLoop: boolean;
  materials: boolean;
  imageInput: boolean;
}

export type ToolInfo = {
  id: ToolId;
  name: string;
  description: string;
  category: Category;
  tags: Category[];
  preview: string;
  capabilities: string[];
  backend: EngineBackend;
  caps: EngineCapabilities;
};

const mkCaps = (
  backend: EngineBackend,
  opts: Partial<EngineCapabilities> = {}
): EngineCapabilities => ({
  backend,
  vectorExport: backend === 'svg',
  transparency: true,
  animated: true,
  directManipulation: false,
  deterministic: true,
  stateReplay: false,
  periodicLoop: true,
  materials: true,
  imageInput: false,
  ...opts,
});

const item = (
  id: ToolId,
  name: string,
  description: string,
  category: Category,
  caps: EngineCapabilities
): ToolInfo => ({
  id,
  name,
  description,
  category,
  tags: [],
  preview: `${import.meta.env.BASE_URL}previews/${id.toLowerCase()}.${id === 'CHROMA' ? 'png' : 'svg'}`,
  capabilities: [
    ...(caps.vectorExport ? ['SVG'] : []),
    'PNG',
    ...(caps.animated ? ['MP4'] : []),
  ],
  backend: caps.backend,
  caps,
});

export const tools: ToolInfo[] = [
  // Geometry
  item('FORM', 'Form', 'Harmonic contours and seeded geometry.', 'Geometry', mkCaps('svg')),
  item('WAVE', 'Wave', 'Oscillation, Lissajous, and interference curves.', 'Geometry', mkCaps('svg')),
  item('VORONOI', 'Voronoi', 'Cellular membranes and domain-warped fields.', 'Geometry', mkCaps('webgl2', { vectorExport: true, directManipulation: true })),
  item('GRID', 'Grid', 'Modulated square, hex, triangular, and radial lattices.', 'Geometry', mkCaps('svg')),
  item('FRACTAL', 'Fractal', 'Smooth-shaded Mandelbrot, Julia, and Burning Ship sets.', 'Geometry', mkCaps('webgl2', { transparency: false, directManipulation: true })),
  item('KALEIDO', 'Kaleido', 'Radial symmetry folds over procedural noise.', 'Geometry', mkCaps('webgl2', { transparency: false })),

  // Simulation
  item('LIQUID', 'Liquid', 'Navier–Stokes fluid with vorticity and ink advection.', 'Simulation', mkCaps('webgl2', { directManipulation: true, deterministic: false, stateReplay: true, periodicLoop: false })),
  item('SWARM', 'Swarm', 'Flocking boids with curl flow and trails.', 'Simulation', mkCaps('canvas2d', { directManipulation: true, deterministic: true, stateReplay: true, periodicLoop: false })),
  item('REACTION', 'Reaction', 'Gray–Scott reaction-diffusion with normal lighting.', 'Simulation', mkCaps('webgl2', { transparency: false, directManipulation: true, deterministic: false, stateReplay: true, periodicLoop: false })),
  item('FLOW', 'Flow', 'Streamlines integrated through vector fields.', 'Simulation', mkCaps('canvas2d', { vectorExport: true, directManipulation: true })),
  item('SAND', 'Sand', 'Interactive falling-sand cellular automaton.', 'Simulation', mkCaps('canvas2d', { transparency: false, directManipulation: true, deterministic: false, stateReplay: true, periodicLoop: false })),

  // Optics & Form
  item('OPTICS', 'Optics', 'Ray-marched glass SDFs with refraction and dispersion.', 'Optics & Form', mkCaps('webgl2', { transparency: false, directManipulation: true })),
  item('CAUSTICS', 'Caustics', 'Wave interference, Chladni plates, and caustic relief.', 'Optics & Form', mkCaps('webgl2', { transparency: false, directManipulation: true })),
  item('MORPH', 'Morph', '3D-projected harmonic shell, terrain, and ribbon meshes.', 'Optics & Form', mkCaps('canvas2d', { directManipulation: true })),

  // Typography
  item('TYPE', 'Type', 'Kinetic typography in stack, radial, and ribbon modes.', 'Typography', mkCaps('svg')),

  // Image Effects
  item('DITHER', 'Dither', 'Bayer ordered, diffusion, and threshold screening.', 'Image Effects', mkCaps('svg', { animated: false, periodicLoop: false, imageInput: true })),
  item('HALFTONE', 'Halftone', 'Luminance converted to dot, line, and diamond screens.', 'Image Effects', mkCaps('svg', { animated: false, periodicLoop: false, imageInput: true })),
  item('DISTORT', 'Distort', 'Wave, radial lens, and swirl image displacement.', 'Image Effects', mkCaps('svg', { transparency: false, animated: false, periodicLoop: false, imageInput: true })),
  item('CHROMA', 'Chroma', 'Multi-pass shader stack for color image processing.', 'Image Effects', mkCaps('webgl2', { transparency: false, animated: false, periodicLoop: false, imageInput: true })),
];

export const categories = [
  'All',
  'Geometry',
  'Simulation',
  'Optics & Form',
  'Typography',
  'Image Effects',
] as const;

export function getToolInfo(id: ToolId): ToolInfo {
  return tools.find((t) => t.id === id) ?? tools[0];
}

export function routeFor(id: ToolId) {
  return `${import.meta.env.BASE_URL}#/tools/${id.toLowerCase()}`;
}

export function projectRoute(projectId: string, sceneId?: string) {
  return sceneId
    ? `${import.meta.env.BASE_URL}#/projects/${projectId}/scenes/${sceneId}`
    : `${import.meta.env.BASE_URL}#/projects/${projectId}`;
}

export const toolHelp: Record<ToolId, string> = {
  FORM: 'Harmonic contours, radial weaves, and seeded geometry. Keyframes supported.',
  WAVE: 'Sine, cosine, interference, Lissajous, and polar curves. Periodic 10s loop.',
  TYPE: 'Repeated editable text in stacked, radial, or ribbon layouts.',
  GRID: 'Square, triangular, hexagonal, or radial modulated lattices.',
  FLOW: 'Curl, vortex, or attractor streamlines. Move pointer to stir currents.',
  DITHER: 'Import an image or use the built-in study. Choose Bayer, diffusion, or threshold.',
  HALFTONE: 'Turn local luminance into dot, line, or diamond print screens.',
  DISTORT: 'Inverse-map an image with wave, radial lens, or swirl warp.',
  CHROMA: 'Reorderable GPU effect passes: dispersion, halftone, dither, blur, grain, swirl, vignette.',
  FRACTAL: 'Complex-plane Mandelbrot, Julia, or Burning Ship. Drag in Julia mode to modulate.',
  SWARM: 'Boids flocking with alignment, separation, curl drift, and interactive force field.',
  VORONOI: 'Smooth or angular cellular boundaries with domain warp. Move pointer to warp sites.',
  LIQUID: 'Navier–Stokes fluid with vorticity confinement. Drag to inject velocity and ink; Shift for accent.',
  REACTION: 'Gray–Scott PDE simulation. Drag across the canvas to paint chemical seeds.',
  OPTICS: 'Ray-marched refractive glass SDFs. Move pointer to orbit the sculpture.',
  CAUSTICS: 'Wave interference, Chladni standing plates, caustics, and moiré. Move pointer to ripple.',
  KALEIDO: 'Radial symmetry kaleidoscope over warped FBM, lattice, cell, and prism fields.',
  MORPH: '3D-projected harmonic meshes. Move pointer to orbit camera.',
  SAND: 'Falling-sand cellular automaton. Drag to pour grains; Shift to paint stone shelves.',
};
