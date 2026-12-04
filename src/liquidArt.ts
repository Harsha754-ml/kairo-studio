import {random,type Params} from './model';
const mix=(a:string,b:string,t:number)=>'#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('');
/** Metaball scalar field. Marching squares extracts actual isolines. */
export function liquidArtwork(p:Params,time:number){
 const rng=random(p.seed),phase=time*Math.PI/5, blobs=Array.from({length:Math.min(12,Math.floor(p.count))},()=>({x:200+rng()*600,y:200+rng()*600,a:rng()*Math.PI*2,r:(.7+rng()*.6)*p.size*2}));
 const moved=blobs.map(b=>({...b,x:b.x+Math.sin(phase+b.a)*p.distortion*1.5,y:b.y+Math.cos(phase+b.a)*p.distortion*1.5}));const N=65, step=1000/N, values=new Float32Array((N+1)*(N+1));
 for(let y=0;y<=N;y++)for(let x=0;x<=N;x++){let v=0;for(const b of moved){const dx=x*step-b.x,dy=y*step-b.y;v+=b.r*b.r/(dx*dx+dy*dy+1)}values[y*(N+1)+x]=v}
 let out='';const levels=p.liquidMode==='solid'?1:p.layers;
 for(let l=0;l<levels;l++){const level=.9+l*.32,color=mix(p.foreground,p.secondary,l/Math.max(1,levels-1));let d='';
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
   const v=[values[y*(N+1)+x],values[y*(N+1)+x+1],values[(y+1)*(N+1)+x+1],values[(y+1)*(N+1)+x]];
   if(p.liquidMode==='solid'){if(v[0]>=level)d+=`M${(x*step).toFixed(1)} ${(y*step).toFixed(1)}h${step.toFixed(1)}v${step.toFixed(1)}h-${step.toFixed(1)}z`;continue}
   const pts:[[number,number],[number,number],[number,number],[number,number]]=[[x*step,y*step],[(x+1)*step,y*step],[(x+1)*step,(y+1)*step],[x*step,(y+1)*step]],cross:[number,number][]=[];
   for(let e=0;e<4;e++){const a=e,b=(e+1)%4;if((v[a]>=level)!==(v[b]>=level)){const t=(level-v[a])/(v[b]-v[a]);cross.push([pts[a][0]+(pts[b][0]-pts[a][0])*t,pts[a][1]+(pts[b][1]-pts[a][1])*t])}}
   for(let k=0;k+1<cross.length;k+=2)d+=`M${cross[k][0].toFixed(1)} ${cross[k][1].toFixed(1)}L${cross[k+1][0].toFixed(1)} ${cross[k+1][1].toFixed(1)}`;
  }
  out+=`<path d="${d}" fill="${p.liquidMode==='solid'?color:'none'}" stroke="${color}" stroke-width="${p.liquidMode==='bands'?4:1.8}" opacity=".85"/>`;
 }
 return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000">${p.transparent?'':`<rect width="1000" height="1000" fill="${p.background}"/>`}${out}</svg>`;
}
