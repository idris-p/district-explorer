import type {Polygon,MultiPolygon} from 'geojson';
import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {bounds,matches,toggle,validate,validateCounties} from './geography';
describe('borough data and interactions',()=>{
 const data=JSON.parse(readFileSync('public/data/boroughs.geojson','utf8'));
 it('contains each of the 32 London boroughs exactly once',()=>expect(validate(data).features).toHaveLength(32));
 it('search trims and ignores case',()=>{expect(matches('Hackney',' HACK ')).toBe(true);expect(matches('Camden','hack')).toBe(false);});
 it('toggling preserves other selections',()=>expect(toggle(toggle([], 'Camden'),'Hackney')).toEqual(['Camden','Hackney']));
 it('deselects only the specified borough',()=>expect(toggle(['Camden','Hackney'],'Hackney')).toEqual(['Camden']));
 it('has London geographic bounds',()=>{const b=bounds(data);expect(b[0]).toBeGreaterThan(-1);expect(b[2]).toBeLessThan(1);expect(b[1]).toBeGreaterThan(51);expect(b[3]).toBeLessThan(52);});
 it('has finite closed polygon rings',()=>{for(const f of data.features){const polygons=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;for(const polygon of polygons)for(const ring of polygon){expect(ring.length).toBeGreaterThanOrEqual(4);expect(ring[0]).toEqual(ring.at(-1));expect(ring.flat().every(Number.isFinite)).toBe(true);}}});
});

it('uses identical boundary segments for London boroughs and adjoining counties',()=>{
 const boroughs=validate(JSON.parse(readFileSync('public/data/boroughs.geojson','utf8')));
 const counties=validateCounties(JSON.parse(readFileSync('public/data/counties.geojson','utf8')));
 function edges(geometry:Polygon|MultiPolygon){
  const result:string[]=[];
  const rings=geometry.type==='Polygon'?geometry.coordinates:geometry.coordinates.flat();
  for(const ring of rings)for(let i=1;i<ring.length;i++){
   const a=ring[i-1].join(','),b=ring[i].join(',');
   if(a!==b)result.push(a<b?a+'|'+b:b+'|'+a);
  }
  return result;
 }
 const exterior=new Set<string>();
 for(const f of boroughs.features)for(const key of edges(f.geometry)){
  if(!exterior.delete(key))exterior.add(key);
 }
 const london=counties.features.find(f=>f.properties.name==='Greater London')!;
 const boundary=new Set(edges(london.geometry));
 expect(exterior.size).toBe(boundary.size);
 expect([...exterior].every(edge=>boundary.has(edge))).toBe(true);
 const missing=new Set(boundary);
 for(const f of counties.features.filter(f=>f!==london)){
  const shared=edges(f.geometry).filter(edge=>boundary.has(edge));
  expect(shared.length,f.properties.name).toBeGreaterThan(0);
  for(const edge of shared)missing.delete(edge);
 }
 expect(missing.size).toBe(0);
});
