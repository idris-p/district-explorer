import assert from 'node:assert/strict';
import {test} from 'vitest';
import {RoadGraph,matchRun} from './bus-road-matcher.mjs';

const point=(x,y)=>[x/69400,51.5+y/111200];
const node=(id,x,y)=>[id,...point(x,y)];
const close=(a,b)=>assert.ok(Math.hypot((a[0]-b[0])*69400,(a[1]-b[1])*111200)<0.02);

test('clips terminals and uses a connected ramp across a grade-separated parallel road',()=>{
 const graph=new RoadGraph();
 graph.way(1,true,false,[node(1,0,0),node(2,60,0),node(3,140,0)]);
 graph.way(2,true,false,[node(2,60,0),node(4,80,8),node(5,95,22),node(6,120,42)]);
 graph.way(3,false,true,[node(7,0,5),node(8,60,5),node(9,140,5)]);
 graph.way(4,true,true,[node(10,90,-80),node(11,90,90)]);
 const result=matchRun(graph,[point(12,1),point(51,1),point(81,8),point(110,34)]);
 assert.equal(result.unmatched,0);
 close(result.coordinates[0],point(12,0));
 close(result.coordinates.at(-1),point(110,34));
 assert.ok(result.coordinates.some(p=>Math.abs(p[0]-point(95,22)[0])<1e-7));
});

test('supports repeated traversal of a directional loop',()=>{
 const graph=new RoadGraph(),a=node(1,0,0),b=node(2,80,0),c=node(3,80,80);
 graph.way(1,true,false,[a,b,c,a]);
 const result=matchRun(graph,[a,b,c,a,b].map(n=>n.slice(1)));
 assert.equal(result.unmatched,0);
 close(result.coordinates.at(-1),b.slice(1));
 assert.ok(result.coordinates.length>=5);
});

test('retains TfL coordinates and reports a disconnected stretch',()=>{
 const graph=new RoadGraph();
 graph.way(1,true,false,[node(1,0,0),node(2,40,0)]);
 graph.way(2,true,false,[node(3,180,0),node(4,260,0)]);
 const coords=[point(2,1),point(35,1),point(108,44),point(185,1),point(250,1)];
 const result=matchRun(graph,coords);
 assert.deepEqual(result.fallback.map(({start,end})=>[start,end]),[[1,3]]);
 for(const original of coords.slice(1,4))assert.ok(result.coordinates.some(p=>Math.abs(p[0]-original[0])<1e-7&&Math.abs(p[1]-original[1])<1e-7));
});

test('enforces a prohibited turn at the shared junction',()=>{
 const graph=new RoadGraph();
 graph.way(1,true,false,[node(1,0,0),node(2,50,0)]);
 graph.way(2,true,false,[node(2,50,0),node(3,50,50)]);
 graph.restriction('no_left_turn',[['from','w',1],['via','n',2],['to','w',2]]);
 const a=graph.nodes.get(1).out[0],b=graph.nodes.get(2).out[0];
 assert.equal(graph.connect({e:a,t:0},{e:b,t:1,q:b.b.p},100,[1]),undefined);
});

test('bridges a noisy observation along a continuous curved road',()=>{
 const graph=new RoadGraph();
 graph.way(1,true,false,[node(1,0,0),node(2,80,0),node(3,120,8),node(4,160,0),node(5,240,0)]);
 const result=matchRun(graph,[[0,0],[70,0],[120,42],[170,0],[240,0]].map(([x,y])=>point(x,y)));
 assert.equal(result.unmatched,0);
 assert.ok(result.coordinates.some(p=>Math.abs(p[1]-point(120,8)[1])<1e-7));
});

test('recovers a noisy bend right at either terminus without moving the endpoints',()=>{
 const graph=new RoadGraph();
 graph.way(1,true,true,[node(1,0,0),node(2,80,8),node(3,160,0)]);
 const trace=[point(0,0),point(80,41),point(160,0)];
 for(const coords of [trace,trace.slice().reverse()]){
  const r=matchRun(graph,coords);
  assert.equal(r.unmatched,0);
  close(r.coordinates[0],coords[0]);
  close(r.coordinates.at(-1),coords.at(-1));
  close(r.coordinates[1],point(80,8));
 }
});
