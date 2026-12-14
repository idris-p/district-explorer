import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {it,expect} from 'vitest';
import {localityIndex,type LocalityRow} from './roadLocalities';
import type {RoadHit} from './roads';

function hit(lng:number,lat=51.5,name='High Street'):RoadHit{
 return {location:[lng,lat],road:{type:'Feature',properties:{id:1,name},geometry:{type:'MultiLineString',coordinates:[]}}};
}
const row=(name:string,lng:number,place='Hayes'):LocalityRow=>[name,lng,51.5,place,'town','Hillingdon',0];
const borough=['Hillingdon'];

it('resolves the clicked section of the same road and abstains between conflicting labels',()=>{
 const lookup=localityIndex([row('High Street',0),row('HIGH STREET',0.004,'Ruislip')]);
 expect(lookup(hit(0),borough)).toMatchObject({place:'Hayes',method:'direct'});
 expect(lookup(hit(0.004),borough)?.place).toBe('Ruislip');
 expect(lookup(hit(0.002),borough)).toBeNull();
 expect(lookup(hit(0.02),borough)).toBeNull();
 expect(lookup(hit(0),['Hounslow'])).toBeNull();
});
it('requires nearby independent streets for inference',()=>{
 const a=row('First',0),b=row('Second',0.001),c=row('Third',0.002);
 expect(localityIndex([a,b,c])(hit(0),borough)).toMatchObject({place:'Hayes',method:'inferred'});
 for(const rows of [[a,b,b],[a,b,row('Third',0,'Ruislip')],[a,b,row('Third',0,'')]]){
  expect(localityIndex(rows)(hit(0),borough)).toBeNull();
 }
});
it('loads the shipped OS records and distinguishes Hillingdon High Streets',()=>{
 const rows:LocalityRow[]=JSON.parse(gunzipSync(readFileSync('public/data/road-localities.json.gz')).toString());
 expect(new Set(rows.map(r=>r[5])).size).toBe(33);
 const lookup=localityIndex(rows);
 expect(lookup(hit(-0.424977,51.574531),borough)?.place).toBe('Ruislip');
 expect(lookup(hit(-0.48287,51.60281),borough)?.place).toBe('Harefield');
});

it('skips generic places and falls back to the nearest specific settlement',()=>{
 const rows=[row('High Street',0,'London'),row('First',0,'Greater London')];
 expect(localityIndex(rows)(hit(0),borough)).toBeNull();
 const lookup=localityIndex(rows,{areas:[],points:[
  ['Hayes',0,51.5,'town','Hillingdon','OSM'],
  ['Ruislip',0.01,51.5,'town','Hillingdon','OSM'],
  ['Greater London',0.005,51.5,'town','Hillingdon','OSM']
 ]});
 expect(lookup(hit(0),borough)).toMatchObject({place:'Hayes',source:'OSM point',confidence:'medium'});
 expect(lookup(hit(0.005),borough)).toMatchObject({source:'Nearest settlement',confidence:'low'});
 expect(lookup(hit(0.03),borough)).toMatchObject({place:'Ruislip',source:'Nearest settlement'});
 expect(lookup(hit(0),['Hounslow'])).toMatchObject({place:'Hayes',borough:'Hounslow'});
 expect(lookup(hit(0.03),['Unavailable'])?.place).toBe('Ruislip');
});

it('uses mapped neighbourhoods inside their boundaries and preserves direct assignments',()=>{
 const lookup=localityIndex([row('First',0)],{points:[],areas:[
  [['Soho',0,51.5,'suburb','Hillingdon','OSM'],{type:'MultiPolygon',coordinates:[[
   [[-0.01,51.49],[0.01,51.49],[0.01,51.51],[-0.01,51.51],[-0.01,51.49]]
  ]]}]
 ]});
 expect(lookup(hit(0),borough)).toMatchObject({place:'Soho',source:'OSM polygon',confidence:'high'});
 expect(lookup(hit(0,51.5,'First'),borough)?.place).toBe('Hayes');
 expect(lookup(hit(0.011),borough)).toBeNull();
});

