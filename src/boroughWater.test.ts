import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
const data=JSON.parse(readFileSync('public/data/boroughs.geojson','utf8'));
function inRing(point:number[],ring:number[][]){let inside=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>point[1])!==(b[1]>point[1])&&point[0]<(b[0]-a[0])*(point[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside;}
it('includes Thames water in borough polygons near Westminster and Tower Bridge',()=>{
 for(const [point,id] of [[[ -.12,51.505],'E09000022'],[[-.075,51.505],'E09000028']] as [number[],string][]){const feature=data.features.find((f:any)=>f.properties.id===id);const polygons=feature.geometry.type==='Polygon'?[feature.geometry.coordinates]:feature.geometry.coordinates;expect(polygons.some((p:number[][][])=>inRing(point,p[0])&&!p.slice(1).some(r=>inRing(point,r)))).toBe(true);}
});
