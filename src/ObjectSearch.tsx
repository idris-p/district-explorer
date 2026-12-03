import type {BusStopType} from './busStops';
import type {StationType} from './stations';
﻿import type {CSSProperties} from 'react';
import {useEffect,useRef,useState} from 'react';
import {matches} from './geography';
import {LocationIcon} from './ObjectGroup';

export interface SearchObject {
 interchange?:string;
 area?:string;
 id:string;
 name:string;
 type:BusStopType|StationType|'National Rail operator'|'County'|'Borough'|'Underground line'|'Postcode district'|'TfL mode'|'Overground line'|'Bus route';
 colour:string;
}
interface Props {
 objects:SearchObject[];
 selectedIds:string[];
 forced:Map<string,string>;
 onToggle:(id:string)=>void;
 onFocus:(id:string)=>void;
 loading:boolean;
 error:string;
}
export default function ObjectSearch({objects,selectedIds,forced,onToggle,onFocus,loading,error}:Props){
 const [query,setQuery]=useState('');
 const [expanded,setExpanded]=useState(false);
 const root=useRef<HTMLDivElement>(null);
 const input=useRef<HTMLInputElement>(null);
 const [limit,setLimit]=useState(100);
 const results=!expanded||!query.trim()?[]:objects.filter(object=>matches(object.name,query));
 const visible=expanded&&query.trim().length>0;
 useEffect(()=>{
  const close=(event:PointerEvent)=>{if(!root.current?.contains(event.target as Node))setExpanded(false);};
  document.addEventListener('pointerdown',close);
  return()=>document.removeEventListener('pointerdown',close);
 },[]);
 return <div className="search" ref={root} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null))setExpanded(false);}} onKeyDown={event=>{
  if(event.key==='Escape'){event.preventDefault();input.current?.focus();setExpanded(false);}
  if(event.key==='ArrowDown'&&event.target===input.current&&query.trim()){event.preventDefault();if(!visible){setExpanded(true);return;}root.current?.querySelector<HTMLElement>('.search-result :is(input,button):enabled')?.focus();}
 }}>
  <div className="search-field"><input ref={input} type="text" aria-label="Search map objects" aria-controls={visible?'object-search-results':undefined} autoComplete="off" placeholder="Search..." value={query} onClick={()=>setExpanded(true)} onFocus={()=>setExpanded(true)} onChange={event=>{setQuery(event.target.value);setLimit(100);setExpanded(true);}}/>{query&&<button aria-label="Clear search" onClick={()=>{setQuery('');input.current?.focus();}}>×</button>}</div>
  {visible&&<div id="object-search-results" className="search-results" role="region" aria-label="Matching map objects">
   {error?<p role="status">Search unavailable: {error}</p>:loading?<p role="status">Loading objects…</p>:results.length===0?<p role="status">No objects match “{query.trim()}”.</p>:<>
    <p className="search-result-count" role="status">{results.length} {results.length===1?'result':'results'}</p>
    {results.slice(0,limit).map(object=><div key={object.id} style={{"--object-colour":object.colour} as CSSProperties} className={'search-result'+(selectedIds.includes(object.id)?' is-selected':'')}>
     <input disabled={forced.has(object.id)} title={forced.get(object.id)} aria-label={`Show ${object.name}`} type="checkbox" style={{accentColor:object.colour}} checked={selectedIds.includes(object.id)} onChange={()=>onToggle(object.id)}/>
     <button type="button" className="search-result-text" disabled={forced.has(object.id)} title={forced.get(object.id)} aria-pressed={selectedIds.includes(object.id)} onClick={()=>onToggle(object.id)}><span>{object.name}</span><small>{object.type}{forced.has(object.id)&&' \u2014 '+forced.get(object.id)}</small></button>
     <span aria-hidden="true" className="search-result-swatch" style={{background:object.colour}}/>
     <button type="button" className="focus" aria-label={`Zoom to ${object.name}`} title={`Zoom to ${object.name}`} onClick={()=>{
      onFocus(object.id);
      input.current?.focus();
      setExpanded(false);
     }}><LocationIcon/></button>
    </div>)}
    {results.length>limit&&<button type="button" onClick={()=>setLimit(limit+100)}>Show more results</button>}
   </>}
  </div>}
 </div>;
}


