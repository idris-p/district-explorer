import fs from 'node:fs';
import {loadNetwork} from '../scripts/bus-road-matcher.mjs';
const [network,baseline,output]=process.argv.slice(2);
if(!output) throw Error('Supply the network, previous route GeoJSON and audit output path');
const graph=await loadNetwork(network);
const read=p=>JSON.parse(fs.readFileSync(p));
const old=read(baseline).features,now=read('public/data/bus-routes.geojson').features;
let changes=0,ids=new Set();
const stats=[];
for(const [i,f] of now.entries()){
 const o=old[i];
 if(JSON.stringify(o.properties)!==JSON.stringify(f.properties))throw Error(i);
 const changed=JSON.stringify(f.geometry)!==JSON.stringify(o.geometry);
 if(changed){changes++;ids.add(f.properties.id)}
 // Sample at most 12 m apart. Zero heading adds a fixed five to the distance score.
 // Distances saturate at the graph search radius (30 m). Direction is a review flag only.
 const audit=coords=>{
  let off=0,worst=0,location,reverse=0;
  for(let j=1;j<coords.length;j++){
   const [x,y]=coords[j-1],dx=coords[j][0]-x,dy=coords[j][1]-y;
   const len=Math.hypot(dx*69400,dy*111200),n=Math.ceil(len/12);
   for(let k=0;k<n;k++){
    const p=[x+dx*(k+.5)/n,y+dy*(k+.5)/n];
    const candidates=graph.candidates(p,0,0),d=(candidates[0]?.score??35)-5;
    if(d>5)off+=len/n;
    if(d>worst){worst=d;location=p}
    if(d<1&&len>5&&graph.candidates(p,dx*69400,dy*111200)[0]?.score>7)reverse+=len/n;
   }
  }
  return {off:Math.round(off),worst:+worst.toFixed(1),location,reverse:Math.round(reverse)};
 };
 const after=audit(f.geometry.coordinates),before=changed?audit(o.geometry.coordinates):after;
 stats.push({i,...f.properties,before,after,gain:before.off-after.off});
}
stats.sort((a,b)=>b.gain-a.gain);
console.log({changedRuns:changes,changedRoutes:ids.size,runs:stats.length});
for(const k of ['before','after'])console.log(k,stats.reduce((n,s)=>n+s[k].off,0),stats.reduce((n,s)=>n+s[k].reverse,0));
fs.writeFileSync(output,JSON.stringify(stats));

