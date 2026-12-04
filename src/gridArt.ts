import type {Params} from './model';
export function gridArtwork(p:Params,time:number){
 const n=Math.ceil(Math.sqrt(p.count)), phase=time*Math.PI/5, parts:string[]=[];
 for(let i=0;i<p.count;i++){
  const row=Math.floor(i/n),col=i%n; let x=500+(col-(n-1)/2)*760/n,y=500+(row-(n-1)/2)*760/n;
  if(p.gridMode==='hex'||p.gridMode==='triangle')x+=(row%2)*380/n;
  if(p.gridMode==='radial'){const a=i/p.count*Math.PI*2*Math.max(3,Math.round(n/2)),r=25+Math.sqrt(i/p.count)*390;x=500+Math.cos(a)*r;y=500+Math.sin(a)*r}
  const d=Math.hypot(x-500,y-500)/500, w=Math.sin(d*p.frequency*3-phase), scale=.3+(w+1)*p.amplitude/360;
  const size=Math.max(1,p.size*scale), rotation=w*p.distortion+(p.gridMode==='triangle'&&(row+col)%2?180:0),color=w>0?p.foreground:p.secondary;
  let shape='';
  if(p.gridMode==='square')shape=`<rect x="${-size}" y="${-size}" width="${size*2}" height="${size*2}"/>`;
  else {const sides=p.gridMode==='triangle'?3:6;const pts=Array.from({length:sides},(_,k)=>`${(Math.cos(k*Math.PI*2/sides)*size).toFixed(1)},${(Math.sin(k*Math.PI*2/sides)*size).toFixed(1)}`).join(' ');shape=`<polygon points="${pts}"/>`}
  parts.push(`<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rotation.toFixed(1)})" fill="none" stroke="${color}" stroke-width="1.7" opacity=".85">${shape}</g>`);
 }
 return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000">${p.transparent?'':`<rect width="1000" height="1000" fill="${p.background}"/>`}${parts.join('')}</svg>`;
}
