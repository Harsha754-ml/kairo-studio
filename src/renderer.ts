import type { Params } from './model';
import type { Raster } from './ditherArt';

type Renderer = (p: Params, time: number, raster?: Raster) => string;

export async function loadRenderer(tool: Params['tool']): Promise<Renderer> {
  switch (tool) {
    case 'FORM':
    case 'WAVE': {
      const m = await import('./baseArt');
      return m.baseArtwork;
    }
    case 'TYPE': {
      const m = await import('./typeArt');
      return m.typeArtwork;
    }
    case 'GRID': {
      const m = await import('./gridArt');
      return m.gridArtwork;
    }
    case 'FLOW': {
      const m = await import('./flowArt');
      return m.flowArtwork;
    }
    case 'DITHER': {
      const m = await import('./ditherArt');
      return (p, _t, r) => m.ditherArtwork(p, r);
    }
    case 'HALFTONE': {
      const m = await import('./halfArt');
      return (p, _t, r) => m.halfArtwork(p, r);
    }
    case 'DISTORT': {
      const m = await import('./distortArt');
      return (p, _t, r) => m.distortArtwork(p, r);
    }
    case 'FRACTAL': {
      const m = await import('./fractalArt');
      return m.fractalArtwork;
    }
    case 'VORONOI': {
      const m = await import('./voronoiArt');
      return m.voronoiArtwork;
    }
    case 'SWARM': {
      const m = await import('./swarmArt');
      return m.swarmArtwork;
    }
    case 'LIQUID': {
      const m = await import('./liquidArt');
      return m.liquidArtwork;
    }
    case 'REACTION': {
      const m = await import('./reactionArt');
      return m.reactionArtwork;
    }
    case 'CHROMA': {
      const m = await import('./chromaArt');
      return (p, _t, r) => m.chromaArtwork(p, r);
    }
    case 'OPTICS':
    case 'CAUSTICS':
    case 'KALEIDO':
    case 'MORPH':
    case 'SAND': {
      const m = await import('./art');
      return (p, t, r) => m.artwork(p, t, r);
    }
  }
}
