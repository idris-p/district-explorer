import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const blinds=JSON.parse(readFileSync(new URL('../data-sources/bus-blinds.json',import.meta.url)));

export function busEndpoints(features){
 const points=new Map();
 for(const {properties:{id,contract,direction,run},geometry:{coordinates}} of features){
  const key=[contract,direction,run].join('/');
  const [from,destination,departureArea]=blinds[key]??[];
  if(!destination||(!from&&!departureArea))throw Error('Missing endpoint label for '+key);
  for(const [point,role] of [[coordinates[0],'start'],[coordinates.at(-1),'end']]){
   // A shared terminus can have separate arrivals and departures to different places.
   const location=id+'|'+point.join(',')+'|'+destination;
   const existing=points.get(location);
   if(existing){
    const props=existing.properties;
    if(props.role!==role)props.role='both';
    if(role==='end'||from){
     delete props.departureOnly;
     delete props.departureArea;
    }
    continue;
   }
   const properties={id,destination,role};
   if(role==='start'&&!from)Object.assign(properties,{departureOnly:true,departureArea});
   points.set(location,{type:'Feature',properties,geometry:{type:'Point',coordinates:point}});
  }
 }
 return {type:'FeatureCollection',features:[...points.values()]};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const routes=JSON.parse(readFileSync('public/data/bus-routes.geojson'));
 writeFileSync('public/data/bus-endpoints.geojson',JSON.stringify(busEndpoints(routes.features)));
 await import('./split-buses.mjs');
}
