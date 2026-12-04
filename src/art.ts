import { Params } from './model';
import {baseArtwork} from './baseArt';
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
/** One vector source for thumbnails, live preview, SVG and PNG exports. */
export function artwork(p:Params,time=0,raster?:Raster){
 if(p.tool==='TYPE') return typeArtwork(p,time);
 if(p.tool==='GRID') return gridArtwork(p,time);
 if(p.tool==='FLOW') return flowArtwork(p,time);
 if(p.tool==='DITHER') return ditherArtwork(p,raster);
 if(p.tool==='HALFTONE') return halfArtwork(p,raster);
 if(p.tool==='DISTORT') return distortArtwork(p,raster);
 if(p.tool==='FRACTAL') return fractalArtwork(p);
 if(p.tool==='VORONOI') return voronoiArtwork(p,time);
 if(p.tool==='SWARM') return swarmArtwork(p,time);
 if(p.tool==='LIQUID') return liquidArtwork(p,time);
 if(p.tool==='REACTION') return reactionArtwork(p);
 if(p.tool==='CHROMA') return chromaArtwork(p,raster);
 return baseArtwork(p,time);
}
