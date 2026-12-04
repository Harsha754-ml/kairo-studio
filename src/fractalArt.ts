import type {Params} from './model';
const mix=(a:string,b:string,t:number)=>'#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('');
/** Escape-time iteration in the complex plane with fixed upper bounds. */
export function fractalArtwork(p:Params){
 const width=100, bins=Array.from({length:24},()=>[] as string[]),zoom=Math.max(.2,p.size/32),angle=p.phase*Math.PI/180, cr=.7885*Math.cos(angle),ci=.7885*Math.sin(angle),limit=Math.floor(p.count);
 for(let y=0;y<width;y++)for(let x=0;x<width;x++){
  const re=p.centerX+(x/width-.5)*3.6/zoom,im=p.centerY+(y/width-.5)*3.6/zoom;let zx=p.fractalMode==='julia'?re:0,zy=p.fractalMode==='julia'?im:0;const cx=p.fractalMode==='julia'?cr:re,cy=p.fractalMode==='julia'?ci:im;let i=0;
  while(i<limit&&zx*zx+zy*zy<4){if(p.fractalMode==='ship'){zx=Math.abs(zx);zy=Math.abs(zy)}const next=zx*zx-zy*zy+cx;zy=2*zx*zy+cy;zx=next;i++}
  if(i===limit)continue;const q=Math.min(23,Math.floor(Math.sqrt(i/limit)*23));bins[q].push(`M${x*10} ${y*10}h10v10h-10z`);
 }
 return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000"><rect width="1000" height="1000" fill="${p.background}"/>${bins.map((b,i)=>`<path fill="${mix(p.background,p.foreground,.12+i/26)}" d="${b.join('')}"/>`).join('')}</svg>`;
}
