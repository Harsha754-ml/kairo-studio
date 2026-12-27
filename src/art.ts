import { random, type Params } from './model';
import { baseArtwork } from './baseArt';
import { chromaArtwork } from './chromaArt';
import { reactionArtwork } from './reactionArt';
import { liquidArtwork } from './liquidArt';
import { swarmArtwork } from './swarmArt';
import { voronoiArtwork } from './voronoiArt';
import { fractalArtwork } from './fractalArt';
import { distortArtwork } from './distortArt';
import { halfArtwork } from './halfArt';
import { ditherArtwork, type Raster } from './ditherArt';
import { flowArtwork } from './flowArt';
import { gridArtwork } from './gridArt';
import { typeArtwork } from './typeArt';

/** Lightweight procedural SVG fallback for new GPU/Canvas2D engines (used when WebGL2 is absent or for static previews). */
function fallbackSvg(p: Params, time = 0): string {
  const phase = (time / 10) * Math.PI * 2;
  const rng = random(p.seed);
  let body = '';
  if (p.tool === 'OPTICS') {
    for (let i = 0; i < 8; i++) {
      const r = 90 + i * 32;
      const op = (0.18 + (i / 8) * 0.55).toFixed(2);
      body += `<ellipse cx="500" cy="500" rx="${r}" ry="${Math.round(r * 0.58)}" transform="rotate(${Math.round(p.rotation + i * 18)} 500 500)" fill="none" stroke="${i % 2 ? p.secondary : p.foreground}" stroke-width="2" opacity="${op}"/>`;
    }
  } else if (p.tool === 'CAUSTICS') {
    for (let i = 0; i < 10; i++) {
      const r = 55 + i * 44;
      body += `<circle cx="${500 + Math.sin(phase) * 30}" cy="${500 + Math.cos(phase) * 20}" r="${r}" fill="none" stroke="${i % 3 ? p.foreground : p.secondary}" stroke-width="1.6" opacity="0.55"/>`;
      body += `<circle cx="${500 - Math.sin(phase) * 30}" cy="${500 - Math.cos(phase) * 20}" r="${r}" fill="none" stroke="${i % 3 ? p.secondary : p.foreground}" stroke-width="1.4" opacity="0.45"/>`;
    }
  } else if (p.tool === 'KALEIDO') {
    const folds = Math.max(3, p.symmetry);
    for (let i = 0; i < folds; i++) {
      const a = (i / folds) * 360 + p.rotation;
      body += `<path d="M500 500 Q 590 360 500 180 Q 410 360 500 500" transform="rotate(${a} 500 500)" fill="none" stroke="${i % 2 ? p.secondary : p.foreground}" stroke-width="1.8" opacity="0.72"/>`;
    }
  } else if (p.tool === 'MORPH') {
    for (let i = 0; i < 18; i++) {
      const q = i / 17;
      let d = '';
      for (let j = 0; j <= 40; j++) {
        const u = j / 40;
        const x = 140 + u * 720;
        const y = 220 + q * 560 + Math.sin(u * Math.PI * p.frequency + q * 3 + phase) * 42;
        d += `${j ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
      }
      body += `<path d="${d}" fill="none" stroke="${i % 4 ? p.foreground : p.secondary}" stroke-width="1.6" opacity="${(0.3 + q * 0.6).toFixed(2)}"/>`;
    }
  } else {
    // SAND fallback strata
    for (let i = 0; i < 240; i++) {
      const x = 100 + rng() * 800;
      const y = 520 + rng() * 380;
      body += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="12" height="12" fill="${i % 3 ? p.foreground : p.secondary}" opacity="0.82"/>`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000">${p.transparent ? '' : `<rect width="1000" height="1000" fill="${p.background}"/>`}${body}</svg>`;
}

/** One vector source for thumbnails, SVG export, unit tests, and non-WebGL2 fallbacks. */
export function artwork(p: Params, time = 0, raster?: Raster) {
  if (p.tool === 'TYPE') return typeArtwork(p, time);
  if (p.tool === 'GRID') return gridArtwork(p, time);
  if (p.tool === 'FLOW') return flowArtwork(p, time);
  if (p.tool === 'DITHER') return ditherArtwork(p, raster);
  if (p.tool === 'HALFTONE') return halfArtwork(p, raster);
  if (p.tool === 'DISTORT') return distortArtwork(p, raster);
  if (p.tool === 'FRACTAL') return fractalArtwork(p);
  if (p.tool === 'VORONOI') return voronoiArtwork(p, time);
  if (p.tool === 'SWARM') return swarmArtwork(p, time);
  if (p.tool === 'LIQUID') return liquidArtwork(p, time);
  if (p.tool === 'REACTION') return reactionArtwork(p);
  if (p.tool === 'CHROMA') return chromaArtwork(p, raster);
  if (p.tool === 'OPTICS' || p.tool === 'CAUSTICS' || p.tool === 'KALEIDO' || p.tool === 'MORPH' || p.tool === 'SAND') {
    return fallbackSvg(p, time);
  }
  return baseArtwork(p, time);
}
