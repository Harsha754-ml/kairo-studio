import type { Params } from '../model';
import { detectCapabilities } from './capabilities';
import type { LiveEngine } from './types';

export const LIVE_CANVAS_TOOLS = new Set<Params['tool']>([
  'LIQUID',
  'VORONOI',
  'REACTION',
  'SWARM',
  'FRACTAL',
  'CHROMA',
  'FLOW',
  'OPTICS',
  'CAUSTICS',
  'KALEIDO',
  'MORPH',
  'SAND',
]);

export const VECTOR_EXPORT_TOOLS = new Set<Params['tool']>([
  'FORM',
  'WAVE',
  'TYPE',
  'GRID',
  'FLOW',
  'DITHER',
  'HALFTONE',
  'DISTORT',
  'VORONOI',
  'SWARM',
  'LIQUID',
  'REACTION',
  'FRACTAL',
]);

export const INTERACTIVE_TOOLS: Partial<Record<Params['tool'], string>> = {
  LIQUID: 'Drag to inject fluid & dye · Shift for accent ink',
  VORONOI: 'Move pointer to warp nearby cells',
  REACTION: 'Drag to paint live chemical seeds',
  SWARM: 'Move or hold pointer to apply force field',
  FRACTAL: 'Drag in Julia mode to modulate complex constant',
  FLOW: 'Move pointer to stir vector flow',
  OPTICS: 'Move pointer to orbit optical sculpture',
  CAUSTICS: 'Move pointer to radiate ripples',
  MORPH: 'Move pointer to orbit 3D mesh',
  SAND: 'Drag to pour grains · Shift to draw stone shelves',
};

export const PERIODIC_TOOLS = new Set<Params['tool']>([
  'FORM',
  'WAVE',
  'TYPE',
  'GRID',
  'FLOW',
  'VORONOI',
  'OPTICS',
  'CAUSTICS',
  'KALEIDO',
  'MORPH',
  'FRACTAL',
]);

export function hasLiveEngine(tool: Params['tool']): boolean {
  if (!LIVE_CANVAS_TOOLS.has(tool)) return false;
  // WebGL2-only engines fall back cleanly to SVG renderer when WebGL2 is absent.
  const webglOnly: Params['tool'][] = ['OPTICS', 'CAUSTICS', 'KALEIDO', 'CHROMA'];
  if (webglOnly.includes(tool) && !detectCapabilities().webgl2) return false;
  return true;
}

export async function createLiveEngine(tool: Params['tool']): Promise<LiveEngine | null> {
  const caps = detectCapabilities();
  try {
    switch (tool) {
      case 'LIQUID': {
        if (!caps.webgl2) return null;
        const m = await import('./engines/liquidEngine');
        return new m.LiquidEngine();
      }
      case 'VORONOI': {
        if (!caps.webgl2) return null;
        const m = await import('./engines/voronoiEngine');
        return new m.VoronoiEngine();
      }
      case 'REACTION': {
        if (!caps.webgl2) return null;
        const m = await import('./engines/reactionEngine');
        return new m.ReactionEngine();
      }
      case 'FRACTAL': {
        if (!caps.webgl2) return null;
        const m = await import('./engines/fractalEngine');
        return new m.FractalEngine();
      }
      case 'CHROMA': {
        if (!caps.webgl2) return null;
        const m = await import('./engines/chromaEngine');
        return new m.ChromaEngine();
      }
      case 'OPTICS': {
        if (!caps.webgl2) return null;
        const m = await import('./engines/opticsEngine');
        return new m.OpticsEngine();
      }
      case 'CAUSTICS': {
        if (!caps.webgl2) return null;
        const m = await import('./engines/causticsEngine');
        return new m.CausticsEngine();
      }
      case 'KALEIDO': {
        if (!caps.webgl2) return null;
        const m = await import('./engines/kaleidoEngine');
        return new m.KaleidoEngine();
      }
      case 'SWARM': {
        const m = await import('./engines/swarmEngine');
        return new m.SwarmEngine();
      }
      case 'FLOW': {
        const m = await import('./engines/flowEngine');
        return new m.FlowEngine();
      }
      case 'MORPH': {
        const m = await import('./engines/morphEngine');
        return new m.MorphEngine();
      }
      case 'SAND': {
        const m = await import('./engines/sandEngine');
        return new m.SandEngine();
      }
      default:
        return null;
    }
  } catch {
    return null;
  }
}