it('recovers specific places on London-labelled roads in the shipped tiles',()=>{
 const read=(name:string)=>JSON.parse(gunzipSync(readFileSync('public/data/'+name+'.json.gz')).toString());
 const lookup=localityIndex(read('road-localities'),read('settlements'));
 const cases:[string,number,number,string,string][]=[
  ['Anglesea Road',0.0671085,51.4887832,'Greenwich','Woolwich'],
  ['Butterfly Lane',0.0667493,51.4514715,'Greenwich','Eltham'],
  ['Essex Place',-0.2670735,51.4936427,'Hounslow','Chiswick'],
  ['Amyand Park Gardens',-0.3225418,51.4524,'Richmond upon Thames','Twickenham'],
  ['Southborough Road',-0.300906,51.3829908,'Kingston upon Thames','Southborough'],
  ['Ickenham Road',-0.4367116,51.5704581,'Hillingdon','Ruislip']
 ];
 for(const [name,x,y,b,place] of cases){
  expect(lookup(hit(x,y,name),[b]),name).toMatchObject({place,method:'inferred'});
 }
});

it('uses corroborated centres across boroughs and keeps the road borough',()=>{
 const lookup=localityIndex([],{points:[
  ['Mottingham',0,51.5,'Suburban Area','Bromley','OS',2000],
  ['Mottingham',0,51.5,'suburb','Bromley','OSM']
 ],areas:[]});
 expect(lookup(hit(0.001),['Greenwich'])).toMatchObject({place:'Mottingham',borough:'Greenwich',source:'OS + OSM points'});
 expect(lookup(hit(0.001),['Newham'])).toBeNull();
 expect(lookup(hit(0.014),['Greenwich'])).toMatchObject({place:'Mottingham',source:'Nearest settlement'});
});

it('uses both sides of the latitude index when direct labels conflict',()=>{
 const lookup=localityIndex([row('High Street',0),row('High Street',0,'Other')],{areas:[],points:[
  ['North',0.04,51.501,'town','Hillingdon','OS'],
  ['South',0,51.48,'town','Hillingdon','OS']
 ]});
 expect(lookup(hit(0),borough)).toMatchObject({place:'South',method:'inferred',source:'Nearest settlement'});
});

it('removes noisy features across the shipped reference and road datasets',()=>{
 const read=(name:string)=>JSON.parse(gunzipSync(readFileSync('public/data/'+name+'.json.gz')).toString());
 const places=read('settlements');
 const names=new Set<string>([
  ...places.points.map((p:string[])=>p[0]),...places.areas.map(([p]:string[][])=>p[0]),
  ...read('road-localities').map((r:LocalityRow)=>r[3])
 ]);
 for(const name of ['Appleby Yard','Cripps Yard','Hallsville Quarter','Bostall Woods','Kidbrooke Village',
  'Barking Wharf Square','West Ruislip','Royal Arsenal West','Grahame Park','Frank Whipple Estate']){
  expect(names.has(name),name).toBe(false);
 }
 for(const name of ['Ruislip','Blackheath','Canary Wharf','Finsbury Park','Thamesmead']){
  expect(names.has(name),name).toBe(true);
 }
});

it('uses source points without manual additions or Greenwich name overrides',()=>{
 const {points}=JSON.parse(gunzipSync(readFileSync('public/data/settlements.json.gz')).toString());
 const rules=JSON.parse(readFileSync('scripts/locality-rules.json','utf8'));
 const local=points.filter((p:string[])=>p[4]==='Greenwich');
 expect(local.length).toBeGreaterThan(0);
 for(const [name,,,,,source] of local){
  expect(['OS','OSM']).toContain(source);
  expect(rules.whitelist).not.toContain(name);
  expect(Object.values(rules.aliases)).not.toContain(name);
 }
});
