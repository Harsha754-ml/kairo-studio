import {describe,it,expect} from 'vitest';
import {defaults} from './model';
import {applyTracks} from './keyframes';
const frames=[{time:0,value:20},{time:2,value:100}];
describe('numeric animation tracks',()=>{
 it('interpolates without changing the base composition',()=>{const p={...defaults,size:50};expect(applyTracks(p,[{key:'size',ease:'linear',keys:frames}],1).size).toBe(60);expect(p.size).toBe(50)});
 it('holds and eases values',()=>{expect(applyTracks(defaults,[{key:'size',ease:'hold',keys:frames}],1).size).toBe(20);expect(applyTracks(defaults,[{key:'size',ease:'ease-in-out',keys:frames}],0.5).size).toBe(32.5)});
 it('clamps before and after the keyed range',()=>{expect(applyTracks(defaults,[{key:'size',ease:'linear',keys:frames}],-1).size).toBe(20);expect(applyTracks(defaults,[{key:'size',ease:'linear',keys:frames}],3).size).toBe(100)});
});

it('switches a hold track at an intermediate keyframe',()=>{const keys=[{time:0,value:20},{time:1,value:60},{time:2,value:100}];expect(applyTracks(defaults,[{key:'size',ease:'hold',keys}],1).size).toBe(60)});
