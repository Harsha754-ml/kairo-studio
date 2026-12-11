export type LoopMode = 'loop' | 'once' | 'pingpong';
export function advanceFrame(frame:number, steps:number, end:number, mode:LoopMode, direction:number) {
  const dir = direction < 0 ? -1 : 1;
  if (mode === 'loop') return {frame: ((frame + steps * dir) % (end + 1) + end + 1) % (end + 1), direction:dir, stopped:false};
  if (mode === 'once') { const n=frame+steps*dir; return {frame:Math.max(0,Math.min(end,n)),direction:dir,stopped:dir>0?n>=end:n<=0}; }
  const period=2*end;
  const phase=dir>0?frame:period-frame;
  const pos=((phase+steps)%period+period)%period;
  return {frame:pos<=end?pos:period-pos,direction:pos===0?1:pos>=end?-1:1,stopped:false};
}
export function advanceWorkFrame(frame:number,steps:number,start:number,end:number,mode:LoopMode,direction:number) {
 const bounded=Math.max(start,Math.min(end,frame));const result=advanceFrame(bounded-start,steps,end-start,mode,direction);return {...result,frame:result.frame+start};
}
export function readTransport(): {fps:number;duration:number;loop:LoopMode;rate:number;workStart:number;workEnd:number} {
  const defaults={fps:30,duration:10,loop:'loop' as LoopMode,rate:1,workStart:0,workEnd:10};
  try {const v=JSON.parse(localStorage.getItem('kairo.transport') || '{}');const duration=Number.isFinite(v.duration)&&v.duration>=1&&v.duration<=60?v.duration:defaults.duration;const fps=[24,30,60].includes(v.fps)?v.fps:defaults.fps;const end=Number.isFinite(v.workEnd)&&v.workEnd>=2/fps&&v.workEnd<=duration?v.workEnd:duration;const start=Number.isFinite(v.workStart)&&v.workStart>=0&&v.workStart<=end-2/fps?v.workStart:0;return {fps,duration,loop:['loop','once','pingpong'].includes(v.loop)?v.loop:defaults.loop,rate:[0.5,1,2].includes(v.rate)?v.rate:defaults.rate,workStart:start,workEnd:end};} catch {return defaults;}
}
