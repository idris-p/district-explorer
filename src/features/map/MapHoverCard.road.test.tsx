// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import type {Map as LondonMap} from 'maplibre-gl';
import {expect,it,vi} from 'vitest';
import MapHoverCard from './MapHoverCard';
import {loadRoads} from '../roads/roads';

vi.mock('../roads/roads',async original=>({
 ...await original<typeof import('../roads/roads')>(),
 loadRoads:vi.fn(async()=>[{
  type:'Feature',properties:{id:1,name:'High Street'},
  geometry:{type:'MultiLineString',coordinates:[[[0,-10],[100,-10]]]}
 }])
}));

it('prioritises displayed bus routes across the road pick radius and restores normal road clicks',async()=>{
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 const host=document.createElement('div'),root=createRoot(host);
 const canvas=document.createElement('canvas');
 const handlers=new Map<string,(event:unknown)=>void>();
 const point={x:50,y:15};
 const map={
  getCanvas:()=>canvas,getZoom:()=>16,isMoving:()=>false,
  getLayer:(id:string)=>id==='bus-lines',getSource:()=>undefined,
  on:(name:string,fn:(event:unknown)=>void)=>handlers.set(name,fn),
  off:(name:string)=>handlers.delete(name),
  project:([x,y]:number[])=>({x,y:-y}),
  unproject:([x,y]:number[])=>({lng:x,lat:-y,toArray:()=>[x,-y]}),
  queryRenderedFeatures:([,y]:number[])=>y===10?['36','436'].map(name=>({
   layer:{id:'bus-lines'},properties:{id:'bus:'+name}
  })):[]
 } as unknown as LondonMap;
 const objects=['36','436'].map(name=>({name,id:'bus:'+name,type:'Bus route' as const,colour:'red'}));
 const onRoad=vi.fn();
 const render=async(selected:string[])=>{await act(async()=>root.render(
  <MapHoverCard map={map} objects={objects} selected={selected} onRoad={onRoad} onStop={vi.fn()}/>
 ));};
 const fire=async(name:string,y:number)=>{await act(async()=>{
  handlers.get(name)!({point:{...point,y},points:[point],originalEvent:{touches:[]}});
  if(name==='mousemove')await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
 });};
 try{
  await render(['bus:36','bus:436']);
  await fire('mousemove',15);
  expect(host.querySelectorAll('.hover-object')).toHaveLength(2);
  expect(canvas.classList.contains('is-clickable')).toBe(false);
  await fire('click',15);
  expect(onRoad).not.toHaveBeenCalled();
  await render([]);
  await fire('click',15);
  expect(onRoad).toHaveBeenCalledTimes(1);
  await render(['bus:36']);
  await fire('touchstart',15);
  await fire('touchend',15);
  expect(onRoad).toHaveBeenCalledTimes(1);
  expect(host.textContent).toBe('36Bus route');
  vi.mocked(loadRoads).mockClear();
  await fire('touchstart',10);
  await fire('touchend',10);
  expect(loadRoads).not.toHaveBeenCalled();
  expect(host.textContent).toBe('36Bus route');
 }finally{await act(()=>root.unmount());vi.unstubAllGlobals();}
});
