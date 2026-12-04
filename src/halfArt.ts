import type {Params} from './model';
import {sampleImage,type Raster} from './ditherArt';
export function halfArtwork(p:Params,image:Raster=sampleImage()){
 const {width:w,height:h,data}=image, stride=Math.max(1,Math.round(8-p.frequency/2)), scale=1000/Math.max(w,h), ox=(1000-w*scale)/2,oy=(1000-h*scale)/2,parts:string[]=[];
 for(let y=0;y<h;y+=stride)for(let x=0;x<w;x+=stride){let sum=0,n=0;for(let yy=y;yy<Math.min(h,y+stride);yy++)for(let xx=x;xx<Math.min(w,x+stride);xx++){sum+=data[yy*w+xx];n++}const v=Math.max(0,Math.min(1,(sum/n/255-.5)*(p.amplitude/90)+.5));const r=stride*scale*.5*Math.sqrt(v),cx=ox+(x+stride/2)*scale,cy=oy+(y+stride/2)*scale;
 if(p.halfMode==='dot')parts.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}"/>`);
 else if(p.halfMode==='line')parts.push(`<rect x="${(cx-stride*scale*.48).toFixed(1)}" y="${(cy-r*.5).toFixed(1)}" width="${(stride*scale*.96).toFixed(1)}" height="${r.toFixed(1)}"/>`);
 else parts.push(`<path d="M${cx.toFixed(1)} ${(cy-r).toFixed(1)}l${r.toFixed(1)} ${r.toFixed(1)} -${r.toFixed(1)} ${r.toFixed(1)} -${r.toFixed(1)} -${r.toFixed(1)}z"/>`);
 }
 return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000">${p.transparent?'':`<rect width="1000" height="1000" fill="${p.background}"/>`}<g fill="${p.foreground}">${parts.join('')}</g></svg>`;
}
