import type {Params} from './model';
import {sampleImage,type Raster} from './ditherArt';
const color=(a:string,b:string,t:number)=>'#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('');
/** Inverse-map output pixels into a luminance image; colors are quantized for compact SVG. */
export function distortArtwork(p:Params,image:Raster=sampleImage()){
 const {width:w,height:h,data}=image,scale=1000/Math.max(w,h),ox=(1000-w*scale)/2,oy=(1000-h*scale)/2, buckets=Array.from({length:16},()=>[] as string[]);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const nx=(x+.5)/w*2-1,ny=(y+.5)/h*2-1,r=Math.hypot(nx,ny),strength=p.distortion/100;let sx=nx,sy=ny;
  if(p.distortMode==='wave'){sx+=Math.sin(ny*p.frequency*2.5)*strength*.35;sy+=Math.cos(nx*p.frequency*2)*strength*.16}
  else if(p.distortMode==='radial'){const f=1+strength*(r*r-.35);sx*=f;sy*=f}
  else {const angle=strength*3*Math.max(0,1-r),c=Math.cos(angle),s=Math.sin(angle);sx=nx*c-ny*s;sy=nx*s+ny*c}
  const ix=Math.max(0,Math.min(w-1,Math.floor((sx+1)*w/2))),iy=Math.max(0,Math.min(h-1,Math.floor((sy+1)*h/2))),v=Math.min(15,Math.floor(data[iy*w+ix]/16));
  buckets[v].push(`M${(ox+x*scale).toFixed(2)} ${(oy+y*scale).toFixed(2)}h${(scale+.05).toFixed(2)}v${(scale+.05).toFixed(2)}h-${(scale+.05).toFixed(2)}z`);
 }
 const layers=buckets.map((b,i)=>`<path fill="${color(p.background,p.foreground,i/15)}" d="${b.join('')}"/>`).join('');
 return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000"><rect width="1000" height="1000" fill="${p.background}"/>${layers}</svg>`;
}
