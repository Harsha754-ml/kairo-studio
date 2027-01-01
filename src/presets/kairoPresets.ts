/**
 * 36 Original KAIRO Studio Typography & Motion Presets
 * Spanning all 7 capability families: per-glyph motion, kinetic layouts,
 * glyph particles, type materials, canvas effects, scene objects, and backgrounds.
 */
import type { EffectFamily } from '../effects/registry';
import type { CompositorLayer } from '../engine/compositor';
import { createLayer, createScene, makeId, type Scene } from '../projectModel';
import { DEFAULT_TYPE_CONFIG, type TypeConfig } from '../typography/typeEngine';

export interface KairoPreset {
  id: string;
  name: string;
  family: EffectFamily;
  tags: string[];
  description: string;
  width: number;
  height: number;
  background: string;
  foreground: string;
  secondary: string;
  accentLayer?: {
    kind: CompositorLayer['kind'];
    variant: string;
  };
  typeConfig: Partial<TypeConfig>;
  backgroundVariant?: string;
  adjustmentVariant?: string;
  adjustmentAmount?: number;
  objectVariant?: string;
}

export const KAIRO_PRESETS: KairoPreset[] = [
  // Per-glyph motion (6)
  {
    id: 'kp-cadence-stack',
    name: 'Cadence Study',
    family: 'per-glyph',
    tags: ['bounce', 'editorial', 'serif'],
    description: 'Elastic vertical cadence across stacked display serif lines.',
    width: 1080, height: 1080, background: '#111111', foreground: '#EFEFEF', secondary: '#D95131',
    typeConfig: { text: 'KAIRO\nTEMPO', layoutMode: 'stack', glyphMotion: 'bounce', count: 1, size: 158, stagger: 0.14, intensity: 0.8 },
  },
  {
    id: 'kp-pendulum-note',
    name: 'Pendulum Index',
    family: 'per-glyph',
    tags: ['sway', 'minimal', 'light'],
    description: 'Quiet light-paper composition with pivot-swaying letterforms.',
    width: 1080, height: 1350, background: '#F5F5F2', foreground: '#171717', secondary: '#C03F21',
    typeConfig: { text: 'QUIET\nSWING', layoutMode: 'stack', glyphMotion: 'sway', count: 1, size: 146, stagger: 0.18, intensity: 0.7 },
  },
  {
    id: 'kp-cipher-terminal',
    name: 'Cipher Signal',
    family: 'per-glyph',
    tags: ['cipher', 'mono', 'tech'],
    description: 'Deterministic character scramble settling onto clean text.',
    width: 1920, height: 1080, background: '#0E0F10', foreground: '#E8ECEF', secondary: '#D95131',
    typeConfig: { text: 'DECODE 04', fontId: 'ibm-plex-mono', fontFamily: '"IBM Plex Mono", monospace', layoutMode: 'stack', glyphMotion: 'cipher', count: 1, size: 140, tracking: 8 },
    backgroundVariant: 'grid',
  },
  {
    id: 'kp-coin-flip',
    name: 'Brass Flip',
    family: 'per-glyph',
    tags: ['flip', '3d', 'gold'],
    description: 'Foreshortened coin-flip wave in warm brass tones.',
    width: 1080, height: 1080, background: '#141210', foreground: '#EBD9B5', secondary: '#C96D36',
    typeConfig: { text: 'ROTATE', layoutMode: 'stack', glyphMotion: 'flip', count: 1, size: 152, stagger: 0.12 },
  },
  {
    id: 'kp-signal-tear',
    name: 'Signal Tear',
    family: 'per-glyph',
    tags: ['glitch', 'rgb', 'motion'],
    description: 'Intermittent horizontal glyph shear with RGB channel split.',
    width: 1920, height: 1080, background: '#0B0B0D', foreground: '#F2F2F2', secondary: '#D95131',
    typeConfig: { text: 'SIGNAL\nFAULT', layoutMode: 'stack', glyphMotion: 'glitch', count: 1, size: 162, intensity: 0.9 },
  },
  {
    id: 'kp-travel-wave',
    name: 'Harmonic Baseline',
    family: 'per-glyph',
    tags: ['wave', 'loop', 'sans'],
    description: 'Smooth phase-shifted sinusoidal baseline wave.',
    width: 1080, height: 1080, background: '#10141A', foreground: '#D6E4EE', secondary: '#D95131',
    typeConfig: { text: 'RESONATE', fontId: 'space-grotesk', fontFamily: '"Space Grotesk", sans-serif', layoutMode: 'stack', glyphMotion: 'wave', count: 1, size: 126, stagger: 0.12 },
  },

  // Kinetic layouts (8)
  {
    id: 'kp-solar-halo',
    name: 'Solar Halo',
    family: 'kinetic-layout',
    tags: ['ring', 'radial', 'loop'],
    description: 'Perspective-tilted spinning halo of serif characters.',
    width: 1080, height: 1080, background: '#111111', foreground: '#EFEFEF', secondary: '#D95131',
    typeConfig: { text: 'PERPETUAL ORBIT · ', layoutMode: 'persp-ring', size: 84, spacing: 68, count: 1 },
  },
  {
    id: 'kp-latitude-globe',
    name: 'Latitude Globe',
    family: 'kinetic-layout',
    tags: ['globe', '3d', 'sphere'],
    description: 'Rotating spherical wireframe wrapped in latitude text bands.',
    width: 1080, height: 1080, background: '#0C1014', foreground: '#E2E9EE', secondary: '#D95131',
    typeConfig: { text: 'KAIRO STUDIO WORLDWIDE ', fontId: 'ibm-plex-mono', fontFamily: '"IBM Plex Mono", monospace', layoutMode: 'globe', size: 78 },
  },
  {
    id: 'kp-mobius-band',
    name: 'Möbius Ribbon',
    family: 'kinetic-layout',
    tags: ['mobius', '3d', 'knot'],
    description: 'Single-sided half-twisted typographic loop rotating in depth.',
    width: 1080, height: 1080, background: '#151210', foreground: '#EFE3D1', secondary: '#C94E30',
    typeConfig: { text: 'CONTINUOUS LOOP · ', layoutMode: 'mobius', size: 86 },
  },
  {
    id: 'kp-depth-tunnel',
    name: 'Depth Tunnel',
    family: 'kinetic-layout',
    tags: ['tunnel', 'zoom', 'loop'],
    description: 'Receding concentric echo tunnel rushing smoothly into depth.',
    width: 1080, height: 1920, background: '#0D0D0F', foreground: '#EFEFEF', secondary: '#D95131',
    typeConfig: { text: 'FORWARD', layoutMode: 'tunnel', count: 8, size: 120, stroke: true, fill: false, strokeWidth: 2 },
  },
  {
    id: 'kp-counter-cols',
    name: 'Counter Columns',
    family: 'kinetic-layout',
    tags: ['columns', 'vertical', 'poster'],
    description: 'Alternating vertical ticker columns in poster proportions.',
    width: 1080, height: 1350, background: '#F5F5F2', foreground: '#171717', secondary: '#C03F21',
    typeConfig: { text: 'ARCHIVE', fontId: 'space-grotesk', fontFamily: '"Space Grotesk", sans-serif', layoutMode: 'columns', count: 5, size: 96 },
  },
  {
    id: 'kp-signal-marquee',
    name: 'Signal Marquee',
    family: 'kinetic-layout',
    tags: ['marquee', 'skew', 'ticker'],
    description: 'Skewed counter-scrolling typographic ticker bands.',
    width: 1920, height: 1080, background: '#111111', foreground: '#EFEFEF', secondary: '#D95131',
    typeConfig: { text: 'LIVE TYPE', layoutMode: 'marquee', count: 6, size: 112, separator: '  —  ' },
  },
  {
    id: 'kp-torus-knot',
    name: 'Trefoil Knot',
    family: 'kinetic-layout',
    tags: ['knot', '3d', 'sculpture'],
    description: 'Parametric 3D trefoil ribbon stitched from glyph points.',
    width: 1080, height: 1080, background: '#101214', foreground: '#EAE4DA', secondary: '#D95131',
    typeConfig: { text: 'ENTANGLED ', layoutMode: 'knot', size: 84 },
  },
  {
    id: 'kp-paradox-tri',
    name: 'Paradox Truss',
    family: 'kinetic-layout',
    tags: ['triangle', 'isometric', 'geometric'],
    description: 'Impossible-triangle typographic truss cycling seamlessly.',
    width: 1080, height: 1080, background: '#121213', foreground: '#EFEFEF', secondary: '#D95131',
    typeConfig: { text: 'IMPOSSIBLE', fontId: 'space-grotesk', fontFamily: '"Space Grotesk", sans-serif', layoutMode: 'impossible', size: 96 },
  },

  // Glyph particles (5)
  {
    id: 'kp-mask-scatter',
    name: 'Dust Assembly',
    family: 'glyph-particle',
    tags: ['particles', 'scatter', 'pointer'],
    description: 'Seeded glyph mask particles dispersing and reforming on cycle.',
    width: 1080, height: 1080, background: '#0E0E10', foreground: '#EFECE6', secondary: '#D95131',
    typeConfig: { text: 'FORM', layoutMode: 'stack', particleMode: 'scatter', particleDensity: 6, particleSize: 3.5, particleGlow: 0.3, size: 210, pointerForce: 'repel' },
  },
  {
    id: 'kp-orbit-vortex',
    name: 'Vortex Ink',
    family: 'glyph-particle',
    tags: ['particles', 'vortex', 'swirl'],
    description: 'Swirling orbital field binding sampled letterform dots.',
    width: 1080, height: 1080, background: '#0A0E12', foreground: '#CFE3EE', secondary: '#D95131',
    typeConfig: { text: 'SPIN', layoutMode: 'stack', particleMode: 'vortex', particleDensity: 6, particleSize: 3, size: 220, pointerForce: 'vortex' },
  },
  {
    id: 'kp-thermal-embers',
    name: 'Ash & Ember',
    family: 'glyph-particle',
    tags: ['ember', 'fire', 'particles'],
    description: 'Glowing thermal sparks lifting off heated letter contours.',
    width: 1080, height: 1080, background: '#110D0C', foreground: '#FFE099', secondary: '#E85320',
    typeConfig: { text: 'IGNITE', layoutMode: 'stack', particleMode: 'ember', particleDensity: 6, particleSize: 3.2, particleGlow: 0.85, size: 175 },
  },
  {
    id: 'kp-ink-drip',
    name: 'Capillary Drip',
    family: 'glyph-particle',
    tags: ['drip', 'square', 'ink'],
    description: 'Gravity-pulled square ink droplets weeping off glyphs.',
    width: 1080, height: 1350, background: '#F5F5F2', foreground: '#171717', secondary: '#C03F21',
    typeConfig: { text: 'DRIP', layoutMode: 'stack', particleMode: 'drip', particleShape: 'square', particleDensity: 6, particleSize: 4, size: 210 },
  },
  {
    id: 'kp-curl-wind',
    name: 'Drift Field',
    family: 'glyph-particle',
    tags: ['wind', 'field', 'particles'],
    description: 'Time-varying curl advection across dense glyph points.',
    width: 1920, height: 1080, background: '#101214', foreground: '#E8DFD0', secondary: '#5585A8',
    typeConfig: { text: 'CURRENT', layoutMode: 'stack', particleMode: 'wind', particleDensity: 6, particleSize: 3, size: 185 },
  },

  // Type materials (6)
  {
    id: 'kp-quicksilver',
    name: 'Quicksilver',
    family: 'type-material',
    tags: ['metal', 'liquid', 'chrome'],
    description: 'Liquid mercury specular sheen with animated slice ripples.',
    width: 1080, height: 1080, background: '#0E0F11', foreground: '#EFEFEF', secondary: '#808896',
    typeConfig: { text: 'LIQUID\nMETAL', layoutMode: 'stack', glyphMotion: 'none', materialMode: 'liquid-metal', count: 1, size: 175 },
  },
  {
    id: 'kp-kintsugi',
    name: 'Kintsugi Glaze',
    family: 'type-material',
    tags: ['ceramic', 'gold', 'cracked'],
    description: 'Matte ceramic body mended with metallic gold crack seams.',
    width: 1080, height: 1080, background: '#181614', foreground: '#EFEAE0', secondary: '#D4A644',
    typeConfig: { text: 'MEND', layoutMode: 'stack', glyphMotion: 'none', materialMode: 'ceramic', count: 1, size: 215 },
  },
  {
    id: 'kp-rime-frost',
    name: 'Rime Frost',
    family: 'type-material',
    tags: ['ice', 'frost', 'fracture'],
    description: 'Translucent glacial gradient laced with fracture veins.',
    width: 1080, height: 1080, background: '#091118', foreground: '#DFF5FF', secondary: '#2E7DA6',
    typeConfig: { text: 'FROST', layoutMode: 'stack', glyphMotion: 'none', materialMode: 'ice', count: 1, size: 200 },
  },
  {
    id: 'kp-wind-banner',
    name: 'Wind Banner',
    family: 'type-material',
    tags: ['cloth', 'fabric', 'wind'],
    description: 'Waving textile banner responsive to pointer grab.',
    width: 1920, height: 1080, background: '#161412', foreground: '#EFE5D6', secondary: '#C94E30',
    typeConfig: { text: 'FLAGSHIP', layoutMode: 'stack', glyphMotion: 'none', materialMode: 'cloth', count: 1, size: 180 },
  },
  {
    id: 'kp-thermal-bloom',
    name: 'Thermal Bloom',
    family: 'type-material',
    tags: ['thermal', 'infrared', 'blur'],
    description: 'Infrared heat-map diffusion softening letter contours.',
    width: 1080, height: 1080, background: '#0B0614', foreground: '#FFF6BF', secondary: '#D92F2B',
    typeConfig: { text: 'HEAT', layoutMode: 'stack', glyphMotion: 'none', materialMode: 'thermal', count: 1, size: 235 },
  },
  {
    id: 'kp-arc-discharge',
    name: 'Arc Discharge',
    family: 'type-material',
    tags: ['lightning', 'electric', 'glow'],
    description: 'Animated plasma arcs snapping around crisp letterforms.',
    width: 1080, height: 1080, background: '#07090D', foreground: '#E8F4FF', secondary: '#6DC4FF',
    typeConfig: { text: 'VOLT', layoutMode: 'stack', glyphMotion: 'none', materialMode: 'lightning', count: 1, size: 220 },
  },

  // Canvas effects / adjustment layers (4)
  {
    id: 'kp-ascii-study',
    name: 'ASCII Plate',
    family: 'canvas-effect',
    tags: ['ascii', 'mono', 'adjustment'],
    description: 'Whole-scene ASCII luminance mosaic layered over live type.',
    width: 1080, height: 1080, background: '#0B0B0B', foreground: '#EFEFEF', secondary: '#D95131',
    typeConfig: { text: 'ECHO', layoutMode: 'echo', count: 6, size: 185 },
    adjustmentVariant: 'ascii', adjustmentAmount: 0.42,
  },
  {
    id: 'kp-thermal-plate',
    name: 'CRT Scan Plate',
    family: 'canvas-effect',
    tags: ['crt', 'scanlines', 'retro'],
    description: 'Phosphor scanline and subtle lens roll over kinetic rings.',
    width: 1920, height: 1080, background: '#101012', foreground: '#EFEFEF', secondary: '#D95131',
    typeConfig: { text: 'CHANNEL 09 · ', layoutMode: 'marquee', count: 5, size: 108 },
    adjustmentVariant: 'scanlines', adjustmentAmount: 0.72,
  },
  {
    id: 'kp-prism-glass',
    name: 'Prism Shift',
    family: 'canvas-effect',
    tags: ['prism', 'refraction', 'chroma'],
    description: 'Spectral horizontal refraction across high-contrast serif type.',
    width: 1080, height: 1080, background: '#0F1012', foreground: '#FFFFFF', secondary: '#D95131',
    typeConfig: { text: 'PRISM\nSTUDY', layoutMode: 'stack', glyphMotion: 'pulse', count: 1, size: 170 },
    adjustmentVariant: 'prism', adjustmentAmount: 0.55,
  },
  {
    id: 'kp-knit-poster',
    name: 'Knit Raster',
    family: 'canvas-effect',
    tags: ['knit', 'textile', 'halftone'],
    description: 'Woven V-stitch textile rasterization applied below-only.',
    width: 1080, height: 1350, background: '#161311', foreground: '#F2E5D0', secondary: '#D95131',
    typeConfig: { text: 'WEAVE', layoutMode: 'stack', glyphMotion: 'wave', count: 1, size: 190 },
    adjustmentVariant: 'knit', adjustmentAmount: 0.48,
  },

  // Scene objects (3)
  {
    id: 'kp-saturn-title',
    name: 'Ringed Orbit',
    family: 'scene-object',
    tags: ['planet', 'space', 'rings'],
    description: 'Ringed procedural planet framed with quiet tracking type.',
    width: 1080, height: 1080, background: '#0B0C10', foreground: '#EFE7DA', secondary: '#D95131',
    objectVariant: 'planet',
    typeConfig: { text: 'SATURNIAN', layoutMode: 'flat-ring', size: 68, spacing: 118 },
  },
  {
    id: 'kp-grav-lens',
    name: 'Event Horizon',
    family: 'scene-object',
    tags: ['blackhole', 'lens', 'space'],
    description: 'Accretion disk gravitational lens behind kinetic caption.',
    width: 1920, height: 1080, background: '#060608', foreground: '#F0ECE2', secondary: '#D95131',
    objectVariant: 'grav-lens',
    typeConfig: { text: 'HORIZON', layoutMode: 'stack', glyphMotion: 'pulse', count: 1, size: 130 },
  },
  {
    id: 'kp-disco-study',
    name: 'Mirror Sphere',
    family: 'scene-object',
    tags: ['disco', 'mirror', 'glint'],
    description: 'Faceted rotating mirror sphere casting glints across the frame.',
    width: 1080, height: 1080, background: '#0E0E10', foreground: '#EDEDED', secondary: '#B4B8C4',
    objectVariant: 'disco',
    typeConfig: { text: 'NOCTURNE', layoutMode: 'ribbon', size: 68, count: 4, amplitude: 90 },
  },

  // Backgrounds (4)
  {
    id: 'kp-ocean-title',
    name: 'Swell Horizon',
    family: 'background',
    tags: ['ocean', 'terrain', 'landscape'],
    description: 'Rolling 3D particle ocean field beneath calm display type.',
    width: 1920, height: 1080, background: '#071018', foreground: '#DCEEF5', secondary: '#4583A8',
    backgroundVariant: 'ocean',
    typeConfig: { text: 'PACIFIC', layoutMode: 'stack', glyphMotion: 'wave', count: 1, size: 155, intensity: 0.4 },
  },
  {
    id: 'kp-desert-ridge',
    name: 'Dune Relief',
    family: 'background',
    tags: ['desert', 'sand', 'warm'],
    description: 'Wind-sculpted dune particle landscape in ochre tones.',
    width: 1080, height: 1350, background: '#14100D', foreground: '#F0E3CC', secondary: '#C98952',
    backgroundVariant: 'desert',
    typeConfig: { text: 'DUNE\n04', layoutMode: 'stack', glyphMotion: 'sway', count: 1, size: 165, intensity: 0.45 },
  },
  {
    id: 'kp-constellation',
    name: 'Star Atlas',
    family: 'background',
    tags: ['stars', 'constellation', 'night'],
    description: 'Deep linked constellation field behind serif title.',
    width: 1080, height: 1080, background: '#0A0D14', foreground: '#E8ECF2', secondary: '#D95131',
    backgroundVariant: 'stars',
    typeConfig: { text: 'ATLAS', layoutMode: 'stack', glyphMotion: 'pulse', count: 1, size: 175, intensity: 0.35 },
  },
  {
    id: 'kp-mesh-editorial',
    name: 'Chroma Wash',
    family: 'background',
    tags: ['mesh', 'gradient', 'color'],
    description: 'Animated organic color mesh backing crisp grotesque type.',
    width: 1080, height: 1350, background: '#111111', foreground: '#FFFFFF', secondary: '#D95131',
    backgroundVariant: 'mesh',
    typeConfig: { text: 'KAIRO\n2027', fontId: 'space-grotesk', fontFamily: '"Space Grotesk", sans-serif', layoutMode: 'stack', glyphMotion: 'intro', count: 1, size: 175 },
  },
];

