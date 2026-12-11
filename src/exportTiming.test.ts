import {describe,it,expect} from 'vitest';
import {compositionTime} from './exportTiming';
describe('export range timing',()=>{
 it('repeats the requested range without duplicating the endpoint',()=>{expect([0,1,2,3,4].map(n=>compositionTime(n,2,1,2,8,'repeat'))).toEqual([1,1.5,1,1.5,1])});
 it('reflects at range endpoints',()=>{expect([0,1,2,3,4].map(n=>compositionTime(n,2,1,2,8,'pingpong'))).toEqual([1,1.5,2,1.5,1])});
 it('freezes at the last sampled frame',()=>{expect(compositionTime(4,2,1,2,8,'freeze')).toBe(1.5)});
 it('stretches the range across output frames without an extra endpoint frame',()=>{expect([0,1,2,3].map(n=>compositionTime(n,2,1,2,4,'stretch'))).toEqual([1,1.25,1.5,1.75])});
});
