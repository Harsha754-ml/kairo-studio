/**
 * Unified Typed Effect Registry — Single source of truth for all 7 KAIRO capability families.
 * Every entry uses original KAIRO naming and declares explicit metadata for search,
 * inspector controls, previews, loopability, pointer behavior, and export gating.
 */

export type EffectFamily =
  | 'per-glyph'
  | 'kinetic-layout'
  | 'glyph-particle'
  | 'type-material'
  | 'canvas-effect'
  | 'scene-object'
  | 'background';

export interface EffectSpec {
  id: string;
  name: string;
  family: EffectFamily;
  variant: string;
  description: string;
  backend: 'canvas2d' | 'webgl2' | 'svg';
  inputs: Array<'text' | 'svg' | 'image' | 'video' | 'scene' | 'none'>;
  animated: boolean;
  pointer: boolean;
  loopable: boolean;
  vectorExport: boolean;
  transparency: boolean;
  wholeSceneScope?: boolean;
  defaults: Record<string, number | string | boolean>;
}

const mk = (
  id: string,
  name: string,
  family: EffectFamily,
  variant: string,
  description: string,
  opts: Partial<Omit<EffectSpec, 'id' | 'name' | 'family' | 'variant' | 'description'>> = {}
): EffectSpec => ({
  id,
  name,
  family,
  variant,
  description,
  backend: opts.backend ?? 'canvas2d',
  inputs: opts.inputs ?? ['text'],
  animated: opts.animated ?? true,
  pointer: opts.pointer ?? false,
  loopable: opts.loopable ?? true,
  vectorExport: opts.vectorExport ?? false,
  transparency: opts.transparency ?? true,
  wholeSceneScope: opts.wholeSceneScope ?? false,
  defaults: opts.defaults ?? {},
});

export const EFFECT_FAMILIES: Array<{ id: EffectFamily; label: string; description: string }> = [
  { id: 'per-glyph', label: 'Per-glyph motion', description: 'Timing, wave, weight, scramble, and flip animation per character.' },
  { id: 'kinetic-layout', label: 'Kinetic layouts', description: 'Spatial, perspective, ribbon, orbital, and architectural type systems.' },
  { id: 'glyph-particle', label: 'Glyph particles', description: 'Seeded mask sampling with physics fields and pointer forces.' },
  { id: 'type-material', label: 'Type materials', description: 'Procedural surface, thermal, fluid, textile, and organic treatments.' },
  { id: 'canvas-effect', label: 'Canvas effects', description: 'Per-layer or adjustment-below pixel, optical, and print passes.' },
  { id: 'scene-object', label: 'Scene objects', description: 'Editable geometric shapes, 3D lit primitives, astronomical & optical forms.' },
  { id: 'background', label: 'Backgrounds', description: 'Gradients, patterns, local media, weather, code, and particle terrains.' },
];

