import {describe,it,expect} from 'vitest';
import {readFileSync,readdirSync} from 'node:fs';
import {postcodeOrder,validatePostcodes} from './postcodes';
import {clearGroup,matches,selectGroup,toggle} from './geography';

const data=validatePostcodes(JSON.parse(readFileSync('public/data/postcodes.geojson','utf8')));
const manifest=JSON.parse(readFileSync('public/data/postcodes-sources.json','utf8'));

describe('postcode districts',()=>{
 it('has unique, valid, source-backed districts from the supplied postcode areas',()=>{
  const files=readdirSync('data-sources/postcodes',{recursive:true,encoding:'utf8'}).filter(path=>path.endsWith('.geojson'));
  expect(data.features).toHaveLength(files.length);
  for(const feature of data.features){
   const {area,code}=feature.properties;
   const source=JSON.parse(readFileSync(`data-sources/postcodes/${area}/${code}.geojson`,'utf8'));
   expect(feature.geometry).toEqual(source.geometry);
  }
  expect(new Set(data.features.map(f=>f.properties.id)).size).toBe(data.features.length);
  const areas=new Set(data.features.map(f=>f.properties.area));
  expect([...areas].sort()).toEqual([...manifest.includedAreas].sort());
  expect(manifest.includedDistricts).toBe(files.length);
  const borders=JSON.parse(readFileSync('public/data/postcode-borders.geojson','utf8'));
  const regions=new Map(data.features.map(({properties})=>[properties.id,properties.area]));
  const pairs=borders.features.map(({properties}:{properties:{first:string;second:string}})=>{
   const a=regions.get(properties.first), b=regions.get(properties.second);
   expect(a).toBeDefined();
   expect(b).toBeDefined();
   expect(a).not.toBe(b);
   return [a,b].sort().join('/');
  });
  expect(pairs).toContain('SE/SW');
 });
 it('sorts district numbers naturally and keeps search toggles independent of groups',()=>{
  expect(['SE10','SE2','SE1','EC1A'].sort(postcodeOrder.compare)).toEqual(['EC1A','SE1','SE2','SE10']);
  expect(matches('SE10',' se1 ')).toBe(true);
  const ids=toggle(['tube:central'],'postcode:SE1');
  expect(toggle(ids,'postcode:SE1')).toEqual(['tube:central']);
  expect(clearGroup(selectGroup(ids,['postcode:SE1','postcode:SE2']),['postcode:SE1','postcode:SE2'])).toEqual(['tube:central']);
 });
 it('accepts valid multipart polygons and rejects broken rings',()=>{
  const feature=data.features[0];
  const ring=feature.geometry.type==='Polygon'?feature.geometry.coordinates[0]:feature.geometry.coordinates[0][0];
  const synthetic={type:'FeatureCollection',features:[{type:'Feature',properties:feature.properties,geometry:{type:'MultiPolygon',coordinates:[[ring],[ring]]}}]} as typeof data;
  expect(validatePostcodes(synthetic).features[0].geometry.type).toBe('MultiPolygon');
  synthetic.features[0].geometry={type:'Polygon',coordinates:[ring.slice(0,-1)]};
  expect(()=>validatePostcodes(synthetic)).toThrow('Invalid ring');
 });
});
