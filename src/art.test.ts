import { describe,it,expect } from 'vitest';
import { defaults, schema, random, presets } from './model';
import { artwork } from './art';
describe('generative foundation',()=>{
 it('repeats seeded sequences',()=>{const a=random(42),b=random(42);expect(Array.from({length:20},()=>a())).toEqual(Array.from({length:20},()=>b()))});
 it('validates bounds and migrates older projects',()=>{expect(schema.safeParse({...defaults,count:9999}).success).toBe(false);expect(schema.safeParse({...defaults,foreground:'url(evil)'}).success).toBe(false);const {waveMode,phase,distortion,...old}=defaults;expect(schema.parse(old).waveMode).toBe('interference')});
 it('produces deterministic vector output',()=>{for(const tool of ['FORM','WAVE'] as const){const p={...defaults,tool};expect(artwork(p,1)===artwork(p,1)).toBe(true);expect(artwork(p,1).includes('<path')).toBe(true);expect(artwork(p,1).includes('<image')).toBe(false)}});
 it('responds to seed and frequency',()=>{const p={...defaults,formMode:'orbit' as const};expect(artwork(p)===artwork({...p,seed:43})).toBe(false);expect(artwork({...defaults,tool:'WAVE'})===artwork({...defaults,tool:'WAVE',frequency:7})).toBe(false)});
 it('provides distinct modes and ten presets per tool',()=>{expect(new Set((['rosette','orbit','weave'] as const).map(formMode=>artwork({...defaults,formMode}))).size).toBe(3);expect(new Set((['interference','sine','cosine','lissajous','polar'] as const).map(waveMode=>artwork({...defaults,tool:'WAVE',waveMode}))).size).toBe(5);for(const tool of ['FORM','WAVE'] as const)expect(presets.filter(x=>x.tool===tool)).toHaveLength(10)});
 it('returns to its first frame at the loop boundary',()=>{for(const formMode of ['rosette','orbit','weave'] as const){const p={...defaults,formMode};expect(artwork(p,10)===artwork(p,0)).toBe(true)}for(const waveMode of ['interference','sine','cosine','lissajous','polar'] as const){const p={...defaults,tool:'WAVE' as const,waveMode};expect(artwork(p,10)===artwork(p,0)).toBe(true)}});
});
