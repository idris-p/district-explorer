import {readFileSync,readdirSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {expect,it,vi} from 'vitest';
import {areaNames,loadRoads,nearestRoad,selectableRoad,tileKey,type Road} from './roads';
import type {BoroughData,CountyData} from '../geography/geography';

const load=(filename:string)=>readFileSync('public/data/'+filename);
it('allows selection only for named roads across Britain without replacing London tiles',async()=>{
 vi.stubGlobal('fetch',async(path:string)=>new Response(new Uint8Array(readFileSync('public'+path))));
 try{
  const sites:[string,number,number][]=[
   ['Manchester',-2.242,53.48],['Cardiff',-3.178,51.481],['Edinburgh',-3.19,55.951],
   ['Lerwick',-1.145,60.155],['Brighton',-.14,50.823],
  ];
  for(const [name,lng,lat] of sites){
   const key=tileKey(lng,lat);
   const roads=await loadRoads([key]);
   for(const unnamed of [false,true]){
    const road=roads.find(f=>(f.properties.name==='Unnamed road')===unnamed&&
     f.geometry.coordinates.some(line=>line.some(([x,y])=>tileKey(x,y)===key)));
    expect(road?.properties.outsideLondon,name).toBe(true);
    const [x,y]=road!.geometry.coordinates[0][0];
    const map={
     project:([a,b]:number[])=>({x:(a-x)*1e5,y:(y-b)*1e5}),
     unproject:([a,b]:number[])=>({lng:x+a/1e5,lat:y-b/1e5,toArray:()=>[x+a/1e5,y-b/1e5]})
    } as unknown as Parameters<typeof nearestRoad>[0];
    const hit=nearestRoad(map,[road!],{x:0,y:0})!;
    expect(selectableRoad(hit.road)).toBe(!unnamed);
   }
  }
  const london=await loadRoads([tileKey(-.14782,51.45416)]);
  expect(london.some(f=>f.properties.id===4004693&&!f.properties.outsideLondon)).toBe(true);
  expect(london.some(f=>f.properties.outsideLondon)).toBe(false);
 }finally{vi.unstubAllGlobals();}
});
it('returns both boroughs on The Avenue at the shared boundary and the local borough on either side',()=>{
 const boroughs:BoroughData=JSON.parse(load('boroughs.geojson').toString());
 expect(areaNames([-.1478661679,51.4541766434],boroughs)).toBe('Wandsworth');
 expect(areaNames([-.1478203332,51.4541566640],boroughs)).toBe('Lambeth, Wandsworth');
 expect(areaNames([-.1477744984,51.4541366846],boroughs)).toBe('Lambeth');
 const city:[number,number]=[-.091,51.515];
 const counties:CountyData=JSON.parse(load('counties.geojson').toString());
 expect(areaNames(city,counties)).toBe('City of London');
 expect(areaNames(city,boroughs)).toBe('City of London');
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
 expect(unnamed.some(selectableRoad)).toBe(false);
 expect(new Set(unnamed.map(f=>f.properties.id)).size).toBe(unnamed.length);
 const namesakes=new Set<number>();
 for(const path of readdirSync('public/data/roads')){
  if(!path.endsWith('.gz'))continue;
  for(const f of tile(path.split('.')[0]))if(f.properties.name==='High Street')namesakes.add(f.properties.id);
  if(namesakes.size>1)break;
 }
 expect(namesakes.size).toBeGreaterThan(1);
});
