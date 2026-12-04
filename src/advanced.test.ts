import {describe,it,expect} from 'vitest';
import {defaults} from './model';
import {artwork} from './art';
import {ditherArtwork} from './ditherArt';
const raster={width:4,height:4,data:Uint8Array.from([0,40,80,120,160,200,240,255,20,60,100,140,180,220,250,255])};
describe('image and mathematical tools',()=>{
 it('distinguishes ordered, diffusion and threshold dithering',()=>{const p={...defaults,tool:'DITHER' as const};expect(new Set((['ordered','diffusion','threshold'] as const).map(ditherMode=>ditherArtwork({...p,ditherMode},raster))).size).toBe(3)});
 it('generates valid halftone and distortion shapes from image samples',()=>{for(const tool of ['HALFTONE','DISTORT'] as const){const result=artwork({...defaults,tool},0,raster);expect(result).toContain('<svg');expect(result).not.toContain('NaN')}});
 it('reproduces and changes seeded cellular and flock geometry',()=>{for(const tool of ['VORONOI','SWARM','LIQUID'] as const){const p={...defaults,tool,count:6};expect(artwork(p,1)===artwork(p,1)).toBe(true);expect(artwork(p,1)===artwork({...p,seed:12},1)).toBe(false)}});
 it('reproduces finite Gray–Scott output and responds to feed rate',()=>{const p={...defaults,tool:'REACTION' as const,count:10};const result=artwork(p);expect(result.includes('NaN')).toBe(false);expect(result===artwork(p)).toBe(true);expect(result===artwork({...p,feed:.07})).toBe(false)});
 it('distinguishes Mandelbrot and Julia escape-time images',()=>{const p={...defaults,tool:'FRACTAL' as const,count:25};expect(artwork(p)===artwork({...p,fractalMode:'julia'})).toBe(false)});
});
