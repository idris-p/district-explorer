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
 expect(data.features.flatMap(f=>f.properties.services)).not.toContain('national-rail:luton-dart');
 expect(data.features.flatMap(f=>f.properties.services)).not.toContain('tfl:london-cable-car');
});
it('shows the station card above a rail line',()=>{
 const station:SearchObject={id:tube.id,name:tube.name,type:'Underground station',colour:'#E32017'};
 const line:SearchObject={id:'tube:central',name:'Central',type:'Underground line',colour:'#E32017'};
 const hits=[{layer:{id:'tube-lines'},properties:{id:line.id}},{layer:{id:'station-points'},properties:{id:tube.id}}];
 expect(hoverObjects(hits,new Map([line,station].map(o=>[o.id,o])))).toEqual([station]);
});
it('includes enabled stations from the hovered interchange in panel order',()=>{
 const underground:SearchObject={...tube,type:'Underground station',colour:'#E32017'};
 const dlr:SearchObject={...stratford.find(f=>f.properties.mode==='dlr')!.properties,type:'TfL station',colour:'#00A4A7'};
 const hit=[{layer:{id:'station-points'},properties:{id:dlr.id}}];
 expect(hoverObjects(hit,new Map([underground,dlr].map(o=>[o.id,o])))).toEqual([underground,dlr]);
 expect(hoverObjects(hit,new Map([[dlr.id,dlr]]))).toEqual([dlr]);
});
