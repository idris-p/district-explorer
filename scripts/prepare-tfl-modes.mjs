import {writeFile,readFile} from 'node:fs/promises';
import {memberArchive,relations,trackPath} from './shared/track-members.mjs';

const revision='f4b8f8db28bacac3386dcaed178a955175805a33';
const base='https://raw.githubusercontent.com/ghcpuman902/tfl-components/'+revision+'/data/geography/';
async function json(url){
 const response=await fetch(url,{headers:{'User-Agent':'DistrictExplorer/1.0 (London public transport map data importer)'}});
 if(!response.ok)throw Error(response.status+' '+url);
 return response.json();
}
const modes=[['elizabeth','Elizabeth line','#6950A1'],['dlr','DLR','#00A4A7'],['tram','Trams','#84B817'],['london-cable-car','Cable Car','#DC241F']];
const features=[],sources=[];
for(const [id,name,colour] of modes){
 const paths=new Map();
 const elements=[];
 const cable=id==='london-cable-car';
 const url=cable?'https://api.openstreetmap.org/api/0.6/way/731763350/full.json':base+id+'-geometry.json';
 if(cable){
  const archive='data-sources/cable-car-osm.json';
  let data;
  try{data=JSON.parse(await readFile(archive,'utf8'))}catch(error){
   if(error.code!=='ENOENT')throw error;
   data=await json(url);
   const way=data.elements.find(e=>e.type==='way');
   if(way.version!==24)throw Error('Review newer cableway before updating snapshot');
   await writeFile(archive,JSON.stringify(data));
  }
  const nodes=new Map(data.elements.filter(e=>e.type==='node').map(n=>[n.id,[n.lon,n.lat]]));
  const way=data.elements.find(e=>e.type==='way');
  paths.set('cable',way.nodes.map(n=>nodes.get(n)));
  elements.push('way/'+way.id+'/v'+way.version);
 }else{
  const data=await json(url);
  for(const feature of data.lines.features){
   if(feature.properties.lineId!==id||feature.geometry.type!=='LineString')throw Error('Unexpected route in '+url);
   const relationId=Number(feature.properties.featureId.split('/')[1].split('-')[0]);
   for(const wayId of relations[relationId].ways){
    if(!paths.has(wayId))paths.set(wayId,trackPath(wayId));
   }
   elements.push(feature.properties.featureId);
  }
 }
 const coordinates=[...paths.values()];
 const references=[];
 for(const direction of ['inbound','outbound']){
  const reference='https://api.tfl.gov.uk/Line/'+id+'/Route/Sequence/'+direction;
  const data=await json(reference);
  const stops=new Map(data.stopPointSequences.flatMap(seq=>seq.stopPoint).map(s=>[s.id,s]));
  if(!stops.size)throw Error('No reference stops for '+reference);
  const coverage=[...stops.values()].map(stop=>{
   let nearest=Infinity;
   for(const path of coordinates)for(const [lon,lat] of path){
    nearest=Math.min(nearest,Math.hypot((lon-stop.lon)*69400,(lat-stop.lat)*111200));
   }
   return {name:stop.name,nearestVertexMetres:Math.round(nearest)};
  });
  references.push({direction,url:reference,stops:coverage});
 }
 features.push({type:'Feature',properties:{id:'tfl:'+id,name,category:'tfl-mode',colour},geometry:{type:'MultiLineString',coordinates}});
 sources.push({name,url,elements,references});
 console.log(name,coordinates.length,'paths',references.map(r=>r.stops.reduce((a,b)=>a.nearestVertexMetres>b.nearestVertexMetres?a:b)));
}
await writeFile('public/data/tfl-modes.geojson',JSON.stringify({type:'FeatureCollection',features}));
await writeFile('public/data/tfl-modes-sources.json',JSON.stringify({revision,memberArchive,retrievedAt:new Date().toISOString(),sources},null,2));

await import('./prepare-rail-corridors.mjs');
