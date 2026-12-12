import type {Entry, Query, Result} from './query';
import {relations,targetCategories,referenceFilter,memberships,serviceMatch} from './query';
import {spatialMatch} from './querySpatial';
import type {FeatureCollection,Geometry} from 'geojson';

const routeFiles=new Map<string,Promise<Map<string,Geometry[]>>>();
async function routeParts(file:string){
 if(!routeFiles.has(file))routeFiles.set(file,(async()=>{
  const response=await fetch('/data/'+file+'.geojson');if(!response.ok)throw Error('Unable to load route geometry.');
  const data:FeatureCollection=await response.json(),map=new Map<string,Geometry[]>();
  for(const f of data.features){const id=f.properties?.id;if(!map.has(id))map.set(id,[]);map.get(id)!.push(f.geometry);}
  return map;
 })().catch(error=>{routeFiles.delete(file);throw error;}));
 return routeFiles.get(file)!;
}
export async function execute(query:Query,entries:Map<string,Entry>,index=memberships(entries)):Promise<Result>{
 const start=performance.now(),ref=entries.get(query.reference),targets=[...entries.values()].filter(t=>targetCategories(t).includes(query.category));
 if(!ref||!referenceFilter(targets,query.relation,index,query.category)(ref))throw Error('This relationship is unavailable for the selected objects.');
 const service=relations.find(rule=>rule[0]===query.relation)?.[4]==='membership';
 if(!service){
  for(const o of [ref,...targets])if(!o.parts.length){
   const file=o.type==='Bus route'?'bus-routes':o.type==='National Rail operator'?'national-rail':'';
   if(!file)throw Error('Missing geometry for '+o.name);
   o.parts=(await routeParts(file)).get(o.id)??[];
   if(!o.parts.length)throw Error('Missing geometry for '+o.name);
  }
 }
 const ids=targets.filter(t=>t.id!==ref.id&&(service?serviceMatch(t,ref,query.relation,index):spatialMatch(t,ref,query.relation))).map(t=>t.id);
 return {query,reference:ref.id,ids,status:'success',duration:performance.now()-start};
}
