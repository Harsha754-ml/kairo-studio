import {describe,it,expect} from 'vitest';
import {tools,routeFor} from './registry';
describe('instrument registry',()=>{
 it('has a unique base-aware route and cached preview for every tool',()=>{expect(new Set(tools.map(t=>t.id)).size).toBe(tools.length);for(const t of tools){expect(routeFor(t.id)).toBe(`${import.meta.env.BASE_URL}#/tools/${t.id.toLowerCase()}`);expect(t.preview).toBe(`${import.meta.env.BASE_URL}previews/${t.id.toLowerCase()}.${t.id==='CHROMA'?'png':'svg'}`)}});
});
