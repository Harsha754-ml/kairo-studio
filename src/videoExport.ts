import {applyTracks,type Tracks} from './keyframes';
import {compositionTime,type RangeMode} from './exportTiming';
import type {Params} from './model';
import type {Raster} from './ditherArt';

type Codec='avc'|'vp8'|'vp9';
export async function supportedVideoCodec(format:'mp4'|'webm',width:number,height:number,fps:number):Promise<Codec|null>{
 const {canEncodeVideo,Quality}=await import('mediabunny');
 for(const codec of (format==='mp4'?['avc']:['vp9','vp8']) as Codec[]){
  try{if(await canEncodeVideo(codec,{width,height,frameRate:fps,quality:new Quality({bitrate:4_000_000})}))return codec}catch{/* Browser lacks WebCodecs or configuration is unsupported. */}
 }
 return null;
}
export async function renderVideo(options:{format:'mp4'|'webm';codec:Codec;width:number;height:number;fps:number;duration:number;rangeStart:number;rangeEnd:number;rangeMode:RangeMode;bitrate:number;params:Params;tracks:Tracks;raster?:Raster;draw:(p:Params,time:number,raster?:Raster)=>string;wrap:(svg:string)=>string;signal:AbortSignal;progress:(current:number,total:number)=>void}){
 const {format,codec,width,height,fps,duration,rangeStart,rangeEnd,rangeMode,bitrate,params,tracks,raster,draw,wrap,signal,progress}=options;
 const {BufferTarget,CanvasSource,Output,Mp4OutputFormat,WebMOutputFormat,Quality}=await import('mediabunny');
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('Unable to create the video canvas.');
 const target=new BufferTarget();const output=new Output({format:format==='mp4'?new Mp4OutputFormat():new WebMOutputFormat(),target});
 const source=new CanvasSource(canvas,{codec,quality:new Quality({bitrate})});output.addVideoTrack(source,{frameRate:fps});
 const total=Math.max(1,Math.round(duration*fps));
 try{
  await output.start();
  for(let i=0;i<total;i++){
   if(signal.aborted)throw new DOMException('Export cancelled.','AbortError');
   const time=compositionTime(i,fps,rangeStart,rangeEnd,total,rangeMode);const evaluated=applyTracks(params,tracks,time);const svg=wrap(draw(evaluated,time*(evaluated.speed??1),raster));
   const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
   try{const image=new Image();await new Promise<void>((resolve,reject)=>{image.onload=()=>resolve();image.onerror=()=>reject(Error('A video frame could not be rendered.'));image.src=url});ctx.drawImage(image,0,0,width,height)}finally{URL.revokeObjectURL(url)}
   if(signal.aborted)throw new DOMException('Export cancelled.','AbortError');
   await source.add(i/fps,1/fps);progress(i+1,total);
  }
  if(signal.aborted)throw new DOMException('Export cancelled.','AbortError');
  await output.finalize();if(!target.buffer)throw Error('The video encoder produced no output.');
  return new Blob([target.buffer],{type:format==='mp4'?'video/mp4':'video/webm'});
 }catch(e){if(output.state!=='finalized'&&output.state!=='canceled')await output.cancel().catch(()=>{});throw e}
}
