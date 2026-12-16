import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {stationMarkers,stationSelection,validateStations} from './stations';
import {hoverObjects} from './MapHoverCard';
import type {SearchObject} from './ObjectSearch';

const data=validateStations(JSON.parse(readFileSync('public/data/stations.geojson','utf8')));
const stratford=data.features.filter(f=>f.properties.interchange==='HUBSRA');
const tube=stratford.find(f=>f.properties.mode==='tube')!.properties;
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
