import type { Params } from './model';
import type { EngineBackend } from './engine/types';

export type ToolId = Params['tool'];
export type Category =
  | 'Generative Design'
  | 'Typography'
  | 'Image Processing'
  | 'Motion'
  | 'Simulation'
  | '3D'
  | 'Experimental';

export type ToolInfo = {
  id: ToolId;
  name: string;
  description: string;
  category: Category;
  tags: Category[];
  preview: string;
  capabilities: string[];
  backend: EngineBackend;
};

const item = (
  id: ToolId,
  name: string,
  description: string,
  category: Category,
  tags: Category[] = [],
  capabilities: string[] = ['SVG', 'PNG'],
  backend: EngineBackend = 'svg'
): ToolInfo => ({
  id,
  name,
  description,
  category,
  tags,
  preview: `${import.meta.env.BASE_URL}previews/${id.toLowerCase()}.${id === 'CHROMA' ? 'png' : 'svg'}`,
  capabilities,
  backend,
});

export const tools: ToolInfo[] = [
  item('FORM', 'Form', 'Harmonic contours, symmetry weaves, and seeded geometry.', 'Generative Design', ['Motion'], ['SVG', 'PNG'], 'svg'),
  item('WAVE', 'Wave', 'Oscillation, Lissajous trajectories, and interference fields.', 'Generative Design', ['Motion'], ['SVG', 'PNG'], 'svg'),
  item('LIQUID', 'Liquid', 'GPU Navier–Stokes fluid simulation with vorticity and dye advection.', 'Simulation', ['Motion', 'Experimental'], ['WebGL2', 'PNG', 'MP4'], 'webgl2'),
  item('VORONOI', 'Voronoi', 'Organic cellular fields with smooth merging and domain warp.', 'Generative Design', ['Motion'], ['WebGL2', 'SVG', 'PNG'], 'webgl2'),
  item('OPTICS', 'Optics', 'Ray-marched glass SDFs with Snell refraction and dispersion.', '3D', ['Experimental', 'Motion'], ['WebGL2', 'PNG', 'MP4'], 'webgl2'),
  item('CAUSTICS', 'Caustics', 'Wave interference, Chladni standing plates, and caustic lattices.', 'Simulation', ['Motion', 'Experimental'], ['WebGL2', 'PNG', 'MP4'], 'webgl2'),
  item('KALEIDO', 'Kaleido', 'Radial symmetry folds over domain-warped procedural noise.', 'Experimental', ['Generative Design', 'Motion'], ['WebGL2', 'PNG', 'MP4'], 'webgl2'),
  item('SWARM', 'Swarm', 'Interactive boids flocking with curl flow fields and trails.', 'Simulation', ['Motion'], ['Canvas2D', 'SVG', 'PNG'], 'canvas2d'),
  item('REACTION', 'Reaction', 'Live GPU Gray–Scott reaction-diffusion with normal lighting.', 'Simulation', ['Experimental', 'Motion'], ['WebGL2', 'SVG', 'PNG'], 'webgl2'),
  item('MORPH', 'Morph', '3D-projected sculptural meshes deformed by harmonic waves.', '3D', ['Generative Design', 'Motion'], ['Canvas2D', 'PNG', 'MP4'], 'canvas2d'),
  item('FLOW', 'Flow', 'Particles integrated through curl, vortex, and dipole vector fields.', 'Generative Design', ['Motion', 'Simulation'], ['Canvas2D', 'SVG', 'PNG'], 'canvas2d'),
  item('FRACTAL', 'Fractal', 'Smooth-shaded Mandelbrot, Julia, and Burning Ship explorer.', 'Generative Design', ['Experimental'], ['WebGL2', 'SVG', 'PNG'], 'webgl2'),
  item('SAND', 'Sand', 'Interactive falling-sand cellular automaton with mineral strata.', 'Simulation', ['Experimental'], ['Canvas2D', 'PNG'], 'canvas2d'),
  item('TYPE', 'Type', 'Kinetic typography in stacked, radial, and ribbon arrangements.', 'Typography', ['Motion'], ['SVG', 'PNG'], 'svg'),
  item('GRID', 'Grid', 'Modulated square, triangular, hexagonal, and radial lattices.', 'Generative Design', [], ['SVG', 'PNG'], 'svg'),
  item('DITHER', 'Dither', 'Bayer ordered, Floyd–Steinberg diffusion, and threshold screening.', 'Image Processing', [], ['SVG', 'PNG'], 'svg'),
  item('HALFTONE', 'Halftone', 'Convert luminance into dot, line, and diamond print screens.', 'Image Processing', [], ['SVG', 'PNG'], 'svg'),
  item('DISTORT', 'Distort', 'Inverse-mapped wave, radial lens, and swirl image warping.', 'Image Processing', [], ['SVG', 'PNG'], 'svg'),
  item('CHROMA', 'Chroma', 'Persistent multi-pass WebGL2 shader stack for color images.', 'Image Processing', [], ['PNG', 'WebGL2'], 'webgl2'),
];

