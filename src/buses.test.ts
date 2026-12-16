import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {validateBusIndex} from './buses';

const load=(name:string)=>JSON.parse(readFileSync('public/data/'+name,'utf8'));
it('covers the public route catalogue and preserves each recorded directional run',()=>{
 const routes=validateBusIndex(load('bus-index.json'));
 const geo=load('bus-routes.geojson') as GeoJSON.FeatureCollection<GeoJSON.LineString,{id:string;contract:string;direction:string;run:string}>;
 const source=load('bus-sources.json') as {routes:{id:string;runs:{contract:string;direction:string;run:string;points:number;renderedPoints:number}[]}[]};
 const signature=(id:string,contract:string,direction:string,run:string,n:number)=>[id,contract,direction,run,n].join('/');
 const keys=geo.features.map(({geometry,properties:p})=>signature(p.id,p.contract,p.direction,p.run,geometry.coordinates.length));
 expect(keys.sort()).toEqual(source.routes.flatMap(({id,runs})=>runs.map(r=>signature(id,r.contract,r.direction,r.run,r.renderedPoints))).sort());
 expect(new Set(geo.features.map(f=>f.properties.id))).toEqual(new Set(routes.map(r=>r.id)));
 expect(routes.length).toBe(677);
 const oneWay=source.routes.filter(r=>new Set(r.runs.map(run=>run.direction)).size===1).map(r=>r.id);
 expect(oneWay.sort()).toEqual(['bus:628','bus:685','bus:h10','bus:h18','bus:h19','bus:h2','bus:h9']);
 for(const id of ['bus:24','bus:n15','bus:sl1'])expect(geo.features.filter(f=>f.properties.id===id).length).toBeGreaterThanOrEqual(2);
});


it('indexes the extent of each rendered route and accounts for fallback distance',()=>{
 const routes=validateBusIndex(load('bus-index.json'));
 const {features}=load('bus-routes.geojson') as GeoJSON.FeatureCollection<GeoJSON.LineString,{id:string}>;
 const extents=new Map<string,number[]>();
 for(const feature of features){
  const id=feature.properties.id;
  const b=extents.get(id)??[Infinity,Infinity,-Infinity,-Infinity];
  for(const [x,y] of feature.geometry.coordinates){
   b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],y);b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],y);
  }
  extents.set(id,b);
 }
 for(const route of routes)expect(extents.get(route.id)).toEqual(route.bounds);
 const {alignment}=load('bus-sources.json');
 const gaps=load('bus-road-fallbacks.json') as {start:number;end:number;metres:number}[];
 expect(alignment.matchedPercent).toBeCloseTo(100*(1-alignment.fallbackMetres/alignment.traceMetres),4);
 expect(Math.abs(gaps.reduce((n,g)=>n+g.metres,0)-alignment.fallbackMetres)).toBeLessThan(gaps.length/2);
 expect(gaps.every((g,i)=>g.start<g.end&&(!i||g.metres<=gaps[i-1].metres))).toBe(true);
});

it('keeps the ten Silvertown crossings on the correct directional bore',()=>{
 const routes=load('bus-routes.geojson') as GeoJSON.FeatureCollection<GeoJSON.LineString,{contract:string;run:string}>;
 let count=0;
 for(const {geometry,properties:{contract,run}} of routes.features){
  const key=contract+'/'+run;
  const north=['108/3','N108/3','129/2','SL4/2','SCS/1'].includes(key);
  if(!north&&!['108/4','N108/4','129/1','SL4/1','SCS/2'].includes(key))continue;
  count++;
  const c=geometry.coordinates;
  const anchors=north?[[.0070918,51.4997268],[.0120485,51.5018607],[.0146019,51.5043083]]:
   [[.0149345,51.5042615],[.0139046,51.5027673],[.0105947,51.5008489]];
  let previous=-1;
  for(const [x,y] of anchors){
   const index=c.findIndex(([u,v])=>x===u&&y===v);
   expect(index,key).toBeGreaterThan(previous);
   previous=index;
  }
 }
 expect(count).toBe(10);
});
