import {useEffect,useRef,useState} from 'react';
import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import {bounds,type BoroughData} from './geography';
import {boroughColourExpression} from './boroughColours';
maplibregl.setWorkerUrl(workerUrl);
export default function MapView({data,selected,focus}:{data:BoroughData;selected:string[];focus:{id:string|null;serial:number}}){
 const host=useRef<HTMLDivElement>(null),map=useRef<maplibregl.Map|null>(null),latest=useRef(selected);latest.current=selected;
 const [status,setStatus]=useState('Loading London…'),[attempt,setAttempt]=useState(0);
 const fit=(m:maplibregl.Map,id:string|null)=>{const subset=id?{...data,features:data.features.filter(f=>f.properties.id===id)}:data;m.fitBounds(bounds(subset),{padding:40,duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:500});};
 useEffect(()=>{let m:maplibregl.Map;let observer:ResizeObserver;let disposed=false;setStatus('Loading London…');
 const apply=()=>{for(const id of ['borough-fill','borough-outline'])if(m.getLayer(id))m.setFilter(id,['in',['get','id'],['literal',latest.current]]);};
 try{m=new maplibregl.Map({container:host.current!,style:'https://tiles.openfreemap.org/styles/positron',center:[-.1276,51.5072],zoom:9.5,dragRotate:false,pitchWithRotate:false,attributionControl:{compact:false}});map.current=m;m.touchZoomRotate.disableRotation();m.addControl(new maplibregl.NavigationControl({showCompass:false}));m.on('error',e=>{if(!m.isStyleLoaded() && !('tile' in e))setStatus('Map unavailable. Check your connection and retry.');});m.on('load',()=>{if(disposed)return;m.addSource('boroughs',{type:'geojson',data,attribution:'Contains National Statistics and Ordnance Survey data © Crown copyright and database right 2015'});const before=m.getStyle().layers.find(l=>l.type==='symbol'&&l.layout?.['text-field'])?.id;m.addLayer({id:'borough-fill',type:'fill',source:'boroughs',paint:{'fill-color':boroughColourExpression,'fill-opacity':.22}},before);m.addLayer({id:'borough-outline',type:'line',source:'boroughs',paint:{'line-color':boroughColourExpression,'line-width':2}},before);apply();fit(m,null);setStatus('');});observer=new ResizeObserver(()=>m.resize());observer.observe(host.current!);}catch{setStatus('This browser could not start the map. Enable WebGL or try another browser.');}
 return()=>{disposed=true;observer?.disconnect();m?.remove();map.current=null;};},[data,attempt]);
 useEffect(()=>{const m=map.current;if(m)for(const id of ['borough-fill','borough-outline'])if(m.getLayer(id))m.setFilter(id,['in',['get','id'],['literal',selected]]);},[selected]);
 useEffect(()=>{if(map.current?.getLayer('borough-fill'))fit(map.current,focus.id);},[focus]);
 return <section className="map" aria-label="Interactive London map"><div ref={host} className="canvas"/>{status&&<div className="map-status" role="status">{status}{!status.startsWith('Loading')&&<button onClick={()=>setAttempt(x=>x+1)}>Retry map</button>}</div>}</section>;
}




