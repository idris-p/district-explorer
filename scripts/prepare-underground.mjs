import {writeFileSync} from 'node:fs';
import {memberArchive,relations as trackRelations,trackPath} from './shared/track-members.mjs';
import {exclusionReason} from './shared/route-selection.mjs';
const revision='f4b8f8db28bacac3386dcaed178a955175805a33';
const base=`https://raw.githubusercontent.com/ghcpuman902/tfl-components/${revision}/data/geography/`;
const read=async path=>{const r=await fetch(base+path);if(!r.ok)throw Error(`${path}: ${r.status}`);return r.json();};
const [source,metadata]=await Promise.all([read('tube-geometry.json'),read('osm-cache/tube-route-stops.json')]);
const relations=new Map(metadata.relations.map(r=>[r.relationId,r]));
const output=new Map(),excluded=[],audit=[],visited=new Set();
for(const f of source.lines.features){
 const relationId=Number(f.properties.featureId.match(/^relation\/(\d+)/)?.[1]);
 const relation=relations.get(relationId),reason=exclusionReason(relation);
 if(reason){excluded.push({featureId:f.properties.featureId,relationId,reason});continue;}
 if(f.geometry.type!=='LineString'||f.geometry.coordinates.length<2)throw Error('Unexpected route geometry');
 const {lineId,lineName,color}=f.properties;
 const direction={relationId,routeName:relation.tags.name,from:relation.tags.from,to:relation.tags.to,via:relation.tags.via??null};
 if(visited.has(relationId))continue;
 visited.add(relationId);
 const outputFeatureIds=[];
 for(const wayId of new Set(trackRelations[relationId].ways)){
  const key=lineId+'/way/'+wayId;
  if(!output.has(key))output.set(key,{
   type:'Feature',id:key,properties:{id:'tube:'+lineId,name:lineName.replace(/ line$/,''),category:'underground',colour:color,directions:[]},
   geometry:{type:'LineString',coordinates:trackPath(wayId)}
  });
  output.get(key).properties.directions.push(direction);
  outputFeatureIds.push(key);
 }
 audit.push({lineId,...direction,outputFeatureIds,...(relation.tags.fixme?{sourceWarning:relation.tags.fixme}:{})});
}
if(excluded.some(e=>/Missing|Ambiguous/.test(e.reason)))throw Error('Unreviewed route metadata: '+JSON.stringify(excluded));
const features=[...output.values()];
if(new Set(features.map(f=>f.properties.id)).size!==11)throw Error('Expected all 11 lines');
writeFileSync('public/data/underground.geojson',JSON.stringify({type:'FeatureCollection',features}));
writeFileSync('public/data/underground-provenance.json',JSON.stringify({revision,geometryUrl:base+'tube-geometry.json',metadataUrl:base+'osm-cache/tube-route-stops.json',memberArchive,method:'One path per mapped track way per line, bounded 5m smoothing within each way',excluded,audit},null,2));
console.log(`${audit.length} relations -> ${features.length} unique paths; ${excluded.length} exclusions; ${features.reduce((n,f)=>n+f.geometry.coordinates.length,0)} vertices`);


await import('./prepare-rail-corridors.mjs');