/** Build an editable multi-layer v3 Scene from any KAIRO preset. */
export function instantiatePresetScene(preset: KairoPreset): Scene {
  const scene = createScene('TYPE', {
    name: preset.name,
    width: preset.width,
    height: preset.height,
    patch: {
      text: (preset.typeConfig.text ?? 'KAIRO').slice(0, 32),
      foreground: preset.foreground,
      secondary: preset.secondary,
      background: preset.background,
    },
  });
  scene.background = preset.background;

  const layers = [];
  if (preset.backgroundVariant) {
    const bg = createLayer('FORM', { background: preset.background, secondary: preset.secondary, foreground: preset.foreground }, 'Backdrop');
    bg.kind = 'background';
    bg.backgroundVariant = preset.backgroundVariant;
    layers.push(bg);
  }
  if (preset.objectVariant) {
    const obj = createLayer('FORM', { background: preset.background, secondary: preset.secondary, foreground: preset.foreground, size: 95 }, 'Object');
    obj.kind = 'shape';
    obj.objectVariant = preset.objectVariant;
    layers.push(obj);
  }

  const typeLayer = createLayer(
    'TYPE',
    {
      text: (preset.typeConfig.text ?? 'KAIRO').slice(0, 32),
      foreground: preset.foreground,
      secondary: preset.secondary,
      background: preset.background,
      transparent: true,
    },
    preset.name
  );
  typeLayer.kind = 'type';
  typeLayer.typeConfig = { ...DEFAULT_TYPE_CONFIG, foreground: preset.foreground, secondary: preset.secondary, background: preset.background, ...preset.typeConfig, transparent: true };
  layers.push(typeLayer);

  if (preset.adjustmentVariant) {
    const adj = createLayer('CHROMA', { foreground: preset.foreground, secondary: preset.secondary, background: preset.background }, preset.adjustmentVariant);
    adj.kind = 'adjustment';
    adj.adjustmentVariant = preset.adjustmentVariant;
    adj.adjustmentAmount = preset.adjustmentAmount ?? 0.5;
    layers.push(adj);
  }

  scene.id = makeId('scn');
  scene.layers = layers;
  scene.activeLayerId = typeLayer.id;
  return scene;
}
