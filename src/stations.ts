import type {FeatureCollection,Point} from 'geojson';
import type {Map as RailMap} from 'maplibre-gl';

export const stationModes={
 tube:{type:'Underground station',colour:'#E32017'},
 overground:{type:'Overground station',colour:'#EE7C0E'},
 dlr:{type:'TfL station',colour:'#00A4A7'},
 elizabeth:{type:'TfL station',colour:'#6950A1'},
 tram:{type:'TfL station',colour:'#84B817'},
 rail:{type:'National Rail station',colour:'#ED1C24'},
} as const;
export type StationMode=keyof typeof stationModes;
export type StationType=(typeof stationModes)[StationMode]['type'];
export type Stations=FeatureCollection<Point,{id:string;name:string;mode:StationMode;interchange:string;services:string[]}>;
export function validateStations(data:Stations){
 if(data.type!=='FeatureCollection'||!data.features.length)throw Error('Empty station catalogue');
 const ids=new Set<string>();
 for(const {geometry,properties:p} of data.features){
  if(!p.name||!stationModes[p.mode]||!p.interchange||!p.services.length||ids.has(p.id)||geometry.type!=='Point'||
   geometry.coordinates.length!==2||!geometry.coordinates.every(Number.isFinite))throw Error('Invalid station');
  ids.add(p.id);
 }
 return data;
}
export function stationSelection(data:Stations|undefined,manual:string[],names:Map<string,string>,stops:{id:string;services:string[]}[]=[]){
 const visible=new Set(manual),forced=new Map<string,string>();
 const enabled=new Set(manual);
 for(const p of [...(data?.features??[]).map(f=>f.properties),...stops]){
  const reasons=p.services.filter(service=>enabled.has(service));
  if(reasons.length){
   forced.set(p.id,'Shown by '+reasons.map(id=>names.get(id)??id).join(', '));
   visible.add(p.id);
  }
 }
 return {visible:[...visible],forced};
}

export function stationMarkers(data:Stations,selected:string[]){
 const enabled=new Set(selected);
 const groups=new Map<string,Stations['features']>();
 for(const f of data.features){
  const key=f.properties.interchange;
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key)!.push(f);
 }
 const order=Object.keys(stationModes);
 return {type:'FeatureCollection' as const,features:[...groups.values()].flatMap(group=>{
  const shown=group.filter(f=>enabled.has(f.properties.id)).sort((a,b)=>
   order.indexOf(a.properties.mode)-order.indexOf(b.properties.mode)||a.properties.id.localeCompare(b.properties.id));
  if(!shown.length)return [];
  const anchor=group.reduce(([x,y],f)=>[x+f.geometry.coordinates[0],y+f.geometry.coordinates[1]],[0,0]).map(v=>v/group.length);
  return shown.map((f,i)=>({type:'Feature' as const,geometry:{type:'Point' as const,coordinates:anchor},
   properties:{id:f.properties.id,icon:'station-'+f.properties.mode,offset:[(i-(shown.length-1)/2)*24,0]}}));
 })};
}

export async function registerStationIcons(map:RailMap, isActive:()=>boolean){
 await Promise.all(Object.entries(stationModes).map(async ([mode,{colour}])=>{
  const artwork=document.createElement('canvas');
  artwork.width=48;artwork.height=48;
  const ctx=artwork.getContext('2d')!;
  if(mode==='rail'){
   ctx.scale(2,2);
   ctx.translate(1,5);ctx.scale(22/62,22/62);
   ctx.beginPath();ctx.rect(0,0,62,39);ctx.clip();
   ctx.strokeStyle=colour;
   ctx.lineWidth=6;ctx.stroke(new Path2D('M1,-8.9 46,12.4 16,26.6 61,47.9'));
   ctx.lineWidth=6.4;ctx.stroke(new Path2D('M0,12.4H62m0,14.2H0'));
  }else{
   const image=new Image();
   image.src='/roundels/'+mode+'.svg';
   await image.decode();
   ctx.drawImage(image,2,6,44,36);
  }
  const sprite=document.createElement('canvas');
  const radius=4; // Two logical pixels at the registered pixel ratio.
  sprite.width=artwork.width+2*radius;
  sprite.height=artwork.height+2*radius;
  const outlined=sprite.getContext('2d')!;
  for(let step=0;step<16;step++){
   const angle=step*Math.PI/8;
   outlined.drawImage(artwork,radius+radius*Math.cos(angle),radius+radius*Math.sin(angle));
  }
  outlined.globalCompositeOperation='source-in';
  outlined.fillStyle='white';
  outlined.fillRect(0,0,sprite.width,sprite.height);
  outlined.globalCompositeOperation='source-over';
  outlined.drawImage(artwork,radius,radius);
  if(isActive())map.addImage('station-'+mode,outlined.getImageData(0,0,sprite.width,sprite.height),{pixelRatio:2});
 }));
}
