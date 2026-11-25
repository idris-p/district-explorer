import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {bounds,matches,toggle,validate} from './geography';
describe('borough data and interactions',()=>{
 const data=JSON.parse(readFileSync('public/data/boroughs.geojson','utf8'));
 it('contains every London authority exactly once',()=>expect(validate(data).features).toHaveLength(33));
 it('search trims and ignores case',()=>{expect(matches('Hackney',' HACK ')).toBe(true);expect(matches('Camden','hack')).toBe(false);});
 it('toggling preserves other selections',()=>expect(toggle(toggle([], 'Camden'),'Hackney')).toEqual(['Camden','Hackney']));
 it('deselects only the specified borough',()=>expect(toggle(['Camden','Hackney'],'Hackney')).toEqual(['Camden']));
 it('has London geographic bounds',()=>{const b=bounds(data);expect(b[0]).toBeGreaterThan(-1);expect(b[2]).toBeLessThan(1);expect(b[1]).toBeGreaterThan(51);expect(b[3]).toBeLessThan(52);});
 it('has finite closed polygon rings',()=>{for(const f of data.features){const polygons=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;for(const polygon of polygons)for(const ring of polygon){expect(ring.length).toBeGreaterThanOrEqual(4);expect(ring[0]).toEqual(ring.at(-1));expect(ring.flat().every(Number.isFinite)).toBe(true);}}});
});
