import {describe,it,expect} from 'vitest';
import {MercatorCoordinate} from 'maplibre-gl';
import {buildPostcodeMesh} from './PostcodePatternLayer';
import type {PostcodeData} from './postcodes';

const square=(x:number,y:number,size:number)=>[[x,y],[x+size,y],[x+size,y+size],[x,y+size],[x,y]];
const outer=square(0,51,1),hole=square(.2,51.2,.2),second=square(2,51,.5);
const data:PostcodeData={type:'FeatureCollection',features:[{type:'Feature',properties:{id:'postcode:SE1',code:'SE1',area:'SE',category:'postcode'},geometry:{type:'MultiPolygon',coordinates:[[outer,hole],[second]]}}]};
const coordinate=(point:number[])=>MercatorCoordinate.fromLngLat(point as [number,number]);
const ringArea=(ring:number[][])=>Math.abs(ring.slice(1).reduce((sum,point,index)=>{const a=coordinate(ring[index]),b=coordinate(point);return sum+a.x*b.y-b.x*a.y;},0)/2);

describe('postcode screen-pattern geometry',()=>{
 it('triangulates multipart districts without filling polygon holes',()=>{
  const mesh=buildPostcodeMesh(data,{SE:'#347c64'});
  expect(mesh.ranges).toHaveLength(1);
  expect(mesh.ranges[0].id).toBe('postcode:SE1');
  let area=0;
  for(let i=0;i<mesh.vertices.length;i+=6){
   const [ax,ay,bx,by,cx,cy]=mesh.vertices.slice(i,i+6);
   area+=Math.abs((bx-ax)*(cy-ay)-(cx-ax)*(by-ay))/2;
  }
  const expected=ringArea(outer)-ringArea(hole)+ringArea(second);
  expect(Math.abs(area-expected)/expected).toBeLessThan(1e-5);
 });
});
