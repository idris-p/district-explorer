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

it('labels every unique endpoint using the full destination for each run',()=>{
 const endpoints=load('bus-endpoints.geojson') as GeoJSON.FeatureCollection<GeoJSON.Point,{id:string;destination:string;departureOnly?:boolean;departureArea?:string;role:string}>;
 const lines=load('bus-routes.geojson') as GeoJSON.FeatureCollection<GeoJSON.LineString,{id:string;contract:string;direction:string;run:string}>;
 const blinds=JSON.parse(readFileSync('data-sources/bus-blinds.json','utf8'));
 const location=(id:string,p:number[])=>id+'|'+p.join(',');
 const points=new Map(endpoints.features.map(f=>[location(f.properties.id,f.geometry.coordinates)+'|'+f.properties.destination,f.properties]));
 // The two directions of the 357 now share a road position at Whipps Cross.
 expect(new Set(endpoints.features.map(f=>location(f.properties.id,f.geometry.coordinates))).size).toBe(2458);
 expect(points.get('bus:357|0.0014718,51.5815562|Whipps Cross')?.role).toBe('end');
 expect(points.get('bus:357|0.0014718,51.5815562|Chingford Hatch')?.role).toBe('start');
 expect(endpoints.features.length).toBe(points.size);
 const starts=new Set<string>(),ends=new Set<string>();
 for(const {geometry,properties:{id,contract,direction,run}} of lines.features){
  const [from,to,departureArea]=blinds[[contract,direction,run].join('/')];
  const startKey=location(id,geometry.coordinates[0])+'|'+to;
  const endKey=location(id,geometry.coordinates.at(-1)!)+'|'+to;
  starts.add(startKey);
  ends.add(endKey);
  const start=points.get(startKey);
  const end=points.get(endKey);
  expect(start?.destination).toBe(to);
  if(contract==='89')expect(to).toBe(direction==='1'?'Slade Green':'Lewisham Station');
  if(contract==='229'&&run==='3')expect(start?.destination).toBe('Thamesmead');
  expect(!!start?.departureOnly).toBe(!from);
  expect(start?.departureArea).toBe(departureArea);
  expect(end?.departureArea).toBeUndefined();
  expect(end?.destination).toBe(to);
  expect(to).toBeTruthy();
 }
 expect(points.size).toBe(new Set([...starts,...ends]).size);
 for(const [key,point] of points){
  expect(point.role,key).toBe(starts.has(key)?ends.has(key)?'both':'start':'end');
  if(point.departureOnly)expect(point.role).toBe('start');
 }
 const names=new Set([...points.values()].filter(p=>p.id==='bus:129').map(p=>p.destination));
 expect(names).toEqual(new Set(['Lewisham, Shopping Centre','Gallions Reach, Great Eastern Quay']));
 expect([...points.values()].every(p=>!p.destination.includes('NO BLIND'))).toBe(true);
});

it('follows the road bends through Woolwich and Rennell Street in travel order',()=>{
 const routes=load('bus-routes.geojson') as GeoJSON.FeatureCollection<GeoJSON.LineString,{contract:string;run:string}>;
 function through(contract:string,run:string,anchors:number[][]){
  const coords=routes.features.find(f=>f.properties.contract===contract&&f.properties.run===run)!.geometry.coordinates;
  let last=-1;
  for(const [x,y] of anchors){
   const index=coords.findIndex(([u,v],i)=>i>last&&u===x&&v===y);
   expect(index,contract+' at '+x+','+y).toBeGreaterThan(last);
   last=index;
  }
 }
 through('SL11','1',[[.0606527,51.4937747],[.0611061,51.4939614],[.0617129,51.4937333]]);
 through('386','2',[[.0616339,51.4824232],[.0620527,51.4824963],[.0617682,51.4820971]]);
 for(const contract of ['75','89','178','181','185','208','261','284','484','621','P4']){
  through(contract,contract==='178'?'2':'1',[[-.0124386,51.4636682],[-.0121742,51.4635355],[-.0117335,51.4636209],[-.0108581,51.4637976]]);
 }
});
