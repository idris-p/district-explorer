import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {postcodeOrder,validatePostcodes} from './postcodes';
import {bounds,clearGroup,matches,selectGroup,toggle} from './geography';

const data=validatePostcodes(JSON.parse(readFileSync('public/data/postcodes.geojson','utf8')));
const manifest=JSON.parse(readFileSync('public/data/postcodes-sources.json','utf8'));

describe('postcode districts',()=>{
 it('has unique, valid, source-backed districts from inner and outer London areas',()=>{
  expect(data.features).toHaveLength(302);
  expect(new Set(data.features.map(f=>f.properties.id)).size).toBe(data.features.length);
  const areas=new Set(data.features.map(f=>f.properties.area));
  expect(areas.size).toBe(23);
  for(const area of ['CM','SL','TN','WD','SE','WC'])expect(areas.has(area)).toBe(true);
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
  expect(manifest.sources).toHaveLength(areas.size);
  for(const source of manifest.sources){
   expect(source.revisionId).toBeGreaterThan(0);
   expect(readFileSync(`data-sources/postcodes/${source.area}.kml`,'utf8')).toContain('<kml');
  }
 });
 it('preserves whole source geometry, closed rings, holes and lettered codes',()=>{
  expect(data.features.some(f=>/[A-Z]$/.test(f.properties.code))).toBe(true);
  expect(data.features.some(f=>f.geometry.type==='Polygon'&&f.geometry.coordinates.length>1)).toBe(true);
  const b=bounds(data);
  expect(b[0]).toBeLessThan(-.5);
  expect(b[2]).toBeGreaterThan(.3);
  expect(b[1]).toBeLessThan(51.3);
  expect(b[3]).toBeGreaterThan(51.65);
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
