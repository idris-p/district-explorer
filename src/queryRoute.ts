import type {Geometry,Position} from 'geojson';
import STRtree from 'jsts/org/locationtech/jts/index/strtree/STRtree.js';
import Envelope from 'jsts/org/locationtech/jts/geom/Envelope.js';

// Project to local metres at London's latitude. Compare near-parallel segments only:
// an ordinary crossing or a nearby parallel street must not count as a shared route.
export const routeTolerance={offsetMetres:2,angleDegrees:5,minimumMetres:25};
type Segment={x:number;y:number;dx:number;dy:number;length:number;bounds:Envelope};
function segments(g:Geometry){
 const paths=g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[];
 const result:Segment[]=[];
 const project=([x,y]:Position)=>[69000*x,111200*y];
 for(const path of paths)for(let i=1;i<path.length;i++){
  const [x,y]=project(path[i-1]),[u,v]=project(path[i]),length=Math.hypot(u-x,v-y);
  if(length)result.push({x,y,dx:(u-x)/length,dy:(v-y)/length,length,bounds:new Envelope(x,u,y,v)});
 }
 return result;
}
const indexes=new WeakMap<Geometry,STRtree>();
export function sharesRoute(g:Geometry,h:Geometry){
 let tree=indexes.get(h);
 if(!tree){tree=new STRtree();for(const seg of segments(h))tree.insert(seg.bounds,seg);indexes.set(h,tree);}
 let shared=0;
 for(const a of segments(g)){
  a.bounds.expandBy(routeTolerance.offsetMetres);
  const intervals:number[][]=[];
  for(const b of tree.query(a.bounds).toArray() as Segment[]){
   const cosine=a.dx*b.dx+a.dy*b.dy;
   if(Math.abs(cosine)<Math.cos(routeTolerance.angleDegrees*Math.PI/180))continue;
   const x=b.x-a.x,y=b.y-a.y,start=x*a.dx+y*a.dy,end=start+b.length*cosine;
   const lo=Math.max(0,Math.min(start,end)),hi=Math.min(a.length,Math.max(start,end));
   if(hi<=lo)continue;
   const normal=x*a.dy-y*a.dx,slope=(b.dx*a.dy-b.dy*a.dx)/cosine;
   if(Math.max(Math.abs(normal+(lo-start)*slope),Math.abs(normal+(hi-start)*slope))<=routeTolerance.offsetMetres)intervals.push([lo,hi]);
  }
  let covered=0;
  for(const [lo,hi] of intervals.sort((u,v)=>u[0]-v[0])){shared+=Math.max(0,hi-Math.max(covered,lo));covered=Math.max(covered,hi);}
  if(shared>=routeTolerance.minimumMetres)return true;
 }
 return false;
}
