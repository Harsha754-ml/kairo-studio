import {describe,it,expect} from 'vitest';
import {advanceFrame} from './motionClock';
describe('motion clock',()=>{
 it('wraps in both directions',()=>{expect(advanceFrame(9,2,9,'loop',1).frame).toBe(1);expect(advanceFrame(0,1,9,'loop',-1).frame).toBe(9)});
 it('stops at either end for once mode',()=>{expect(advanceFrame(8,3,9,'once',1)).toMatchObject({frame:9,stopped:true});expect(advanceFrame(1,3,9,'once',-1)).toMatchObject({frame:0,stopped:true})});
 it('reflects through multiple ping-pong boundaries',()=>{expect(advanceFrame(8,4,10,'pingpong',1)).toMatchObject({frame:8,direction:-1});expect(advanceFrame(8,44,10,'pingpong',1)).toMatchObject({frame:8,direction:-1})});
});

import {advanceWorkFrame} from './motionClock';
it('loops and reflects inside a nonzero work area',()=>{expect(advanceWorkFrame(29,2,10,29,'loop',1).frame).toBe(11);expect(advanceWorkFrame(29,2,10,29,'pingpong',1)).toMatchObject({frame:27,direction:-1});expect(advanceWorkFrame(10,1,10,29,'once',-1)).toMatchObject({frame:10,stopped:true})});
