export type RangeMode = 'repeat'|'pingpong'|'freeze'|'stretch';
/** Map an output frame to a composition time without duplicating a repeat endpoint. */
export function compositionTime(frame:number,fps:number,start:number,end:number,outputFrames:number,mode:RangeMode):number {
 const elapsed=frame/fps, length=end-start;
 if (mode==='stretch') return start+length*frame/outputFrames;
 if (mode==='repeat') return start+(elapsed%length);
 if (mode==='pingpong') {const phase=elapsed%(2*length);return start+(phase<=length?phase:2*length-phase)}
 return Math.min(start+elapsed,Math.max(start,end-1/fps));
}
