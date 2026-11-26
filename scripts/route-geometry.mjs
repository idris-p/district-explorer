// Geometry operations in local metre coordinates; no proximity-based branch welding.
export const project=([x,y])=>[x*69400,y*111200];
export const unproject=([x,y])=>[x/69400,y/111200];
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export function smoothPath(path){
 if(path.length<3)return path;
 const p=path.map(project),out=[p[0]];
 for(let i=1;i<p.length-1;i++){
  const a=p[i-1],b=p[i],c=p[i+1],ab=distance(a,b),bc=distance(b,c);
  if(ab<.01||bc<.01)continue;
  // Restrict the entire quadratic to a five-metre ball around the source corner.
  const trim=Math.min(5,ab/4,bc/4);
  const start=[b[0]+(a[0]-b[0])*trim/ab,b[1]+(a[1]-b[1])*trim/ab];
  const end=[b[0]+(c[0]-b[0])*trim/bc,b[1]+(c[1]-b[1])*trim/bc];
  out.push(start);
  for(let step=1;step<=4;step++){const t=step/4,s=1-t;out.push([s*s*start[0]+2*s*t*b[0]+t*t*end[0],s*s*start[1]+2*s*t*b[1]+t*t*end[1]]);}
 }
 out.push(p.at(-1));return out.map(unproject);
}
