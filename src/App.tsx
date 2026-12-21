import {QuerySession} from './querySession';
import {Builder,Results} from './CustomQuery';
import {sharedStopMarkers,referenceGroups,catalogue,extent,type Box,type Entry,type Result} from './query';
import BusStopFlag from './BusStopFlag';
import {streetSignPostcode} from './streetSignPostcode';
import {loadLocalities,signsWithLocality} from './roadLocalities';
import RedbridgeStreetSign from './RedbridgeStreetSign';
import HaveringStreetSign from './HaveringStreetSign';
import EnfieldStreetSign from './EnfieldStreetSign';
import HarrowStreetSign from './HarrowStreetSign';
import BarnetStreetSign from './BarnetStreetSign';
import HaringeyStreetSign from './HaringeyStreetSign';
import BarkingDagenhamStreetSign from './BarkingDagenhamStreetSign';
import MertonStreetSign from './MertonStreetSign';
import CroydonStreetSign from './CroydonStreetSign';
import WandsworthStreetSign from './WandsworthStreetSign';
import NewhamStreetSign from './NewhamStreetSign';
import TowerHamletsStreetSign from './TowerHamletsStreetSign';
import HackneyStreetSign from './HackneyStreetSign';
import WestminsterStreetSign from './WestminsterStreetSign';
import CityStreetSign from './CityStreetSign';
import LambethStreetSign from './LambethStreetSign';
import SouthwarkStreetSign from './SouthwarkStreetSign';
import BromleyStreetSign from './BromleyStreetSign';
import EalingStreetSign from './EalingStreetSign';
import BexleyStreetSign from './BexleyStreetSign';
import KingstonStreetSign from './KingstonStreetSign';
import RichmondStreetSign from './RichmondStreetSign';
import HounslowStreetSign from './HounslowStreetSign';
import HillingdonStreetSign from './HillingdonStreetSign';
import LewishamStreetSign from './LewishamStreetSign';
import HammersmithFulhamStreetSign from './HammersmithFulhamStreetSign';
import KensingtonChelseaStreetSign from './KensingtonChelseaStreetSign';
import IslingtonStreetSign from './IslingtonStreetSign';
import CamdenStreetSign from './CamdenStreetSign';
import GreenwichStreetSign from './GreenwichStreetSign';
import {areaNames,type RoadHit} from './roads';
import {validateBusStops,type BusStop} from './busStops';
import {stationModes,stationSelection,validateStations,type Stations,type StationType} from './stations';
﻿import {Children,useEffect,useMemo,useState,type ReactNode} from 'react';
import MapView from './MapView';
import ObjectSearch,{type SearchObject} from './ObjectSearch';
import PanelMenu from './PanelMenu';
import {LocationIcon,objectSubgroups} from './ObjectGroup';
import {countyColour,boroughColour,postcodeColour} from './boroughColours';
import {toggle,selectGroup,clearGroup,validate,validateCounties,type CountyData,type BoroughData} from './geography';
import {validateUnderground,type UndergroundData} from './underground';
import {validatePostcodes,postcodeOrder,type PostcodeData} from './postcodes';
import {validateModes,validateOverground,type ModeData} from './tflModes';
import {type RailOperator,validateRailOperators} from './nationalRail';
import {busColour,validateBusIndex,type BusRoute} from './buses';
function useDataset<T>(url:string,check:(data:T)=>T){
 const [data,setData]=useState<T>(),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
 useEffect(()=>{const controller=new AbortController();setError('');fetch(url,{signal:controller.signal}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(check).then(setData).catch(e=>{if(e.name!=='AbortError')setError('Unable to load this dataset.');});return()=>controller.abort();},[url,check,attempt]);
 return {data,error,retry:()=>setAttempt(x=>x+1)};
}
function IllustrationNote(){
 return <em className="illustration-note">Illustrative representation only. Real-world signage may differ</em>;
}

function RoadSigns({children}:{children:ReactNode}){
 return <div className="road-signs">
  {Children.map(children,sign=>sign&&<>{sign}<IllustrationNote/></>)}
 </div>;
}

export default function App(){
 const counties=useDataset<CountyData>('/data/counties.geojson',validateCounties);
 const countyObjects:SearchObject[]=(counties.data?.features??[]).map(({properties:{id,name,country}})=>({id,name,area:country,type:'County' as const,colour:countyColour})).sort((a,b)=>a.name.localeCompare(b.name));
 const boroughs=useDataset<BoroughData>('/data/boroughs.geojson',validate),tube=useDataset<UndergroundData>('/data/underground.geojson',validateUnderground),postcodes=useDataset<PostcodeData>('/data/postcodes.geojson',validatePostcodes);
 const modes=useDataset<ModeData>('/data/tfl-modes.geojson',validateModes);
 const overground=useDataset<ModeData>('/data/overground.geojson',validateOverground);
 const overgroundObjects:SearchObject[]=(overground.data?.features??[]).map(({properties:{id,name,colour}})=>({id,name,colour,type:'Overground line'}));
 const rail=useDataset<RailOperator[]>('/data/national-rail-index.json',validateRailOperators);
 const railObjects:SearchObject[]=(rail.data??[]).map(({id,name,colour})=>({id,name,colour,type:'National Rail operator'}));
 const buses=useDataset<BusRoute[]>('/data/bus-index.json',validateBusIndex);
 const stops=useDataset<BusStop[]>('/data/bus-stops.json',validateBusStops);
 const stopObjects:SearchObject[]=(stops.data??[]).map(({id,name,type})=>({id,name,type,colour:busColour,area:name.match(/^[a-z]/i)?.[0].toUpperCase()??'#'}));
 const busObjects:SearchObject[]=(buses.data??[]).map(({id,name})=>({id,name,type:'Bus route',colour:busColour}));
 const modeObjects:SearchObject[]=(modes.data?.features??[]).map(({properties:{id,name,colour}})=>({id,name,colour,type:'TfL mode'}));
 const [selected,setSelected]=useState<string[]>([]),[open,setOpen]=useState(false),[focus,setFocus]=useState<{id:string|null;serial:number;box?:Box}>({id:null,serial:0});
 const [road,setRoad]=useState<RoadHit|null>(null);
 const [detailsOpen,setDetailsOpen]=useState(true);
 const [stop,setStop]=useState<BusStop|null>(null);
 const chooseStop=(id:string)=>{const hit=stops.data?.find(s=>s.id===id);if(hit){setStop(hit);setRoad(null);setDetailsOpen(true);}};
 const chooseRoad=(hit:RoadHit)=>{setStop(null);setRoad(hit);setDetailsOpen(true);};
 const paneOpen=road||stop?detailsOpen:open;
 const boroughObjects:SearchObject[]=(boroughs.data?.features??[]).map(f=>({id:f.properties.id,name:f.properties.name,area:f.properties.county,type:'Borough' as const,colour:boroughColour})).sort((a,b)=>a.name.localeCompare(b.name));
 const tubeObjects:SearchObject[]=Array.from(new Map((tube.data?.features??[]).map(f=>[f.properties.id,{id:f.properties.id,name:f.properties.name,type:'Underground line' as const,colour:f.properties.colour}])).values()).sort((a,b)=>a.name.localeCompare(b.name));
 const postcodeObjects=useMemo<SearchObject[]>(()=>(postcodes.data?.features??[]).map(f=>({id:f.properties.id,name:f.properties.code,area:f.properties.area,type:'Postcode district' as const,colour:postcodeColour})).sort((a,b)=>postcodeOrder.compare(a.name,b.name)),[postcodes.data]);
 const stations=useDataset<Stations>('/data/stations.geojson',validateStations);
 const stationModeGroups:Partial<Record<keyof typeof stationModes,string>>={dlr:'DLR',elizabeth:'Elizabeth line',tram:'Trams'};
 const stationObjects:SearchObject[]=(stations.data?.features??[]).map(({properties:p})=>({id:p.id,name:p.name,area:stationModeGroups[p.mode],interchange:p.interchange,...stationModes[p.mode]}));
 const stationGroup=(title:string,type:StationType)=>({title,objects:stationObjects.filter(o=>o.type===type),dataset:stations});
 const names=new Map([...tubeObjects,...overgroundObjects,...modeObjects,...railObjects,...busObjects].map(o=>[o.id,o.name]));
 const [builder,setBuilder]=useState(false),[result,setResult]=useState<Result|null>(null),[exact,setExact]=useState(false);

 const onToggle=(id:string)=>{if(!result)setExact(false);setSelected(ids=>toggle(ids,id));};
 const zoom=(id:string|null)=>{if(id?.startsWith("bus-stop:"))chooseStop(id);setFocus(f=>({id,serial:f.serial+1}));setOpen(false);};
 const showBusRoutes=(routes:string[])=>{setSelected(ids=>selectGroup(ids,routes));if(routes.length===1)zoom(routes[0]);};
 const groups=[{title:'Counties',objects:countyObjects,dataset:counties},{title:'Boroughs',objects:boroughObjects,dataset:boroughs},{title:'Postcode districts',objects:postcodeObjects,dataset:postcodes},{title:'Underground lines',objects:tubeObjects,dataset:tube},stationGroup('Underground stations','Underground station'),{title:'Overground lines',objects:overgroundObjects,dataset:overground},stationGroup('Overground stations','Overground station'),{title:'TfL modes',objects:modeObjects,dataset:modes},stationGroup('DLR stations','DLR station'),stationGroup('Elizabeth line stations','Elizabeth line station'),stationGroup('Tram stops','Tram stop'),{title:'National Rail operators',objects:railObjects,dataset:rail},stationGroup('National Rail stations','National Rail station'),{title:'Bus routes',objects:busObjects,dataset:buses},{title:'Bus stops',objects:stopObjects,dataset:stops}].map(group=>({...group,subgroups:objectSubgroups(group.objects)}));
 const entries=useMemo(()=>builder||result?catalogue(groups,[counties.data,boroughs.data,postcodes.data,tube.data,overground.data,modes.data,stations.data],stops.data??[],[...buses.data??[],...rail.data??[]]):new Map<string,Entry>(),[!!(builder||result),counties.data,boroughs.data,postcodes.data,tube.data,overground.data,modes.data,stations.data,stops.data,buses.data,rail.data]);
 const mapSelection=useMemo(()=>{
  if(!result)return selected;
  if(result.query.relation==='stops'){
   const enabled=new Set(selected);
   const matches=result.ids.filter(id=>enabled.has(id));
   const references=new Set(referenceGroups(result.query).flat());
   return [...new Set([...selected,...[...references].flatMap(ref=>sharedStopMarkers(entries,ref,matches))])];
  }
  return [...new Set(selected.flatMap(id=>entries.get(id)?.members??[id]))];
 },[entries,result,selected]);
 const {visible,forced}=exact?{visible:mapSelection,forced:new Map<string,string>()}:stationSelection(stations.data,mapSelection,names,stops.data);
 const session=useMemo(()=>new QuerySession(entries),[entries]);
 useEffect(()=>()=>session.dispose(),[session]);
 function fitQuery(r:Result,all=false){
  const ref=entries.get(r.reference)!;
  const references=referenceGroups(r.query).flat();
  const box=extent((all||references.length>1||ref.kind==='point'?[...references,...r.ids]:references).map(id=>entries.get(id)!.box));
  setFocus(f=>({id:null,serial:f.serial+1,box}));
 }
 function showResult(r:Result){
  setExact(true);setResult(r);setBuilder(false);setRoad(null);setStop(null);setOpen(true);
  setSelected([...new Set([...referenceGroups(r.query).flat(),...r.ids])]);fitQuery(r);
 }
 const hasData=groups.some(group=>group.dataset.data);
 const firstError=groups.find(group=>group.dataset.error)?.dataset.error??'';
 const objects=groups.flatMap(group=>group.subgroups.length?group.subgroups.flatMap(([,members])=>members):group.objects);
 const borough=road?areaNames(road.location,boroughs.data):'Unavailable';
 const county=road?areaNames(road.location,counties.data):'Unavailable';
 const postcode=useMemo(()=>road?areaNames(road.location,postcodes.data):'Unavailable',[road,postcodes.data]);
 const signPostcode=streetSignPostcode(postcode);
 const signBoroughs=(county==='City of London'?county:borough).split(', ');
 const outsideLondon=road?.road.properties.outsideLondon;
 const signRoad=road&&!outsideLondon&&signBoroughs.some(name=>signsWithLocality.has(name))?road:null;
 const [lookup,setLookup]=useState<Awaited<ReturnType<typeof loadLocalities>>>();
 useEffect(()=>{
  if(!signRoad||lookup)return;
  let active=true;
  loadLocalities().then(index=>{if(active)setLookup(()=>index);},()=>{/* Render the sign without a place name. */});
  return ()=>{active=false;};
 },[signRoad,lookup]);
 const signLocality=signRoad&&lookup?lookup(signRoad,signBoroughs):null;
 const details=[
  ['Borough',borough],
  ['County',county],
  ['Postcode district',postcode],
 ];
 return <><header className="app-header"><img src="/icons/logo.svg" width="40" height="40" alt=""/><h1>District Explorer</h1></header><main><aside className={paneOpen?'open':''}><button className="mobile-toggle" aria-expanded={paneOpen} onClick={()=>road||stop?setDetailsOpen(!detailsOpen):setOpen(!open)}>{road?'Road details':stop?stop.type+' details':'Map objects'} {paneOpen?'−':'+'}</button>{stop&&<section className="panel object-details" aria-label={stop.type+' details'}>
  <div className="details-sign-row">
   <BusStopFlag stop={stop} names={names} stations={stations.data} onRoutes={showBusRoutes}/>
   <button aria-label={'Close '+stop.type.toLowerCase()+' details'} onClick={()=>setStop(null)}>&times;</button>
   <IllustrationNote/>
  </div>
  <dl>
   <dt>Name</dt><dd>{stop.stopName??stop.name}</dd>
   <dt>Stop letter</dt><dd>{stop.pointLetter||'—'}</dd>
   <dt>Stop ID</dt><dd>{stop.id.replace(/^bus-stop:/,'')}</dd>
   <dt>Routes</dt><dd>{stop.services.map(id=>names.get(id)??id.replace(/^bus:/,'').toUpperCase()).join(', ')||'—'}</dd>
  </dl>
 </section>}{road&&<section className="panel object-details" aria-label="Road details">
  <div className="details-sign-row">
   {!outsideLondon&&<RoadSigns>
    {signBoroughs.includes('Hammersmith and Fulham')&&<HammersmithFulhamStreetSign name={road.road.properties.name} postcode={signPostcode}/>}
    {signBoroughs.includes('Kensington and Chelsea')&&<KensingtonChelseaStreetSign name={road.road.properties.name} postcode={signPostcode}/>}
    {signBoroughs.includes('Islington')&&<IslingtonStreetSign name={road.road.properties.name} postcode={signPostcode}/>}
    {signBoroughs.includes('Brent')&&<IslingtonStreetSign borough="Brent" name={road.road.properties.name} postcode={signPostcode}/>}
    {signBoroughs.includes('Camden')&&<CamdenStreetSign name={road.road.properties.name} postcode={signPostcode}/>}
    {signBoroughs.includes('Redbridge')&&<RedbridgeStreetSign name={road.road.properties.name} postcode={signPostcode}/>}
    {signBoroughs.includes('Havering')&&<HaveringStreetSign name={road.road.properties.name}/>}
    {signBoroughs.includes('Enfield')&&<EnfieldStreetSign name={road.road.properties.name} postcode={signPostcode}/>}
    {signBoroughs.includes('Harrow')&&<HarrowStreetSign name={road.road.properties.name} postcode={signPostcode}/>}
    {signBoroughs.includes('Barnet')&&<BarnetStreetSign name={road.road.properties.name} postcode={signPostcode}/>}
    {signBoroughs.includes('Haringey')&&<HaringeyStreetSign name={road.road.properties.name} postcode={signPostcode}/>}
    {signBoroughs.includes('Barking and Dagenham')&&<BarkingDagenhamStreetSign name={road.road.properties.name}/>}
    {signBoroughs.includes('Waltham Forest')&&<MertonStreetSign borough="Waltham Forest" name={road.road.properties.name} postcode={signPostcode}/>}
    {signBoroughs.includes('Merton')&&<MertonStreetSign name={road.road.properties.name} postcode={signPostcode}/>}
    {signBoroughs.includes('Croydon')&&<CroydonStreetSign name={road.road.properties.name}/>}
    {signBoroughs.includes('Wandsworth')&&<WandsworthStreetSign name={road.road.properties.name} postcode={signPostcode}/>}
    {signBoroughs.includes('Newham')&&<NewhamStreetSign name={road.road.properties.name} postcode={signPostcode}/>}
    {signBoroughs.includes('Tower Hamlets')&&<TowerHamletsStreetSign name={road.road.properties.name} postcode={signPostcode}/>}
    {signBoroughs.includes('Hackney')&&<HackneyStreetSign name={road.road.properties.name} postcode={signPostcode}/>}
    {signBoroughs.includes('Westminster')&&<WestminsterStreetSign name={road.road.properties.name} postcode={signPostcode}/>}
    {signBoroughs.includes('Greenwich')&&<GreenwichStreetSign name={road.road.properties.name} postcode={signPostcode}/>}
    {signBoroughs.includes('Lewisham')&&<LewishamStreetSign name={road.road.properties.name} postcode={signPostcode}/>}
    {signBoroughs.includes('Ealing')&&<EalingStreetSign name={road.road.properties.name} postcode={signPostcode}/>}
    {signBoroughs.includes('Bexley')&&<BexleyStreetSign name={road.road.properties.name}/>}
    {signBoroughs.includes('Sutton')&&<BexleyStreetSign sutton name={road.road.properties.name}/>}
    {signBoroughs.includes('Kingston upon Thames')&&<KingstonStreetSign name={road.road.properties.name} postcode={signPostcode==='Unavailable'?'':signPostcode} locality={signLocality?.place}/>}
    {signBoroughs.includes('Richmond upon Thames')&&<RichmondStreetSign name={road.road.properties.name} locality={signLocality?.place}/>}
    {signBoroughs.includes('Hounslow')&&<HounslowStreetSign name={road.road.properties.name} locality={signLocality?.place}/>}
    {signBoroughs.includes('Hillingdon')&&<HillingdonStreetSign name={road.road.properties.name} locality={signLocality?.place}/>}
    {signBoroughs.includes('Bromley')&&<BromleyStreetSign name={road.road.properties.name}/>}
    {signBoroughs.includes('Southwark')&&<SouthwarkStreetSign name={road.road.properties.name} postcode={signPostcode}/>}
    {signBoroughs.includes('Lambeth')&&<LambethStreetSign name={road.road.properties.name} postcode={signPostcode}/>}
    {county.split(', ').includes('City of London')&&<CityStreetSign name={road.road.properties.name} postcode={signPostcode}/>}
   </RoadSigns>}
   <button aria-label="Close road details" onClick={()=>setRoad(null)}>&times;</button>
  </div>
  <dl>
   <div><dt>Name</dt><dd>{road.road.properties.name}</dd></div>
 {details.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
 </dl></section>}<div className={result?"panel query-results":"panel"} hidden={!!road||!!stop}>
 {result?<Results key={JSON.stringify(result.query)} result={result} entries={entries} selected={selected} toggle={onToggle} group={(ids,checked)=>setSelected(old=>checked?selectGroup(old,ids):clearGroup(old,ids))} focus={id=>setFocus(f=>({id,serial:f.serial+1,box:entries.get(id)?.members?entries.get(id)!.box:undefined}))} close={()=>{setSelected(mapSelection);setResult(null);setBuilder(false);}} fit={()=>fitQuery(result,true)}/>:<PanelMenu groups={groups} selected={visible} forced={forced} onToggle={onToggle} onClear={()=>{setSelected([]);setExact(false);}} onSelectGroup={(members,checked)=>{setExact(false);setSelected(ids=>checked?selectGroup(ids,members):clearGroup(ids,members));}} onFocus={zoom}/>}<footer><a href="/data/sources.md">Data sources & licence</a></footer></div></aside><div className="map-area"><>{builder?<Builder datasetError={firstError} session={session} entries={entries} initial={result?.query} onClose={()=>setBuilder(false)} onDone={showResult}/>:result?<button className="query-active" onClick={()=>setBuilder(true)}>Custom Query · Edit</button>:<div className="query-search"><ObjectSearch onFocus={zoom} objects={[...objects].sort((a,b)=>postcodeOrder.compare(a.name,b.name))} selectedIds={visible} forced={forced} onToggle={onToggle} loading={!hasData&&!firstError} error={hasData?'':firstError}/><button className="query-launch" onClick={()=>setBuilder(true)}>Custom Query</button></div>}</><MapView queryActive={!!result} onStop={chooseStop} road={road} onRoad={chooseRoad} stops={stops.data} stations={stations.data} rail={rail.data} counties={counties.data} objects={objects} data={boroughs.data} underground={tube.data} modes={modes.data} overground={overground.data} buses={buses.data} postcodes={postcodes.data} selected={visible} focus={focus}/><button className="reset" aria-label="Reset to London" title="Reset to London" onClick={()=>zoom(null)}><LocationIcon/></button></div></main></>;
}


