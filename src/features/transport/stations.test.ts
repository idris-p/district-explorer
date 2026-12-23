import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {stationMarkers,stationModes,stationSelection,validateStations} from './stations';
import {catalogue,sharedStopMarkers,targetCategories} from '../queries/query';
import {execute} from '../queries/queryExecute';
import {hoverObjects} from '../map/MapHoverCard';
import type {SearchObject} from '../search/ObjectSearch';

const data=validateStations(JSON.parse(readFileSync('public/data/stations.geojson','utf8')));
const stratford=data.features.filter(f=>f.properties.interchange==='HUBSRA');
const tube=stratford.find(f=>f.properties.mode==='tube')!.properties;
it('queries TfL stations as individual points and expands only TfL mode service references',async()=>{
 const objects:SearchObject[]=data.features.map(({properties:p})=>({...p,...stationModes[p.mode]}));
 objects.push({id:'bus',name:'Stratford',type:'Bus stop',colour:'red',interchange:'HUBSRA'});
 const routes=['tube:central','tube:jubilee','overground:mildmay','tfl:dlr','tfl:elizabeth','tfl:tram'];
 const groups=['Underground lines','Overground lines','TfL modes'].map((title,i)=>({
  title,objects:routes.filter(id=>id.startsWith(['tube:','overground:','tfl:'][i])).map(id=>({
   id,name:id,type:(['Underground line','Overground line','TfL mode'] as const)[i],colour:'red'
  }))
 }));
 const entries=catalogue([{title:'Stations',objects},...groups],[data],[],[]);
 expect(entries.size).toBe(objects.length+routes.length);
 const eligible=[...entries.values()].filter(e=>targetCategories(e).includes('TfL stations'));
 expect(eligible.map(e=>e.id)).toEqual(data.features.filter(f=>f.properties.mode!=='rail').map(f=>f.properties.id));
 const query={category:'TfL modes',relation:'serve',reference:tube.id};
 for(const mode of ['tube','overground','elizabeth','dlr']){
  const reference='station:'+mode+':HUBSRA';
  expect((await execute({...query,reference},entries)).ids).toEqual(routes.slice(0,5));
 }
 for(const reference of ['station:rail:HUBSRA','bus']){
  await expect(execute({...query,reference},entries)).rejects.toThrow(/unavailable/);
 }
 const central=await execute({category:'TfL stations',relation:'served',reference:'tube:central'},entries);
 expect(central.ids).toContain(tube.id);
 expect(central.ids.every(id=>id.startsWith('station:tube:'))).toBe(true);
 const dlr='station:dlr:HUBSRA';
 await expect(execute({...query,category:'Underground lines',reference:dlr},entries)).rejects.toThrow(/unavailable/);
 const tram=eligible.find(e=>e.type==='Tram stop'&&e.name==='New Addington')!;
 expect((await execute({...query,reference:tram.id},entries)).ids).toEqual(['tfl:tram']);
 const conditions=[{operator:'AND' as const,reference:dlr},{operator:'OR' as const,reference:tram.id}];
 expect((await execute({...query,conditions},entries)).ids).toEqual(routes);
});
it('keeps a station forced until its final selected service is removed and restores manual choices',()=>{
 const names=new Map([['tube:central','Central'],['tube:jubilee','Jubilee']]);
 for(const services of [['tube:central'],['tube:jubilee'],['tube:central','tube:jubilee']]){
  const result=stationSelection(data,services,names);
  expect(result.forced.has(tube.id)).toBe(true);
  expect(result.visible).toContain(tube.id);
 }
 const manual=stationSelection(data,[tube.id],names);
 expect(manual.forced.size).toBe(0);
 expect(manual.visible).toEqual([tube.id]);
 expect(stationSelection(data,[],names).visible).toEqual([]);
});
it('shares a point and assigns separate symbols at Stratford',()=>{
 const markers=stationMarkers(data,stratford.map(f=>f.properties.id)).features;
 expect(markers).toHaveLength(5);
 expect(new Set(markers.map(f=>f.geometry.coordinates.join(','))).size).toBe(1);
 expect(new Set(markers.map(f=>f.properties.offset[0])).size).toBe(5);
});
it.each(['Moorgate','Stratford International','Beckenham Junction','Birkbeck','East Croydon','Elmers End','Mitcham Junction'])(
 'groups the two icons at %s without coupling selection',name=>{
  const pair=data.features.filter(f=>f.properties.name===name);
  expect(pair).toHaveLength(2);
  const ids=pair.map(f=>f.properties.id);
  const markers=stationMarkers(data,ids).features;
  expect(markers).toHaveLength(2);
  expect(markers[0].geometry.coordinates).toEqual(markers[1].geometry.coordinates);
  expect(markers.map(m=>m.properties.offset)).toEqual([[-12,0],[12,0]]);
  for(const id of ids){
   const only=stationSelection(data,[id],new Map());
   expect(only.visible).toEqual([id]);
   const marker=stationMarkers(data,only.visible).features[0];
   expect(marker.properties.offset).toEqual([0,0]);
   expect(marker.geometry.coordinates).toEqual(markers[0].geometry.coordinates);
  }
 });
