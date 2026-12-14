import type {Feature, FeatureCollection, MultiLineString, Polygon, MultiPolygon} from 'geojson';
import type {Map as LondonMap} from 'maplibre-gl';


export type Road = Feature<MultiLineString,{id:number;name:string}>;
export type RoadHit = {road:Road;location:[number,number]};
export const emptyRoads:FeatureCollection={type:'FeatureCollection',features:[]};

export function tileKey(lng:number,lat:number){
 const x=Math.floor((lng+180)/360*16384);
 const y=Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*8192);
 return x+'-'+y;
}

let index:Promise<Set<string>>|undefined;
const tiles=new Map<string,Promise<Road[]>>();
async function response(path:string){
 const result=await fetch('/data/roads/'+path);
 if(!result.ok)throw Error('Road tile unavailable');
 return result;
}
export function loadRoads(key:string){
 const existing=tiles.get(key);
 if(existing)return existing;
 index??=response('index.json').then(r=>r.json()).then(keys=>new Set<string>(keys)).catch(error=>{index=undefined;throw error;});
 const promise=index.then(async keys=>{
  if(!keys.has(key))return [];
  const data=await response(key+'.json.gz');
  const bytes=new Uint8Array(await data.arrayBuffer());
  const blob=new Blob([bytes]);
  const stream=bytes[0]===0x1f&&bytes[1]===0x8b?blob.stream().pipeThrough(new DecompressionStream('gzip')):blob.stream();
  return (await new Response(stream).json()).features as Road[];
 }).catch(error=>{tiles.delete(key);throw error;});
 if(tiles.size>=16)tiles.delete(tiles.keys().next().value!);
 tiles.set(key,promise);
 return promise;
}

type Bounds=[number,number,number,number];
const lineBounds=new WeakMap<number[][],Bounds>();
function boundsOf(line:number[][]){
 const cached=lineBounds.get(line);
 if(cached)return cached;
 const bounds:Bounds=[Infinity,Infinity,-Infinity,-Infinity];
 for(const [x,y] of line){
  bounds[0]=Math.min(bounds[0],x);
  bounds[1]=Math.min(bounds[1],y);
  bounds[2]=Math.max(bounds[2],x);
  bounds[3]=Math.max(bounds[3],y);
 }
 lineBounds.set(line,bounds);
 return bounds;
}

export function nearestRoad(map:Pick<LondonMap,'project'|'unproject'>,roads:Road[],point:{x:number;y:number}):RoadHit|null{
 // The London map is north-up, with rotation and pitch disabled.
 const nw=map.unproject([point.x-6,point.y-6]);
 const se=map.unproject([point.x+6,point.y+6]);
 let best=36, hit:RoadHit|null=null;
 for(const road of roads){
  for(const line of road.geometry.coordinates){
   const [west,south,east,north]=boundsOf(line);
   if(east<nw.lng||west>se.lng||north<se.lat||south>nw.lat)continue;
   let a=map.project([line[0][0],line[0][1]]);
   for(let i=1;i<line.length;i++){
    const b=map.project([line[i][0],line[i][1]]);
    const dx=b.x-a.x,dy=b.y-a.y;
    const t=Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.y-a.y)*dy)/(dx*dx+dy*dy||1)));
    const x=a.x+t*dx,y=a.y+t*dy;
    const distance=(point.x-x)**2+(point.y-y)**2;
    if(distance<best||(distance===best&&(!hit||road.properties.id<hit.road.properties.id))){
     best=distance;
     hit={road,location:map.unproject([x,y]).toArray()};
    }
    a=b;
   }
  }
 }
 return hit;
}
export function areaNames(location:[number,number],data?:FeatureCollection<Polygon|MultiPolygon,{name?:string;code?:string}>){
 return data?.features.filter(f=>covers(location,f.geometry)).map(f=>f.properties.name??f.properties.code).join(', ')||'Unavailable';
}

function ringPosition([x,y]:[number,number],ring:number[][]){
 let interior=false;
 for(let i=1;i<ring.length;i++){
  const [ax,ay]=ring[i-1],[bx,by]=ring[i];
  const dx=bx-ax,dy=by-ay;
  const cross=(x-ax)*dy-(y-ay)*dx;
  // Allow for roundoff when a projected point is converted back to longitude and latitude.
  const eps=1e-8;
  if(Math.abs(cross)<=eps*(Math.abs(dx)+Math.abs(dy))&&
     x>=Math.min(ax,bx)-eps&&x<=Math.max(ax,bx)+eps&&
     y>=Math.min(ay,by)-eps&&y<=Math.max(ay,by)+eps)return 0;
  if((ay>y)!==(by>y)&&x<ax+(y-ay)*dx/dy)interior=!interior;
 }
 return interior?1:-1;
}
export function covers(point:[number,number],geometry:Polygon|MultiPolygon){
 const polygons=geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates;
 return polygons.some(([outer,...holes])=>{
  const position=ringPosition(point,outer);
  return position===0||(position===1&&!holes.some(hole=>ringPosition(point,hole)===1));
 });
}
