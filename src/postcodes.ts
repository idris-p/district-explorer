import type {FeatureCollection,Polygon,MultiPolygon} from 'geojson';

export type PostcodeData=FeatureCollection<Polygon|MultiPolygon,{id:string;code:string;area:string;category:'postcode'}>;
export const postcodeOrder=new Intl.Collator('en',{numeric:true});
// Tile each component independently so tiny rings rounding to tile pixels
// cannot affect how the renderer groups the other polygons in a district.
export function postcodeRenderData(data:PostcodeData):PostcodeData {
 return {type:'FeatureCollection',features:data.features.flatMap(feature=>{
  if(feature.geometry.type==='Polygon')return [feature];
  return feature.geometry.coordinates.map(coordinates=>({
   ...feature,geometry:{type:'Polygon' as const,coordinates}
  }));
 })};
}
const supportedAreas = new Set('BR CM CR DA E EC EN HA IG KT N NW RM SE SL SM SW TN TW UB W WC WD'.split(' '));
export function validatePostcodes(data:PostcodeData){
 if(data.type!=='FeatureCollection'||!Array.isArray(data.features)||!data.features.length)throw Error('Invalid postcode collection');
 const ids=new Set<string>();
 for(const feature of data.features){
  const {id,code,area,category}=feature.properties;
  if(!/^[A-Z]{1,2}\d{1,2}[A-Z]?$/.test(code)||id!==`postcode:${code}`||area!==code.match(/^[A-Z]+/)?.[0]||category!=='postcode'||ids.has(id)||!supportedAreas.has(area))throw Error(`Invalid postcode district ${id}`);
  if(!['Polygon','MultiPolygon'].includes(feature.geometry.type))throw Error(`Invalid geometry ${id}`);
  const polygons=feature.geometry.type==='Polygon'?[feature.geometry.coordinates]:feature.geometry.coordinates;
  if(!polygons.length)throw Error(`Empty geometry ${id}`);
  for(const polygon of polygons)for(const ring of polygon){
   if(ring.length<4||ring.some(point=>point.length<2||!point.slice(0,2).every(Number.isFinite))||ring[0][0]!==ring.at(-1)?.[0]||ring[0][1]!==ring.at(-1)?.[1])throw Error(`Invalid ring ${id}`);
  }
  ids.add(id);
 }
 return data;
}
