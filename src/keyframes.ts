import {schema,type Params} from './model';
export const animatableKeys=['size','amplitude','frequency','distortion','rotation','variation'] as const;
export type AnimKey=typeof animatableKeys[number];
export type Ease='linear'|'hold'|'ease-in-out';
export type Keyframe={time:number;value:number};
export type Track={key:AnimKey;ease:Ease;keys:Keyframe[]};
export type Tracks=Track[];
const bounds:Record<AnimKey,[number,number]>={size:[2,180],amplitude:[0,180],frequency:[1,12],distortion:[0,100],rotation:[0,360],variation:[0,100]};
export function applyTracks(params:Params,tracks:Tracks,time:number):Params {
 const patch:Partial<Params>={};
 for(const track of tracks){const keys=track.keys;if(!keys.length)continue;let value=keys[0].value;if(time>=keys[keys.length-1].time)value=keys[keys.length-1].value;else if(time>keys[0].time){const i=keys.findIndex(k=>k.time>time);const a=keys[i-1],b=keys[i];let t=(time-a.time)/(b.time-a.time);if(track.ease==='hold')t=0;else if(track.ease==='ease-in-out')t=t*t*(3-2*t);value=a.value+(b.value-a.value)*t}patch[track.key]=value;}
 const checked=schema.safeParse({...params,...patch});return checked.success?checked.data:params;
}
export function readTracks(tool:Params['tool']):Tracks {try{const raw=JSON.parse(localStorage.getItem(`kairo.tracks.${tool}`)||'[]');if(!Array.isArray(raw))return [];const seen=new Set<string>();return raw.slice(0,animatableKeys.length).flatMap(t=>{if(!t||!animatableKeys.includes(t.key)||seen.has(t.key)||!Array.isArray(t.keys))return [];const key=t.key as AnimKey;seen.add(key);const keys:Keyframe[]=t.keys.slice(0,200).filter((k:Keyframe)=>Number.isFinite(k?.time)&&k.time>=0&&k.time<=60&&Number.isFinite(k.value)&&k.value>=bounds[key][0]&&k.value<=bounds[key][1]).sort((a:Keyframe,b:Keyframe)=>a.time-b.time).filter((k:Keyframe,i:number,arr:Keyframe[])=>i===0||k.time>arr[i-1].time);return keys.length?[{key,ease:(['linear','hold','ease-in-out'].includes(t.ease)?t.ease:'linear') as Ease,keys}]:[]})}catch{return []}}
