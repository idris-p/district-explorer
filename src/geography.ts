import type {FeatureCollection, Polygon, MultiPolygon} from 'geojson';
export type BoroughData = FeatureCollection<Polygon|MultiPolygon,{id:string;name:string;category:'borough'}>;
export type CountyData = FeatureCollection<Polygon|MultiPolygon,{id:string;name:string;category:'county'}>;
export function validateCounties(data:CountyData){
 const expected=['berkshire','buckinghamshire','city-of-london','essex','greater-london','hertfordshire','kent','surrey'];
 const ids=new Set(data.features.map(f=>f.properties.id));
 if(data.features.length!==expected.length||expected.some(name=>!ids.has('county:'+name)))throw Error('Invalid county boundaries');
 return data;
}
export function matches(name:string,query:string){
 return name.toLowerCase().startsWith(query.trim().toLowerCase());
}
export const toggle = (ids:string[],id:string) => ids.includes(id)?ids.filter(x=>x!==id):[...ids,id];
export const selectGroup=(ids:string[],groupIds:string[])=>Array.from(new Set([...ids,...groupIds]));
export const clearGroup=(ids:string[],groupIds:string[])=>{const removed=new Set(groupIds);return ids.filter(id=>!removed.has(id));};
export function bounds(data:{features:Array<{geometry:{coordinates:unknown}}>}): [number,number,number,number] {
 const result:[number,number,number,number]=[Infinity,Infinity,-Infinity,-Infinity];
 function walk(c:any){if(typeof c[0]==='number'){result[0]=Math.min(result[0],c[0]);result[1]=Math.min(result[1],c[1]);result[2]=Math.max(result[2],c[0]);result[3]=Math.max(result[3],c[1]);}else c.forEach(walk);}
 data.features.forEach(f=>walk(f.geometry.coordinates)); return result;
}
export function validate(data:BoroughData){if(data.type!=='FeatureCollection'||data.features.length!==32)throw Error('Expected 32 London boroughs');const ids=new Set(data.features.map(f=>f.properties.id));for(let i=2;i<=33;i++)if(!ids.has(`E090000${String(i).padStart(2,'0')}`))throw Error('Missing authority');data.features.forEach(f=>{if(!f.properties.name||!['Polygon','MultiPolygon'].includes(f.geometry.type))throw Error('Invalid boundary');});return data;}
