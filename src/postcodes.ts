import type {FeatureCollection,Polygon,MultiPolygon} from 'geojson';

export type PostcodeData=FeatureCollection<Polygon|MultiPolygon,{id:string;code:string;area:string;category:'postcode'}>;
export const postcodeOrder=new Intl.Collator('en',{numeric:true});
export const postcodeColours:Record<string,string>={
 BR:'#9b3a30',CM:'#366f9a',CR:'#926b21',DA:'#703f9e',E:'#078078',EC:'#c24770',
 EN:'#477b32',HA:'#ad5923',IG:'#4255a2',KT:'#934c75',N:'#67742a',NW:'#1f7798',
 RM:'#b13f40',SE:'#347c64',SL:'#8b59ac',SM:'#a97012',SW:'#2767b1',TN:'#8a664b',
 TW:'#b34f8c',UB:'#4f6e3a',W:'#bb6639',WC:'#6253a5',WD:'#167e8a'
};
export function validatePostcodes(data:PostcodeData){
 if(data.type!=='FeatureCollection'||!Array.isArray(data.features)||!data.features.length)throw Error('Invalid postcode collection');
 const ids=new Set<string>();
 for(const feature of data.features){
  const {id,code,area,category}=feature.properties;
  if(!/^[A-Z]{1,2}\d{1,2}[A-Z]?$/.test(code)||id!==`postcode:${code}`||area!==code.match(/^[A-Z]+/)?.[0]||category!=='postcode'||ids.has(id)||!postcodeColours[area])throw Error(`Invalid postcode district ${id}`);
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
