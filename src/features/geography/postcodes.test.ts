import GeometryFactory from 'jsts/org/locationtech/jts/geom/GeometryFactory.js';
import GeoJSONReader from 'jsts/org/locationtech/jts/io/GeoJSONReader.js';
import OverlayOp from 'jsts/org/locationtech/jts/operation/overlay/OverlayOp.js';
import {describe,it,expect} from 'vitest';
import {readFileSync,readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {basename} from 'node:path';
import {areaNames} from '../roads/roads';
import {postcodeOrder,postcodeRenderData,validatePostcodes} from './postcodes';
import {clearGroup,matches,selectGroup,toggle} from './geography';

const data=validatePostcodes(JSON.parse(readFileSync('public/data/postcodes.geojson','utf8')));
const manifest=JSON.parse(readFileSync('public/data/postcodes-sources.json','utf8'));

describe('postcode districts',()=>{
 it('tiles each SW15 polygon independently under the same selectable district ID',()=>{
  const district=data.features.find(f=>f.properties.code==='SW15')!;
  if(district.geometry.type!=='MultiPolygon')throw Error('Expected multipart SW15');
  const rendered=postcodeRenderData({type:'FeatureCollection',features:[district]});
  expect(rendered.features.map(f=>f.geometry)).toEqual(district.geometry.coordinates.map(coordinates=>({type:'Polygon',coordinates})));
  expect(rendered.features.every(f=>f.properties.id==='postcode:SW15')).toBe(true);
 });
 it('has unique, valid, source-backed districts from the supplied postcode areas',()=>{
  const base=validatePostcodes(JSON.parse(execFileSync(process.execPath,['scripts/prepare-postcodes.mjs','--base-stdout'],{encoding:'utf8',maxBuffer:64*1024*1024})));
  const originalCodes=new Set(base.features.map(f=>f.properties.code));
  const original=data.features.filter(f=>originalCodes.has(f.properties.code));
  expect(original.map(f=>f.properties)).toEqual(base.features.filter(f=>f.properties.code!=='CR9').map(f=>f.properties));
  // Guard the London-region boundaries after the national topology cleanup.
  expect(createHash('sha256').update(JSON.stringify(original)).digest('hex')).toBe('2afcce3e413c526d58ccef04c825a197940b790067f7a1b1a080f323064ef5b4');
  const files=readdirSync('data-sources/postcodes',{recursive:true,encoding:'utf8'}).filter(path=>path.endsWith('.geojson'));
  expect(manifest.inferredCodes).toEqual(['WC1A','WC1R']);
  const expected=new Set([...files.map(file=>basename(file,'.geojson')),...manifest.inferredCodes]);
  for(const code of manifest.excludedCodes)expected.delete(code);
  const codes=data.features.map(f=>f.properties.code);
  expect(new Set(codes)).toEqual(expected);
  expect(codes.some(code=>code.startsWith('BT'))).toBe(false);
  for(const code of ['SE1','NW1','M1','AB10','CF10','ZE1'])expect(codes).toContain(code);
  for(const code of ['SE1P','NW1W','CR9'])expect(codes).not.toContain(code);
  let removed=0;
  for(const feature of base.features){
   const {area,code}=feature.properties;
   if(manifest.inferredCodes.includes(code)){
    expect(feature.geometry.type).toBe('Polygon');
    continue;
   }
   const source=JSON.parse(readFileSync(`data-sources/postcodes/${area}/${code}.geojson`,'utf8'));
   if(code==='E15'){
    const reader=new GeoJSONReader(new GeometryFactory());
    const extended=reader.read(feature.geometry), old=reader.read(source.geometry);
    const e20=reader.read(data.features.find(f=>f.properties.code==='E20')!.geometry);
    expect(OverlayOp.difference(old,extended).getArea()).toBeLessThan(1e-15);
    expect(extended.getArea()-old.getArea()).toBeCloseTo(0.0002236766,9);
    expect(OverlayOp.intersection(extended,e20).getArea()).toBe(0);
    continue;
   }
   const original=source.geometry.type==='Polygon'?[source.geometry.coordinates]:source.geometry.coordinates;
   const retained=feature.geometry.type==='Polygon'?[feature.geometry.coordinates]:feature.geometry.coordinates;
   const rings=new Set(original.map((part:number[][][])=>JSON.stringify(part)));
   for(const part of retained)expect(rings.delete(JSON.stringify(part))).toBe(true);
   removed+=original.length-retained.length;
  }
  expect(new Set(data.features.map(f=>f.properties.id)).size).toBe(data.features.length);
  const areas=new Set(data.features.map(f=>f.properties.area));
  expect([...areas].sort()).toEqual([...manifest.includedAreas].sort());
  expect(manifest.removedRectangles).toEqual(['KT9','W1F']);
  expect(removed).toBe(120);
  expect(manifest.removedPieces).toBe(removed);
  expect(manifest.includedDistricts).toBe(data.features.length);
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
 },30000);
 it('assigns both former CR9 components to CR0',()=>{
  expect(areaNames([-.09393618,51.37338422],data)).toBe('CR0');
  expect(areaNames([-.00158903,51.34301486],data)).toBe('CR0');
 });
 it('uses the enclosed Clitheroe gap for BB7 and publishes the cleanup audit',()=>{
  const report=JSON.parse(readFileSync('public/data/'+manifest.cleanup,'utf8'));
  expect(report.summary.invalid).toBe(0);
  expect(Object.keys(report.modifications)).toHaveLength(report.summary.modified);
  expect(report.summary.districts).toBe(data.features.length);
  expect(report.modifications.BB7[0].operation).toBe('replace');
  const bb7=data.features.filter(f=>f.properties.code==='BB7');
  expect(areaNames([-2.393,53.872],{...data,features:bb7})).toBe('BB7');
  expect(areaNames([-2.49,53.75],{...data,features:bb7})).toBe('Unavailable');
 });
 it('partitions the formerly empty gap south of WC2E between three surrounding districts',()=>{
  expect(areaNames([-.12290049,51.51046080],data)).toBe('WC2E');
  expect(areaNames([-.12288678,51.51043628],data)).toBe('WC2N');
  expect(areaNames([-.12284350,51.51043060],data)).toBe('WC2R');
  expect(areaNames([-.06380575,51.49208804],data)).toBe('SE1'); // Three visible corners
  expect(areaNames([-.12159330,51.50946655],data)).toBe('Unavailable'); // Irregular gap
  expect(areaNames([-.12928164,51.44965459],data)).toBe('Unavailable'); // Protected gap
 });
 it('fills smaller and irregular-edged gaps around W1F and W1B by nearest boundary',()=>{
  expect(areaNames([-.13313071,51.51262743],data)).toBe('W1D');
  expect(areaNames([-.13313071,51.51267100],data)).toBe('W1F');
  expect(areaNames([-.13404836,51.51220515],data)).toBe('W1D');
  expect(areaNames([-.14249481,51.51505880],data)).toBe('W1B');
  expect(areaNames([-.14181483,51.51637416],data)).toBe('W1W');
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
