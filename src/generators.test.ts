import {describe,it,expect} from 'vitest';
import {defaults} from './model';
import {artwork} from './art';
describe('new generators',()=>{
 it('escapes text and generates different type arrangements',()=>{const p={...defaults,tool:'TYPE' as const,text:'<test>'};expect(artwork(p)).toContain('&lt;test&gt;');expect(artwork(p)).not.toContain('<test>');expect(artwork(p)).not.toBe(artwork({...p,typeMode:'radial'}))});
 it('generates distinct grid patterns and responds to field frequency',()=>{const p={...defaults,tool:'GRID' as const};expect(artwork(p)).not.toBe(artwork({...p,gridMode:'hex'}));expect(artwork(p)).not.toBe(artwork({...p,frequency:8}))});
 it('integrates repeatable seed-dependent flow trajectories',()=>{const p={...defaults,tool:'FLOW' as const};expect(artwork(p)).toBe(artwork(p));expect(artwork(p)).not.toBe(artwork({...p,seed:123}));expect(artwork(p)).not.toBe(artwork({...p,flowMode:'vortex'}))});
});
