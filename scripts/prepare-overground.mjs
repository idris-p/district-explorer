import {readFile,writeFile} from 'node:fs/promises';
import {gzipSync,gunzipSync} from 'node:zlib';
import {smoothPath} from './shared/route-geometry.mjs';

const archive='data-sources/overground-ways.json.gz';
const indexUrl='https://raw.githubusercontent.com/ghcpuman902/tfl-components/f4b8f8db28bacac3386dcaed178a955175805a33/data/geography/overground-geometry.json';
async function json(url){
 const response=await fetch(url,{headers:{'User-Agent':'DistrictExplorer/1.0 (London public transport map data importer)'}});
 if(!response.ok)throw Error(response.status+' '+url);
 return response.json();
}
async function snapshot(){
 const catalog=await json('https://api.tfl.gov.uk/Line/Mode/overground');
 const index=await json(indexUrl);
 const lines=[],ways={};
 for(const {id,name} of catalog){
  const features=index.lines.features.filter(f=>f.properties.lineId===id);
  if(!features.length)throw Error('No routes for '+id);
  const relations=[];
  for(const relationId of new Set(features.map(f=>Number(f.properties.featureId.split('/')[1].split('-')[0])))){
   const {elements}=await json('https://api.openstreetmap.org/api/0.6/relation/'+relationId+'/full.json');
   const relation=elements.find(e=>e.type==='relation'&&e.id===relationId);
   const nodes=new Map(elements.filter(e=>e.type==='node').map(n=>[n.id,[n.lon,n.lat]]));
   const tracks=new Map(elements.filter(e=>e.type==='way').map(w=>[w.id,w]));
   const members=relation.members.filter(m=>m.type==='way'&&!/platform|stop/.test(m.role));
   for(const {ref} of members){
    const way=tracks.get(ref);
    if(!['rail','subway','light_rail'].includes(way?.tags?.railway))throw Error('Review track '+ref);
    const coordinates=way.nodes.map(n=>nodes.get(n));
    if(coordinates.some(c=>!c))throw Error('Missing node on '+ref);
    ways[ref]={version:way.version,coordinates};
   }
   relations.push({id:relationId,version:relation.version,ways:members.map(m=>m.ref)});
  }
  lines.push({id,name,colour:features[0].properties.color,relations});
 }
 return {indexUrl,retrievedAt:new Date().toISOString(),lines,ways};
}
let data;
try{data=JSON.parse(gunzipSync(await readFile(archive)))}catch(error){
 if(error.code!=='ENOENT')throw error;
 data=await snapshot();await writeFile(archive,gzipSync(JSON.stringify(data),{level:9}));
}
const features=data.lines.map(({id,name,colour,relations})=>{
 const ids=new Set(relations.flatMap(r=>r.ways));
 const coordinates=[...ids].map(ref=>smoothPath(data.ways[ref].coordinates.filter(([x,y],i,p)=>!i||x!==p[i-1][0]||y!==p[i-1][1])));
 console.log(name,relations.length,'routes,',ids.size,'ways');
 return {type:'Feature',properties:{id:'overground:'+id,name,category:'overground',colour},geometry:{type:'MultiLineString',coordinates}};
});
await writeFile('public/data/overground.geojson',JSON.stringify({type:'FeatureCollection',features}));

await import('./prepare-rail-corridors.mjs');
