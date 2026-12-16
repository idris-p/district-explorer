import Zip from 'adm-zip';
import {readFileSync,writeFileSync} from 'node:fs';
// TfL iBus Base_Version_20261127. Put Destination_20261127.zip and
// Stop_Point_20261127.zip in .data-temp as Destination.zip and Stop_Point.zip,
// and Pattern_data_<contract>_20261127.zip as bus-patterns/<contract>.zip.
// Run after preparing geometry, then run scripts/bus-endpoints.mjs.
function xml(file,prefix){
 const entry=new Zip('.data-temp/'+file+'.zip').getEntries().find(e=>e.entryName.startsWith(prefix));
 if(!entry?.entryName.endsWith('_20261127.xml')) throw Error('Wrong iBus version: '+file);
 return entry.getData().toString();
}
const names=new Map([...xml('Destination','Destination_').matchAll(/<Destination aDestination_Idx="(\d+)">\s*<Long_Destination_Name>([^<]+)/g)].map(([,id,name])=>[id,name.replaceAll('&amp;','&').replaceAll('&apos;',"'")]));
const stops=new Map([...xml('Stop_Point','Stop_Point_').matchAll(/<Stop_Point aStop_Point_Idx="(\d+)">[\s\S]*?<Stop_Name>([^<]*)<\/Stop_Name>[\s\S]*?<Location_Longitude>([^<]+)<[\s\S]*?<Location_Latitude>([^<]+)</g)].map(([,id,name,x,y])=>[id,{name,x:+x,y:+y}]));
const cache=new Map();
function destinations(contract){
 if(cache.has(contract))return cache.get(contract);
 const entries=xml('bus-patterns/'+contract,'Stop_In_Pattern_');
 const choices=new Map();
 for(const [,id,stop] of entries.matchAll(/aDestination_Idx="(\d+)" aStop_Point_Idx="(\d+)"/g)){
  if(names.has(id)&&stops.has(stop))choices.set(stop+'/'+id,{...stops.get(stop),blind:names.get(id)});
 }
 const result=[...choices.values()];
 cache.set(contract,result);
 return result;
}
const features=JSON.parse(readFileSync('public/data/bus-routes.geojson')).features;
const distance=([x,y],[u,v])=>Math.hypot((x-u)*69400,(y-v)*111200);
function nearest(contract,point){
 const options=destinations(contract).map(({x,y,blind})=>({blind,d:distance(point,[x,y])})).sort((a,b)=>a.d-b.d);
 // Multiple blind codes share these exact stops, including short workings.
 const ties=options.filter(c=>c.d===options[0].d);
 const preferred={EL1:'Ilford Hill',NEL1:'Ilford Hill','453':'Marylebone',N453:'Marylebone'}[contract];
 return ties.find(c=>c.blind===preferred)??options[0];
}
const arrivals=features.map(({properties:{contract,id},geometry:{coordinates}})=>{
 const point=coordinates.at(-1);
 const match=nearest(contract,point);
 if(!match || match.d>40 || match.blind.includes('NO BLIND')) throw Error('Check arrival '+contract);
 return {id,point,blind:match.blind};
});
const labels={};
for(const [i,{properties:{id,contract,direction,run},geometry:{coordinates}}] of features.entries()){
 const point=coordinates[0];
 const key=[contract,direction,run].join('/');
 const opposite=arrivals.filter(a=>a.id===id).sort((a,b)=>distance(point,a.point)-distance(point,b.point))[0];
 const match=nearest(contract,point);
 // Prefer the actual arrival blind across a terminus over a nearby short turn.
 // 259 and 633 start farther from the corresponding alighting stop.
 let from=null;
 if(distance(point,opposite.point)<=500)from=opposite.blind;
 else if((match.d<=500 || ['259','633'].includes(contract)) && !match.blind.includes('NO BLIND'))from=match.blind;
 labels[key]=[from,arrivals[i].blind];
 if(!from){
  // A departure-only point has no incoming blind. Use the local boarding
  // place, including hail-and-ride points absent from the public stop layer.
  let nearestStop,metres=50;
  for(const stop of stops.values()){
   const d=distance(point,[stop.x,stop.y]);
   if(d<metres){nearestStop=stop;metres=d;}
  }
  if(!nearestStop)throw Error('Check departure location '+key);
  labels[key].push(nearestStop.name.replaceAll('&amp;','&').replaceAll('&apos;',"'").replace(/^Hail & Ride /i,''));
 }
}
writeFileSync('data-sources/bus-blinds.json',JSON.stringify(labels,null,1)+'\n');
