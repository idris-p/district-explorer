import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import type {FeatureCollection,MultiLineString} from 'geojson';
import {validateRailOperators} from './nationalRail';
import {bounds} from './geography';

const read=(path:string)=>JSON.parse(readFileSync(path,'utf8'));
it('exports each operator with brand colour and zoom bounds covering all its track',()=>{
 const operators=validateRailOperators(read('public/data/national-rail-index.json'));
 const catalogue=read('data-sources/national-rail-operators.json') as {id:string;name:string;colour:string}[];
 const geo=read('public/data/national-rail.geojson') as FeatureCollection<MultiLineString,{id:string;name:string;colour:string}>;
 expect(operators).toHaveLength(14);
 expect(geo.features).toHaveLength(catalogue.length);
 expect(operators.map(o=>o.id)).toEqual(catalogue.map(o=>'national-rail:'+o.id));
 for(const operator of operators){
  const f=geo.features.find(f=>f.properties.id===operator.id)!;
  expect(f.properties).toEqual({id:operator.id,name:operator.name,colour:operator.colour});
  expect(f.geometry.type).toBe('MultiLineString');
  expect(f.geometry.coordinates.every(path=>path.length>=2)).toBe(true);
  expect(bounds({features:[f]})).toEqual(operator.bounds);
 }
});

it('includes long-distance termini, HS1 and both ends of the airport shuttle',()=>{
 const data=read('public/data/national-rail.geojson') as FeatureCollection<MultiLineString,{id:string}>;
 const sites:[string,number,number][]=[
  ['gwr',-5.477,50.209],['emr',.334,53.143],['gwr',-5.532,50.122],['emr',-1.462,53.378],['southeastern',.321,51.443],
  ['luton-dart',-.395,51.872],['luton-dart',-.378,51.879],['heathrow-express',-.489,51.472],
 ];
 for(const [key,x,y] of sites){
  const feature=data.features.find(f=>f.properties.id==='national-rail:'+key)!;
  expect(feature.geometry.coordinates.some(path=>path.some(([lon,lat])=>
   Math.hypot((lon-x)*69000,(lat-y)*111200)<600)),key).toBe(true);
 }
});
