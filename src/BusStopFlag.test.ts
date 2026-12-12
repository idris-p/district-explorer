import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import BusStopFlag from './BusStopFlag';
import type {BusStop} from './busStops';

const stops:BusStop[]=JSON.parse(readFileSync('public/data/bus-stops.json','utf8'));
const routes:{id:string;name:string}[]=JSON.parse(readFileSync('public/data/bus-index.json','utf8'));
const names=new Map(routes.map(route=>[route.id,route.name]));
const boarding=stops.filter(stop=>stop.type==='Bus stop');
const render=(stop:BusStop)=>renderToStaticMarkup(createElement(BusStopFlag,{stop,names}));

it('provides a sign name and distinct, resolvable route tiles for every boarding stop',()=>{
 expect(boarding.filter(stop=>!stop.stopName||!stop.services.length||
  new Set(stop.services).size!==stop.services.length||stop.services.some(id=>!names.has(id)))).toEqual([]);
 const busiest=boarding.reduce((a,b)=>a.services.length>b.services.length?a:b);
 const svg=render(busiest);
 const numbered=busiest.services.filter(id=>!/^bus:6\d{2}$/.test(id));
 const tileCount=numbered.length+Number(numbered.length!==busiest.services.length);
 expect(svg.match(/<g transform="translate/g)).toHaveLength(3*Math.ceil(tileCount/3));
 for(const id of numbered)expect(svg.split('>'+names.get(id)+'</text>')).toHaveLength(2);
});

it('describes point letters and displays destinations and the corresponding service icons',()=>{
 const stop=boarding.find(stop=>stop.name==='Euston Square Station (Stop Q)')!;
 const svg=render(stop);
 expect(svg).toContain('Stop Q, towards Euston or Kings Cross');
 expect(svg).toContain('24h_daily.svg');
 expect(svg).toContain('>Night Bus</text>');
 expect(render(boarding.find(stop=>Object.values(stop.serviceHours??{}).includes('weekend'))!)).toContain('24h_weekend.svg');
 expect(render(boarding.find(stop=>!stop.towards&&!stop.pointLetter)!)).not.toContain('>towards</text>');
});

it('uses shared dividers and preserves place names when lowercasing or',()=>{
 const stop={...boarding[0],pointLetter:'A',towards:'Orpington OR Bromley',services:['bus:1','bus:2','bus:3','bus:4']};
 const svg=render(stop);
 expect(svg).not.toContain('<circle');
 expect(svg).toContain('towards Orpington or Bromley');
 expect(svg.match(/<line /g)).toHaveLength(6);
 expect(render({...stop,towards:undefined}).match(/<line /g)).toHaveLength(5);
});

it('sets the second part of a slash name below the first in smaller type',()=>{
 const svg=render({...boarding[0],stopName:'High Road / Town Hall'});
 const rows=[...svg.matchAll(/<text [^>]*y="([\d.]+)" font-size="([\d.]+)"[^>]*>(High Road|Town Hall)<\/text>/g)];
 expect(rows.map(row=>row[3])).toEqual(['High Road','Town Hall']);
 expect(Number(rows[1][1])).toBeGreaterThan(Number(rows[0][1]));
 expect(Number(rows[1][2])).toBeLessThan(Number(rows[0][2]));
 expect(svg).toContain('aria-label="High Road, Town Hall');
 expect(svg).not.toContain('High Road / Town Hall');
});

it.each([['bus:601','bus:602'],['bus:60','bus:601','bus:602','bus:n68']])('groups school routes into one three-line tile',(...services)=>{
 const svg=render({...boarding[0],towards:undefined,services});
 expect([...svg.matchAll(/<tspan[^>]*>([^<]*)<\/tspan>/g)].map(match=>match[1])).toEqual(['School','Buses stop','here']);
 expect(svg).not.toMatch(/>60[12]<\/text>/);
 expect(svg).toContain('School Buses stop here');
 if(services.includes('bus:60')){
  expect(svg).toMatch(/>60<\/text>.*>School<\/tspan>.*>N68<\/text>/);
  expect(svg).toContain('60, School Buses stop here, N68');
 }
});

it('puts a short destination alongside towards and wraps longer directions beneath it',()=>{
 const multiline=render({...boarding[0],towards:'Acton or Northumberland Park'});
 expect(multiline).toContain('>towards Acton or</text>');
 expect(multiline).toContain('>Northumberland Park</text>');
 expect(render({...boarding[0],towards:'Acton'})).toContain('>towards Acton</text>');
 const stop={...boarding[0],towards:'Tottenham Court Road or Trafalgar Square'};
 expect(render(stop)).toContain('>towards Tottenham</text>');
 expect(renderToStaticMarkup(createElement(BusStopFlag,{stop,names,towardsLayout:'header'}))).toContain('>towards</text>');
});

it('keeps Horn Park together when it fits alongside the remaining destinations',()=>{
 const fits=render({...boarding[0],towards:'Lee or Horn Park'});
 expect(fits).toContain('>towards Lee</text>');
 expect(fits).toContain('>or Horn Park</text>');
 const crowded=render({...boarding[0],towards:'Lee, Horn Park or Abbey Wood'});
 expect(crowded).toContain('>towards Lee, Horn</text>');
 expect(crowded).toContain('>Park or Abbey Wood</text>');
});

it('gives each Superloop route a red tile with white lettering and an Express caption',()=>{
 const svg=render({...boarding[0],services:['bus:sl1','bus:sl12','bus:1']});
 expect(svg.match(/fill="white"><rect[^>]*fill="#dc241f"/g)).toHaveLength(2);
 expect(svg.match(/font-size="22">Express<\/text>/g)).toHaveLength(2);
 expect(svg).toContain('1, Express SL1, Express SL12');
});

it('uses Bakerloo brown for the BL Express tile',()=>{
 const svg=render({...boarding[0],services:['bus:bl1']});
 expect(svg).toMatch(/fill="white"><rect[^>]*fill="#b26300".*?>Express<.*?>BL1</);
 expect(svg).toContain('Express BL1');
});

it('places the white roundel before National Rail on a station name',()=>{
 const stations=JSON.parse(readFileSync('public/data/stations.geojson','utf8'));
 const flag=(name:string)=>renderToStaticMarkup(createElement(BusStopFlag,{stop:boarding.find(s=>s.stopName===name)!,stations,names}));
 const paddington=flag('Bishops Bridge / Paddington Station');
 expect(paddington).toMatch(/>Paddington Station<.*?transport\/tfl\.svg.*?transport\/rail\.svg/);
 expect(paddington.match(/transport\/tfl\.svg/g)).toHaveLength(1);
 expect(paddington).toContain('London Underground and Elizabeth line, National Rail');
 expect(flag('Woolwich Arsenal Station')).toMatch(/transport\/rail\.svg[\s\S]*font-style="italic"[^>]*>DLR<\/text>/);
 expect(flag('Euston Square Station')).not.toContain('transport/rail.svg');
 expect(flag('Paddington Close')).not.toMatch(/transport\/(tfl|rail)\.svg/);
});

it('places the stand name panel directly beneath the pickup warning',()=>{
 const svg=render({...boarding[0],type:'Bus stand',stopName:'South End Green / Station Road'});
 expect(svg).toContain('passengers here</tspan>');
 expect(svg).toContain('<rect y="390" width="457" height="125" fill="#53565a"');
 expect(svg).toContain('>South End Green</text>');
 expect(svg).toContain('>Station Road</text>');
 expect(svg).not.toContain('bus_stop_roundel.svg');
});
