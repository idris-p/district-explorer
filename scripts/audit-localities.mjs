import {localityIndex} from '../src/roadLocalities.ts';
import {areaNames} from '../src/roads.ts';
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';

function read(path){
 const bytes=readFileSync('public/data/'+path);
 return JSON.parse(path.endsWith('.gz')?gunzipSync(bytes):bytes);
}
const settlements=read('settlements.json.gz');
const lookup=localityIndex(read('road-localities.json.gz'),settlements);
const reviewBorough=process.argv[2];
const evidence=new Map();
const features=read('boroughs.geojson').features;
features.push(...read('counties.geojson').features.filter(f=>f.properties.name==='City of London'));
for(const f of features){
 let west=Infinity,south=Infinity,east=-Infinity,north=-Infinity;
 for(const [x,y] of f.geometry.coordinates.flat(f.geometry.type==='Polygon'?1:2)){
  west=Math.min(x,west);south=Math.min(y,south);east=Math.max(x,east);north=Math.max(y,north);
 }
 f.contains=([x,y])=>x>=west&&x<=east&&y>=south&&y<=north;
}
const seen=new Set(),counts={},sources={};
const lists=new Map(features.map(f=>[f.properties.name,new Map()]));
function inspect(road,location){
 const borough=areaNames(location,{features:features.filter(f=>f.contains(location))});
 const names=borough.split(', ');
 const match=lookup({road,location},names);
 if(!match||/^(greater )?london$|^unavailable$/i.test(match.place))throw Error('Missing locality for road '+road.properties.id);
 if(match)for(const name of names){
  const list=lists.get(name);
  if(!list)continue;
  if(!list.has(match.place))list.set(match.place,new Set());
  list.get(match.place).add(road.properties.id);
  if(name===reviewBorough){
   if(!evidence.has(match.place))evidence.set(match.place,{methods:new Set(),stronger:new Set()});
   const entry=evidence.get(match.place);
   entry.methods.add(match.source);
   if(match.source!=='Nearest settlement')entry.stronger.add(road.properties.id);
  }
 }
 return {borough,match};
}
for(const tile of read('roads/index.json'))for(const road of read('roads/'+tile+'.json.gz').features){
 if(road.properties.name==='Unnamed road'||seen.has(road.properties.id))continue;
 seen.add(road.properties.id);
 // Preserve the sampling convention used in the original measurement.
 const line=road.geometry.coordinates[0],location=line[Math.floor(line.length/2)];
 const {borough,match}=inspect(road,location);
 // For the inspection lists include endpoints, disconnected parts and long roads.
 for(const part of road.geometry.coordinates){
  let remaining=100;
  if(part[0]!==location)inspect(road,part[0]);
  for(let i=1;i<part.length;i++){
   const [x,y]=part[i-1],dx=part[i][0]-x,dy=part[i][1]-y;
   const length=Math.hypot(dx*69400,dy*111250);
   for(;remaining<length;remaining+=100)inspect(road,[x+dx*remaining/length,y+dy*remaining/length]);
   remaining-=length;
  }
  if(part.at(-1)!==location)inspect(road,part.at(-1));
 }
 for(const key of [borough,'Total']){
  const stat=counts[key]??={roads:0,specific:0};
  stat.roads++;
  if(match)stat.specific++;
 }
 const source=match?.source??'Unavailable';
 sources[source]=(sources[source]??0)+1;
}
for(const f of features)if(!counts[f.properties.name])throw Error(f.properties.name);
const report=['Greater London localities by borough','',
 'Numbers count distinct named or numbered roads with at least one sample in that locality.',
 'A road may span multiple localities. Check small counts for potential boundary spillover.'];
for(const borough of [...lists.keys()].sort()){
 const list=lists.get(borough);
 const names=[...list.keys()].sort((a,b)=>a.localeCompare(b,'en-GB'));
 const ranked=[...names].sort((a,b)=>list.get(b).size-list.get(a).size);
 report.push('',borough+' ('+names.length+')','-'.repeat(borough.length),...ranked.map(n=>n+' — '+list.get(n).size));
 if(borough===reviewBorough){
  const prefix=borough.toLowerCase().replaceAll(' ','-');
  writeFileSync(prefix+'-localities.txt',names.join('\n')+'\n');
  const lines=['Locality\tRoads\tFallback only\tMatch methods\tSettlement records (including neighbouring boroughs)'];
  for(const name of ranked){
   const {methods,stronger}=evidence.get(name);
   const records=[...settlements.points,...settlements.areas.map(([p])=>p)].filter(p=>p[0]===name)
    .map(p=>p[5]+' '+p[3]+' ('+p[4]+')');
   lines.push([name,list.get(name).size,list.get(name).size-stronger.size,[...methods].sort().join(', '),records.join(', ')||'Road label only'].join('\t'));
  }
  writeFileSync(prefix+'-locality-evidence.tsv',lines.join('\n')+'\n');
 }
}
writeFileSync('localities-by-borough.txt',report.join('\n')+'\n');
console.log(JSON.stringify({counts,sources},null,2));
