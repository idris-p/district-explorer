import type {Geometry,FeatureCollection} from 'geojson';
import type {SearchObject} from './ObjectSearch';
import type {BusStop} from './busStops';

export type Kind='point'|'line'|'polygon';
export type Box=[number,number,number,number];
export interface Entry extends SearchObject {category:string;kind:Kind;box:Box;services:string[];parts:Geometry[]}
export type Query={category:string;relation:string;reference:string};
export type Result={query:Query;reference:string;ids:string[];status:'success';duration:number};
const kinds:Partial<Record<SearchObject['type'],Kind>>={County:'polygon',Borough:'polygon','Postcode district':'polygon','Bus route':'line','National Rail operator':'line','TfL mode':'line','Underground line':'line','Overground line':'line'};
export function extent(boxes:Box[]):Box {
 return boxes.reduce<Box>((a,b)=>[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])],[Infinity,Infinity,-Infinity,-Infinity]);
}
function geometryBox(g:Geometry):Box {
 const b:Box=[Infinity,Infinity,-Infinity,-Infinity];
 function visit(c:number[]|unknown[]){if(typeof c[0]==='number'){const [x,y]=c as number[];b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],y);b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],y);}else for(const child of c)visit(child as unknown[]);}
 if('coordinates' in g)visit(g.coordinates);
 return b;
}
export function catalogue(groups:{title:string;objects:SearchObject[]}[],datasets:(FeatureCollection|undefined)[],stops:BusStop[],routes:{id:string;bounds:Box}[]){
 const entries=new Map<string,Entry>();
 for(const group of groups)for(const obj of group.objects)entries.set(obj.id,{...obj,category:group.title,kind:kinds[obj.type]??'point',box:extent([]),services:[],parts:[]});
 for(const dataset of datasets)for(const f of dataset?.features??[]){
  const o=entries.get(f.properties?.id);if(o){o.parts.push(f.geometry);o.box=extent([o.box,geometryBox(f.geometry)]);o.services=f.properties?.services??[];}
 }
 for(const stop of stops){const o=entries.get(stop.id);if(o){o.parts=[{type:'Point',coordinates:stop.coordinates}];o.box=[...stop.coordinates,...stop.coordinates];o.services=stop.services;}}
 for(const route of routes){const o=entries.get(route.id);if(o)o.box=route.bounds;}
 return entries;
}
export function targetCategories(o:Entry){
 if(o.type==='TfL mode')return [o.category,o.name];
 if(o.type==='TfL station'&&o.area)return [o.category,o.area+' stations'];
 return [o.category];
}
export function memberships(entries:Map<string,Entry>){
 const stops=new Map<string,Set<string>>(),stations=new Map<string,Set<string>>();
 for(const o of entries.values())for(const route of o.services){
  if(!stops.has(route)){stops.set(route,new Set());stations.set(route,new Set());}
  stops.get(route)!.add(o.id);
  stations.get(route)!.add(o.interchange??o.id);
 }
 return {stops,stations};
}
type Memberships=ReturnType<typeof memberships>;
export const relations=[
 ['served','are served by','point','line','membership'],['serve','serve','line','point','membership'],['stops','share stops with','line','line','membership'],
 ['intersects','intersect','line','line','spatial'],['route','share mapped route segments with','line','line','spatial'],
 ['within','are within','point polygon','polygon','spatial'],['passes','pass through','line','polygon','spatial'],['traversed','are traversed by','polygon','line','spatial'],
 ['overlap','overlap','polygon','polygon','spatial'],['border','border','polygon','polygon','spatial'],['contains','contain','polygon','point polygon','spatial'],
] as const;
export function referenceFilter(targets:Entry[],relation:string,index:Memberships){
 const rule=relations.find(r=>r[0]===relation);
 if(!targets.length||!rule||!rule[2].includes(targets[0].kind))return ()=>false;
 const services=new Set<string>(),stopIds=new Set<string>(),routeTypes=new Set<string>();
 for(const target of targets){
  if(relation==='served')for(const id of target.services)services.add(id);
  if(relation==='serve'||relation==='stops')for(const id of (relation==='serve'?index.stops:index.stations).get(target.id)??[])stopIds.add(id);
  if(relation==='stops'&&index.stops.has(target.id))routeTypes.add(target.type);
 }
 return (ref:Entry)=>{
  if(!rule[3].includes(ref.kind))return false;
  if(relation==='served')return services.has(ref.id);
  if(relation==='serve')return stopIds.has(ref.id);
  if(relation==='stops')return index.stops.has(ref.id)&&(routeTypes.has(ref.type)||Array.from(index.stations.get(ref.id)!).some(id=>stopIds.has(id)));
  return true;
 };
}
export function serviceMatch(t:Entry,r:Entry,relation:string,index:Memberships){
 if(relation==='served')return t.services.includes(r.id);
 if(relation==='serve')return r.services.includes(t.id);
 const other=index.stations.get(r.id);return !!other&&Array.from(index.stations.get(t.id)??[]).some(id=>other.has(id));
}
