import {readFileSync,writeFileSync} from 'node:fs';

const rules=JSON.parse(readFileSync(new URL('./locality-rules.json',import.meta.url)));
const whitelist=new Set(rules.whitelist),excluded=new Set(rules.exclude);
const canonical=name=>Object.hasOwn(rules.aliases,name)?rules.aliases[name]:name;
const feature=/\b(estate|apartments?|yard|wharf|quay|mews|mansions|tower|court|development|residences|buildings?|parade|terrace|square|woods|marshes)\b/i;

export function classify([name,,,type,,source,span,tags]){
 if(!name||excluded.has(name))return 'excluded';
 if(source==='OSM'){
  if(!tags)throw Error('Refresh the OSM extract with source tags');
  if(['building','landuse','natural','leisure','amenity','residential','water','industrial'].some(k=>tags[k]))return 'feature tag';
  if(!['town','suburb','village','neighbourhood'].includes(type))return 'classification';
 }
 if(whitelist.has(name))return 'whitelist';
 if(feature.test(name))return 'feature name';
 if(source==='OS')return ['Town','Village','Suburban Area'].includes(type)||
  (type==='Other Settlement'&&span>=1200)?'settlement':'classification';
 return type==='neighbourhood'?'classification':'settlement';
}

export function cleanLocalities(raw,roads){
 const counts={},audit=[];
 // A suburb can share a name with a park. Only suppress uncorroborated
 // common, heath or woodland labels when OSM also maps the open space.
 const keyOf=(name,borough)=>borough+'|'+name.toLowerCase();
 const spaces=new Set(raw.openSpaces.map(([name,,,borough])=>keyOf(name,borough)));
 for(const p of [...raw.points,...raw.areas.map(([p])=>p)]){
  if(p[5]==='OSM'&&['settlement','whitelist'].includes(classify(p)))spaces.delete(keyOf(p[0],p[4]));
 }
 function clean(row,geometry){
  const openSpace=row[5]==='OS'&&/\b(heath|woods|common)$/i.test(row[0])&&spaces.has(keyOf(row[0],row[4]));
  const reason=openSpace?'mapped open space':classify(row);
  const keep=reason==='whitelist'||reason==='settlement';
  const key=[row[5],row[3],geometry].join(' ');
  const count=counts[key]??={input:0,kept:0};
  count.input++;
  if(keep)count.kept++;
  audit.push([key,row[4],row[0],reason,keep?canonical(row[0]):''].join('\t'));
  if(!keep)return null;
  const result=row.slice(0,row[5]==='OS'?7:6);
  result[0]=canonical(row[0]);
  return result;
 }
 const points=raw.points.map(p=>clean(p,'point')).filter(Boolean);
 const areas=raw.areas.flatMap(([p,g])=>{
  const row=clean(p,'polygon');
  return row?[[row,g]]:[];
 });
 const allowed=new Set([...whitelist,...points.map(p=>p[0]),...areas.map(([p])=>p[0])]);
 for(const row of roads){
  const name=canonical(row[3]);
  if(!allowed.has(name)||excluded.has(row[3]))row[3]=row[4]='';
  else row[3]=name;
 }
 console.table(counts);
 writeFileSync('.data-temp/locality-audit.tsv',['Source and type\tBorough\tName\tDecision\tOutput',...audit.sort()].join('\n')+'\n');
 return {points,areas};
}
