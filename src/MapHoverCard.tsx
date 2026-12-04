import {useEffect,useRef,useState} from 'react';
import type {Map as LondonMap, MapMouseEvent} from 'maplibre-gl';
import type {SearchObject} from './ObjectSearch';

const hoverLayers=['bus-stop-points','station-points','county-fill','county-outline','borough-fill','borough-outline','postcode-fill','postcode-outline','postcode-area-border',
 'bus-lines','bus-endpoints','national-rail-lines','national-rail-casing','tube-lines','tube-casing','overground-lines','overground-casing','mode-lines','mode-casing'];

export function hoverObjects(features:{layer:{id:string};properties:Record<string,unknown>}[],catalogue:Map<string,SearchObject>){
 const stations=new Set<string>();
 const interchanges=new Set<string>();
 const lines=new Set<string>();
 const polygons=new Set<string>();
 for(const {layer,properties} of features){
  const ids=layer.id==='postcode-area-border'?[properties.first,properties.second]:[properties.id];
  for(const id of ids){
   const object=typeof id==='string'&&catalogue.get(id);
   if(!object)continue;
   if(layer.id==='station-points'&&object.interchange)interchanges.add(object.interchange);
   const group=(layer.id==='bus-stop-points'||layer.id==='station-points')?stations:object.type==='County'||object.type==='Borough'||object.type==='Postcode district'?polygons:lines;
   group.add(object.id);
  }
 }
 const hits=stations.size?stations:lines.size?lines:polygons;
 return hits.size?Array.from(catalogue.values()).filter(object=>hits.has(object.id)||(object.interchange&&interchanges.has(object.interchange))):[];
}

export default function MapHoverCard({map,objects,selected}:{map:LondonMap;objects:SearchObject[];selected:string[]}){
 const [hover,setHover]=useState<{x:number;y:number;rows:SearchObject[]}|null>(null);
 const pointer=useRef<{x:number;y:number}|null>(null);
 useEffect(()=>{
  const selection=new Set(selected);
  const catalogue=new Map(objects.filter(o=>selection.has(o.id)).map(o=>[o.id,o]));
  const canvas=map.getCanvas();
  let frame=0;
  const refresh=()=>{
   frame=0;
   const point=pointer.current;
   if(!point||map.isMoving()||!catalogue.size){setHover(null);return;}
   const layers=hoverLayers.filter(id=>map.getLayer(id));
   const rows=layers.length?hoverObjects(map.queryRenderedFeatures([point.x,point.y],{layers}),catalogue):[];
   setHover(rows.length?{...point,rows}:null);
  };
  const schedule=()=>{if(pointer.current&&!frame)frame=requestAnimationFrame(refresh);};
  const move=(event:MapMouseEvent)=>{pointer.current=event.point;schedule();};
  const hide=()=>{pointer.current=null;setHover(null);};
  map.on('mousemove',move);
  map.on('idle',schedule);
  map.on('movestart',hide);
  canvas.addEventListener('mouseleave',hide);
  refresh();
  return ()=>{
   cancelAnimationFrame(frame);
   map.off('mousemove',move);
   map.off('idle',schedule);
   map.off('movestart',hide);
   canvas.removeEventListener('mouseleave',hide);
  };
 },[map,objects,selected]);
 if(!hover)return null;
 return <div className="map-hover-card" style={{
  transform:`translate(min(${hover.x+15}px, calc(100cqw - 100% - 4px)), max(4px, calc(${hover.y-15}px - 100%)))`
 }}>
  <div className="hover-rows">{hover.rows.map(o=><div className="hover-object" key={o.id}>
   <span className="search-result-swatch" style={{backgroundColor:o.colour}}/>
   <div className="search-result-text">{o.name}<small>{o.type}</small></div>
  </div>)}</div>
 </div>;
}
