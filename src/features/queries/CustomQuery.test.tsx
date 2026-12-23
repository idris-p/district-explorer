// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,expect,it,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import App from '../../app/App';
import {execute} from './queryExecute';
import type {Entry} from './query';
import type {RoadHit} from '../roads/roads';
import {postcodeRenderData,validatePostcodes,type PostcodeData} from '../geography/postcodes';
const signs=vi.hoisted(()=>{
 const lookup=vi.fn((_hit:RoadHit,boroughs:string[])=>({place:boroughs[0]==='Hillingdon'?'Ruislip':boroughs[0]}));
 return {lookup,load:vi.fn(async()=>lookup)};
});
vi.mock('../roads/roadLocalities',async importOriginal=>({...await importOriginal<typeof import('../roads/roadLocalities')>(),loadLocalities:signs.load}));
const state=vi.hoisted(()=>({selected:[] as string[],focus:null as unknown,onRoad:(_hit:RoadHit)=>{},onStop:(_id:string)=>{}}));
vi.mock('../map/MapView',()=>({default:(props:typeof state)=>{state.selected=props.selected;state.focus=props.focus;state.onRoad=props.onRoad;state.onStop=props.onStop;return null;}}));
afterEach(()=>{vi.unstubAllGlobals();vi.clearAllMocks();});
it('groups, selects, searches and focuses districts across Great Britain',async()=>{
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 const data:PostcodeData={type:'FeatureCollection',features:['ZE3','CF10','M1','ZE1'].map(code=>({
  type:'Feature',properties:{id:'postcode:'+code,code,area:code.match(/^[A-Z]+/)![0],category:'postcode'},
  geometry:{type:'Polygon',coordinates:[[[0,0],[1,0],[0,1],[0,0]]]}
 }))};
 vi.stubGlobal('fetch',async(url:string)=>({ok:url==='/data/postcodes.geojson',json:async()=>data}));
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 const click=async(selector:string)=>{await act(()=>host.querySelector<HTMLElement>(selector)!.click());};
 try{
  await act(async()=>root.render(<App/>));
  await click('[data-menu="Boundaries"]');
  await click('[data-menu="Postcodes"]');
  expect(Array.from(host.querySelectorAll('.group-toggle'),b=>b.firstChild?.textContent)).toEqual(['CF','M','ZE']);
  await click('.postcode-region:last-child .group-toggle');
  await click('[aria-label="Select all ZE postcode districts"]');
  expect(state.selected).toEqual(['postcode:ZE1','postcode:ZE3']);
  expect(postcodeRenderData(validatePostcodes(data),new Set(state.selected)).features.map(f=>f.properties.code)).toEqual(['ZE3','ZE1']);
  const input=host.querySelector<HTMLInputElement>('[aria-label="Search map objects"]')!;
  await act(()=>input.focus());
  await act(()=>{
   Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,'cf10');
   input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await click('.search-result [aria-label="Zoom to CF10"]');
  expect(state.focus).toMatchObject({id:'postcode:CF10'});
 }finally{await act(()=>root.unmount());host.remove();}
});
it('adds every school route serving Ashcroft Court to the existing map selection',async()=>{
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 vi.stubGlobal('fetch',async(url:string)=>({ok:true,json:async()=>JSON.parse(readFileSync('public'+url,'utf8'))}));
 const host=document.createElement('div');
 const root=createRoot(host);
 Object.defineProperty(document,'fonts',{configurable:true,value:{load:async()=>[]}});
 try{
  await act(async()=>root.render(<App/>));
  await act(async()=>state.onStop('bus-stop:490003425E'));
  expect(host.querySelector('.mobile-toggle')?.getAttribute('aria-expanded')).toBe('true');
  const panel=host.querySelector('.object-details')!;
  expect(panel.querySelector('h2')).toBeNull();
  const details=panel.querySelector('dl')!;
  expect(Array.from(details.children,field=>field.textContent)).toEqual([
   'Name','Ashcroft Court','Stop letter','—','Stop ID','490003425E','Routes','125, 251, 34, 628, 688',
  ]);
  const route=host.querySelector('[aria-label="Show route 34 on the map"]')!;
  await act(()=>{route.dispatchEvent(new MouseEvent('click',{bubbles:true}));});
  const selectedRoutes=()=>state.selected.filter(id=>id.startsWith('bus:'));
  expect(selectedRoutes()).toEqual(['bus:34']);
  const school=host.querySelector('[aria-label="Show all school routes serving this stop on the map"]')!;
  await act(()=>{school.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));});
  expect(selectedRoutes()).toEqual(['bus:34','bus:628','bus:688']);
  await act(()=>{school.dispatchEvent(new MouseEvent('click',{bubbles:true}));});
  expect(selectedRoutes()).toEqual(['bus:34','bus:628','bus:688']);
 }finally{await act(()=>root.unmount());Reflect.deleteProperty(document,'fonts');}
});
it('builds, edits and closes a query while applying only successful selections',async()=>{
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 vi.stubGlobal('fetch',async(url:string)=>({ok:true,json:async()=>JSON.parse(readFileSync('public'+url,'utf8'))}));
 let fail=false;
 class WorkerStub {
  entries=new Map<string,Entry>();onmessage=(event:unknown)=>{};terminate(){}
  async postMessage(data:any){if(data.entries)this.entries=data.entries;if(data.query)this.onmessage({data:{serial:data.serial,...(fail?{error:'Geometry unavailable'}:{result:await execute(data.query,this.entries)})}});}
 }
 vi.stubGlobal('Worker',WorkerStub);
 Object.defineProperty(document,'fonts',{configurable:true,value:{load:async()=>[]}});
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 const find=(label:string)=>Array.from(host.querySelectorAll('button')).find(b=>b.textContent===label)!;
 const click=async(label:string)=>{await act(()=>find(label).click());};
 const select=async(index:number,value:string)=>{if(index===0){await act(()=>host.querySelector<HTMLButtonElement>('#find-all-category')!.click());for(const name of ['Transport','TfL',...(value.startsWith('Underground')?['Underground']:[]),value])await act(()=>Array.from(host.querySelectorAll<HTMLButtonElement>('[data-choice]')).find(b=>b.firstChild?.textContent===name)!.click());return;}const el=host.querySelector('select')!;await act(()=>{el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));});};
 const pick=async(name:string,id:string,index=0)=>{
  const input=host.querySelectorAll<HTMLInputElement>('input[role=combobox]')[index];
  await act(()=>input.focus());
  const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!;
  await act(()=>{setter.call(input,name);input.dispatchEvent(new Event('input',{bubbles:true}));});
  await act(()=>(host.querySelector('[data-id="'+id+'"]') as HTMLButtonElement).click());
 };
 try{
  await act(async()=>root.render(<App/>));await click('Custom Query');await click('Close');
  expect(host.querySelector('[aria-label="Search map objects"]')).toBeTruthy();
  await click('Custom Query');
  const openCategory=()=>act(()=>host.querySelector<HTMLButtonElement>('#find-all-category')!.click());
  const builderPanel=host.querySelector<HTMLElement>('.query-builder')!;
  const trigger=host.querySelector<HTMLElement>('#find-all-category')!;
  let fieldTop=window.innerHeight-70;
  builderPanel.getBoundingClientRect=()=>new DOMRect(20,20,400,window.innerHeight-40);
  trigger.getBoundingClientRect=()=>new DOMRect(36,fieldTop,368,40);
  await openCategory();
  const dropdown=host.querySelector<HTMLElement>('.query-category-options')!;
  expect(dropdown.style.bottom).toBe('70px');
  expect(dropdown.style.width).toBe('368px');
  fieldTop=80;
  builderPanel.dispatchEvent(new Event('scroll'));
  expect(dropdown.style.top).toBe('120px');
  expect(Array.from(host.querySelectorAll('[data-choice]'),b=>b.firstChild?.textContent)).toEqual(['Boundaries','Transport']);
  await act(()=>host.querySelector<HTMLButtonElement>('[data-choice]')!.click());
  expect(host.querySelector('.query-category-options')?.textContent).toContain('Postcode districts');
  await act(()=>host.querySelector<HTMLButtonElement>('.query-category-options button')!.click());
  await openCategory();
  await select(0,'TfL modes');
  expect(host.querySelector('option[value="endpoints"]')?.textContent).toBe('start/end in');
  expect(host.querySelector('option[value="shareTrack"]')?.textContent).toBe('share track with');
  expect(host.querySelector('option[value="shareRoad"]')).toBeNull();
  await select(1,'shareTrack');
  expect(host.textContent).toContain('Shared railway track is unverified.');
  await select(1,'serve');
  expect(host.textContent).not.toContain('Shared railway track is unverified.');
  await act(()=>(host.querySelector('[role=combobox]') as HTMLInputElement).focus());
  const input=host.querySelector('[role=combobox]') as HTMLInputElement;
  expect(host.querySelector('[role=listbox]')).toBeNull();
  const typeSearch=async(value:string)=>act(()=>{
   Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,value);
   input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await typeSearch('a');
  expect(host.querySelectorAll('[role=option]').length).toBeGreaterThan(150);
  await typeSearch('   ');
  expect(host.querySelector('[role=listbox]')).toBeNull();
  await typeSearch("HUBSRA");
  expect(input.placeholder).toBe('Search by name');
  expect(host.querySelector('[role=option]')).toBeNull();
  await typeSearch("stratford");
  expect(host.querySelector('[role=listbox]')?.textContent).not.toContain('HUBSRA');
  expect(Array.from(host.querySelectorAll('[role=option]'),o=>o.getAttribute('data-id'))).toEqual(expect.arrayContaining([
   'station:dlr:HUBSRA','station:elizabeth:HUBSRA','station:overground:HUBSRA','station:tube:HUBSRA']));
  await pick('Stratford','station:dlr:HUBSRA');await click('Run query');
  expect(host.textContent).toContain('5 matching objects');
  const selectionBeforeRoad=[...state.selected];
  await act(()=>state.onStop('bus-stop:490003425E'));
  const stopPanel=host.querySelector('.object-details')!;
  expect(stopPanel.querySelector('em.illustration-note')?.textContent).toBe('Illustrative representation only. Real-world signage may differ');
  expect(stopPanel.querySelector('dd')?.textContent).toBe('Ashcroft Court');
  expect(host.querySelector('.query-results')?.hasAttribute('hidden')).toBe(true);
  await act(()=>stopPanel.querySelector<HTMLButtonElement>('button[aria-label^="Close"]')!.click());
  expect(host.querySelector('.query-results')?.hasAttribute('hidden')).toBe(false);
  expect(state.selected).toEqual(selectionBeforeRoad);
  await act(()=>state.onRoad({location:[0,52],road:{type:'Feature',properties:{id:1,name:'Station Road'},geometry:{type:'MultiLineString',coordinates:[[[0,52],[0.001,52]]]}}}));
  expect(host.querySelector('[aria-label="Road details"] dd')?.textContent).toBe('Station Road');
  const details=host.querySelector('[aria-label="Road details"] dl')!;
  const fields=['Name','Borough','County','Postcode district'];
  expect(Array.from(details.querySelectorAll('dt'),dt=>dt.textContent)).toEqual(fields);
  await act(()=>state.onRoad({location:[-2.242,53.48],road:{type:'Feature',properties:{id:2,name:'Deansgate',outsideLondon:true},geometry:{type:'MultiLineString',coordinates:[[[-2.242,53.48],[-2.241,53.48]]]}}}));
  const panel=host.querySelector('[aria-label="Road details"]')!;
  expect(panel.querySelector('.road-signs')).toBeNull();
  expect(panel.querySelector('.illustration-note')).toBeNull();
  expect(Array.from(panel.querySelectorAll('dt'),dt=>dt.textContent)).toEqual(fields);
  expect(panel.textContent).toContain('Greater Manchester');
  expect(signs.load).not.toHaveBeenCalled();
  expect(host.querySelector('.query-active')).toBeTruthy();
  await act(()=>host.querySelector<HTMLButtonElement>('[aria-label="Close road details"]')!.click());
  expect(host.querySelector('.query-results')?.hasAttribute('hidden')).toBe(false);
  expect(state.selected).toEqual(selectionBeforeRoad);
  expect([...state.selected].sort()).toEqual(['overground:mildmay','station:dlr:HUBSRA','tfl:dlr','tfl:elizabeth','tube:central','tube:jubilee']);
  expect(state.selected).not.toContain('station:rail:HUBSRA');
  await click('Close');await click('Custom Query');
  await select(0,'TfL modes');await select(1,'serve');
  await act(()=>(host.querySelector('[role=combobox]') as HTMLInputElement).focus());
  await pick('Stratford','station:tube:HUBSRA');await click('Run query');
  expect(state.selected.some(id=>id.startsWith('tube:'))).toBe(true);expect(state.focus).toHaveProperty('box');
  await click('Close');await click('Custom Query');await select(0,'Underground stations');
  expect(host.querySelector('select')!.textContent).not.toContain('share stops');
  await select(1,'served');await act(()=>(host.querySelector('[role=combobox]') as HTMLInputElement).focus());expect(host.querySelector('[role=listbox]')).toBeNull();
  await pick('victoria','tube:victoria');await click('Run query');
  expect(host.textContent).toContain('Query Results');expect(state.selected).toContain('tube:victoria');
  expect(state.selected.length).toBeGreaterThan(10);expect(state.focus).toHaveProperty('box');
  const ids=state.selected;await act(()=>host.querySelector<HTMLButtonElement>('.query-active')!.click());expect((host.querySelector('[role=combobox]') as HTMLInputElement).value).toMatch(/Victoria/i);
  await pick('northern','tube:northern');fail=true;await click('Run query');expect(host.textContent).toContain('Geometry unavailable');expect(state.selected).toEqual(ids);
  fail=false;await click('Run query');expect(state.selected).not.toContain('tube:victoria');expect(state.selected).toContain('tube:northern');
  const selectAll=host.querySelector<HTMLInputElement>('[aria-label="Select all matching objects"]')!;
  const firstMatch=host.querySelector<HTMLInputElement>('.query-results .borough input')!;
  await act(()=>firstMatch.click());
  expect(selectAll.indeterminate).toBe(true);
  await act(()=>selectAll.click());
  expect(selectAll.checked).toBe(true);
  await act(()=>selectAll.click());
  expect(state.selected).toEqual(['tube:northern']);
  const drawer = host.querySelector('.mobile-toggle')!;
  expect(drawer.getAttribute('aria-expanded')).toBe('true');
  await click('Fit all results');
  expect(drawer.getAttribute('aria-expanded')).toBe('false');
  await act(()=>host.querySelector<HTMLButtonElement>('.query-active')!.click());
  await click('+ AND');expect(find('Run query').disabled).toBe(true);
  await pick('jubilee','tube:jubilee',1);
  const operator=host.querySelector<HTMLSelectElement>('[aria-label="Operator before object 2"]')!;
  await act(()=>{operator.value='OR';operator.dispatchEvent(new Event('change',{bubbles:true}));});
  await click('+ AND');await pick('victoria','tube:victoria',2);
  await click('+ OR');await act(()=>host.querySelector<HTMLButtonElement>('[aria-label="Remove object 4"]')!.click());
  await click('Run query');
  const summary=host.querySelector('.query-results p')!;
  expect(summary.textContent).toMatch(/Northern.* OR \(Jubilee.* AND Victoria.*\)/i);
  expect(state.selected).toEqual(expect.arrayContaining(['tube:northern','tube:jubilee','tube:victoria']));
  await act(()=>host.querySelector<HTMLButtonElement>('.query-active')!.click());
  expect(host.querySelectorAll('input[role=combobox]')).toHaveLength(3);
  await act(()=>host.querySelector<HTMLButtonElement>('.query-builder header button')!.click());
  await click('Close');
  expect(host.querySelector('[aria-label="Search map objects"]')).toBeTruthy();
 }finally{await act(()=>root.unmount());host.remove();Reflect.deleteProperty(document,'fonts');}
},30000);

