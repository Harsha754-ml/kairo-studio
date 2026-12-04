import { Params, random } from './model';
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
const n=(v:number)=>Number(v.toFixed(2));
const mix=(a:string,b:string,t:number)=>'#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('');
const TAU=Math.PI*2;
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
 const rand=random(p.seed), phase=time/10*TAU; let out='';
 const col=(i:number,total:number)=>mix(p.foreground,p.secondary,total<2?0:i/(total-1));
 const path=(d:string,color:string,opacity:number,width=1.4,fill='none')=>`<path d="${d}" fill="${fill}" stroke="${color}" stroke-width="${width}" opacity="${n(opacity)}"/>`;
 if(p.tool==='FORM' && p.formMode==='rosette'){
  const rings=Math.max(1,p.layers), petals=p.symmetry, waviness=p.distortion/100;
  // Nested, phase-shifted harmonic contours: continuous vector paths, not bitmap effects.
  for(let k=0;k<rings*5;k++){
   const q=k/Math.max(1,rings*5-1), base=52+q*250, color=col(k,rings*5);let d='';
   for(let j=0;j<=360;j++){
    const t=j/360*TAU, mod=Math.cos(petals*t+phase+q*3)*(.12+p.size/650)+Math.sin((petals+2)*t-phase+q*4)*waviness*.15;
    const radius=base*(1+mod)+Math.sin(t*3+q*8+phase)*p.variation*.08;
    const angle=t+p.rotation*Math.PI/180+q*.45;
    d+=`${j?'L':'M'}${n(500+Math.cos(angle)*radius)} ${n(500+Math.sin(angle)*radius)} `;
   }out+=path(d+'Z',color,.35+q*.5,1.15);
  }
 }else if(p.tool==='FORM' && p.formMode==='weave'){
  for(let k=0;k<p.layers*4;k++){
   const q=k/Math.max(1,p.layers*4-1),r=125+q*260;let d='';
   for(let j=0;j<=420;j++){
    const t=j/420*TAU, a=t+p.rotation*Math.PI/180;
    const radial=r+Math.sin(t*p.symmetry+q*TAU+phase)*p.size*.75+Math.cos(t*(p.symmetry+p.frequency)-phase)*p.distortion*.38;
    d+=`${j?'L':'M'}${n(500+Math.cos(a)*radial)} ${n(500+Math.sin(a)*radial)} `;
   }out+=path(d+'Z',col(k,p.layers*4),.28+q*.5,1.25);
  }
 }else if(p.tool==='FORM'){
  for(let i=0;i<p.count;i++){
   const a=i/p.count*TAU+phase, r=80+p.spacing*3;let x=500,y=500;
   if(p.distribution==='radial'){x+=Math.cos(a)*r;y+=Math.sin(a)*r}
   else if(p.distribution==='spiral'){const rr=(i/p.count)*r*1.3;x+=Math.cos(a*3)*rr;y+=Math.sin(a*3)*rr}
   else if(p.distribution==='grid'){const cols=Math.ceil(Math.sqrt(p.count));x+=(i%cols-(cols-1)/2)*p.spacing*1.05;y+=(Math.floor(i/cols)-(cols-1)/2)*p.spacing*1.05}
   else if(p.distribution==='noise'){x+=(rand()-.5)*p.spacing*12;y+=(rand()-.5)*p.spacing*12}
   else{const ring=1+Math.floor(i/12),angle=(i%12)/12*TAU+ring*.2;x+=Math.cos(angle)*ring*p.spacing;y+=Math.sin(angle)*ring*p.spacing}
   const size=p.size*(1+(rand()-.5)*p.variation/100),rot=p.rotation+(rand()-.5)*p.variation;const color=col(i,p.count);
   for(let layer=0;layer<p.layers;layer++){
    const sz=size*(.5+layer*.18), op=.32+layer/p.layers*.45;let shape='';
    if(p.shape==='circle')shape=`<circle r="${n(sz)}"/>`;
    if(p.shape==='line')shape=`<path d="M ${n(-sz)} 0 L ${n(sz)} 0"/>`;
    if(p.shape==='curve'){let d='';for(let j=0;j<=80;j++){const t=j/80*TAU;d+=`${j?'L':'M'}${n(Math.sin(3*t)*sz)} ${n(Math.sin(2*t)*sz)} `}shape=`<path d="${d}"/>`}
    if(p.shape==='polygon'||p.shape==='star'){const sides=p.shape==='star'?10:6;const pts=Array.from({length:sides},(_,j)=>{const rr=p.shape==='star'&&j%2?sz*.45:sz;return `${n(Math.cos(j*TAU/sides-Math.PI/2)*rr)},${n(Math.sin(j*TAU/sides-Math.PI/2)*rr)}`}).join(' ');shape=`<polygon points="${pts}"/>`}
    out+=`<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rot+layer*8)})" fill="${p.fill&&layer===0?color:'none'}" stroke="${color}" stroke-width="1.2" opacity="${n(op)}">${shape}</g>`;
   }
  }
 }else{
  const offset=p.phase*Math.PI/180;
  for(let i=0;i<p.count;i++){
   const q=i/Math.max(1,p.count-1),y=155+q*690;let d='';
   for(let j=0;j<=200;j++){
    const t=j/200*TAU, distortion=Math.sin(t*3+i*.1+phase)*p.distortion/100;
    let x=j*1000/200, yy=y;const angle=t*p.frequency+phase+offset+i*.11+distortion;
    if(p.waveMode==='lissajous'){const scale=75+q*305;x=500+Math.sin(t*p.frequency+offset+phase)*scale;yy=500+Math.sin(t*(p.frequency+1)+i*.025+distortion)*(scale*.65+p.amplitude)}
    else if(p.waveMode==='polar'){const radius=35+q*300+Math.sin(angle)*p.amplitude*.55;x=500+Math.cos(t)*radius;yy=500+Math.sin(t)*radius}
    else{const primary=p.waveMode==='cosine'?Math.cos(angle):Math.sin(angle);const harmonic=Math.cos(t*(p.frequency*.5)+i*.17-phase+offset)*p.amplitude*p.variation/200;yy+=primary*p.amplitude+(p.waveMode==='interference'?harmonic:Math.sin(angle*2)*p.amplitude*p.variation/250)}
    d+=`${j?'L':'M'}${n(x)} ${n(yy)} `;
   }
   // Layer count changes color bands and line density without multiplying paths.
   const band=Math.floor(q*Math.max(1,p.layers-1))/Math.max(1,p.layers-1);
   out+=path(d,mix(p.foreground,p.secondary,band),.48+q*.4,1.5);
  }
 }
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" width="1000" height="1000">${p.transparent?'':`<rect width="1000" height="1000" fill="${p.background}"/>`}<g stroke-linecap="round" stroke-linejoin="round" transform="${p.tool==='WAVE'?`rotate(${p.rotation} 500 500)`:''}">${out}</g></svg>`;
}


