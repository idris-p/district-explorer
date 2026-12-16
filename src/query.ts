import type {Geometry,FeatureCollection} from 'geojson';
import type {SearchObject} from './ObjectSearch';
import type {BusStop} from './busStops';

export type Kind='point'|'line'|'polygon';
export type Box=[number,number,number,number];
export interface Entry extends SearchObject {category:string;kind:Kind;box:Box;services:string[];parts:Geometry[];members?:string[];tflStationId?:string}
export type Operator='AND'|'OR';
export type Condition={operator:Operator;reference:string};
export type Query={category:string;relation:string;reference:string;conditions?:Condition[]};
export function referenceGroups(query:Query){
 const groups=[[query.reference]];
 for(const condition of query.conditions??[]){
  if(condition.operator==='OR')groups.push([]);
  groups[groups.length-1].push(condition.reference);
 }
 return groups;
}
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
 const hubs=new Map<string,Entry[]>();
 for(const station of entries.values()){
  if(!station.interchange||!station.parts.length||!['Underground station','Overground station','DLR station','Elizabeth line station','Tram stop'].includes(station.type))continue;
  const members=hubs.get(station.interchange)??[];
  members.push(station);
  hubs.set(station.interchange,members);
 }
 for(const [interchange,stations] of hubs){
  if(new Set(stations.map(s=>s.type)).size<2)continue;
  const id='station:tfl:'+interchange;
  for(const station of stations)station.tflStationId=id;
  const name=stations.reduce((best,s)=>s.name.length<best.length?s.name:best,stations[0].name);
  entries.set(id,{id,name,interchange,type:'TfL station',category:'TfL stations',kind:'point',colour:'#003688',
   box:extent(stations.map(s=>s.box)),parts:stations.flatMap(s=>s.parts),members:stations.map(s=>s.id),
   services:[...new Set(stations.flatMap(s=>s.services))]});
 }
 return entries;
}
export function targetCategories(o:Entry){
 if(o.type==='Underground line'||o.type==='Overground line')return [o.category,'TfL modes'];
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
 ['intersects','intersect','line','line','spatial'],['route','share road/track with','line','line','spatial'],
 ['within','are within','point polygon','polygon','spatial'],['passes','pass through','line','polygon','spatial'],
 ['endpoints','start/end in','line','polygon','spatial'],['traversed','are traversed by','polygon','line','spatial'],
 ['overlap','overlap','polygon','polygon','spatial'],['border','border','polygon','polygon','spatial'],['contains','contain','polygon','point polygon','spatial'],
] as const;
export function referenceFilter(targets:Entry[],relation:string,index:Memberships,category:string){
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
  const target=targets[0].type;
  if(targets[0].kind==='polygon'){
   if(relation==='within'&&(target==='County'||target==='Borough'&&ref.type==='Borough'))return false;
   if((relation==='overlap'||relation==='contains')&&(target===ref.type||target==='Borough'&&ref.type==='County'))return false;
   if(relation==='border'&&(target==='Postcode district')!==(ref.type==='Postcode district'))return false;
  }
  if(relation==='served')return services.has(ref.id);
  if(relation==='serve')return stopIds.has(ref.id)&&!(category==='TfL modes'&&ref.tflStationId);
  if(relation==='stops')return index.stops.has(ref.id)&&(routeTypes.has(ref.type)||Array.from(index.stations.get(ref.id)!).some(id=>stopIds.has(id)));
  return true;
 };
}
export function serviceMatch(t:Entry,r:Entry,relation:string,index:Memberships){
 if(relation==='served')return t.services.includes(r.id);
 if(relation==='serve')return r.services.includes(t.id);
 const other=index.stations.get(r.id);return !!other&&Array.from(index.stations.get(t.id)??[]).some(id=>other.has(id));
}

export function sharedStopMarkers(entries:Map<string,Entry>,reference:string,selected:string[]){
 const matches=new Set(selected);
 matches.delete(reference);
 const referenceStops=new Set<string>(),matchStops=new Set<string>();
 const candidates:Entry[]=[];
 for(const point of entries.values()){
  if(point.kind!=='point'||point.members)continue;
  const key=point.interchange??point.id;
  const onReference=point.services.includes(reference);
  const onMatch=point.services.some(service=>matches.has(service));
  if(onReference)referenceStops.add(key);
  if(onMatch)matchStops.add(key);
  if(onReference||onMatch)candidates.push(point);
 }
 return candidates.filter(point=>{
  const key=point.interchange??point.id;
  return referenceStops.has(key)&&matchStops.has(key);
 }).map(point=>point.id);
}
