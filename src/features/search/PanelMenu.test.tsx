// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import PanelMenu from './PanelMenu';

it.each(['National Rail','Underground','Overground'] as const)('groups %s stations alphabetically with only one overall select-all',async network=>{
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 const host=document.createElement('div'),root=createRoot(host);
 const objects=['Moorgate','Aberdeen','Manchester Piccadilly'].map(name=>({
  id:name,name,type:`${network} station` as const,colour:'red'
 }));
 const groups=[{title:network+' stations',objects,dataset:{data:{},error:'',retry:vi.fn()}}];
 const onToggle=vi.fn();
 const click=async(selector:string)=>{await act(()=>host.querySelector<HTMLElement>(selector)!.click());};
 try{
  await act(()=>root.render(<PanelMenu groups={groups} selected={[]} forced={new Map()}
   onToggle={onToggle} onClear={vi.fn()} onSelectGroup={vi.fn()} onFocus={vi.fn()}/>));
  const path=network==='National Rail'?['Transport',network,'Stations']:['Transport','TfL',network,'Stations'];
  for(const label of path)await click(`[data-menu="${label}"]`);
  const letters=Array.from(host.querySelectorAll<HTMLButtonElement>('.group-toggle'));
  expect(Array.from(letters,b=>b.firstChild?.textContent)).toEqual(['A','M']);
  expect(host.querySelector('.borough')).toBeNull();
  for(const letter of letters)await act(()=>letter.click());
  expect(host.querySelectorAll('.selection')).toHaveLength(1);
  expect(host.querySelector('.region-rows .selection')).toBeNull();
  await click('[aria-label="Show Moorgate"]');
  expect(onToggle).toHaveBeenCalledWith('Moorgate');
 }finally{await act(()=>root.unmount());vi.unstubAllGlobals();}
});

it('lists direct selections across groups in natural order and removes by id',async()=>{
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 const host=document.createElement('div'),root=createRoot(host);
 const dataset={data:{},error:'',retry:vi.fn()},onToggle=vi.fn();
 const groups=[
  {title:'Bus routes',objects:['10','2','3'].map(name=>({name,id:name,type:'Bus route' as const,colour:'red'})),dataset},
  {title:'Counties',objects:[{name:'Kent',id:'k',type:'County' as const,colour:'blue'}],dataset}
 ];
 const render=(ids:string[])=>act(()=>root.render(<PanelMenu groups={groups} selected={[...ids,'3']} explicitIds={ids}
  forced={new Map([['3','Shown by another object']])} onToggle={onToggle} onClear={vi.fn()} onSelectGroup={vi.fn()} onFocus={vi.fn()}/>));
 const click=(selector:string)=>act(()=>host.querySelector<HTMLElement>(selector)!.click());
 try{
  await render(['k','10','2']);
  await click('[data-menu="Transport"]');
  await click('.view-selected');
  expect(host.querySelector('.menu-path')).toBeNull();
  expect(Array.from(host.querySelectorAll('.selected-objects li'),row=>row.textContent)).toEqual(['2Bus route','10Bus route','KentCounty']);
  expect(host.querySelector('input')).toBeNull();
  await click('.selected-objects button');
  expect(onToggle).toHaveBeenCalledWith('2');
  await render([]);
  expect(host.textContent).toContain('No objects selected.');
  await click('.menu-back');
  expect(host.querySelector('.menu-path [aria-current]')?.textContent).toBe('Transport');
  expect(host.querySelector('[data-menu="TfL"]')).toBeTruthy();
 }finally{
  await act(()=>root.unmount());
  vi.unstubAllGlobals();
 }
});
