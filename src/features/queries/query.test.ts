import {describe,it,expect,vi} from 'vitest';
import {sharedStopMarkers,catalogue,memberships,referenceFilter,targetCategories,type Entry} from './query';
import {spatialMatch} from './querySpatial';
import {execute} from './queryExecute';
import type {Geometry,Position} from 'geojson';
import {readFileSync} from 'node:fs';
const ring=(x:number,y:number,n=1)=>[[x,y],[x+n,y],[x+n,y+n],[x,y+n],[x,y]];
function entry(id:string,g:Geometry,category=g.type):Entry {
 return {id,name:id,category,type:'Borough',colour:'black',box:[-10,-10,10,10],kind:g.type.includes('Polygon')?'polygon':g.type.includes('Line')?'line':'point',parts:[g],services:[]};
}
const poly=(x:number,y:number)=>entry('area',{type:'Polygon',coordinates:[ring(x,y)]});
const point=(x:number,y:number)=>entry('point',{type:'Point',coordinates:[x,y]});
const line=(...coords:Position[])=>entry('line',{type:'LineString',coordinates:coords});
const area=poly(0,0);
it('counts endpoints on a region boundary and excludes holes and through journeys',()=>{
 const route=line([-1,.5],[.5,.5],[2,.5]);
 const region=entry('region',{type:'Polygon',coordinates:[ring(0,0),ring(.4,.4,.2)]});
 const match=(...coords:Position[])=>spatialMatch(route,region,'endpoints',coords.map(coordinates=>({type:'Point',coordinates})));
 expect(match([-1,.5],[2,.5])).toBe(false);
 expect(match([.5,.5])).toBe(false);
 expect(match([0,.5])).toBe(true);
 expect(match([2,2],[.8,.8])).toBe(true);
});

it('uses only endpoint datasets and accepts different termini for AND regions',async()=>{
 const load=(file:string)=>JSON.parse(readFileSync('public/data/'+file+'.geojson','utf8'));
 const boroughs=load('boroughs');
 const groups=[
  {title:'Boroughs',objects:boroughs.features.map((f:any)=>({...f.properties,type:'Borough'}))},
  {title:'Bus routes',objects:[{id:'bus:89',name:'89',type:'Bus route' as const,colour:'red'}]},
  {title:'Underground lines',objects:[{id:'tube:victoria',name:'Victoria',type:'Underground line' as const,colour:'blue'}]},
 ];
 const entries=catalogue(groups,[boroughs],[],[]);
 const fetchFile=vi.fn(async(url:string)=>({ok:true,json:async()=>JSON.parse(readFileSync('public'+url,'utf8'))}));
 vi.stubGlobal('fetch',fetchFile);
 try{
  const run=async(category:string,reference:string,second?:string)=>(await execute({category,reference,relation:'endpoints',
   conditions:second?[{operator:'AND',reference:second}]:[]},entries)).ids;
  expect(await run('Bus routes','E09000023','E09000004')).toEqual(['bus:89']);
  expect(await run('Bus routes','E09000011')).toEqual([]);
  expect(await run('Underground lines','E09000022','E09000031')).toEqual(['tube:victoria']);
  expect(await run('TfL modes','E09000033')).toEqual([]);
  expect(entries.get('bus:89')!.parts).toEqual([]);
  expect(fetchFile.mock.calls.flat()).toEqual(['/data/bus-endpoints.geojson','/data/rail-endpoints.geojson']);
 }finally{vi.unstubAllGlobals();}
});

