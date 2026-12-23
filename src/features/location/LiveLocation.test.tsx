// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import type {Map} from 'maplibre-gl';
import {LocationMarker,LocationDetails,useLiveLocation} from './LiveLocation';
import type {CountyData} from '../geography/geography';

vi.mock('maplibre-gl',()=>({Marker:class {
 constructor(private options:{element:HTMLElement}){}
 getElement(){return this.options.element;}
 setLngLat(point:number[]){this.getElement().dataset.point=point.join(',');return this;}
 addTo(){document.body.append(this.getElement());}
 remove(){this.getElement().remove();}
}}));

it('tracks on startup, recentres on each request and handles revoked access',()=>{
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 const watchPosition=vi.fn(()=>7),clearWatch=vi.fn();
 vi.stubGlobal('navigator',{geolocation:{watchPosition,clearWatch}});
 const host=document.createElement('div');
 const root=createRoot(host);
 const easeTo=vi.fn();
 const map={easeTo,getZoom:()=>10} as unknown as Map;
 function Example(){
  const live=useLiveLocation();
  return <>{live.control}{live.position&&<LocationMarker focusRequest={live.focusRequest} position={live.position} map={map} onSelect={()=>live.select(true)}/>}
   {live.selected&&live.position&&<LocationDetails position={live.position} close={()=>live.select(false)}/>}</>;
 }
 try{
  act(()=>root.render(<Example/>));
  expect(watchPosition).toHaveBeenCalledTimes(1);
  const focus=()=>act(()=>host.querySelector('button')!.click());
  const [success,fail]=watchPosition.mock.calls[0] as unknown as [PositionCallback,PositionErrorCallback];
  const update=(latitude:number)=>act(()=>success({coords:{longitude:-1,latitude,accuracy:3}} as GeolocationPosition));
  update(51);
  const dot=document.querySelector<HTMLButtonElement>('.location-dot')!;
  expect(easeTo).not.toHaveBeenCalled();
  focus();
  expect(easeTo).toHaveBeenCalledWith({center:[-1,51],zoom:15});
  act(()=>dot.click());
  expect(host.querySelector('h2')?.textContent).toBe('Current Location');
  update(52);
  expect(dot.dataset.point).toBe('-1,52');
  expect(host.textContent).toContain('52.00000');
  expect(easeTo).toHaveBeenCalledTimes(1);
  focus();
  expect(easeTo).toHaveBeenCalledTimes(2);
  expect(easeTo).toHaveBeenLastCalledWith({center:[-1,52],zoom:15});
  expect(clearWatch).not.toHaveBeenCalled();
  expect(dot.isConnected).toBe(true);
  act(()=>fail({code:1} as GeolocationPositionError));
  expect(dot.isConnected).toBe(false);
  expect(host.querySelector('h2')).toBeNull();
  focus();
  expect(clearWatch).toHaveBeenCalledWith(7);
  act(()=>(watchPosition.mock.calls[1] as unknown as [PositionCallback,typeof fail])[1]({code:1} as GeolocationPositionError));
  expect(host.textContent).toContain('Allow location access');
 }finally{
  act(()=>root.unmount());
  vi.unstubAllGlobals();
 }
});
it.each(['inside','outside','denied','unsupported','blocked'])('requests one startup fix with delayed county data (%s)',scenario=>{
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 const watchPosition=vi.fn((success,error)=>{
  if(scenario==='blocked')throw new Error('blocked');
  if(scenario==='denied')error({code:1});
  else success({coords:{longitude:scenario==='inside'?1:5,latitude:51}});
 });
 vi.stubGlobal('navigator',scenario==='unsupported'?{}:{geolocation:{watchPosition,clearWatch:vi.fn()}});
 const host=document.createElement('div'),root=createRoot(host);
 const counties:CountyData={type:'FeatureCollection',features:[{
  type:'Feature',properties:{id:'county:kent',name:'Kent',category:'county',country:'England'},
  geometry:{type:'Polygon',coordinates:[[[0,50],[2,50],[2,52],[0,52],[0,50]]]}
 }]};
 function Example({data}:{data?:CountyData}){return useLiveLocation(data).startupCounty??'London';}
 try{
  act(()=>root.render(<Example/>));
  expect(host.textContent).toBe('London');
  act(()=>root.render(<Example data={counties}/>));
  expect(host.textContent).toBe(scenario==='inside'?'county:kent':'London');
  expect(watchPosition).toHaveBeenCalledTimes(scenario==='unsupported'?0:1);
 }finally{
  act(()=>root.unmount());
  vi.unstubAllGlobals();
 }
});
