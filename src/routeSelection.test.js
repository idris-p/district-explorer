import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {exclusionReason,geometryKey} from '../scripts/route-selection.mjs';
const provenance=JSON.parse(readFileSync('public/data/underground-provenance.json','utf8'));
const passenger={tags:{type:'route',route:'subway',network:'London Underground',from:'A',to:'B'},stops:[{name:'A'},{name:'B'}]};
describe('directional passenger geometry',()=>{
 it('accepts passenger routes and rejects non-service metadata',()=>{
  expect(exclusionReason(passenger)).toBe(null);
  for(const patch of [{service:'depot'},{service:'yard'},{passenger:'no'},{'disused:route':'subway'},{railway:'abandoned'},{state:'proposed'},{name:'Depot movement'}])expect(exclusionReason({...passenger,tags:{...passenger.tags,...patch}})).not.toBe(null);
  expect(exclusionReason(undefined)).toMatch(/Missing/);
  expect(exclusionReason({...passenger,stops:[]})).toMatch(/Ambiguous/);
 });
 it('removes exact repeated paths but preserves distinct parallel tracks',()=>{
  const a=[[0,51],[.001,51]];
  expect(geometryKey('northern',a)).toBe(geometryKey('northern',[...a].reverse()));
  expect(geometryKey('northern',a)).not.toBe(geometryKey('northern',[[0,51.0001],[.001,51.0001]]));
  expect(geometryKey('northern',a)).not.toBe(geometryKey('central',a));
 });
 it('retains a reverse-direction passenger pair for every line',()=>{
  const ids=[...new Set(provenance.audit.map(r=>r.lineId))];expect(ids.length).toBe(11);
  for(const id of ids){const rows=provenance.audit.filter(r=>r.lineId===id);expect(rows.some(a=>rows.some(b=>a.from===b.to&&a.to===b.from)),id).toBe(true);}
 });
 it('records both Northern directions through each central branch',()=>{
  const rows=provenance.audit.filter(r=>r.lineId==='northern');
  for(const branch of ['Bank','Charing Cross']){const branchRows=rows.filter(r=>(r.via??r.routeName).includes(branch));expect(branchRows.some(a=>branchRows.some(b=>a.from===b.to&&a.to===b.from)),branch).toBe(true);}
 });
});

