// Only passenger subway relations with explicit termini are accepted.
export function exclusionReason(relation){
 if(!relation)return 'Missing relation metadata';
 const t=relation.tags??{};
 if(t.type!=='route'||t.route!=='subway'||t.network!=='London Underground')return 'Not a London Underground passenger route';
 for(const key of ['disused','abandoned','proposed','construction','razed']){
  if(t[key]==='yes'||t[`${key}:route`]||t.railway===key||t.state===key)return `Inactive route: ${key}`;
 }
 if(t.passenger==='no'||['depot','yard','siding','non_passenger','maintenance'].includes(t.service))return 'Non-passenger service';
 if(/\b(depot|out of service|disused|abandoned|proposed|non.passenger)\b/i.test([t.name,t.from,t.to].join(' ')))return 'Depot or inactive route';
 if(!t.from||!t.to||!relation.stops?.length)return 'Ambiguous passenger route: missing termini/stops';
 return null;
}
export function geometryKey(lineId,coordinates){
 const forward=JSON.stringify(coordinates),reverse=JSON.stringify([...coordinates].reverse());
 return lineId+':'+(forward<reverse?forward:reverse);
}
