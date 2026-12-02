import {expect,it} from 'vitest';
import {hoverObjects} from './MapHoverCard';
import type {SearchObject} from './ObjectSearch';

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
