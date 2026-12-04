import {random,type Params} from './model';
const mix=(a:string,b:string,t:number)=>'#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('');
/** Gray–Scott equations with a nine-point Laplacian and periodic boundaries. */
export function reactionArtwork(p:Params){
 const N=64,L=N*N,rng=random(p.seed);let A=new Float32Array(L).fill(1),B=new Float32Array(L),nextA=new Float32Array(L),nextB=new Float32Array(L);
 const spots=p.reactionMode==='stripes'?7:p.reactionMode==='coral'?12:5;
 for(let i=0;i<spots;i++){const cx=8+Math.floor(rng()*48),cy=8+Math.floor(rng()*48);for(let y=-3;y<=3;y++)for(let x=-3;x<=3;x++){const k=((cy+y+N)%N)*N+(cx+x+N)%N;A[k]=.5;B[k]=.25+rng()*.25}}
 const steps=Math.floor(p.count)*15;
 for(let step=0;step<steps;step++){
  for(let y=0;y<N;y++){const yp=(y+1)%N,ym=(y+N-1)%N;for(let x=0;x<N;x++){const xp=(x+1)%N,xm=(x+N-1)%N,i=y*N+x,lap=(q:Float32Array)=>-q[i]+.2*(q[y*N+xm]+q[y*N+xp]+q[ym*N+x]+q[yp*N+x])+.05*(q[ym*N+xm]+q[ym*N+xp]+q[yp*N+xm]+q[yp*N+xp]);const a=A[i],b=B[i],reaction=a*b*b;nextA[i]=Math.max(0,Math.min(1,a+lap(A)-reaction+p.feed*(1-a)));nextB[i]=Math.max(0,Math.min(1,b+.5*lap(B)+reaction-(p.kill+p.feed)*b));}}
  [A,nextA]=[nextA,A];[B,nextB]=[nextB,B];
 }
 const bins=Array.from({length:16},()=>[] as string[]),cell=1000/N;for(let y=0;y<N;y++)for(let x=0;x<N;x++){const v=Math.min(15,Math.floor(B[y*N+x]*42));bins[v].push(`M${(x*cell).toFixed(2)} ${(y*cell).toFixed(2)}h${cell.toFixed(2)}v${cell.toFixed(2)}h-${cell.toFixed(2)}z`)}
 return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000">${bins.map((b,i)=>`<path fill="${mix(p.background,p.foreground,i/15)}" d="${b.join('')}"/>`).join('')}</svg>`;
}

