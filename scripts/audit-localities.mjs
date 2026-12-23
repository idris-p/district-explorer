import {localityIndex,signsWithLocality} from '../src/features/roads/roadLocalities.ts';
import {areaNames} from '../src/features/roads/roads.ts';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';

function read(path){
 const bytes=readFileSync('public/data/'+path);
 return JSON.parse(path.endsWith('.gz')?gunzipSync(bytes):bytes);
}
const settlements=read('settlements.json.gz');
const lookup=localityIndex(read('road-localities.json.gz'),settlements);
const features=read('boroughs.geojson').features.filter(f=>f.properties.id.startsWith('E09'));
for(const f of features){
 let west=Infinity,south=Infinity,east=-Infinity,north=-Infinity;
 for(const [x,y] of f.geometry.coordinates.flat(f.geometry.type==='Polygon'?1:2)){
  west=Math.min(x,west);south=Math.min(y,south);east=Math.max(x,east);north=Math.max(y,north);
 }
 f.contains=([x,y])=>x>=west&&x<=east&&y>=south&&y<=north;
}
// Check sign text without exporting a separate locality catalogue.
const seen=new Set(),counts=new Map([...signsWithLocality].map(name=>[name,0]));
for(const tile of read('roads/index.json'))for(const road of read('roads/'+tile+'.json.gz').features){
 if(road.properties.name==='Unnamed road'||seen.has(road.properties.id))continue;
 seen.add(road.properties.id);
 const line=road.geometry.coordinates[0],location=line[Math.floor(line.length/2)];
 const featuresHere=features.filter(f=>f.contains(location));
 if(!featuresHere.some(f=>signsWithLocality.has(f.properties.name)))continue;
 const names=areaNames(location,{features:featuresHere}).split(', ');
 if(!names.some(name=>signsWithLocality.has(name)))continue;
 const match=lookup({road,location},names);
 if(!match||/^(greater )?london$|^unavailable$/i.test(match.place))throw Error('Missing sign text for road '+road.properties.id);
 for(const name of names)if(counts.has(name))counts.set(name,counts.get(name)+1);
}
for(const [name,count] of counts)if(!count)throw Error('Missing sign coverage for '+name);
console.table(Object.fromEntries(counts));
