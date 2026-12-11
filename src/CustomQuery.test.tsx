// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,expect,it,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import App from './App';
import {execute} from './queryExecute';
import type {Entry} from './query';
const state=vi.hoisted(()=>({selected:[] as string[],focus:null as unknown}));
vi.mock('./MapView',()=>({default:(props:typeof state)=>{state.selected=props.selected;state.focus=props.focus;return null;}}));
afterEach(()=>vi.unstubAllGlobals());
it('builds, edits and closes a query while applying only successful selections',async()=>{
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 vi.stubGlobal('fetch',async(url:string)=>({ok:true,json:async()=>JSON.parse(readFileSync('public'+url,'utf8'))}));
 let fail=false;
 class WorkerStub {
  entries=new Map<string,Entry>();onmessage=(event:unknown)=>{};terminate(){}
  async postMessage(data:any){if(data.entries)this.entries=data.entries;if(data.query)this.onmessage({data:{serial:data.serial,...(fail?{error:'Geometry unavailable'}:{result:await execute(data.query,this.entries)})}});}
 }
 vi.stubGlobal('Worker',WorkerStub);
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 const find=(label:string)=>Array.from(host.querySelectorAll('button')).find(b=>b.textContent===label)!;
 const click=async(label:string)=>{await act(()=>find(label).click());};
 const select=async(index:number,value:string)=>{const el=host.querySelectorAll('select')[index];await act(()=>{el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));});};
 const pick=async(id:string)=>{
  const input=host.querySelector('[role=combobox]') as HTMLInputElement;
  await act(()=>input.focus());
  const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!;
  await act(()=>{setter.call(input,id);input.dispatchEvent(new Event('input',{bubbles:true}));});
  await act(()=>(host.querySelector('[data-id="'+id+'"]') as HTMLButtonElement).click());
 };
 try{
  await act(async()=>root.render(<App/>));await click('Custom Query');await click('Close');
  expect(host.querySelector('[aria-label="Search map objects"]')).toBeTruthy();
  await click('Custom Query');await select(0,'Underground stations');
  expect(host.querySelectorAll('select')[1].textContent).not.toContain('share stops');
  await select(1,'served');await act(()=>(host.querySelector('[role=combobox]') as HTMLInputElement).focus());expect(host.querySelector('[role=listbox]')?.textContent).not.toContain('Bus route');
  await pick('tube:victoria');await click('Run query');
  expect(host.textContent).toContain('Query Results');expect(state.selected).toContain('tube:victoria');
  expect(state.selected.length).toBeGreaterThan(10);expect(state.focus).toHaveProperty('box');
  const ids=state.selected;await click('Edit query');expect((host.querySelector('[role=combobox]') as HTMLInputElement).value).toMatch(/Victoria/i);
  await pick('tube:northern');fail=true;await click('Run query');expect(host.textContent).toContain('Geometry unavailable');expect(state.selected).toEqual(ids);
  fail=false;await click('Run query');expect(state.selected).not.toContain('tube:victoria');expect(state.selected).toContain('tube:northern');
  await click('Deselect all');
  expect(state.selected).toEqual(['tube:northern']);
  await click('Fit all results');await click('Close');expect(state.selected).toEqual(['tube:northern']);
  expect(host.querySelector('[aria-label="Search map objects"]')).toBeTruthy();
 }finally{await act(()=>root.unmount());host.remove();}
},30000);