it('loads place names only for the four London signs and keeps them out of road details',async()=>{
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 vi.stubGlobal('fetch',async(url:string)=>({ok:true,json:async()=>JSON.parse(readFileSync('public'+url,'utf8'))}));
 Object.defineProperty(document,'fonts',{configurable:true,value:{load:async()=>[]}});
 const canvas=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({
  measureText:(text:string)=>({width:text.length*10,actualBoundingBoxAscent:12,actualBoundingBoxDescent:3})
 } as unknown as CanvasRenderingContext2D);
 const host=document.createElement('div'),root=createRoot(host);
 const select=async(x:number,y:number,outsideLondon=false)=>{
  await act(()=>state.onRoad({location:[x,y],road:{type:'Feature',properties:{id:1,name:'High Street',outsideLondon},
   geometry:{type:'MultiLineString',coordinates:[[[x,y],[x+.001,y]]]}}}));
  const panel=host.querySelector('[aria-label="Road details"]')!;
  expect(Array.from(panel.querySelectorAll('dt'),dt=>dt.textContent)).toEqual(['Name','Borough','County','Postcode district']);
  return panel;
 };
 try{
  await act(async()=>root.render(<App/>));
  await select(-.14,51.51);
  expect(signs.load).not.toHaveBeenCalled();
  for(const [x,y,place] of [[-.48,51.55,'RUISLIP'],[-.30,51.41,'KINGSTON'],[-.30,51.46,'RICHMOND'],[-.36,51.47,'HOUNSLOW']] as const){
   const panel=await select(x,y);
   expect(panel.querySelector('.street-sign')?.textContent?.toUpperCase()).toContain(place);
   expect(panel.querySelector('dl')?.textContent).not.toContain('Ruislip');
  }
  expect(signs.load).toHaveBeenCalledTimes(1);
  signs.lookup.mockClear();
  await select(-.14,51.51);
  await select(-2.242,53.48,true);
  expect(signs.lookup).not.toHaveBeenCalled();
 }finally{await act(()=>root.unmount());canvas.mockRestore();Reflect.deleteProperty(document,'fonts');}
},30000);
