import {emptyRoads,type RoadHit} from './roads';
import {busStopIcon,busStopMarkers,type BusStop} from './busStops';
import {registerStationIcons,stationMarkers,type Stations} from './stations';
﻿import {useEffect,useRef,useState} from 'react';
import * as maplibregl from 'maplibre-gl';
import MapHoverCard from './MapHoverCard';
import type {SearchObject} from './ObjectSearch';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import {bounds,type CountyData,type BoroughData} from './geography';
import type {ModeData} from './tflModes';
import type {UndergroundData} from './underground';
import {countyColour,boroughColour,postcodeColour} from './boroughColours';
import {withoutBasemapBoundaries} from './basemap';
import {postcodeRenderData,type PostcodeData} from './postcodes';
import type {RailOperator} from './nationalRail';
import {busColour,type BusRoute} from './buses';
maplibregl.setWorkerUrl(workerUrl);
const overlayOrder = [
 'county-fill', 'county-outline', 'postcode-fill', 'borough-fill', 'postcode-outline', 'postcode-area-border', 'borough-outline', 'road-hover', 'road-selected', 'bus-lines', 'bus-endpoints',
 'national-rail-casing', 'national-rail-lines', 'tube-casing', 'tube-lines', 'overground-casing', 'overground-lines', 'mode-casing', 'mode-lines',
 'bus-stop-points', 'station-points',
];
export default function MapView({queryActive,road,onStop,onRoad,stops,stations,rail,counties,objects,data,underground,overground,modes,postcodes,buses,selected,focus}:{queryActive?:boolean;road:RoadHit|null;onStop:(id:string)=>void;onRoad:(hit:RoadHit)=>void;stops?:BusStop[];stations?:Stations;rail?:RailOperator[];counties?:CountyData;objects:SearchObject[];data?:BoroughData;underground?:UndergroundData;modes?:ModeData;overground?:ModeData;postcodes?:PostcodeData;buses?:BusRoute[];selected:string[];focus:{id:string|null;serial:number;box?:[number,number,number,number]}}){
 const host=useRef<HTMLDivElement>(null),map=useRef<maplibregl.Map|null>(null);
 const [status,setStatus]=useState('Loading London…'),[attempt,setAttempt]=useState(0),[ready,setReady]=useState(false);
 const initialFit=useRef(false);
 const fit=(m:maplibregl.Map,id:string|null)=>{
  if(id?.startsWith('station:')||id?.startsWith('bus-stop:')){
   const point=id.startsWith('bus-stop:')?stops?.find(p=>p.id===id)?.coordinates:stations?.features.find(f=>f.properties.id===id)?.geometry.coordinates;
   if(point)m.easeTo({center:[point[0],point[1]],zoom:16,duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:450});
   return;
  }
  const features=id?(id.startsWith('county:')?counties?.features:id.startsWith('overground:')?overground?.features:id.startsWith('tfl:')?modes?.features:id.startsWith('tube:')?underground?.features:id.startsWith('postcode:')?postcodes?.features:data?.features)?.filter(f=>f.properties.id===id):data?.features;
  const indexedBounds=id?.startsWith('national-rail:')?rail?.find(o=>o.id===id)?.bounds:id?.startsWith('bus:')?buses?.find(route=>route.id===id)?.bounds:undefined;
  m.fitBounds(indexedBounds??(features?.length?bounds({features}):[-.51,51.28,.34,51.7]),{padding:40,duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:500});
 };
 useEffect(()=>{let m:maplibregl.Map;let observer:ResizeObserver;let disposed=false;setReady(false);setStatus('Loading London…');initialFit.current=false;
 try{m=new maplibregl.Map({container:host.current!,style:'https://tiles.openfreemap.org/styles/positron',transformStyle:withoutBasemapBoundaries,center:[-.1276,51.5072],zoom:9.5,dragRotate:false,touchPitch:false,pitchWithRotate:false,attributionControl:{compact:false}});map.current=m;
 m.on('dragstart',()=>m.getCanvas().classList.add('is-dragging'));
 m.on('dragend',()=>m.getCanvas().classList.remove('is-dragging'));
 m.touchZoomRotate.disableRotation();m.keyboard.disableRotation();m.addControl(new maplibregl.NavigationControl({showCompass:false}));m.on('error',e=>{if(!m.isStyleLoaded()&&!('tile' in e))setStatus('Map unavailable. Check your connection and retry.');});m.on('style.load',async ()=>{try{const [icon]=await Promise.all([busStopIcon(),registerStationIcons(m,()=>!disposed)]);if(!disposed){m.addImage('bus-stop',icon,{pixelRatio:2});setReady(true);setStatus('');}}catch{if(!disposed)setStatus('Station artwork could not load. Retry map.');}});observer=new ResizeObserver(()=>m.resize());observer.observe(host.current!);}catch{setStatus('This browser could not start the map. Enable WebGL or try another browser.');}
 return()=>{disposed=true;observer?.disconnect();m?.remove();map.current=null;};},[attempt]);
 useEffect(()=>{const m=map.current;if(!m||!ready)return;
 const before=m.getStyle().layers.find(l=>l.type==='symbol'&&l.layout?.['text-field'])?.id;
 const overlayIds=selected.filter(id=>!id.startsWith('bus-stop:')&&!id.startsWith('station:'));
 const filter:maplibregl.FilterSpecification=['in',['get','id'],['literal',overlayIds]];
 const addOverlay=(layer:maplibregl.LayerSpecification)=>{
  const higherLayers=overlayOrder.slice(overlayOrder.indexOf(layer.id)+1);
  m.addLayer(layer,higherLayers.find(id=>m.getLayer(id)) ?? before);
 };
 for(const id of ['road-hover','road-selected']){
  if(m.getSource(id))continue;
  m.addSource(id,{type:'geojson',data:emptyRoads,tolerance:0,attribution:'Roads &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'});
  addOverlay({id,type:'line',source:id,layout:{'line-cap':'round','line-join':'round'},paint:{
   'line-color':'#2779ce',
   'line-width':['interpolate',['exponential',1.25],['zoom'],0,(id==='road-hover'?4:5)/1.25**16,22,(id==='road-hover'?4:5)*1.25**6],
   'line-layer-opacity':id==='road-hover'?.3:.8,

  }});
 }
 if(selected.some(id=>id.startsWith('bus:'))&&!m.getSource('bus-routes')){
  m.addSource('bus-routes',{type:'geojson',data:'/data/bus-routes.geojson',tolerance:0,attribution:'Bus routes: Transport for London &middot; <a href="https://www.openstreetmap.org/copyright">&copy; OpenStreetMap contributors</a>'});
  m.addSource('bus-endpoints',{type:'geojson',data:'/data/bus-endpoints.geojson'});
  addOverlay({id:'bus-endpoints',type:'circle',source:'bus-endpoints',filter,paint:{'circle-color':busColour,'circle-radius':['interpolate',['linear'],['zoom'],8,3,14,5]}});
  addOverlay({id:'bus-lines',type:'line',source:'bus-routes',filter,
   layout:{'line-cap':'round','line-join':'round'},
   paint:{'line-color':busColour,'line-width':['interpolate',['linear'],['zoom'],8,1.5,14,3.5]}});
 }
 const addDistrictLayers=(prefix:string,source:string,colour:string)=>{
  addOverlay({id:prefix+'-fill',type:'fill',source,filter,paint:{'fill-color':colour,'fill-opacity':.22}});
  addOverlay({id:prefix+'-outline',type:'line',source,filter,paint:{'line-color':colour,'line-width':2}});
 };
 if(counties&&!m.getSource('counties')){
  m.addSource('counties',{type:'geojson',data:counties,tolerance:0,attribution:'Counties and boroughs: ONS / Ordnance Survey, 2024 (OGL v3)'});
  addDistrictLayers('county','counties',countyColour);
 }
 if(data&&!m.getSource('boroughs')){
  m.addSource('boroughs',{type:'geojson',data,tolerance:0,attribution:'Counties and boroughs: ONS / Ordnance Survey, 2024 (OGL v3)'});
  addDistrictLayers('borough','boroughs',boroughColour);
 }
 const borderFilter:maplibregl.FilterSpecification=['all',
  ['in',['get','first'],['literal',overlayIds]],
  ['in',['get','second'],['literal',overlayIds]]
 ];
 if(postcodes&&!m.getSource('postcodes')){
  m.addSource('postcodes',{type:'geojson',data:postcodeRenderData(postcodes),tolerance:0,attribution:'Postcode boundaries: Google Maps'});
  addDistrictLayers('postcode','postcodes',postcodeColour);
  m.addSource('postcode-borders',{type:'geojson',data:'/data/postcode-borders.geojson',tolerance:0});
  addOverlay({id:'postcode-area-border',type:'line',source:'postcode-borders',filter:borderFilter,paint:{'line-color':postcodeColour,'line-width':4}});
 }
 if(m.getLayer('postcode-area-border'))m.setFilter('postcode-area-border',borderFilter);
 for(const [source,prefix,routes] of [['underground','tube',underground],['overground','overground',overground],['tfl-modes','mode',modes],['national-rail','national-rail',selected.some(id=>id.startsWith('national-rail:'))?'/data/national-rail.geojson':undefined]] as const){
  if(!routes||m.getSource(source))continue;
  m.addSource(source,{type:'geojson',data:routes,tolerance:0,attribution:source==='national-rail'?'Rail geometry &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> (ODbL)':'Route geometry ? <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> (ODbL); service data ? TfL'});
  for(const casing of [true,false])addOverlay({
   id:prefix+(casing?'-casing':'-lines'),type:'line',source,filter,
   layout:{'line-cap':'round','line-join':'round'},
   paint:{'line-color':casing?'#ffffff':['get','colour'],'line-width':['interpolate',['linear'],['zoom'],8,casing?4:2,14,casing?7:4],'line-opacity':casing?.85:1}
  });
 }
 for(const id of ['national-rail-lines','national-rail-casing','county-fill','county-outline','bus-lines','bus-endpoints','borough-fill','borough-outline','postcode-fill','postcode-outline','tube-casing','tube-lines','overground-casing','overground-lines','mode-casing','mode-lines'])if(m.getLayer(id))m.setFilter(id,filter);
 if(stops){
  const markers=busStopMarkers(stops,new Set(selected));
  const source=m.getSource<maplibregl.GeoJSONSource>('bus-stops');
  if(source)source.setData(markers);
  else{
   m.addSource('bus-stops',{type:'geojson',data:markers,attribution:'Bus stops and stands: Transport for London'});
   addOverlay({id:'bus-stop-points',type:'symbol',source:'bus-stops',minzoom:12,layout:{'icon-image':'bus-stop','icon-size':0.85,'icon-allow-overlap':true,'icon-ignore-placement':true}});
  }
 }
 if(stations){

  const markers=stationMarkers(stations,selected);
  const source=m.getSource<maplibregl.GeoJSONSource>('stations');
  if(source)source.setData(markers);
  else{
   m.addSource('stations',{type:'geojson',data:markers,attribution:'Station data: TfL, Rail Delivery Group and NaPTAN'});
   addOverlay({id:'station-points',type:'symbol',source:'stations',minzoom:11,layout:{'icon-image':['get','icon'],'icon-offset':['get','offset'],'icon-size':0.85,'icon-allow-overlap':true,'icon-ignore-placement':true}});
  }
 }
 for(const [layer,minZoom] of [['station-points',11],['bus-stop-points',12]] as const){
  const current=m.getLayer(layer),wanted=queryActive?0:minZoom;
  if(current&&(current.minzoom??0)!==wanted)m.setLayerZoomRange(layer,wanted,24);
 }
 if(data&&!initialFit.current){fit(m,null);initialFit.current=true;}
 },[stops,stations,counties,data,underground,overground,modes,postcodes,selected,ready,queryActive]);
 useEffect(()=>{if(!ready||!map.current||!focus.serial)return;if(focus.box)map.current.fitBounds(focus.box,{padding:32,maxZoom:16,duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:550});else fit(map.current,focus.id);},[focus,ready]);
 useEffect(()=>{const m=map.current;if(!m||!ready)return;
  m.setFilter('road-hover',road?['!=',['get','id'],road.road.properties.id]:null);
  m.getSource<maplibregl.GeoJSONSource>('road-selected')?.setData(road?.road??emptyRoads);},[road,ready]);
 return <section className="map" aria-label="Interactive London map"><div ref={host} className="canvas"/>{ready&&map.current&&<MapHoverCard onStop={onStop} onRoad={onRoad} map={map.current} objects={objects} selected={selected}/>} {status&&<div className="map-status" role="status">{status}{!status.startsWith('Loading')&&<button onClick={()=>setAttempt(x=>x+1)}>Retry map</button>}</div>}</section>;
}



