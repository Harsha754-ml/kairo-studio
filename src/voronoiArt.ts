import {random,type Params} from './model';
type Point={x:number;y:number};
const mix=(a:string,b:string,t:number)=>'#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('');
/** Construct exact Euclidean Voronoi cells by clipping the canvas against bisector half-planes. */
export function voronoiArtwork(p:Params,time:number){
 const rand=random(p.seed),sites=Array.from({length:Math.floor(p.count)},()=>({x:80+rand()*840,y:80+rand()*840,phase:rand()*Math.PI*2}));const phase=time*Math.PI/5;
 const points=sites.map(s=>({x:s.x+Math.sin(phase+s.phase)*p.distortion*.25,y:s.y+Math.cos(phase+s.phase)*p.distortion*.25}));let out='';
 points.forEach((site,i)=>{let poly:Point[]=[{x:0,y:0},{x:1000,y:0},{x:1000,y:1000},{x:0,y:1000}];for(let j=0;j<points.length&&poly.length;j++){if(i===j)continue;const other=points[j],nx=other.x-site.x,ny=other.y-site.y,k=(other.x**2+other.y**2-site.x**2-site.y**2)/2;const prev=poly;poly=[];for(let a=0;a<prev.length;a++){const A=prev[a],B=prev[(a+1)%prev.length],da=A.x*nx+A.y*ny-k,db=B.x*nx+B.y*ny-k;if(da<=0)poly.push(A);if((da<0&&db>0)||(da>0&&db<0)){const t=da/(da-db);poly.push({x:A.x+(B.x-A.x)*t,y:A.y+(B.y-A.y)*t})}}}
  const color=mix(p.foreground,p.secondary,(i%11)/10),levels=p.cellMode==='rings'?p.layers:1;
  for(let l=0;l<levels;l++){const shrink=p.cellMode==='rings'?1-l/(levels+1)*.82:.97;const pts=poly.map(v=>`${(site.x+(v.x-site.x)*shrink).toFixed(1)},${(site.y+(v.y-site.y)*shrink).toFixed(1)}`).join(' ');out+=`<polygon points="${pts}" fill="${p.cellMode==='mosaic'?color:'none'}" stroke="${color}" stroke-width="${p.cellMode==='mosaic'?3:1.6}" opacity="${p.cellMode==='mosaic'?'.65':'.85'}"/>`}
 });
 return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000">${p.transparent?'':`<rect width="1000" height="1000" fill="${p.background}"/>`}${out}</svg>`;
}