export const EFFECT_REGISTRY: EffectSpec[] = [
  // ── 1. Per-glyph motion (14 behaviors) ──────────────────────────────────────
  mk('gm-bounce', 'Cadence Bounce', 'per-glyph', 'bounce', 'Elastic vertical bounce with stagger envelope.', { vectorExport: true }),
  mk('gm-sway', 'Pendulum Sway', 'per-glyph', 'sway', 'Pivot-anchored harmonic pendulum sway.', { vectorExport: true }),
  mk('gm-pulse', 'Harmonic Pulse', 'per-glyph', 'pulse', 'Uniform scale breathing wave across glyphs.', { vectorExport: true }),
  mk('gm-wave', 'Travel Wave', 'per-glyph', 'wave', 'Phase-shifted sinusoidal displacement.', { vectorExport: true }),
  mk('gm-stretch', 'Elastic Stretch', 'per-glyph', 'stretch', 'Squash-and-stretch along X/Y axes.', { vectorExport: true }),
  mk('gm-weight', 'Weight Flux', 'per-glyph', 'weight', 'Modulates variable font weight axis per glyph.'),
  mk('gm-jitter', 'Micro Jitter', 'per-glyph', 'jitter', 'Seeded positional and angular tremor.', { loopable: false }),
  mk('gm-shake', 'Impact Shake', 'per-glyph', 'shake', 'High-frequency damped burst displacement.', { loopable: false }),
  mk('gm-glitch', 'Signal Tear', 'per-glyph', 'glitch', 'Intermittent horizontal shear and RGB split.', { loopable: false }),
  mk('gm-cipher', 'Cipher Resolve', 'per-glyph', 'cipher', 'Deterministic glyph scramble settling to source text.', { loopable: false }),
  mk('gm-roll', 'Barrel Roll', 'per-glyph', 'roll', 'Full 360° per-glyph rotational roll.', { vectorExport: true }),
  mk('gm-flip', 'Coin Flip', 'per-glyph', 'flip', '3D horizontal foreshortened flip around glyph axis.', { vectorExport: true }),
  mk('gm-intro', 'Stagger Rise', 'per-glyph', 'intro', 'Ordered entrance with easing and fade envelope.', { loopable: false }),
  mk('gm-exit', 'Stagger Drop', 'per-glyph', 'exit', 'Ordered departure envelope with direction control.', { loopable: false }),

  // ── 2. Kinetic layouts (24 systems) ─────────────────────────────────────────
  mk('kl-stack', 'Echo Stack', 'kinetic-layout', 'stack', 'Classic vertical kinetic stack with phase offset.', { vectorExport: true }),
  mk('kl-radial', 'Solar Ring', 'kinetic-layout', 'radial', 'Radial typography ring with tangent rotation.', { vectorExport: true }),
  mk('kl-ribbon', 'Sine Ribbon', 'kinetic-layout', 'ribbon', 'Wave-modulated flowing typographic band.', { vectorExport: true }),
  mk('kl-tiled', 'Tiled Field', 'kinetic-layout', 'tiled', 'Seamless repeated typographic matrix.', { vectorExport: true }),
  mk('kl-stagger', 'Offset Rows', 'kinetic-layout', 'stagger', 'Alternating odd/even row horizontal counter-drift.'),
  mk('kl-marquee', 'Signal Marquee', 'kinetic-layout', 'marquee', 'Continuous ticker rows with separator glyphs and skew.'),
  mk('kl-columns', 'Counter Columns', 'kinetic-layout', 'columns', 'Alternating vertical scrolling typographic columns.'),
  mk('kl-flat-ring', 'Flat Halo', 'kinetic-layout', 'flat-ring', 'Circular closed-path ring with crisp baseline alignment.'),
  mk('kl-persp-ring', 'Tilted Halo', 'kinetic-layout', 'persp-ring', 'Perspective-foreshortened spinning 3D ring with depth shading.'),
  mk('kl-orbits', 'Concentric Orbits', 'kinetic-layout', 'orbits', 'Nested counter-rotating orbital text bands.'),
  mk('kl-path', 'Spline Path', 'kinetic-layout', 'path', 'Text laid along editable arch, wave, or cubic Bézier curve.'),
  mk('kl-spiral', 'Log Spiral', 'kinetic-layout', 'spiral', 'Expanding logarithmic typographic spiral.'),
  mk('kl-tunnel', 'Depth Tunnel', 'kinetic-layout', 'tunnel', 'Receding one-point perspective text rings.'),
  mk('kl-cyclone', 'Multi-Arm Cyclone', 'kinetic-layout', 'cyclone', 'Sweeping multi-arm vortex streams of glyphs.'),
  mk('kl-coil', 'Helix Coil', 'kinetic-layout', 'coil', '3D ribbon coil winding vertically with front/back occlusion.'),
  mk('kl-room', 'One-Point Room', 'kinetic-layout', 'room', 'Text mapped onto receding architectural walls, floor & ceiling.'),
  mk('kl-globe', 'Latitude Globe', 'kinetic-layout', 'globe', 'Rotating spherical globe wrapped in latitude type bands.'),
  mk('kl-knot', 'Torus Knot', 'kinetic-layout', 'knot', 'Parametric 3D trefoil/torus knot ribbon of characters.'),
  mk('kl-mobius', 'Möbius Loop', 'kinetic-layout', 'mobius', 'Half-twisted single-sided 3D typographic band.'),
  mk('kl-tri', 'Paradox Triangle', 'kinetic-layout', 'impossible', 'Isometric impossible-triangle typographic truss.'),
  mk('kl-crawl', 'Horizon Crawl', 'kinetic-layout', 'crawl', 'Receding perspective crawl fading to vanishing point.'),
  mk('kl-echo', 'Echo Outlines', 'kinetic-layout', 'echo', 'Layered concentric stroke-only ghost repeats.'),
  mk('kl-slice', 'Shutter Slice', 'kinetic-layout', 'slice', 'Horizontal band-sliced shear displacement.'),
  mk('kl-gravity', 'Gravity Stack', 'kinetic-layout', 'gravity', 'Falling glyphs that bounce and reassemble on cycle.', { loopable: true }),
  mk('kl-title', 'Title Reveal', 'kinetic-layout', 'title', 'Cinematic tracked title intro with matte mask reveal.', { loopable: false }),
  mk('kl-countdown', 'Numeric Counter', 'kinetic-layout', 'countdown', 'Tabular numeric countdown / metric roll.'),
  mk('kl-branch', 'Botanical Branch', 'kinetic-layout', 'branch', 'Seasonal recursive branching glyph canopy.'),

  // ── 3. Glyph particles (8 modes + 7 pointer forces) ─────────────────────────
  mk('gp-scatter', 'Mask Scatter', 'glyph-particle', 'scatter', 'Seeded glyph mask particles dispersing and reassembling.', { pointer: true }),
  mk('gp-slice', 'Slice Burst', 'glyph-particle', 'slice-burst', 'Directional cleave impulse shattering letterforms.', { pointer: true, loopable: false }),
  mk('gp-wind', 'Curl Wind', 'glyph-particle', 'wind', 'Curl-noise advection sweeping particles across the canvas.', { pointer: true, loopable: false }),
  mk('gp-vortex', 'Orbit Vortex', 'glyph-particle', 'vortex', 'Swirling orbital field binding sampled glyph points.', { pointer: true }),
  mk('gp-drift', 'Suspended Drift', 'glyph-particle', 'drift', 'Gentle floating dust suspension with depth fade.', { pointer: true }),
  mk('gp-drip', 'Ink Drip', 'glyph-particle', 'drip', 'Gravity-pulled vertical capillary droplets from strokes.', { pointer: true, loopable: false }),
  mk('gp-ember', 'Thermal Embers', 'glyph-particle', 'ember', 'Rising glowing sparks flickering off heated outlines.', { pointer: true, loopable: false }),
  mk('gp-field', 'Evolving Field', 'glyph-particle', 'field', 'Time-varying vector field organizing glyphs into filaments.', { pointer: true }),

  // ── 4. Type materials (22 real visual processes) ────────────────────────────
  mk('tm-metal', 'Brushed Chrome', 'type-material', 'metal', 'Anisotropic metallic sheen with crisp specular horizon.'),
  mk('tm-liquid-metal', 'Quicksilver', 'type-material', 'liquid-metal', 'Reflective liquid mercury displacement across glyph masks.'),
  mk('tm-clay', 'Warm Melt', 'type-material', 'clay', 'Matte sculpted clay softening and drooping under heat.'),
  mk('tm-inflate', 'Soft Inflatable', 'type-material', 'inflate', 'Puffy distance-field pillow shading with glossy rim.'),
  mk('tm-fur', 'Plush Fiber', 'type-material', 'fur', 'Directional seeded hair strands radiating from glyph contours.'),
  mk('tm-wool', 'Knit Yarn', 'type-material', 'wool', 'Looped tactile wool/felt cross-stitch texture inside strokes.'),
  mk('tm-ferro', 'Ferrofluid Spikes', 'type-material', 'ferrofluid', 'Magnetic spike ridges pulsing along edges.', { pointer: true }),
  mk('tm-lightning', 'Arc Discharge', 'type-material', 'lightning', 'Animated electric plasma arcs snapping around outlines.'),
  mk('tm-burned', 'Charred Paper', 'type-material', 'burned', 'Scorched carbon rim with drifting ember sparks.'),
  mk('tm-flames', 'Live Flame', 'type-material', 'flames', 'Upward flickering thermal tongues consuming glyph edges.'),
  mk('tm-ice', 'Rime Frost', 'type-material', 'ice', 'Crystalline cyan refraction and hairline fracture veins.'),
  mk('tm-ceramic', 'Kintsugi Glaze', 'type-material', 'ceramic', 'Matte ceramic body with metallic gold crack seams.'),
  mk('tm-cloth', 'Wind Banner', 'type-material', 'cloth', 'Cloth-shaded banner ripples driven by wind and pointer grab.', { pointer: true }),
  mk('tm-moss', 'Velvet Moss', 'type-material', 'moss', 'Layered organic spore clusters growing along contours.'),
  mk('tm-vine', 'Creeping Ivy', 'type-material', 'vine', 'Branching tendrils and small leaves tracing letter spines.'),
  mk('tm-fungus', 'Mycelium Web', 'type-material', 'fungus', 'Cellular fungal shelf growths blooming over masks.'),
  mk('tm-cactus', 'Ridge Spine', 'type-material', 'cactus', 'Botanical ribbed texture with crisp radial needle ticks.'),
  mk('tm-pine', 'Conifer Needle', 'type-material', 'pine', 'Clustered dark-green pine needle sprays around edges.'),
  mk('tm-web', 'Silk Filaments', 'type-material', 'web', 'Fine tensioned web fibers spanning glyph gaps.'),
  mk('tm-lights', 'Filament Strands', 'type-material', 'lights', 'Warm festoon light bulbs draped along letter boundaries.'),
  mk('tm-thermal', 'Thermal Bloom', 'type-material', 'thermal', 'Infrared heat-map diffusion blurring across glyph edges.'),
  mk('tm-ink', 'Capillary Bleed', 'type-material', 'ink', 'Organic paper soak feathering ink density at contours.'),

  // ── 5. Canvas effects (23 pixel / adjustment passes) ────────────────────────
  mk('ce-gradient', 'Linear Wash', 'canvas-effect', 'gradient', 'Two-stop directional tonal wash overlay.', { inputs: ['scene', 'image', 'video'], wholeSceneScope: true }),
  mk('ce-mesh', 'Mesh Wash', 'canvas-effect', 'mesh', 'Multi-point harmonic color mesh blend.', { inputs: ['scene', 'image', 'video'], wholeSceneScope: true }),
  mk('ce-grain', 'Silver Grain', 'canvas-effect', 'grain', 'Temporal monochrome film grain.', { inputs: ['scene', 'image', 'video'], wholeSceneScope: true }),
  mk('ce-vignette', 'Lens Vignette', 'canvas-effect', 'vignette', 'Smooth radial edge falloff.', { inputs: ['scene', 'image', 'video'], wholeSceneScope: true }),
  mk('ce-scanlines', 'CRT Scanlines', 'canvas-effect', 'scanlines', 'Horizontal phosphor scanlines and subtle flicker.', { inputs: ['scene', 'image', 'video'], wholeSceneScope: true }),
  mk('ce-thermal', 'Thermal Map', 'canvas-effect', 'thermal', 'Luminance mapped to infrared color spectrum.', { inputs: ['scene', 'image', 'video'], wholeSceneScope: true }),
  mk('ce-ascii', 'ASCII Raster', 'canvas-effect', 'ascii', 'Real-time luminance-to-glyph monospace mosaic.', { inputs: ['scene', 'image', 'video'], wholeSceneScope: true }),
  mk('ce-dotmatrix', 'Dot Matrix', 'canvas-effect', 'dotmatrix', 'Circular luminance-sized halftone grid.', { inputs: ['scene', 'image', 'video'], wholeSceneScope: true }),
  mk('ce-pixelate', 'Block Pixelate', 'canvas-effect', 'pixelate', 'Crisp nearest-neighbor resolution reduction.', { inputs: ['scene', 'image', 'video'], wholeSceneScope: true }),
  mk('ce-posterize', 'Tone Posterize', 'canvas-effect', 'posterize', 'Quantized tonal banding steps.', { inputs: ['scene', 'image', 'video'], wholeSceneScope: true }),
  mk('ce-dither', 'Ordered Dither', 'canvas-effect', 'dither', 'Bayer 4×4 matrix screening.', { inputs: ['scene', 'image', 'video'], wholeSceneScope: true }),
  mk('ce-tiles', 'Mosaic Tiles', 'canvas-effect', 'tiles', 'Beveled square tile rasterization with grout seams.', { inputs: ['scene', 'image', 'video'], wholeSceneScope: true }),
  mk('ce-knit', 'Knit Stitch', 'canvas-effect', 'knit', 'V-stitch woven textile rasterization.', { inputs: ['scene', 'image', 'video'], wholeSceneScope: true }),
  mk('ce-pixelsort', 'Pixel Sort', 'canvas-effect', 'pixelsort', 'Luminance-thresholded directional span sorting.', { inputs: ['scene', 'image', 'video'], wholeSceneScope: true }),
  mk('ce-glitch', 'Chroma Glitch', 'canvas-effect', 'glitch', 'Horizontal slice jitter with RGB channel split.', { inputs: ['scene', 'image', 'video'], wholeSceneScope: true }),
  mk('ce-prism', 'Prism Refraction', 'canvas-effect', 'prism', 'Spectral chromatic dispersion displacement.', { inputs: ['scene', 'image', 'video'], wholeSceneScope: true }),
  mk('ce-lens', 'Barrel Lens', 'canvas-effect', 'lens', 'Radial optical pincushion/barrel distortion.', { inputs: ['scene', 'image', 'video'], wholeSceneScope: true }),
  mk('ce-kaleido', 'Mirror Fold', 'canvas-effect', 'kaleido', 'Multi-sector radial kaleidoscope reflection.', { inputs: ['scene', 'image', 'video'], wholeSceneScope: true }),
  mk('ce-fracture', 'Glass Fracture', 'canvas-effect', 'fracture', 'Faceted shard offset refraction.', { inputs: ['scene', 'image', 'video'], wholeSceneScope: true }),
  mk('ce-fragments', 'Drift Shards', 'canvas-effect', 'fragments', 'Floating displaced square cutouts.', { inputs: ['scene', 'image', 'video'], wholeSceneScope: true }),
  mk('ce-drops', 'Lens Droplets', 'canvas-effect', 'drops', 'Refractive water droplet bubbles magnifying underneath.', { inputs: ['scene', 'image', 'video'], wholeSceneScope: true }),
  mk('ce-caustics', 'Water Caustics', 'canvas-effect', 'caustics', 'Animated refractive caustic web highlights.', { inputs: ['scene', 'image', 'video'], wholeSceneScope: true }),
  mk('ce-blob', 'Liquid Warp', 'canvas-effect', 'blob', 'Organic sinusoidal fluid displacement field.', { inputs: ['scene', 'image', 'video'], wholeSceneScope: true }),
  mk('ce-wrap', 'Cylinder Wrap', 'canvas-effect', 'wrap', 'Optical cylindrical lensing wrap across the frame.', { inputs: ['scene', 'image', 'video'], wholeSceneScope: true }),
  mk('ce-blur', 'Soft Diffusion', 'canvas-effect', 'blur', 'Fast multi-tap box/Gaussian diffusion pass.', { inputs: ['scene', 'image', 'video'], wholeSceneScope: true }),
  mk('ce-inkbleed', 'Ink Bleed', 'canvas-effect', 'inkbleed', 'Contrast-hardened edge soak and paper spread.', { inputs: ['scene', 'image', 'video'], wholeSceneScope: true }),

  // ── 6. Scene objects (14 procedural objects) ────────────────────────────────
  mk('so-shape', 'Geometric Shape', 'scene-object', 'shape', 'Editable circle, ring, polygon, star, cross, or arch.', { vectorExport: true, inputs: ['none'] }),
  mk('so-cube', 'Wire/Lit Cube', 'scene-object', 'cube', '3D projected lit, chrome, glass, or point-cloud cube.', { inputs: ['none'], pointer: true }),
  mk('so-torus', 'Orbital Torus', 'scene-object', 'torus', '3D shaded torus with material modes and rotation.', { inputs: ['none'], pointer: true }),
  mk('so-sphere', 'Glass / Chrome Sphere', 'scene-object', 'sphere', 'Physically shaded sphere with Fresnel rim & caustics.', { inputs: ['none'], pointer: true }),
  mk('so-pointcloud', 'Point Cloud Orb', 'scene-object', 'pointcloud', 'Fibonacci-sphere 3D particle sculpture.', { inputs: ['none'], pointer: true }),
  mk('so-planet', 'Ringed Planet', 'scene-object', 'planet', 'Procedural banded planet with tilted Saturnian rings.', { inputs: ['none'], pointer: true }),
  mk('so-orbital', 'Orbital System', 'scene-object', 'orbital', 'Precision concentric planetary orbital diagram.', { inputs: ['none'] }),
  mk('so-galaxy', 'Spiral Galaxy', 'scene-object', 'galaxy', 'Multi-arm starfield galaxy rotating in 3D.', { inputs: ['none'] }),
  mk('so-lens', 'Gravitational Lens', 'scene-object', 'grav-lens', 'Black-hole accretion disk and Einstein ring distortion.', { inputs: ['none'], pointer: true }),
  mk('so-disco', 'Mirror Sphere', 'scene-object', 'disco', 'Faceted rotating mirror sphere casting light glints.', { inputs: ['none'] }),
  mk('so-bubbles', 'Glass Bubbles', 'scene-object', 'bubbles', 'Drifting iridescent soap/glass spheres.', { inputs: ['none'], pointer: true }),
  mk('so-fireworks', 'Burst Fireworks', 'scene-object', 'fireworks', 'Seeded radial ballistic firework bursts.', { inputs: ['none'], loopable: false }),

  // ── 7. Backgrounds (17 procedural & media backdrops) ────────────────────────
  mk('bg-solid', 'Solid Matte', 'background', 'solid', 'Flat color fill.', { inputs: ['none'], animated: false, vectorExport: true, transparency: false }),
  mk('bg-transparent', 'Transparent', 'background', 'transparent', 'Alpha zero background for compositing.', { inputs: ['none'], animated: false, vectorExport: true, transparency: true }),
  mk('bg-linear', 'Linear Gradient', 'background', 'linear', 'Smooth angled multi-stop gradient.', { inputs: ['none'], vectorExport: true, transparency: false }),
  mk('bg-radial', 'Radial Gradient', 'background', 'radial', 'Soft centered radial gradient.', { inputs: ['none'], vectorExport: true, transparency: false }),
  mk('bg-mesh', 'Mesh Gradient', 'background', 'mesh', 'Animated organic 4-node color mesh.', { inputs: ['none'], transparency: false }),
  mk('bg-grid', 'Drafting Grid', 'background', 'grid', 'Architectural dot or hairline grid motif.', { inputs: ['none'], vectorExport: true }),
  mk('bg-motifs', 'Repeating Motif', 'background', 'motifs', 'Offset geometric cross/plus/chevron pattern.', { inputs: ['none'], vectorExport: true }),
  mk('bg-weather', 'Atmosphere', 'background', 'weather', 'Seeded rain, snow, or dust drift.', { inputs: ['none'] }),
  mk('bg-code', 'Flowing Code', 'background', 'code', 'Vertical streaming glyph matrix.', { inputs: ['none'] }),
  mk('bg-stars', 'Constellations', 'background', 'stars', 'Deep starfield with proximity constellation links.', { inputs: ['none'] }),
  mk('bg-fireworks', 'Sky Fireworks', 'background', 'fireworks', 'Repeating celebratory aerial burst backdrop.', { inputs: ['none'], loopable: false }),
  mk('bg-illusion', 'Optical Spiral', 'background', 'illusion', 'High-contrast op-art hypnotic wave/checker field.', { inputs: ['none'] }),
  mk('bg-ocean', 'Ocean Field', 'background', 'ocean', '3D particle sea with rolling Gerstner swells.', { inputs: ['none', 'image'] }),
  mk('bg-desert', 'Desert Dunes', 'background', 'desert', 'Sweeping wind-carved sand dune ridges.', { inputs: ['none', 'image'] }),
  mk('bg-mountain', 'Alpine Ridge', 'background', 'mountain', 'Elevated mountain range particle elevation field.', { inputs: ['none', 'image'] }),
  mk('bg-canyon', 'Canyon Strata', 'background', 'canyon', 'Stepped sedimentary canyon contours.', { inputs: ['none', 'image'] }),
  mk('bg-volcano', 'Caldera Rim', 'background', 'volcano', 'Glowing crater slope with rising ash embers.', { inputs: ['none', 'image'] }),
  mk('bg-lunar', 'Lunar Basin', 'background', 'lunar', 'Cratered monochrome moonscape terrain.', { inputs: ['none', 'image'] }),
  mk('bg-media', 'Local Image / Video', 'background', 'media', 'User-provided local image or trimmed looping video.', { inputs: ['image', 'video'], transparency: false }),
  mk('bg-camera', 'Live Camera', 'background', 'camera', 'Permission-gated webcam input (live capture required for export).', { inputs: ['video'], loopable: false, transparency: false }),
];

export function getEffectSpec(id: string): EffectSpec | undefined {
  return EFFECT_REGISTRY.find((e) => e.id === id);
}

export function getEffectsByFamily(family: EffectFamily): EffectSpec[] {
  return EFFECT_REGISTRY.filter((e) => e.family === family);
}