it('keeps the two Bethnal Green locations separate',()=>{
 const ids=data.features.filter(f=>f.properties.name==='Bethnal Green').map(f=>f.properties.id);
 const markers=stationMarkers(data,ids).features;
 expect(markers).toHaveLength(2);
 expect(markers[0].geometry.coordinates).not.toEqual(markers[1].geometry.coordinates);
});
it('links Moorgate in hover and shared-stop queries while preserving both station IDs',()=>{
 const objects=data.features.filter(f=>f.properties.name==='Moorgate').map(({properties:p})=>({...p,...stationModes[p.mode]}));
 const ids=['station:rail:910GMRGT','station:tube:HUBZMG'];
 const entries=catalogue([{title:'Stations',objects}],[data],[],[]);
 expect(sharedStopMarkers(entries,'tube:northern',['national-rail:great-northern']).sort()).toEqual(ids);
 const hit=[{layer:{id:'station-points'},properties:{id:ids[0]}}];
 expect(hoverObjects(hit,new Map(objects.map(o=>[o.id,o]))).map(o=>o.id).sort()).toEqual(ids);
});
it('links passenger calls to operators across Britain and omits cable car and DART',()=>{
 const find=(name:string)=>data.features.find(f=>f.properties.mode==='rail'&&f.properties.name===name)!.properties.services;
 expect(find('Luton Airport Parkway')).toEqual(['national-rail:emr','national-rail:thameslink']);
 expect(find('Penzance')).toContain('national-rail:gwr');
 expect(find('Wick')).toEqual(['national-rail:scotrail']);
 expect(find('Holyhead')).toEqual(['national-rail:avanti','national-rail:tfw']);
 expect(find('Manchester Piccadilly')).toEqual(expect.arrayContaining(['national-rail:northern','national-rail:tpe','national-rail:crosscountry']));
 expect(find('Stirling')).toContain('national-rail:lumo');
 expect(find('Dunrobin Castle')).toEqual([]);
 expect(data.features.flatMap(f=>f.properties.services)).not.toContain('national-rail:luton-dart');
 expect(data.features.flatMap(f=>f.properties.services)).not.toContain('tfl:london-cable-car');
});
it('covers every scheduled operator and keeps unserved directory stations selectable',()=>{
 const rail=data.features.filter(f=>f.properties.mode==='rail');
 const operators=JSON.parse(readFileSync('data-sources/national-rail-operators.json','utf8')) as {id:string;routes:string[]}[];
 expect(rail).toHaveLength(2513);
 expect(rail.filter(f=>!f.properties.services.length)).toHaveLength(10);
 expect(rail.some(f=>f.properties.name.includes('GWR TEST'))).toBe(false);
 expect(new Set(rail.flatMap(f=>f.properties.services))).toEqual(
  new Set(operators.filter(o=>o.routes.length).map(o=>'national-rail:'+o.id)));
 const id=(name:string)=>rail.find(f=>f.properties.name===name)!.properties.id;
 const selection=stationSelection(data,['national-rail:scotrail',id('Dunrobin Castle')],new Map());
 expect(selection.forced.has(id('Wick'))).toBe(true);
 expect(selection.forced.has(id('Dunrobin Castle'))).toBe(false);
 expect(selection.visible).toContain(id('Dunrobin Castle'));
});
it('keeps Elizabeth line and London Overground services under TfL only',()=>{
 for(const [name,mode] of [['Acton Main Line','elizabeth'],['Acton Central','overground']]){
  const modes=data.features.filter(f=>f.properties.name===name).map(f=>f.properties.mode);
  expect(modes).toContain(mode);
  expect(modes).not.toContain('rail');
 }
 expect(data.features.some(f=>f.properties.services.includes('national-rail:london-overground'))).toBe(false);
 const overground=data.features.filter(f=>f.properties.mode==='overground');
 expect(new Set(overground.flatMap(f=>f.properties.services)).size).toBe(6);
 expect(data.features.some(f=>f.properties.services.includes('national-rail:elizabeth'))).toBe(false);
 expect(data.features.some(f=>f.properties.mode==='elizabeth'&&f.properties.services.includes('tfl:elizabeth'))).toBe(true);
 expect(data.features.find(f=>f.properties.mode==='rail'&&f.properties.name==='Reading')!.properties.services).toContain('national-rail:gwr');
});
it('shows the station card above a rail line',()=>{
 const station:SearchObject={id:tube.id,name:tube.name,type:'Underground station',colour:'#E32017'};
 const line:SearchObject={id:'tube:central',name:'Central',type:'Underground line',colour:'#E32017'};
 const hits=[{layer:{id:'tube-lines'},properties:{id:line.id}},{layer:{id:'station-points'},properties:{id:tube.id}}];
 expect(hoverObjects(hits,new Map([line,station].map(o=>[o.id,o])))).toEqual([station]);
});
it('includes enabled stations from the hovered interchange in panel order',()=>{
 const underground:SearchObject={...tube,type:'Underground station',colour:'#E32017'};
 const dlr:SearchObject={...stratford.find(f=>f.properties.mode==='dlr')!.properties,type:'DLR station',colour:'#00A4A7'};
 const hit=[{layer:{id:'station-points'},properties:{id:dlr.id}}];
 expect(hoverObjects(hit,new Map([underground,dlr].map(o=>[o.id,o])))).toEqual([underground,dlr]);
 expect(hoverObjects(hit,new Map([[dlr.id,dlr]]))).toEqual([dlr]);
});