export const categories = [
  'All Tools',
  'Generative Design',
  'Simulation',
  '3D',
  'Typography',
  'Image Processing',
  'Motion',
  'Experimental',
] as const;

export function routeFor(id: ToolId) {
  return `${import.meta.env.BASE_URL}#/tools/${id.toLowerCase()}`;
}

export const toolHelp: Record<ToolId, string> = {
  FORM: 'Choose a construction, then adjust symmetry, layers and contour amplitude. Orbit mode repeats individual shapes. Keyframes supported.',
  WAVE: 'Choose a mathematical function. Frequency controls cycles; amplitude controls height or radius. Loops seamlessly over 10 seconds.',
  TYPE: 'Arrange repeated editable text in a stack, around a circle or along a wave ribbon.',
  GRID: 'Set the lattice and cell count. Field frequency and strength modulate scale and rotation across the grid.',
  FLOW: 'Particles integrate smoothly through curl, vortex, or attractor fields. Move the pointer over the canvas to stir currents.',
  DITHER: 'Import an image or use the built-in study. Threshold sets cutoff; algorithm controls error distribution.',
  HALFTONE: 'Convert local luminance into dots, lines or diamonds. Adjust screen density and contrast.',
  DISTORT: 'Warp a local image with wave, radial lens, or swirl inverse mapping.',
  CHROMA: 'Stack reorderable GPU shader passes on a persistent WebGL2 context: dispersion, halftone, dither, blur, grain, swirl, and vignette.',
  FRACTAL: 'Explore smooth-shaded complex-plane fractals on WebGL2. Drag on the canvas in Julia mode to sweep its parameter.',
  SWARM: 'Real-time boids simulation with separation, alignment, cohesion, curl drift, and interactive pointer attraction/repulsion.',
  VORONOI: 'GPU Worley/Voronoi field with smooth merging, organic domain warping, topographic contours, and pointer distortion.',
  LIQUID: 'Real-time WebGL2 Navier–Stokes incompressible fluid simulator with vorticity confinement, viscosity, gravity, and interactive ink splats.',
  REACTION: 'Live GPU Gray–Scott reaction-diffusion with 9-point Laplacian and bump-shaded lighting. Drag on the canvas to seed chemical drops.',
  OPTICS: 'Ray-marched signed distance field glass sculptures with Fresnel reflections, Snell refraction, and RGB chromatic dispersion.',
  CAUSTICS: 'Real-time wave interference, Chladni standing plates, optical caustics, and moiré patterns with exact 10-second periodicity.',
  KALEIDO: 'Radial symmetry kaleidoscope folding domain-warped FBM, architectural lattices, and cellular prism patterns.',
  MORPH: '3D-projected sculptural wireframes deformed by harmonic waves. Move the pointer to orbit the camera.',
  SAND: 'Interactive falling-sand cellular automaton. Drag to pour grains or hold Shift to draw stone shelves.',
};
