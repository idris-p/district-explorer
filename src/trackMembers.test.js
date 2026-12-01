import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {relations,trackPath} from '../scripts/track-members.mjs';
import {geometryKey} from '../scripts/route-selection.mjs';

const load=name=>JSON.parse(readFileSync('public/data/'+name,'utf8'));
it('renders exactly the mapped member paths for each rail service, without connectors',()=>{
 const underground=load('underground.geojson'), modes=load('tfl-modes.geojson');
 const services=new Map();
 function register(line,id){
  if(!services.has(line))services.set(line,new Set());
  for(const way of relations[id].ways)services.get(line).add(way);
 }
 for(const row of load('underground-provenance.json').audit)register('tube:'+row.lineId,row.relationId);
 for(const source of load('tfl-modes-sources.json').sources){
  const mode=modes.features.find(f=>f.properties.name===source.name);
  for(const element of source.elements.filter(id=>id.startsWith('relation/')))
   register(mode.properties.id,Number(element.split('/')[1].split('-')[0]));
 }
 for(const [line,ways] of services){
  const actual=[...underground.features,...modes.features].filter(f=>f.properties.id===line)
   .flatMap(f=>f.geometry.type==='MultiLineString'?f.geometry.coordinates:[f.geometry.coordinates]);
  const keys=new Set(actual.map(path=>geometryKey(line,path)));
  const expected=new Set([...ways].map(way=>geometryKey(line,trackPath(way))));
  expect(keys.size,line).toBe(expected.size);
  expect([...expected].every(key=>keys.has(key)),line).toBe(true);
 }
});

it('keeps each Overground branch on its archived passenger track ways',async()=>{
 const {gunzipSync}=await import('node:zlib');
 const {smoothPath}=await import('../scripts/route-geometry.mjs');
 const {validateOverground}=await import('./tflModes');
 const archive=JSON.parse(gunzipSync(readFileSync('data-sources/overground-ways.json.gz')));
 const routes=validateOverground(load('overground.geojson'));
 for(const line of archive.lines){
  const feature=routes.features.find(f=>f.properties.id==='overground:'+line.id);
  const distinctWays=new Set(line.relations.flatMap(r=>r.ways));
  const paths=new Set(feature.geometry.coordinates.map(p=>geometryKey(line.id,p)));
  expect(feature.geometry.coordinates.length).toBe(distinctWays.size);
  for(const way of distinctWays){
   const coordinates=archive.ways[way].coordinates.filter(([x,y],i,p)=>!i||x!==p[i-1][0]||y!==p[i-1][1]);
   expect(paths.has(geometryKey(line.id,smoothPath(coordinates))),line.name+' way '+way).toBe(true);
  }
 }
});