it('covers every rail service including branches without using track section joins',()=>{
 const ids=(file:string):string[]=>JSON.parse(readFileSync('public/data/'+file+'.geojson','utf8')).features.map((f:any)=>f.properties.id);
 const ends=ids('rail-endpoints');
 expect(new Set(ends)).toEqual(new Set(['underground','overground','tfl-modes','national-rail'].flatMap(ids)));
 expect(ends.filter(id=>id==='national-rail:luton-dart')).toHaveLength(2);
 expect(ends.filter(id=>id==='tube:district').length).toBeGreaterThan(2);
});
it('intersects verified service memberships before combining OR branches',async()=>{
 const routes=['a','b','c'].map(id=>({...line([0,0],[1,1]),id}));
 const stations=[['a'],['b'],['b','c'],['a','b','c'],['c']].map((services,i)=>({
  ...point(0,0),id:'station'+i,category:'stations',services
 }));
 const entries=new Map([...routes,...stations].map(o=>[o.id,o]));
 const result=await execute({category:'stations',relation:'served',reference:'a',
  conditions:[{operator:'OR',reference:'b'},{operator:'AND',reference:'c'}]},entries);
 expect(result.ids).toEqual(['station0','station2','station3']);
});
it('offers the requested polygon reference combinations',()=>{
 const types=['County','Borough','Postcode district'] as const;
 const refs=types.map(type=>({...area,type}));
 const allowed=[
  [[],[1,2],[0,1],[1,2]],
  [[0,2],[2],[0,1],[2]],
  [[0,1,2],[0,1],[2],[0,1]]
 ];
 const index=memberships(new Map());
 refs.forEach((target,i)=>['within','overlap','border','contains'].forEach((relation,j)=>{
  const matches=refs.filter(referenceFilter([target],relation,index,target.category));
  expect(matches).toEqual(allowed[i][j].map(k=>refs[k]));
 }));
});
describe('spatial relationships',()=>{
 it('recognises facing postcode edges across narrow gaps and overlaps',()=>{
  const district:Entry={...area,type:'Postcode district'};
  for(const offset of [-1,0,1]){
   const neighbour=poly(1+offset/69000,0);
   expect(spatialMatch(district,neighbour,'border')).toBe(true);
   expect(spatialMatch(neighbour,district,'border')).toBe(true);
  }
  for(const other of [poly(1,1),poly(1+4/69000,0),poly(.5,.5),poly(0,0)]){
   expect(spatialMatch(district,other,'border')).toBe(false);
  }
 });
 it('includes boundary points and excludes polygon holes',()=>{
  const hole=entry('hole',{type:'Polygon',coordinates:[ring(0,0),ring(.2,.2,.2).reverse()]});
  for(const [x,y,inside] of [[0,0,true],[.1,.1,true],[.3,.3,false],[2,2,false]] as const)expect(spatialMatch(point(x,y),hole,'within')).toBe(inside);
 });
 it('requires line interior inside the polygon in either direction',()=>{
  for(const [route,inside] of [[line([-.1,.2],[2,.2]),true],[line([.2,.2],[.3,.3]),true],[line([-1,0],[1,0]),false]] as const){
   expect(spatialMatch(route,area,'passes')).toBe(inside);expect(spatialMatch(area,route,'traversed')).toBe(inside);
  }
 });
 it('distinguishes crossings, shared routes, boundaries and containment',()=>{
  const route=line([0,0],[1,1]);expect(spatialMatch(route,line([0,1],[1,0]),'intersects')).toBe(true);
  for(const relation of ['shareRoad','shareTrack']){
   expect(spatialMatch(route,line([0,1],[1,0]),relation)).toBe(false);
   expect(spatialMatch(route,route,relation)).toBe(true);
  }
  expect(spatialMatch(area,poly(1,0),'border')).toBe(true);expect(spatialMatch(area,poly(1,1),'border')).toBe(false);
  expect(spatialMatch(area,poly(.5,.5),'overlap')).toBe(true);
  const small=entry('small',{type:'MultiPolygon',coordinates:[[ring(.1,.1,.1)],[ring(.4,.4,.1)]]});
  for(const rel of ['contains','overlap'])expect(spatialMatch(area,small,rel)).toBe(true);
  expect(spatialMatch(entry('multi',{type:'MultiLineString',coordinates:[[[2,2],[3,3]],[[0,.2],[1,.2]]]}),small,'passes')).toBe(false);
 });
});
describe('query execution',()=>{
 const route=line([0,0],[1,1]),station=point(.2,.2),near={...station,id:'unserved'},other={...route,id:'other'};
 station.services=[route.id,other.id];
 const entries=new Map([station,near,route,other,area].map(o=>[o.id,o])),index=memberships(entries);
 const run=(category:string,relation:string,reference:string)=>execute({category,relation,reference},entries,index);
 it('uses official membership in both directions and excludes self',async()=>{
  expect((await run(station.category,'served',route.id)).ids).toEqual([station.id]);
  expect((await run(route.category,'serve',station.id)).ids).toEqual([route.id,other.id]);
  expect((await run(route.category,'stops',route.id)).ids).toEqual([other.id]);
  await expect(run(area.category,'overlap',area.id)).rejects.toThrow(/unavailable/);
  await expect(run(route.category,'serve',near.id)).rejects.toThrow(/unavailable/);
 });
 it('uses the bundled station and bus-stop membership IDs',async()=>{
  const data=(name:string)=>JSON.parse(readFileSync('public/data/'+name,'utf8'));
  const stations=data('stations.geojson'),stops=data('bus-stops.json');
  const served=stations.features.filter((f:any)=>f.properties.services.includes('tube:victoria'));
  const bus=stops.find((s:any)=>s.services.includes('bus:36'));
  const samples=[{...route,id:'tube:victoria',category:'Underground lines'},{...route,id:'bus:36',category:'Bus routes'}];
  const groups=[{title:'Underground lines',objects:[{...samples[0],type:'Underground line' as const}]},{title:'Bus routes',objects:[{...samples[1],type:'Bus route' as const}]},{title:'Stations',objects:stations.features.map((f:any)=>({...f.properties,type:'Underground station'}))},{title:'Bus stops',objects:[bus]}];
  const map=catalogue(groups,[stations],[bus],[]);
  expect((await execute({category:'Stations',relation:'served',reference:'tube:victoria'},map)).ids).toEqual(served.map((f:any)=>f.properties.id));
  expect((await execute({category:'Bus routes',relation:'serve',reference:bus.id},map)).ids).toEqual(['bus:36']);
 });
});
it('matches distinct services at an interchange or individual bus stop',async()=>{
 const tube:Entry={...line([0,0],[1,1]),type:'Underground line',category:'Underground lines'};
 const rail:Entry={...tube,id:'rail',type:'National Rail operator',category:'National Rail operators'};
 const station:Entry={...point(0,0),type:'Underground station',interchange:'hub',services:[tube.id]};
 const railStation:Entry={...station,id:'platform',type:'National Rail station',services:[rail.id]};
 const bus:Entry={...tube,id:'bus1',type:'Bus route',category:'Bus routes'};
 const next={...bus,id:'bus2'};
 const stop:Entry={...station,id:'stop',interchange:undefined,type:'Bus stop',services:[bus.id,next.id]};
 const single={...stop,id:'single',services:[bus.id,bus.id]};
 const map=new Map([tube,rail,station,railStation,bus,next,stop,single].map(o=>[o.id,o]));
 const run=(category:string,reference:string)=>execute({category,relation:'stops',reference},map);
 await expect(run(tube.category,railStation.id)).rejects.toThrow(/unavailable/);
 expect((await run(tube.category,rail.id)).ids).toEqual([tube.id]);
 expect(sharedStopMarkers(map,rail.id,[rail.id,tube.id])).toEqual([station.id,railStation.id]);
 await expect(run(bus.category,stop.id)).rejects.toThrow(/unavailable/);
 expect((await run(bus.category,bus.id)).ids).toEqual([next.id]);
 expect(sharedStopMarkers(map,bus.id,[bus.id,next.id])).toEqual([stop.id]);
 expect(sharedStopMarkers(map,bus.id,[bus.id])).toEqual([]);
 await expect(run(bus.category,single.id)).rejects.toThrow(/unavailable/);
 expect(targetCategories(tube)).toContain('TfL modes');
 expect(targetCategories(station)).toEqual([station.category,'TfL stations']);
 for(const excluded of [railStation,stop,{...stop,type:'Bus stand' as const}]){
  expect(targetCategories(excluded)).not.toContain('TfL stations');
 }
});
it('finds London station, borough and postcode relationships in bundled geometries',async()=>{
 const load=(file:string)=>JSON.parse(readFileSync('public/data/'+file+'.geojson','utf8'));
 const polygons=load('boroughs'),points=load('stations'),districts=load('postcodes'),routes=load('tfl-modes');
 const groups=[
  [polygons,'Boroughs','Borough'],[points,'Stations','Underground station'],[districts,'Postcodes','Postcode district'],[routes,'TfL modes','TfL mode']
 ].map(([dataset,title,type])=>({title,objects:dataset.features.filter((f:any)=>title!=='Stations'||f.properties.mode==='tube').map((f:any)=>({...f.properties,type}))}));
 const map=catalogue(groups,[polygons,points,districts,routes],[],[]);
 const named=(name:string)=>[...map.values()].find(e=>e.name===name)!.id;
 const run=async(category:string,relation:string,reference:string)=>(await execute({category,relation,reference},map)).ids;
 expect(await run('Stations','within',named('Newham'))).toContain(named('Plaistow'));
 expect(await run('TfL stations','within',named('Newham'))).toEqual(await run('Stations','within',named('Newham')));
 expect(await run('Boroughs','border',named('Lewisham'))).toContain(named('Greenwich'));
 expect(await run('Boroughs','border',named('Manchester'))).toContain(named('Salford'));
 expect(await run('Boroughs','traversed','tfl:elizabeth')).toContain(named('Newham'));
 expect(await run('Postcodes','overlap',named('Greenwich'))).toContain('postcode:SE10');
 expect(await run('Postcodes','border','postcode:E20')).toEqual(['postcode:E15']);
 expect(await run('Postcodes','border','postcode:SE15')).toContain('postcode:SE22');
 expect(await run('Postcodes','border','postcode:WC2E')).toEqual(expect.arrayContaining(['postcode:WC2N','postcode:WC2R']));
},30000);
it('separates road and track references and targets even when all geometries coincide',async()=>{
 const service=(id:string,type:Entry['type'],category:string):Entry=>({...line([0,0],[1,1]),id,type,category});
 const bus=service('bus:36','Bus route','Bus routes');
 const rail=service('national-rail:gwr','National Rail operator','National Rail operators');
 const tube=service('tube:central','Underground line','Underground lines');
 const overground=service('overground:mildmay','Overground line','Overground lines');
 const modes=['dlr','tram','elizabeth'].map(mode=>service('tfl:'+mode,'TfL mode','TfL modes'));
 const cable=service('tfl:london-cable-car','TfL mode','TfL modes');
 const tracks=[rail,tube,overground,...modes];
 const all=[bus,cable,...tracks];
 const entries=new Map(all.map(o=>[o.id,o]));
 const index=memberships(entries);
 const options=(target:Entry,relation:string)=>all.filter(referenceFilter([target],relation,index,target.category));
 expect(options(bus,'shareRoad')).toEqual([bus]);
 expect(options(bus,'shareTrack')).toEqual([]);
 expect(options(cable,'shareTrack')).toEqual([]);
 for(const track of tracks){
  expect(options(track,'shareTrack')).toEqual(tracks);
  expect(options(track,'shareRoad')).toEqual([]);
 }
 const run=(category:string,relation:string,reference:string)=>execute({category,relation,reference},entries);
 expect((await run('TfL modes','shareTrack',rail.id)).ids).toEqual(tracks.slice(1).map(o=>o.id));
 expect((await run(rail.category,'shareTrack',overground.id)).ids).toEqual([rail.id]);
 await expect(run(bus.category,'shareRoad',rail.id)).rejects.toThrow(/unavailable/);
 await expect(run(rail.category,'shareTrack',bus.id)).rejects.toThrow(/unavailable/);
 await expect(run(rail.category,'shareTrack',cable.id)).rejects.toThrow(/unavailable/);
});
it('uses the bundled route 108 and 36 alignments',async()=>{
 const data=(file:string)=>JSON.parse(readFileSync('public/data/'+file,'utf8'));
 const routes=data('bus-routes.geojson');
 const ids=['bus:36','bus:436','bus:108'];
 const boroughs=data('boroughs.geojson');
 const groups=[{title:'Routes',objects:ids.map(id=>({id,name:id,type:'Bus route' as const,colour:'red'}))},{title:'Boroughs',objects:boroughs.features.map((f:any)=>({...f.properties,type:'Borough'}))}];
 const entries=catalogue(groups,[{...routes,features:routes.features.filter((f:any)=>ids.includes(f.properties.id))},boroughs],[],[]);
 expect((await execute({category:'Boroughs',relation:'traversed',reference:'bus:108'},entries)).ids).toContain('E09000011');
 expect((await execute({category:'Routes',relation:'shareRoad',reference:'bus:36'},entries)).ids).toContain('bus:436');
},30000);
