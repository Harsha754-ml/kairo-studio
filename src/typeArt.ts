import type {Params} from './model';
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));
export function typeArtwork(p:Params,time:number){
 const t=time*Math.PI/5, text=escape(p.text||' '), num=Math.min(40,p.count), rows=[] as string[];
 for(let i=0;i<num;i++){
  const q=i/Math.max(1,num-1), color=q<.5?p.foreground:p.secondary;
  let x=500,y=500,angle=0;
  if(p.typeMode==='stack'){y=500+(i-(num-1)/2)*p.spacing*1.2;x+=Math.sin(q*6+t)*p.distortion*1.5}
  else if(p.typeMode==='radial'){const a=i/num*Math.PI*2+Math.sin(t)*.25, radius=110+p.spacing*2.4;x+=Math.cos(a)*radius;y+=Math.sin(a)*radius;angle=a*180/Math.PI+90}
  else {x=90+q*820;y=500+Math.sin(q*Math.PI*2*p.frequency+t)*p.amplitude;angle=Math.cos(q*Math.PI*2*p.frequency+t)*p.distortion*.32}
  rows.push(`<text x="0" y="0" font-family="Arial, sans-serif" font-weight="700" font-size="${p.size}" text-anchor="middle" dominant-baseline="central" fill="${p.fill?color:'none'}" stroke="${color}" stroke-width="${p.fill?0:1.5}" opacity="${(.42+q*.55).toFixed(2)}" transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${angle.toFixed(2)})">${text}</text>`);
 }
 return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000">${p.transparent?'':`<rect width="1000" height="1000" fill="${p.background}"/>`}${rows.join('')}</svg>`;
}
