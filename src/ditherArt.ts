import type {Params} from './model';
export type Raster={width:number;height:number;data:Uint8Array};
const bayer=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
export function sampleImage():Raster{const width=72,height=72,data=new Uint8Array(width*height);for(let y=0;y<height;y++)for(let x=0;x<width;x++){const a=(x-36)/36,b=(y-36)/36;const sun=Math.exp(-((a+.3)**2+(b+.3)**2)*8);const hill=Math.sin(a*5)*.15+b*.7;data[y*width+x]=Math.max(0,Math.min(255,130+sun*125-hill*100))}return{width,height,data}}
export function ditherArtwork(p:Params,image:Raster=sampleImage()){
 const {width:w,height:h}=image,values=Float32Array.from(image.data),threshold=p.amplitude/180*255, marks:string[]=[];const scale=1000/Math.max(w,h),ox=(1000-w*scale)/2,oy=(1000-h*scale)/2;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x,old=values[i],limit=p.ditherMode==='ordered'?threshold+(bayer[(y%4)*4+x%4]/16-.5)*100:threshold;
  const v=old>=limit?255:0;if(v)marks.push(`M${(ox+x*scale).toFixed(2)} ${(oy+y*scale).toFixed(2)}h${scale.toFixed(2)}v${scale.toFixed(2)}h-${scale.toFixed(2)}z`);
  if(p.ditherMode==='diffusion'){const error=old-v;const add=(xx:number,yy:number,f:number)=>{if(xx>=0&&xx<w&&yy<h)values[yy*w+xx]+=error*f};add(x+1,y,7/16);add(x-1,y+1,3/16);add(x,y+1,5/16);add(x+1,y+1,1/16)}
 }
 return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000">${p.transparent?'':`<rect width="1000" height="1000" fill="${p.background}"/>`}<path d="${marks.join('')}" fill="${p.foreground}"/></svg>`;
}
