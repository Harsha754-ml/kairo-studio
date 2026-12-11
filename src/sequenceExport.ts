import {applyTracks,type Tracks} from './keyframes';
import {zipSync} from 'fflate';
import {compositionTime,type RangeMode} from './exportTiming';
import type {Params} from './model';
import type {Raster} from './ditherArt';
export async function renderPngSequence(o:{width:number;height:number;fps:number;duration:number;rangeStart:number;rangeEnd:number;rangeMode:RangeMode;params:Params;tracks:Tracks;raster?:Raster;draw:(p:Params,time:number,raster?:Raster)=>string;wrap:(svg:string)=>string;signal:AbortSignal;progress:(current:number,total:number)=>void}){
 const total=Math.max(1,Math.round(o.duration*o.fps));if(total>60||o.width>2048||o.height>2048)throw Error('PNG sequences are limited to 60 frames and 2048 pixels per dimension.');
 const canvas=document.createElement('canvas');canvas.width=o.width;canvas.height=o.height;const ctx=canvas.getContext('2d');if(!ctx)throw Error('Could not create a sequence canvas.');
 const files:Record<string,Uint8Array>={};let bytes=0;
 for(let i=0;i<total;i++){
  if(o.signal.aborted)throw new DOMException('Export cancelled.','AbortError');
  const time=compositionTime(i,o.fps,o.rangeStart,o.rangeEnd,total,o.rangeMode);const svg=o.wrap(o.draw(applyTracks(o.params,o.tracks,time),time*o.params.speed,o.raster));
  const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
  try{const img=new Image();await new Promise<void>((resolve,reject)=>{img.onload=()=>resolve();img.onerror=()=>reject(Error('A sequence frame could not be rendered.'));img.src=url});ctx.clearRect(0,0,o.width,o.height);ctx.drawImage(img,0,0,o.width,o.height)}finally{URL.revokeObjectURL(url)}
  const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('PNG encoding failed.');bytes+=blob.size;if(bytes>80*1024*1024)throw Error('Sequence exceeds the 80 MB in-memory limit. Use fewer frames or a smaller size.');
  files[`frame-${String(i+1).padStart(5,'0')}.png`]=new Uint8Array(await blob.arrayBuffer());o.progress(i+1,total);
 }
 if(o.signal.aborted)throw new DOMException('Export cancelled.','AbortError');
 return new Blob([zipSync(files,{level:0}) as BlobPart],{type:'application/zip'});
}
