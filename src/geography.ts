import type {FeatureCollection, Polygon, MultiPolygon} from 'geojson';
export type BoroughData = FeatureCollection<Polygon|MultiPolygon,{id:string;name:string;category:'borough'}>;
export const matches = (name:string, query:string) => name.toLowerCase().includes(query.trim().toLowerCase());
export const toggle = (ids:string[],id:string) => ids.includes(id)?ids.filter(x=>x!==id):[...ids,id];
export const selectGroup=(ids:string[],groupIds:string[])=>Array.from(new Set([...ids,...groupIds]));
export const clearGroup=(ids:string[],groupIds:string[])=>ids.filter(id=>!groupIds.includes(id));
export function bounds(data:{features:Array<{geometry:{coordinates:unknown}}>}): [number,number,number,number] {
 const result:[number,number,number,number]=[Infinity,Infinity,-Infinity,-Infinity];
 function walk(c:any){if(typeof c[0]==='number'){result[0]=Math.min(result[0],c[0]);result[1]=Math.min(result[1],c[1]);result[2]=Math.max(result[2],c[0]);result[3]=Math.max(result[3],c[1]);}else c.forEach(walk);}
 data.features.forEach(f=>walk(f.geometry.coordinates)); return result;
}
export function validate(data:BoroughData){if(data.type!=='FeatureCollection'||data.features.length!==33)throw Error('Expected 33 local authorities');const ids=new Set(data.features.map(f=>f.properties.id));for(let i=1;i<=33;i++)if(!ids.has(`E090000${String(i).padStart(2,'0')}`))throw Error('Missing authority');data.features.forEach(f=>{if(!f.properties.name||!['Polygon','MultiPolygon'].includes(f.geometry.type))throw Error('Invalid boundary');});return data;}
