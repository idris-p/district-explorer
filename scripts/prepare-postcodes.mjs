import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import mapshaper from 'mapshaper';
import {parseKml} from './postcode-kml.mjs';

const indexUrl='https://en.wikipedia.org/wiki/List_of_postcode_areas_in_the_United_Kingdom';
const dir='.data-official/postcodes';
const get=async url=>{const response=await fetch(url);if(!response.ok)throw Error(`${response.status} ${url}`);return response.text();};
const html=await get(indexUrl);
const areas=[...new Set([...html.matchAll(/\/wiki\/([A-Z]{1,2})_postcode_area/g)].map(match=>match[1]))].sort();
console.log('Area candidates',areas.length,areas.join(' '));
await mkdir(dir,{recursive:true});
const source=[];
const all=[];
async function processArea(area){
 const title=`Template:Attached_KML/${area}_postcode_area`;
 const url=`https://en.wikipedia.org/w/index.php?title=${encodeURIComponent(title)}&action=raw`;
 try{
  const xml=await readFile(`${dir}/${area}.kml`,'utf8').catch(()=>get(url));
  if(!xml.includes('<kml'))throw Error('No attached KML');
  const features=parseKml(xml,area);
  await writeFile(`${dir}/${area}.kml`,xml);
  source.push({area,url,status:'downloaded',districts:features.length});
  all.push(...features);
 }catch(error){source.push({area,url,status:'unavailable',error:String(error.message)});}
}
for(let start=0;start<areas.length;start+=4)await Promise.all(areas.slice(start,start+4).map(processArea));
const duplicates=all.map(f=>f.properties.id).filter((id,index,ids)=>ids.indexOf(id)!==index);
if(duplicates.length)throw Error(`Duplicate district IDs: ${duplicates.join(', ')}`);
console.log('Downloaded',source.filter(s=>s.status==='downloaded').length,'areas;',all.length,'districts');
await writeFile(`${dir}/all.geojson`,JSON.stringify({type:'FeatureCollection',features:all}));
const counties=JSON.parse(await readFile('public/data/counties.geojson','utf8'));
const london=counties.features.filter(f=>['county:greater-london','county:city-of-london'].includes(f.properties.id));
await writeFile(dir+'/london-mask.geojson',JSON.stringify({type:'FeatureCollection',features:london}));
await mapshaper.runCommands(`-i ${dir}/all.geojson -clip ${dir}/london-mask.geojson -o ${dir}/intersection.geojson format=geojson`);
const clipped=JSON.parse(await readFile(`${dir}/intersection.geojson`));
function signedArea(ring){let value=0;for(let i=1;i<ring.length;i++)value+=ring[i-1][0]*ring[i][1]-ring[i][0]*ring[i-1][1];return value/2;}
function areaOf(geometry){const polygons=geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates;return polygons.reduce((sum,rings)=>sum+Math.abs(signedArea(rings[0]))-rings.slice(1).reduce((n,ring)=>n+Math.abs(signedArea(ring)),0),0);}
const included=new Set(clipped.features.filter(f=>f.geometry&&areaOf(f.geometry)>1e-12).map(f=>f.properties.id));
const features=all.filter(f=>included.has(f.properties.id));
const numeric=new Intl.Collator('en',{numeric:true});features.sort((a,b)=>numeric.compare(a.properties.code,b.properties.code));
await writeFile('public/data/postcodes.geojson',JSON.stringify({type:'FeatureCollection',features}));
await mapshaper.runCommands("-i public/data/postcodes.geojson -lines where='!!(A && B && A.area != B.area)' each='first=A.id,second=B.id' -filter-fields first,second -o public/data/postcode-borders.geojson format=geojson force");
const usedAreas=[...new Set(features.map(f=>f.properties.area))];
await mkdir('data-sources/postcodes',{recursive:true});
for(const area of usedAreas)await copyFile(`${dir}/${area}.kml`,`data-sources/postcodes/${area}.kml`);
for(const area of usedAreas){
 const item=source.find(s=>s.area===area);
 try{
  const page=await get(`https://en.wikipedia.org/wiki/Template:Attached_KML/${area}_postcode_area`);
  const revision=page.match(/wgRevisionId":(\d+)/)?.[1];
  if(!revision)throw Error('No revision ID in page');
  item.revisionId=Number(revision);
 }catch(error){item.revisionError=String(error.message);}
}
const manifest={indexUrl,retrievedAt:new Date().toISOString(),source:'Wikipedia attached KML; community-maintained approximate postcode boundaries',licence:'CC BY-SA 4.0 (Wikipedia page content); see https://en.wikipedia.org/wiki/Wikipedia:Copyrights',candidateAreas:areas.length,availableAreas:source.filter(s=>s.status==='downloaded').length,missingAreas:source.filter(s=>s.status==='unavailable'),includedDistricts:features.length,includedAreas:usedAreas,sources:source.filter(s=>usedAreas.includes(s.area))};
await writeFile('public/data/postcodes-sources.json',JSON.stringify(manifest,null,2));
console.log('Included',features.length,'districts across',manifest.includedAreas.length,'areas:',manifest.includedAreas.join(' '));
