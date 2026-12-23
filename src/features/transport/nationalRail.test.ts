import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import type {FeatureCollection,MultiLineString} from 'geojson';
import {validateRailOperators} from './nationalRail';
import {bounds} from '../geography/geography';
import type {Stations} from './stations';

const read=(path:string)=>JSON.parse(readFileSync(path,'utf8'));
it('exports each operator with brand colour and zoom bounds covering all its track',()=>{
 const operators=validateRailOperators(read('public/data/national-rail-index.json'));
 const catalogue=read('data-sources/national-rail-operators.json') as {id:string;name:string;colour:string}[];
 const geo=read('public/data/national-rail.geojson') as FeatureCollection<MultiLineString,{id:string;name:string;colour:string}>;
 expect(operators).toHaveLength(27);
 expect(operators.map(o=>o.id)).not.toContain('national-rail:london-overground');
 expect(operators.map(o=>o.id)).not.toContain('national-rail:elizabeth');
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

it('places scheduled stations near each serving operator’s track',()=>{
 const rail=read('public/data/national-rail.geojson') as FeatureCollection<MultiLineString,{id:string}>;
 const stations=read('public/data/stations.geojson') as Stations;
 for(const {geometry,properties:{id}} of rail.features){
  const grid=new Map<string,number[][]>();
  for(const line of geometry.coordinates)for(const point of line){
   const key=Math.floor(point[0]*100)+','+Math.floor(point[1]*200);
   if(!grid.has(key))grid.set(key,[]);
   grid.get(key)!.push(point);
  }
  for(const station of stations.features){
   if(!station.properties.services.includes(id))continue;
   const [x,y]=station.geometry.coordinates;
   const near=[-1,0,1].some(i=>[-1,0,1].some(j=>
    grid.get((Math.floor(x*100)+i)+','+(Math.floor(y*200)+j))?.some(([a,b])=>
     Math.hypot((a-x)*66000,(b-y)*111200)<350)));
   expect(near,id+' at '+station.properties.name).toBe(true);
  }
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
