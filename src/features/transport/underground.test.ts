import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {validateUnderground,tubeIds,type UndergroundData} from './underground';
import {bounds,toggle} from '../geography/geography';
const data:UndergroundData=JSON.parse(readFileSync('public/data/underground.geojson','utf8'));
describe('Underground routes',()=>{
 it('contains valid geographic paths for exactly the 11 lines',()=>expect(validateUnderground(data)).toBe(data));
 it('rejects an incomplete network',()=>expect(()=>validateUnderground({...data,features:data.features.filter(f=>f.properties.id!=='tube:northern')})).toThrow());
 it('retains branch geometry beyond Greater London',()=>{const b=bounds({features:data.features.filter(f=>f.properties.id==='tube:metropolitan')});expect(b[0]).toBeLessThan(-.6);expect(b[3]).toBeGreaterThan(51.7);});
 it('toggles a line without affecting boroughs',()=>{expect(toggle(['E09000023','tube:northern'],'tube:northern')).toEqual(['E09000023']);});
 it('uses consistent metadata across every branch',()=>{for(const id of tubeIds){const features=data.features.filter(f=>f.properties.id===id);expect(new Set(features.map(f=>f.properties.colour)).size).toBe(1);expect(new Set(features.map(f=>f.properties.name)).size).toBe(1);}});
 it('covers key branches and extensions within 400 metres of their stations',()=>{
 const targets:[string,number,number][]=[['northern',-.142,51.479],['northern',-.194,51.651],['northern',-.275,51.614],['northern',-.195,51.402],['central',.114,51.694],['central',.093,51.603],['central',-.437,51.569],['district',-.302,51.463],['district',-.206,51.422],['district',.251,51.559],['district',-.210,51.498],['metropolitan',-.607,51.675],['metropolitan',-.612,51.705],['metropolitan',-.417,51.657],['piccadilly',-.446,51.459],['piccadilly',-.487,51.472],['piccadilly',-.4775114,51.546655],['circle',-.225,51.494]];
 for(const [line,x,y] of targets){let distance=Infinity;for(const f of data.features.filter(f=>f.properties.id===`tube:${line}`)){const paths=f.geometry.type==='LineString'?[f.geometry.coordinates]:f.geometry.coordinates;for(const path of paths)for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i];const ax=(a[0]-x)*69400,ay=(a[1]-y)*111200,bx=(b[0]-x)*69400,by=(b[1]-y)*111200;const dx=bx-ax,dy=by-ay;const t=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy||1)));distance=Math.min(distance,Math.hypot(ax+t*dx,ay+t*dy));}}expect(distance,`${line} near ${x},${y}`).toBeLessThan(400);}
 });
});

