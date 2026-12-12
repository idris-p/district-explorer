import {useEffect,useMemo,useState} from 'react';
import {targetCategories,referenceFilter,memberships,relations,type Entry,type Query,type Result} from './query';
import type {QuerySession} from './querySession';
import {CategoryIcon} from './PanelMenu';
import QueryCategory from './QueryCategory';
import ObjectGroup,{SelectAll} from './ObjectGroup';

export function Builder({entries,session,datasetError,initial,onClose,onDone}:{entries:Map<string,Entry>;session:QuerySession;datasetError:string;initial?:Query;onClose:()=>void;onDone:(r:Result)=>void}){
 const [category,setCategory]=useState(initial?.category??''),[relation,setRelation]=useState(initial?.relation??''),[reference,setReference]=useState(initial?.reference??''),[filter,setFilter]=useState(initial?entries.get(initial.reference)?.name??'':''),[expanded,setExpanded]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{setBusy(false);return()=>session.cancel();},[session]);
 const all=useMemo(()=>[...entries.values()].sort((a,b)=>Number(b.type==='TfL station')-Number(a.type==='TfL station')),[entries]);
 const categories=useMemo(()=>new Set(all.flatMap(targetCategories)),[all]);
 const index=useMemo(()=>memberships(entries),[entries]);
 const targets=useMemo(()=>all.filter(e=>targetCategories(e).includes(category)),[all,category]);
 const refs=useMemo(()=>{
  return relations.map(rule=>({rule,options:all.filter(referenceFilter(targets,rule[0],index,category))})).filter(r=>r.options.length);
 },[all,targets,index,category]);
 const options=refs.find(r=>r.rule[0]===relation)?.options??[],valid=options.some(o=>o.id===reference);
 const filtered=options.filter(o=>(o.name+' '+o.id).toLowerCase().includes(filter.toLowerCase())).slice(0,150);
 if(valid&&!filtered.some(o=>o.id===reference))filtered.unshift(entries.get(reference)!);
 function run(){
  if(!valid||busy)return;
  setError('');setBusy(true);
  session.run({category,relation,reference},onDone,message=>{setError(message);setBusy(false);});
 }
 return <section className="query-builder"><header><strong>Custom Query</strong><button onClick={onClose}>Close</button></header>
 {datasetError&&<p role="status">{datasetError} Affected objects are unavailable.</p>}
 <fieldset disabled={busy}><QueryCategory available={categories} value={category} onChange={value=>{setCategory(value);setRelation('');setReference('');setFilter('');}}/>
 <div className="query-field"><span className="query-field-label" id="query-relation-label">that</span><span className="query-relationship"><select aria-labelledby="query-relation-label" value={relation} onChange={e=>{setRelation(e.target.value);setReference('');setFilter('');}}><option value="">Choose relationship</option>{refs.map(({rule})=><option key={rule[0]} value={rule[0]}>{rule[1]}</option>)}</select><span aria-hidden="true">▾</span></span></div>
 <div className="query-reference-picker" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setExpanded(false);}}>
 <input aria-label="Reference object" role="combobox" aria-controls="query-reference-options" aria-expanded={expanded}
  autoComplete="off" disabled={!relation} placeholder="Search by name or ID" value={filter}
  onFocus={()=>setExpanded(true)} onKeyDown={e=>{if(e.key==='Escape')setExpanded(false);if(e.key==='ArrowDown'){e.preventDefault();setExpanded(true);document.querySelector<HTMLButtonElement>('#query-reference-options button')?.focus();}}}
  onChange={e=>{setFilter(e.target.value);setReference('');setExpanded(true);}}/>
 {expanded&&<div role="listbox" id="query-reference-options" aria-label="Reference objects"
  onKeyDown={e=>{const item=e.target as HTMLButtonElement;const next=e.key==='ArrowDown'?item.nextElementSibling:e.key==='ArrowUp'?item.previousElementSibling:null;if(next instanceof HTMLButtonElement){e.preventDefault();next.focus();}}}>
 {filtered.map(o=><button key={o.id} type="button" role="option" aria-selected={o.id===reference} data-id={o.id}
  onClick={()=>{setReference(o.id);setFilter(o.name);setExpanded(false);}}>{o.name}<small>{o.type} / {o.id}</small></button>)}
 {!filtered.length&&<p>No compatible objects match.</p>}
 </div>}</div>
 {category&&targets[0]?.kind!=='polygon'&&!refs.some(r=>r.rule[4]==='membership')&&<small>Verified service membership is unavailable for this category.</small>}
 {relation==='route'&&<small>Based on mapped alignment. Shared railway track is unverified.</small>}
 <button disabled={!valid} onClick={run}>{busy?'Running...':'Run query'}</button></fieldset>{error&&<p role="alert">{error}</p>}</section>;
}

export function Results({result,entries,selected,toggle,group,focus,close,fit}:{result:Result;entries:Map<string,Entry>;selected:string[];toggle:(id:string)=>void;group:(ids:string[],checked:boolean)=>void;focus:(id:string)=>void;close:()=>void;fit:()=>void}){
 const [limit,setLimit]=useState(100);
 const ref=entries.get(result.reference)!,matches=result.ids.map(id=>entries.get(id)!);
 return <><header><h2>Query Results</h2><button onClick={close}>Close</button></header>
 <p><strong>{result.query.category}</strong> that {relations.find(r=>r[0]===result.query.relation)?.[1]} <button className="query-reference-name" onClick={()=>focus(ref.id)}>{ref.name}</button>.</p>
 <p>{matches.length} matching objects</p><button onClick={fit}>Fit all results</button>
 {matches.length>0&&<SelectAll label="matching objects" objects={matches} selected={new Set(selected)} onChange={group}/>}
 {matches.length?<ObjectGroup single renderIcon={object=><CategoryIcon group={entries.get(object.id)!.category} id={object.id}/>} title="Matching objects" objects={matches.slice(0,limit)} subgroups={[]} selected={selected} forced={new Map()} onToggle={toggle} onSelectGroup={group} onFocus={focus} loading={false} error="" onRetry={()=>{}}/>:<p>No matching objects found.</p>}{matches.length>limit&&<button onClick={()=>setLimit(limit+100)}>Show more results</button>}</>;
}
