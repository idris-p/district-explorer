import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {smoothPath,project} from '../scripts/route-geometry.mjs';
const routes=JSON.parse(readFileSync('public/data/underground.geojson','utf8'));
const dist=(a,b)=>Math.hypot(...project(a).map((v,i)=>v-project(b)[i]));
describe('route geometry repairs',()=>{
 it('rounds corners within five metres and preserves endpoints',()=>{
  const p=[[0,51],[.001,51],[.001,51.001]],out=smoothPath(p);
  expect(dist(out[0],p[0])).toBeLessThan(.0001);expect(dist(out.at(-1),p.at(-1))).toBeLessThan(.0001);
  for(const c of out.slice(1,-1))expect(dist(c,p[1])).toBeLessThanOrEqual(5.0001);
 });
 it('retains detail around Oval and Leytonstone',()=>{
  for(const [id,point] of [['tube:northern',[-.1123953,51.4818339]],['tube:central',[.0086166,51.5688027]]]){
   const nearby=routes.features.filter(f=>f.properties.id===id).flatMap(f=>f.geometry.coordinates).filter(c=>dist(c,point)<650);
   expect(nearby.length).toBeGreaterThan(50);
  }
 });
 it('removes the old artificial Oval branch attachment',()=>{
  const old=[-.113073,51.481004];
  const points=routes.features.filter(f=>f.properties.id==='tube:northern').flatMap(f=>f.geometry.coordinates);
  expect(points.some(c=>dist(c,old)<.1)).toBe(false);
 });
 it('does not introduce degenerate paths',()=>{
  for(const f of routes.features){expect(f.geometry.coordinates.length).toBeGreaterThan(1);expect(f.geometry.coordinates.flat().every(Number.isFinite)).toBe(true);}
 });
});
