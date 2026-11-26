import {useEffect,useRef,useState} from 'react';
import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import {bounds,type BoroughData} from './geography';
import type {UndergroundData} from './underground';
import {boroughColourExpression} from './boroughColours';
import {withoutBasemapBoundaries} from './basemap';
maplibregl.setWorkerUrl(workerUrl);
export default function MapView({data,underground,selected,focus}:{data?:BoroughData;underground?:UndergroundData;selected:string[];focus:{id:string|null;serial:number}}){
 const host=useRef<HTMLDivElement>(null),map=useRef<maplibregl.Map|null>(null);
 const [status,setStatus]=useState('Loading London…'),[attempt,setAttempt]=useState(0),[ready,setReady]=useState(false);
 const initialFit=useRef(false);
 const fit=(m:maplibregl.Map,id:string|null)=>{
  const features=id?(id.startsWith('tube:')?underground?.features:data?.features)?.filter(f=>f.properties.id===id):data?.features;
  m.fitBounds(features?.length?bounds({features}):[-.51,51.28,.34,51.7],{padding:40,duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:500});
 };
 useEffect(()=>{let m:maplibregl.Map;let observer:ResizeObserver;let disposed=false;setReady(false);setStatus('Loading London…');initialFit.current=false;
 try{m=new maplibregl.Map({container:host.current!,style:'https://tiles.openfreemap.org/styles/positron',transformStyle:withoutBasemapBoundaries,center:[-.1276,51.5072],zoom:9.5,dragRotate:false,pitchWithRotate:false,attributionControl:{compact:false}});map.current=m;m.touchZoomRotate.disableRotation();m.addControl(new maplibregl.NavigationControl({showCompass:false}));m.on('error',e=>{if(!m.isStyleLoaded()&&!('tile' in e))setStatus('Map unavailable. Check your connection and retry.');});m.on('load',()=>{if(!disposed){setReady(true);setStatus('');}});observer=new ResizeObserver(()=>m.resize());observer.observe(host.current!);}catch{setStatus('This browser could not start the map. Enable WebGL or try another browser.');}
 return()=>{disposed=true;observer?.disconnect();m?.remove();map.current=null;};},[attempt]);
 useEffect(()=>{const m=map.current;if(!m||!ready)return;
 const before=m.getStyle().layers.find(l=>l.type==='symbol'&&l.layout?.['text-field'])?.id;
 const filter:maplibregl.FilterSpecification=['in',['get','id'],['literal',selected]];
 if(data&&!m.getSource('boroughs')){m.addSource('boroughs',{type:'geojson',data,attribution:'Boroughs: © Ordnance Survey / GLA, Crown copyright and database right 2018 (OGL v3)'});const below=m.getLayer('tube-casing')?'tube-casing':before;m.addLayer({id:'borough-fill',type:'fill',source:'boroughs',filter,paint:{'fill-color':boroughColourExpression,'fill-opacity':.22}},below);m.addLayer({id:'borough-outline',type:'line',source:'boroughs',filter,paint:{'line-color':boroughColourExpression,'line-width':2}},below);}
 if(underground&&!m.getSource('underground')){m.addSource('underground',{type:'geojson',data:underground,tolerance:0,attribution:'Underground geometry © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> (ODbL); line metadata © TfL'});for(const casing of [true,false])m.addLayer({id:casing?'tube-casing':'tube-lines',type:'line',source:'underground',filter,layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':casing?'#ffffff':['get','colour'],'line-width':['interpolate',['linear'],['zoom'],8,casing?4:2,14,casing?7:4],'line-opacity':casing?.85:1}},before);}
 for(const id of ['borough-fill','borough-outline','tube-casing','tube-lines'])if(m.getLayer(id))m.setFilter(id,filter);
 if(data&&!initialFit.current){fit(m,null);initialFit.current=true;}
 },[data,underground,selected,ready]);
 useEffect(()=>{if(ready&&map.current&&focus.serial)fit(map.current,focus.id);},[focus,ready]);
 return <section className="map" aria-label="Interactive London map"><div ref={host} className="canvas"/>{status&&<div className="map-status" role="status">{status}{!status.startsWith('Loading')&&<button onClick={()=>setAttempt(x=>x+1)}>Retry map</button>}</div>}</section>;
}



