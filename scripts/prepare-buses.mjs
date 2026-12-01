import Zip from 'adm-zip';
import {readFileSync,writeFileSync} from 'node:fs';

const version='20261127';
const urls={
 geometry:'https://bus.data.tfl.gov.uk/bus-geometry/Route_Geometry_'+version+'.zip',
 mapping:'https://ibus.data.tfl.gov.uk/Base_Version_'+version+'/Line_'+version+'.zip',
 catalogue:'https://api.tfl.gov.uk/Line/Mode/bus',
};
async function input(key,local){
 if(local)return readFileSync(local);
 const response=await fetch(urls[key]);
 if(!response.ok)throw Error(key+' HTTP '+response.status);
 return Buffer.from(await response.arrayBuffer());
}
const [geom,mapping,catalogue]=await Promise.all(Object.keys(urls).map((k,i)=>input(k,process.argv[i+2])));
const routes=new Map(JSON.parse(catalogue).map(({id,name})=>[id,{id:'bus:'+id,name,bounds:[Infinity,Infinity,-Infinity,-Infinity],runs:[]}]));
const linesXml=new Zip(mapping).getEntries()[0].getData().toString();
const names=new Map([...linesXml.matchAll(/<Line aContract_Line_No="([^"]+)">\s*<Service_Line_No>([^<]+)/g)].map(m=>[m[1],m[2].trim().toLowerCase()]));
const features=[],excluded=[];
for(const entry of new Zip(geom).getEntries()){
 const contract=entry.entryName.match(/^Route_Geometry_(\w+)_20261127\.xml$/)?.[1];
 if(!contract)throw Error('Unexpected file '+entry.entryName);
 const service=names.get(contract);
 const route=routes.get(service)??routes.get(contract.toLowerCase());
 if(!route){excluded.push({contract,service});continue}
 const runs=new Map();
 const xml=entry.getData().toString();
 for(const [,attrs,body] of xml.matchAll(/<Route_Geometry ([^>]+)>([\s\S]*?)<\/Route_Geometry>/g)){
  const run=attrs.match(/aLBSL_Run_No="(\d+)"/)[1], sequence=Number(attrs.match(/aSequence_No="(\d+)"/)[1]);
  const direction=body.match(/<Direction>(\d+)</)[1];
  const lon=Number(body.match(/<Location_Longitude>([^<]+)/)[1]),lat=Number(body.match(/<Location_Latitude>([^<]+)/)[1]);
  if(!(lon>-2&&lon<2&&lat>50&&lat<53))throw Error('Invalid bus coordinate '+contract);
  const key=direction+'/'+run;
  if(!runs.has(key))runs.set(key,[]);
  runs.get(key).push([sequence,lon,lat]);
 }
 for(const [key,points] of runs){
  points.sort((a,b)=>a[0]-b[0]);
  if(points.length<2||new Set(points.map(p=>p[0])).size!==points.length)throw Error('Invalid sequence '+contract+' '+key);
  const [direction,run]=key.split('/');
  const coordinates=points.map(([,x,y])=>{
   const b=route.bounds;b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],y);b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],y);
   return [x,y];
  });
  route.runs.push({contract,direction,run,points:points.length});
  features.push({type:'Feature',properties:{id:route.id,contract,direction,run},geometry:{type:'LineString',coordinates}});
 }
}
const index=[...routes.values()].sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true}));
const missing=index.filter(r=>!r.runs.length);
if(missing.length)throw Error('Missing routes '+missing.map(r=>r.name));
const write=(name,obj)=>writeFileSync('public/data/'+name,JSON.stringify(obj));
write('bus-routes.geojson',{type:'FeatureCollection',features});
write('bus-index.json',index.map(({id,name,bounds})=>({id,name,bounds})));
write('bus-sources.json',{version,urls,excluded,routes:index.map(({id,runs})=>({id,runs}))});
console.log(index.length,'routes,',features.length,'runs. Single direction:',index.filter(r=>new Set(r.runs.map(x=>x.direction)).size===1).map(r=>r.name).join(', '));
