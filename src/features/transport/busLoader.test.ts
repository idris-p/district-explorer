import {afterEach,expect,it,vi} from 'vitest';
import {createBusLoader} from './busLoader';

afterEach(()=>vi.unstubAllGlobals());

function setup(){
 const frames=new Map<number,()=>void>();
 let count=0;
 vi.stubGlobal('requestAnimationFrame',(callback:()=>void)=>{frames.set(++count,callback);return count;});
 vi.stubGlobal('cancelAnimationFrame',(id:number)=>frames.delete(id));
 const flush=async()=>{
  await new Promise(resolve=>setTimeout(resolve,0));
  for(const callback of frames.values()) callback();
  frames.clear();
 };
 const fetch=vi.fn(async(path:string,_options:RequestInit)=>{
  const id='bus:'+path.split('/').pop()!.split('.')[0];
  return {ok:true,json:async()=>({features:['LineString','Point'].map(type=>({properties:{id},geometry:{type}}))})};
 });
 vi.stubGlobal('fetch',fetch);
 const render=vi.fn();
 return {select:createBusLoader(),fetch,render,flush};
}

it('shares outstanding requests, batches results and caches reselections',async()=>{
 const {select,fetch,render,flush}=setup();
 select(['bus:1'],render)();
 select(['bus:1','bus:2'],render);
 await flush();
 expect(fetch).toHaveBeenCalledTimes(2);
 expect(render).toHaveBeenCalledTimes(3);
 expect(render.mock.lastCall![0].lines.features).toHaveLength(2);
 select([],render);
 expect(render.mock.lastCall![0].lines.features).toHaveLength(0);
 select(['bus:2'],render);
 expect(render.mock.lastCall![0].endpoints.features).toHaveLength(1);
 expect(fetch).toHaveBeenCalledTimes(2);
});

it('cancels obsolete requests and ignores their late results',async()=>{
 const {select,fetch,render,flush}=setup();
 select(['bus:1'],render)();
 select([],render);
 await flush();
 expect(fetch.mock.calls[0][1].signal?.aborted).toBe(true);
 expect(render).toHaveBeenCalledTimes(2);
 expect(render.mock.lastCall![0].lines.features).toHaveLength(0);
});

it('retries only failed routes',async()=>{
 const {select,fetch,render,flush}=setup();
 fetch.mockRejectedValueOnce(Error());
 select(['bus:1','bus:2'],render);
 await flush();
 expect(render.mock.lastCall![0].failed).toBe(true);
 select(['bus:1','bus:2'],render);
 await flush();
 expect(render.mock.lastCall![0].failed).toBe(false);
 expect(fetch).toHaveBeenCalledTimes(3);
});

it('starts six requests for groups and uses combined files at 100',async()=>{
 const {select,fetch,render,flush}=setup();
 const ids=Array.from({length:100},(_,i)=>'bus:'+i);
 select(ids.slice(0,10),render);
 expect(fetch).toHaveBeenCalledTimes(6);
 await flush();
 expect(render.mock.lastCall![0].lines.features).toHaveLength(10);
 fetch.mockClear();
 fetch.mockImplementation(async path=>({
  ok:true,json:async()=>({features:[...ids,'bus:extra'].map(id=>({
   properties:{id},geometry:{type:path.includes('endpoints')?'Point':'LineString'}
  }))})
 }));
 select(ids,render);
 expect(fetch.mock.calls.map(([path])=>path)).toEqual(['/data/bus-routes.geojson','/data/bus-endpoints.geojson']);
 await flush();
 expect(render.mock.lastCall![0].lines.features).toHaveLength(100);
 expect(render.mock.lastCall![0].endpoints.features).toHaveLength(100);
 expect(render.mock.lastCall![0].failed).toBe(false);
});
