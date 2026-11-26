import {useEffect,useState} from 'react';
import MapView from './MapView';
import ObjectSearch,{type SearchObject} from './ObjectSearch';
import ObjectGroup,{LocationIcon} from './ObjectGroup';
import {boroughColour} from './boroughColours';
import {toggle,selectGroup,clearGroup,validate,type BoroughData} from './geography';
import {validateUnderground,type UndergroundData} from './underground';
import {validatePostcodes,postcodeColours,postcodeOrder,type PostcodeData} from './postcodes';
function useDataset<T>(url:string,check:(data:T)=>T){
 const [data,setData]=useState<T>(),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
 useEffect(()=>{const controller=new AbortController();setError('');fetch(url,{signal:controller.signal}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(check).then(setData).catch(e=>{if(e.name!=='AbortError')setError('Unable to load this dataset.');});return()=>controller.abort();},[url,check,attempt]);
 return {data,error,retry:()=>setAttempt(x=>x+1)};
}
export default function App(){
 const boroughs=useDataset<BoroughData>('/data/boroughs.geojson',validate),tube=useDataset<UndergroundData>('/data/underground.geojson',validateUnderground),postcodes=useDataset<PostcodeData>('/data/postcodes.geojson',validatePostcodes);
 const [selected,setSelected]=useState<string[]>([]),[open,setOpen]=useState(false),[focus,setFocus]=useState<{id:string|null;serial:number}>({id:null,serial:0});
 const boroughObjects:SearchObject[]=(boroughs.data?.features??[]).map(f=>({id:f.properties.id,name:f.properties.name,type:'Borough' as const,colour:boroughColour(f.properties.id)})).sort((a,b)=>a.name.localeCompare(b.name));
 const tubeObjects:SearchObject[]=Array.from(new Map((tube.data?.features??[]).map(f=>[f.properties.id,{id:f.properties.id,name:f.properties.name,type:'Underground line' as const,colour:f.properties.colour}])).values()).sort((a,b)=>a.name.localeCompare(b.name));
 const postcodeObjects:SearchObject[]=(postcodes.data?.features??[]).map(f=>({id:f.properties.id,name:f.properties.code,type:'Postcode district' as const,colour:postcodeColours[f.properties.area]})).sort((a,b)=>postcodeOrder.compare(a.name,b.name));
 const onToggle=(id:string)=>setSelected(ids=>toggle(ids,id));
 const zoom=(id:string|null)=>{setFocus(f=>({id,serial:f.serial+1}));setOpen(false);};
 return <><header className="app-header"><h1>District Explorer</h1></header><main><aside className={open?'open':''}><button className="mobile-toggle" aria-expanded={open} onClick={()=>setOpen(!open)}>Map objects · {selected.length} selected {open?'−':'+'}</button><div className="panel"><div className="object-groups">{[{title:'Boroughs',objects:boroughObjects,dataset:boroughs},{title:'Underground lines',objects:tubeObjects,dataset:tube},{title:'Postcode districts',objects:postcodeObjects,dataset:postcodes}].map(group=><ObjectGroup key={group.title} title={group.title} objects={group.objects} selected={selected} onToggle={onToggle} onAll={()=>setSelected(ids=>selectGroup(ids,group.objects.map(o=>o.id)))} onClear={()=>setSelected(ids=>clearGroup(ids,group.objects.map(o=>o.id)))} onFocus={zoom} loading={!group.dataset.data&&!group.dataset.error} error={group.dataset.error} onRetry={group.dataset.retry}/>)}</div><footer>Explore London's boroughs, Underground and postcodes<p>Choose an object to show it on the map.<br/>Use the location icon to take a closer look.</p><a href="/data/sources.md">Data sources & licence</a></footer></div></aside><div className="map-area"><ObjectSearch objects={[...boroughObjects,...tubeObjects,...postcodeObjects].sort((a,b)=>postcodeOrder.compare(a.name,b.name))} selectedIds={selected} onToggle={onToggle} loading={!boroughs.data&&!tube.data&&!postcodes.data&&!boroughs.error&&!tube.error&&!postcodes.error} error={!boroughs.data&&!tube.data&&!postcodes.data?(boroughs.error||tube.error||postcodes.error):''}/><MapView data={boroughs.data} underground={tube.data} postcodes={postcodes.data} selected={selected} focus={focus}/><button className="reset" aria-label="Reset to London" title="Reset to London" onClick={()=>zoom(null)}><LocationIcon/></button></div></main></>;
}


