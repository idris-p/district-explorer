import {writeFileSync} from 'node:fs';
import {smoothPath} from './route-geometry.mjs';
import {exclusionReason,geometryKey} from './route-selection.mjs';
const revision='f4b8f8db28bacac3386dcaed178a955175805a33';
const base=`https://raw.githubusercontent.com/ghcpuman902/tfl-components/${revision}/data/geography/`;
const read=async path=>{const r=await fetch(base+path);if(!r.ok)throw Error(`${path}: ${r.status}`);return r.json();};
const [source,metadata]=await Promise.all([read('tube-geometry.json'),read('osm-cache/tube-route-stops.json')]);
const relations=new Map(metadata.relations.map(r=>[r.relationId,r]));
const output=new Map(),excluded=[],audit=[];
for(const f of source.lines.features){
 const relationId=Number(f.properties.featureId.match(/^relation\/(\d+)/)?.[1]);
 const relation=relations.get(relationId),reason=exclusionReason(relation);
 if(reason){excluded.push({featureId:f.properties.featureId,relationId,reason});continue;}
 if(f.geometry.type!=='LineString'||f.geometry.coordinates.length<2)throw Error('Unexpected route geometry');
 const {lineId,lineName,color}=f.properties;
 const direction={relationId,routeName:relation.tags.name,from:relation.tags.from,to:relation.tags.to,via:relation.tags.via??null};
 const key=geometryKey(lineId,f.geometry.coordinates);
 let entry=output.get(key);
 if(!entry){
  entry={type:'Feature',id:f.properties.featureId,properties:{id:`tube:${lineId}`,name:lineName.replace(/ line$/,''),category:'underground',colour:color,directions:[]},geometry:{type:'LineString',coordinates:smoothPath(f.geometry.coordinates)}};
  output.set(key,entry);
 }
 entry.properties.directions.push(direction);
 audit.push({lineId,featureId:f.properties.featureId,outputFeatureId:entry.id,...direction,...(relation.tags.fixme?{sourceWarning:relation.tags.fixme}:{})});
}
if(excluded.some(e=>/Missing|Ambiguous/.test(e.reason)))throw Error('Unreviewed route metadata: '+JSON.stringify(excluded));
const features=[...output.values()];
if(new Set(features.map(f=>f.properties.id)).size!==11)throw Error('Expected all 11 lines');
writeFileSync('public/data/underground.geojson',JSON.stringify({type:'FeatureCollection',features}));
writeFileSync('public/data/underground-provenance.json',JSON.stringify({revision,geometryUrl:base+'tube-geometry.json',metadataUrl:base+'osm-cache/tube-route-stops.json',method:'Both passenger directions; whole-path exact duplicate removal only; bounded 5m smoothing; no corridor matching or welding',excluded,audit},null,2));
console.log(`${audit.length} source paths -> ${features.length} unique paths; ${excluded.length} exclusions; ${features.reduce((n,f)=>n+f.geometry.coordinates.length,0)} vertices`);

