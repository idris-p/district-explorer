import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {busStopMarkers,validateBusStops,type BusStop} from './busStops';
import {stationSelection} from './stations';

const stops=validateBusStops(JSON.parse(readFileSync('public/data/bus-stops.json','utf8')));
const byName=(name:string)=>stops.find(p=>p.name===name)!;

it('covers every mapped route and keeps physical boarding points separate',()=>{
 const routes: {id:string}[]=JSON.parse(readFileSync('public/data/bus-index.json','utf8'));
 expect(new Set(stops.flatMap(s=>s.services))).toEqual(new Set(routes.map(r=>r.id)));
 expect(new Set(stops.map(s=>s.id)).size).toBe(stops.length);
 expect(byName('Euston Square Station (Stop P)').coordinates).not.toEqual(byName('Euston Square Station (Stop Q)').coordinates);
});

it('distinguishes passenger stops, shared stop/stands and standalone layover points',()=>{
 expect(byName('South End Green (Stop A)').type).toBe('Bus stop');
 expect(byName('South End Green (Stop X)').type).toBe('Bus stop and stand');
 expect(byName('Archway Macdonald Road Stand')).toMatchObject({type:'Bus stand',services:expect.arrayContaining(['bus:234'])});
 expect(byName('WATERLOO, BAYLIS ROAD STAND').coordinates).not.toEqual(byName('Baylis Road / Lambeth North Station (Stop P)').coordinates);
});

it('keeps shared stops visible until the last route is removed and preserves manual selection',()=>{
 const stop=byName('Euston Square Station (Stop Q)');
 const selection=(ids:string[])=>stationSelection(undefined,ids,new Map(),[stop]);
 for(const ids of [['bus:18','bus:205'],['bus:205']]){
  expect(selection(ids).forced.has(stop.id)).toBe(true);
 }
 expect(selection([]).visible).toEqual([]);
 expect(selection([stop.id]).forced.size).toBe(0);
 const points:BusStop[]=[stop,byName('Euston Square Station (Stop P)')];
 expect(busStopMarkers(points,new Set(selection([stop.id]).visible)).features.map(f=>f.properties.id)).toEqual([stop.id]);
});
