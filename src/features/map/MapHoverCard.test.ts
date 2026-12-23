import {expect,it} from 'vitest';
import {hoverObjects} from './MapHoverCard';
import type {SearchObject} from '../search/ObjectSearch';

it('lists overlapping areas once and lists all distinct lines when present',()=>{
 const types:SearchObject['type'][]=['Borough','Postcode district','Bus route','Underground line'];
 const objects=types.map(type=>({id:type,type,name:type,colour:'#000'}));
 const catalogue=new Map(objects.map(o=>[o.id,o]));
 const hit=(layer:string,id:string)=>({layer:{id:layer},properties:{id}});
 const areas=[hit('borough-outline','Borough'),hit('postcode-fill','Postcode district'),hit('borough-fill','Borough')];
 expect(hoverObjects(areas,catalogue)).toEqual(objects.slice(0,2));
 const bus=hit('bus-lines','Bus route'),tube=hit('tube-lines','Underground line');
 expect(hoverObjects([...areas,bus,bus],catalogue)).toEqual([objects[2]]);
 expect(hoverObjects([tube,...areas,bus,tube,bus],catalogue)).toEqual([objects[2],objects[3]]);
 expect(hoverObjects(areas,new Map())).toEqual([]);
});

it('shows distinct blind names ahead of coincident stops and route lines',()=>{
 const objects:SearchObject[]=[
  {id:'bus:129',type:'Bus route',name:'129',colour:'red'},
  {id:'bus:108',type:'Bus route',name:'108',colour:'red'},
  {id:'bus-stop:1',type:'Bus stop',name:'Molesworth Street',colour:'red'}
 ];
 const catalogue=new Map(objects.map(o=>[o.id,o]));
 const dot={layer:{id:'bus-endpoints'},properties:{id:'bus:129',destination:'Lewisham, Shopping Centre'}};
 const other={layer:dot.layer,properties:{id:'bus:108',destination:'Lewisham Station'}};
 const line={layer:{id:'bus-lines'},properties:{id:'bus:129'}};
 const stop={layer:{id:'bus-stop-points'},properties:{id:'bus-stop:1'}};
 const rows=hoverObjects([line,dot,stop,dot,other],catalogue);
 expect(rows.map(r=>r.name)).toEqual(['108 to Lewisham Station','129 to Lewisham, Shopping Centre','Molesworth Street']);
 expect(hoverObjects([other,dot,stop],catalogue)).toEqual(rows);
 expect(rows.find(r=>r.type==='Bus stop')?.id).toBe('bus-stop:1');
 expect(hoverObjects([line,dot],catalogue)).toHaveLength(1);
 expect(hoverObjects([line],catalogue)[0].name).toBe('129');
 expect(hoverObjects([line],catalogue)[0].type).toBe('Bus route');
 const dots=['start','end','both'].map(role=>({...dot,properties:{...dot.properties,role}}));
 expect(hoverObjects([...dots,dots[0],line],catalogue).map(r=>r.type)).toEqual([
  'Bus route end','Bus route start and end','Bus route start'
 ]);
 catalogue.set('bus:229',{...objects[0],id:'bus:229',name:'229'});
 expect(hoverObjects([{...dot,properties:{id:'bus:229',destination:'Thamesmead',departureOnly:true,departureArea:'King Henry School',role:'start'}}],catalogue)[0].name).toBe('229 from King Henry School to Thamesmead');
 catalogue.set('bus:89',{...objects[0],id:'bus:89',name:'89'});
 const arrival={...dot,properties:{id:'bus:89',destination:'Lewisham Station',role:'end'}};
 const departure={...dot,properties:{id:'bus:89',destination:'Slade Green',role:'start'}};
 expect(hoverObjects([departure,arrival],catalogue).map(r=>[r.name,r.type])).toEqual([
  ['89 to Lewisham Station','Bus route end'],['89 to Slade Green','Bus route start']
 ]);
});
