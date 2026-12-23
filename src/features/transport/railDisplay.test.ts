import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {railDisplay,taperRailJoins} from './railDisplay';
import type {Feature,LineString} from 'geojson';

const read=(name:string)=>JSON.parse(readFileSync('public/data/'+name+'.geojson','utf8'));
const tube=read('underground'),overground=read('overground');
const render=(...ids:string[])=>railDisplay(tube,overground,undefined,ids).features.map(f=>f.properties!);

it('blends and tapers National Rail overlaps with another operator or a TfL service',()=>{
 const rail=read('national-rail'),modes=read('tfl-modes');
 for(const ids of [['national-rail:southeastern','national-rail:thameslink'],['national-rail:gwr','tfl:elizabeth']]){
  const rows=railDisplay(undefined,undefined,modes,ids,rail).features.map(f=>f.properties!);
  const shared=rows.filter(f=>!f.primary);
  expect(shared.some(f=>Math.abs(f.offset)===1.5)).toBe(true);
  expect(shared.some(f=>Math.abs(f.offset)>0&&Math.abs(f.offset)<1.5)).toBe(true);
  const solo=railDisplay(undefined,undefined,modes,[ids[0]],rail).features;
  expect(solo.length).toBeGreaterThan(0);
  expect(solo.every(f=>f.properties!.primary&&f.properties!.offset===0)).toBe(true);
 }
});

it('gradually enters and leaves an offset across separate track features',()=>{
 const track=(from:number,to:number,offset:number):Feature<LineString>=>({type:'Feature',
  properties:{id:'line',offset},geometry:{type:'LineString',coordinates:[[from,51.5],[to,51.5]]}});
 const sections=taperRailJoins({type:'FeatureCollection',features:[
  track(0,.001,0),track(.001,.004,-1.5),track(.004,.005,0)
 ]}).features;
 const offsets=sections.map(f=>f.properties!.offset);
 expect(Math.min(...offsets)).toBe(-1.5);
 for(let i=1;i<sections.length;i++){
  expect(Math.abs(offsets[i]-offsets[i-1])).toBeLessThan(.2);
  expect(sections[i].geometry.coordinates[0]).toEqual(sections[i-1].geometry.coordinates.at(-1));
 }
});

it.each([
 ['tube:piccadilly','tube:metropolitan',true],
 ['tube:bakerloo','overground:lioness',true],
 ['tube:jubilee','tube:metropolitan',false],
 ['overground:mildmay','overground:windrush',false]
])('renders the shared corridor of %s and %s', (a,b,offset)=>{
 const rows=railDisplay(tube,overground,undefined,[String(a),String(b)]).features
  .filter(f=>a!=='overground:mildmay'||f.geometry.coordinates[0][1]>51.54)
  .map(f=>f.properties!).filter(f=>!f.primary);
 expect(rows.length).toBeGreaterThan(0);
 expect(rows.some(f=>f.offset!==0)).toBe(offset);
});

it('mixes three distinct visible colours and keeps a solo selection centred',()=>{
 const rows=render('tube:circle','tube:metropolitan','tube:hammersmith-city');
 const colours=tube.features.map((f:{properties:{id:string;colour:string}})=>f.properties);
 const ids=['tube:circle','tube:metropolitan','tube:hammersmith-city'];
 const rgb=[1,3,5].map(channel=>Math.round(ids.reduce((sum,id)=>sum+parseInt(colours.find((p:{id:string})=>p.id===id).colour.slice(channel,channel+2),16),0)/3));
 const mixed=rows.filter(f=>f.blend==='rgb('+rgb.join(',')+')');
 expect(mixed.some(f=>f.id==='tube:circle'&&f.offset===0)).toBe(true);
 expect(mixed.some(f=>f.id==='tube:hammersmith-city'&&f.offset!==0)).toBe(true);
 expect(render('tube:metropolitan').every(f=>f.primary&&f.offset===0)).toBe(true);
 expect(render('tube:northern','tube:victoria').every(f=>f.primary&&f.offset===0)).toBe(true);
});
