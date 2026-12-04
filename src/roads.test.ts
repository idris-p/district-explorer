import {readFileSync,readdirSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {expect,it} from 'vitest';
import {areaNames,tileKey,type Road} from './roads';
import type {BoroughData,CountyData} from './geography';

const load=(filename:string)=>readFileSync('public/data/'+filename);
it('returns both boroughs on The Avenue at the shared boundary and the local borough on either side',()=>{
 const boroughs:BoroughData=JSON.parse(load('boroughs.geojson').toString());
 expect(areaNames([-.1478661679,51.4541766434],boroughs)).toBe('Wandsworth');
 expect(areaNames([-.1478203332,51.4541566640],boroughs)).toBe('Lambeth, Wandsworth');
 expect(areaNames([-.1477744984,51.4541366846],boroughs)).toBe('Lambeth');
 const city:[number,number]=[-.091,51.515];
 const counties:CountyData=JSON.parse(load('counties.geojson').toString());
 expect(areaNames(city,counties)).toBe('City of London');
 expect(areaNames(city,boroughs)).toBe('Unavailable');
});

it('ships complete tile-spanning geometry and distinct IDs for namesakes and unnamed ways',()=>{
 const avenueId=4004693;
 const cells=JSON.parse(load('roads/index.json').toString()) as string[];
 const tile=(key:string):Road[]=>JSON.parse(gunzipSync(load('roads/'+key+'.json.gz')).toString()).features;
 const key=tileKey(-.1478203332,51.4541566640);
 const origin=tile(key);
 const avenue=origin.find(f=>f.properties.id===avenueId)!;
 const crossed=new Set(avenue.geometry.coordinates.flat().map(([x,y])=>tileKey(x,y)));
 expect(crossed.size).toBeGreaterThan(1);
 for(const cell of crossed){
  expect(cells).toContain(cell);
  expect(tile(cell).find(f=>f.properties.id===avenueId)).toEqual(avenue);
 }
 const unnamed=origin.filter(f=>f.properties.name==='Unnamed road');
 expect(unnamed.length).toBeGreaterThan(1);
 expect(new Set(unnamed.map(f=>f.properties.id)).size).toBe(unnamed.length);
 const namesakes=new Set<number>();
 for(const path of readdirSync('public/data/roads')){
  if(!path.endsWith('.gz'))continue;
  for(const f of tile(path.split('.')[0]))if(f.properties.name==='High Street')namesakes.add(f.properties.id);
  if(namesakes.size>1)break;
 }
 expect(namesakes.size).toBeGreaterThan(1);
});
