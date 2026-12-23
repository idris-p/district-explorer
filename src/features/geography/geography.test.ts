import type {Polygon,MultiPolygon} from 'geojson';
import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {bounds,clearGroup,londonBoroughs,matches,selectGroup,toggle,validate,validateCounties} from './geography';
import {objectSubgroups} from '../search/ObjectGroup';
import {areaNames} from '../roads/roads';
describe('borough data and interactions',()=>{
 const data=JSON.parse(readFileSync('public/data/boroughs.geojson','utf8'));
 it('groups every English district under its county',()=>{
  const {features}=validate(data);
  const counties=validateCounties(JSON.parse(readFileSync('public/data/counties.geojson','utf8')));
  expect(new Set(features.map(f=>f.properties.county))).toEqual(new Set(counties.features.filter(f=>f.properties.country==='England').map(f=>f.properties.name)));
  expect(londonBoroughs(data)).toHaveLength(32);
  const groups=objectSubgroups(features.map(({properties:{id,name,county}})=>({id,name,area:county,type:'Borough',colour:'red'})));
  expect(groups).toHaveLength(48);
  const members=new Map(groups).get('Greater Manchester')!;
  const ids=members.map(m=>m.id);
  expect(ids).toHaveLength(10);
  expect(members.filter(m=>matches(m.name,'salford')).map(m=>m.name)).toEqual(['Salford']);
  const selected=selectGroup(['E09000011'],ids);
  expect(selected).toHaveLength(11);
  expect(clearGroup(selected,ids)).toEqual(['E09000011']);
  expect(areaNames([-2.24,53.48],data)).toBe('Manchester');
 });
 it('search trims and ignores case',()=>{expect(matches('Hackney',' HACK ')).toBe(true);expect(matches('Camden','hack')).toBe(false);});
 it('toggling preserves other selections',()=>expect(toggle(toggle([], 'Camden'),'Hackney')).toEqual(['Camden','Hackney']));
 it('deselects only the specified borough',()=>expect(toggle(['Camden','Hackney'],'Hackney')).toEqual(['Camden']));
 it('has London geographic bounds',()=>{const b=bounds({features:londonBoroughs(data)});expect(b[0]).toBeGreaterThan(-1);expect(b[2]).toBeLessThan(1);expect(b[1]).toBeGreaterThan(51);expect(b[3]).toBeLessThan(52);});
 it('has finite closed polygon rings',()=>{for(const f of data.features){const polygons=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;for(const polygon of polygons)for(const ring of polygon){expect(ring.length).toBeGreaterThanOrEqual(4);expect(ring[0]).toEqual(ring.at(-1));expect(ring.flat().every(Number.isFinite)).toBe(true);}}});
});

it('locates places across Great Britain in selectable county boundaries',()=>{
 const counties=validateCounties(JSON.parse(readFileSync('public/data/counties.geojson','utf8')));
 for(const [country,count] of Object.entries({England:48,Scotland:32,Wales:22})){
  expect(counties.features.filter(f=>f.properties.country===country)).toHaveLength(count);
 }
 expect(areaNames([-5.05,50.26],counties)).toBe('Cornwall');
 expect(areaNames([-2.24,53.48],counties)).toBe('Greater Manchester');
 expect(areaNames([-3.18,51.48],counties)).toBe('Cardiff');
 expect(areaNames([-3.19,55.95],counties)).toBe('City of Edinburgh');
 expect(areaNames([-1.20,60.15],counties)).toBe('Shetland Islands');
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
 for(const f of londonBoroughs(boroughs))for(const key of edges(f.geometry)){
  if(!exterior.delete(key))exterior.add(key);
 }
 const london=counties.features.find(f=>f.properties.name==='Greater London')!;
 const boundary=new Set(edges(london.geometry));
 expect(exterior.size).toBe(boundary.size);
 expect([...exterior].every(edge=>boundary.has(edge))).toBe(true);
 const missing=new Set(boundary);
 const neighbours=['Berkshire','Buckinghamshire','City of London','Essex','Hertfordshire','Kent','Surrey'];
 for(const f of counties.features.filter(f=>neighbours.includes(f.properties.name))){
  const shared=edges(f.geometry).filter(edge=>boundary.has(edge));
  expect(shared.length,f.properties.name).toBeGreaterThan(0);
  for(const edge of shared)missing.delete(edge);
 }
 expect(missing.size).toBe(0);
});
