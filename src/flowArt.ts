import {random,type Params} from './model';
/** Deterministically integrate particle positions through a smooth vector field. */
export function flowArtwork(p:Params,time:number){
 const rng=random(p.seed), paths:string[]=[], steps=12+Math.round(p.spacing*.55), phase=time*Math.PI/5, scale=p.frequency/420;
 for(let i=0;i<p.count;i++){
  let x=80+rng()*840,y=80+rng()*840;let d=`M${x.toFixed(1)} ${y.toFixed(1)} `;
  for(let j=0;j<steps;j++){
   const dx=x-500,dy=y-500,dist=Math.max(30,Math.hypot(dx,dy));let vx=0,vy=0;
   if(p.flowMode==='vortex'){vx=-dy/dist;vy=dx/dist}
   else if(p.flowMode==='attractor'){vx=-dx/dist-dy/dist*.4;vy=-dy/dist+dx/dist*.4}
   else { // Curl of a smooth trigonometric scalar field; divergence is zero.
    vx=Math.cos(y*scale+phase)*Math.cos(x*scale*.7);vy=.7*Math.sin(y*scale+phase)*Math.sin(x*scale*.7);
   }
   const curl=p.distortion/100;vx+=Math.sin(y*scale*1.3+phase)*curl*.4;vy+=Math.cos(x*scale*1.2-phase)*curl*.4;
   const norm=Math.max(.15,Math.hypot(vx,vy)), step=1.5+p.amplitude/25;x+=vx/norm*step;y+=vy/norm*step;
   d+=`L${x.toFixed(1)} ${y.toFixed(1)} `;
  }
  paths.push(`<path d="${d}" fill="none" stroke="${i%3?p.foreground:p.secondary}" stroke-width="1.5" stroke-linecap="round" opacity=".68"/>`);
 }
 return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000">${p.transparent?'':`<rect width="1000" height="1000" fill="${p.background}"/>`}${paths.join('')}</svg>`;
}
