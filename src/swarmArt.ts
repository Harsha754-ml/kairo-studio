import {random,type Params} from './model';
type Bird={x:number;y:number;vx:number;vy:number;trail:string[]};
/** Deterministic reset-and-replay boids, using separation, alignment and cohesion. */
export function swarmArtwork(p:Params,time:number){
 const rng=random(p.seed),n=Math.min(80,Math.floor(p.count)),birds:Bird[]=Array.from({length:n},()=>{const a=rng()*Math.PI*2;return{x:100+rng()*800,y:100+rng()*800,vx:Math.cos(a)*3,vy:Math.sin(a)*3,trail:[]}});
 const steps=20+Math.floor(time*3),radius=45+p.amplitude*.6;
 for(let k=0;k<steps;k++){
  const next=birds.map((b,i)=>{let sx=0,sy=0,ax=0,ay=0,cx=0,cy=0,neighbors=0;for(let j=0;j<n;j++){if(i===j)continue;const o=birds[j],dx=o.x-b.x,dy=o.y-b.y,d2=dx*dx+dy*dy;if(d2<radius*radius&&d2>0){neighbors++;ax+=o.vx;ay+=o.vy;cx+=o.x;cy+=o.y;if(d2<1200){sx-=dx/(d2+1);sy-=dy/(d2+1)}}}
   let vx=b.vx,vy=b.vy;if(neighbors){vx+=(ax/neighbors-b.vx)*p.variation/1000+(cx/neighbors-b.x)*.0015;vy+=(ay/neighbors-b.vy)*p.variation/1000+(cy/neighbors-b.y)*.0015}vx+=sx*p.distortion*.12;vy+=sy*p.distortion*.12;
   const dx=500-b.x,dy=500-b.y,d=Math.max(1,Math.hypot(dx,dy));if(p.swarmMode==='orbit'){vx+=-dy/d*.18;vy+=dx/d*.18}else if(p.swarmMode==='disperse'){vx-=dx/d*.12;vy-=dy/d*.12}
   if(b.x<40)vx+=.4;if(b.x>960)vx-=.4;if(b.y<40)vy+=.4;if(b.y>960)vy-=.4;const speed=Math.max(.01,Math.hypot(vx,vy));return{vx:vx/speed*4,vy:vy/speed*4};});
  birds.forEach((b,i)=>{b.trail.push(`${b.x.toFixed(1)},${b.y.toFixed(1)}`);b.vx=next[i].vx;b.vy=next[i].vy;b.x+=b.vx;b.y+=b.vy});
 }
 const out=birds.map((b,i)=>`<polyline points="${b.trail.join(' ')}" fill="none" stroke="${i%3?p.foreground:p.secondary}" stroke-width="1.7" opacity=".75"/><circle cx="${b.x.toFixed(1)}" cy="${b.y.toFixed(1)}" r="2.8" fill="${p.foreground}"/>`).join('');
 return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000">${p.transparent?'':`<rect width="1000" height="1000" fill="${p.background}"/>`}${out}</svg>`;
}
