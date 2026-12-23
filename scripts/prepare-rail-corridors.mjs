import {readFileSync,writeFileSync} from 'node:fs';

// Only these service pairs may match distinct, nearby mapped alignments.
// Bounds bracket the junctions. The distance and bearing checks trim branches.
const corridors=[
 ['tube:metropolitan','tube:piccadilly',-.485,51.558,-.369,51.579,true],
 ['overground:lioness','tube:bakerloo',-.34,51.529,-.202,51.596,true],
 ['tube:jubilee','tube:metropolitan',-.286,51.545,-.178,51.573,false],
 ['overground:mildmay','overground:windrush',-.106,51.542,-.071,51.552,false],
 ...[['tube:circle','tube:hammersmith-city',false],['tube:circle','tube:metropolitan',false],['tube:hammersmith-city','tube:metropolitan',true]].map(([a,b,offset])=>[a,b,-.155,51.511,-.073,51.535,offset])
];
const pairs=new Map(corridors.map(([a,b,...rule])=>[[a,b].sort().join('|'),rule]));
const grid=new Map(),exact=new Map(),paths=[],byEndpoints=new Map();
const rounded=point=>point.map(n=>n.toFixed(6)).join(',');
function follows(path,other){
 return path.every(([x,y])=>other.some(([bx,by],i)=>{
  if(!i)return false;
  const [ax,ay]=other[i-1],dx=(bx-ax)*69000,dy=(by-ay)*111200;
  const px=(x-ax)*69000,py=(y-ay)*111200;
  const t=Math.max(0,Math.min(1,(px*dx+py*dy)/(dx*dx+dy*dy||1)));
  return Math.hypot(px-t*dx,py-t*dy)<6;
 }));
}
for(const file of ['underground','overground','tfl-modes','national-rail']){
 const data=JSON.parse(readFileSync('public/data/'+file+'.geojson'));
 for(const [f,feature] of data.features.entries()){
  const {id}=feature.properties,g=feature.geometry;
  for(const [p,path] of (g.type==='LineString'?[g.coordinates]:g.coordinates).entries()){
   const segments=[];
   for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],x=(a[0]+b[0])/2,y=(a[1]+b[1])/2;
    const dx=(b[0]-a[0])*69000,dy=(b[1]-a[1])*111200,length=Math.hypot(dx,dy);
    const key=[a.join(','),b.join(',')].sort().join('|');
    const s={id,x,y,dx,dy,length,key,gx:Math.floor(x*69000/50),gy:Math.floor(y*111200/50)};
    segments.push(s);
    if(!exact.has(key))exact.set(key,new Set());
    exact.get(key).add(id);
    if(file==='national-rail')continue;
    const cell=s.gx+','+s.gy;
    if(!grid.has(cell))grid.set(cell,[]);
    grid.get(cell).push(s);
   }
   const peers=new Set();
   const ends=[rounded(path[0]),rounded(path.at(-1))].sort().join('|');
   const candidates=byEndpoints.get(ends)??[];
   if(file==='national-rail')for(const candidate of candidates){
    if(candidate.file===file||!follows(path,candidate.path)||!follows(candidate.path,path))continue;
    peers.add(candidate.id);
    candidate.peers.add(id);
   }
   candidates.push({file,id,path,peers});
   byEndpoints.set(ends,candidates);
   paths.push([file+'/'+f,p,segments,peers]);
  }
 }
}
// The same sets of operators share thousands of sections across Great Britain.
const groups=new Map(),output={};
function groupIndex(ids){
 const key=[...ids].sort().join('|');
 if(!groups.has(key))groups.set(key,groups.size);
 return groups.get(key);
}
for(const [feature,path,segments,peers] of paths){
 const runs=[];
 for(const [i,s] of segments.entries()){
  const shared=new Set([...exact.get(s.key),...peers]),offset=new Set(shared);
  if(!s.id.startsWith('national-rail:'))
  for(let x=s.gx-1;x<=s.gx+1;x++)for(let y=s.gy-1;y<=s.gy+1;y++)for(const t of grid.get(x+','+y)??[]){
   if(t.id===s.id)continue;
   const rule=pairs.get([s.id,t.id].sort().join('|'));
   if(!rule||s.x<rule[0]||s.y<rule[1]||s.x>rule[2]||s.y>rule[3])continue;
   if(!s.length||!t.length||Math.abs(s.dx*t.dx+s.dy*t.dy)<0.96*s.length*t.length)continue;
   const dx=(s.x-t.x)*69000,dy=(s.y-t.y)*111200;
   if(Math.abs(dx*t.dx+dy*t.dy)/t.length>t.length/2+3||Math.abs(dx*t.dy-dy*t.dx)/t.length>38)continue;
   shared.add(t.id);
   if(rule[4])offset.add(t.id);else offset.delete(t.id);
  }
  if(shared.size<2)continue;
  const group=groupIndex(shared),lanes=groupIndex(offset);
  const prev=runs.at(-1);
  if(prev&&prev[1]===i&&prev[2]===group&&prev[3]===lanes)prev[1]++;
  else runs.push([i,i+1,group,lanes]);
 }
 if(runs.length)(output[feature]??=[])[path]=runs;
}
writeFileSync('src/data/railCorridors.json',JSON.stringify({groups:[...groups.keys()].map(key=>key.split('|')),paths:output})+'\n');
