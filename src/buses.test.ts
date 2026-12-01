import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {validateBusIndex} from './buses';

const load=(name:string)=>JSON.parse(readFileSync('public/data/'+name,'utf8'));
it('covers the public route catalogue and preserves each recorded directional run',()=>{
 const routes=validateBusIndex(load('bus-index.json'));
 const geo=load('bus-routes.geojson') as GeoJSON.FeatureCollection<GeoJSON.LineString,{id:string;contract:string;direction:string;run:string}>;
 const source=load('bus-sources.json') as {routes:{id:string;runs:{contract:string;direction:string;run:string;points:number}[]}[]};
 const signature=(id:string,contract:string,direction:string,run:string,n:number)=>[id,contract,direction,run,n].join('/');
 const keys=geo.features.map(({geometry,properties:p})=>signature(p.id,p.contract,p.direction,p.run,geometry.coordinates.length));
 expect(keys.sort()).toEqual(source.routes.flatMap(({id,runs})=>runs.map(r=>signature(id,r.contract,r.direction,r.run,r.points))).sort());
 expect(new Set(geo.features.map(f=>f.properties.id))).toEqual(new Set(routes.map(r=>r.id)));
 expect(routes.length).toBe(677);
 const oneWay=source.routes.filter(r=>new Set(r.runs.map(run=>run.direction)).size===1).map(r=>r.id);
 expect(oneWay.sort()).toEqual(['bus:628','bus:685','bus:h10','bus:h18','bus:h19','bus:h2','bus:h9']);
 for(const id of ['bus:24','bus:n15','bus:sl1'])expect(geo.features.filter(f=>f.properties.id===id).length).toBeGreaterThanOrEqual(2);
});
