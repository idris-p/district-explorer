import BusStandFlag from './BusStandFlag';
import {useEffect,useState} from 'react';
import {stopStationSymbols} from './stopStationSymbols';
import type {Stations} from './stations';
import type {BusStop} from './busStops';

const width=457;
const panelTextWidth=width-2*4;
const stationSymbolGap=9;
const cellWidth=width/3;
const rowHeight=125;
const routeOrder=new Intl.Collator('en-GB',{numeric:true});
function expressColour(name:string){
 if(/^BL\d+$/i.test(name))return '#b26300';
 if(/^SL\d+$/i.test(name))return '#dc241f';
}
const night=(name:string)=>/^N\d/i.test(name);

function panelLines(text:string,size:number,context:CanvasRenderingContext2D|null,maxWidth=panelTextWidth,firstWordPrefix=''){
 const lines:string[]=[];
 let line='';
 if(context)context.font=`${size}px Railway, Arial`;
 for(const word of text.split(/\s+/)){
  const next=line?line+' '+word:firstWordPrefix+word;
  if(line&&(context?.measureText(next).width??next.length*size*.55)>maxWidth){
   lines.push(line);
   line=word;
  }else line=next;
 }
 if(line)lines.push(line);
 return lines;
}

function destinationLines(text:string,size:number,context:CanvasRenderingContext2D|null,maxWidth:number,prefix:string){
 const rows=panelLines(text,size,context,maxWidth,prefix);
 const fits=(line:string)=>(context?.measureText(line).width??line.length*size*.55)<=maxWidth;
 // Work from the bottom so each move can use space freed on the following row.
 for(let i=rows.length-2;i>=0;i--){
  const left=rows[i];
  const right=rows[i+1];
  const split=left.match(/^(.*(?:,|\bor))\s+(.+)$/);
  if(!split||/^(?:or\b|,)/.test(right)||/(?:,|\bor)$/.test(left))continue;
  // A name spanning another row still wouldn't be whole after this move.
  if(i+2<rows.length&&!/(?:,|\bor\b)/.test(right)&&!/^or\b/.test(rows[i+2]))continue;
  const joined=split[2]+' '+right;
  if(fits(joined)){
   rows[i]=split[1];
   rows[i+1]=joined;
  }
 }
 for(let i=rows.length-2;i>=0;i--){
  if(!rows[i].endsWith(' or'))continue;
  const next='or '+rows[i+1];
  if(fits(next)){
   rows[i]=rows[i].slice(0,-3);
   rows[i+1]=next;
  }
 }
 return rows;
}

export default function BusStopFlag({stop,names,stations,onRoute,towardsLayout='inline'}:{stop:BusStop;names:Map<string,string>;stations?:Stations;onRoute?:(id:string)=>void;towardsLayout?:'inline'|'header'}){
 const [,setFontReady]=useState(false);
 useEffect(()=>{let mounted=true;document.fonts.load('40px Railway').then(()=>{if(mounted)setFontReady(true);});return()=>{mounted=false;};},[]);
 const context=typeof document==='undefined'?null:document.createElement('canvas').getContext('2d');
 const name=stop.stopName??stop.name;
 const nameParts=name.split('/').map(part=>part.trim()).filter(Boolean);
 const symbols=stopStationSymbols(stop,stations);
 const nameRows=nameParts.map((part,index)=>{
  const size=index===0?44:32;
  const icons=symbols.filter(symbol=>symbol.partIndex===index);
  const iconWidth=size-5;
  const hasDlr=icons.some(symbol=>symbol.icon==='dlr');
  if(context)context.font=`italic ${size}px Railway, Arial`;
  const dlrWidth=context?.measureText('DLR').width??size*2;
  const iconSpace=icons.length*(iconWidth+stationSymbolGap)+(hasDlr?dlrWidth-iconWidth:0);
  if(hasDlr)part=part.replace(/\s+dlr(?=\s+(?:stn|station)$|$)/i,'');
  const rows=panelLines(part,size,context,panelTextWidth-iconSpace);
  return {size,icons,iconWidth,iconSpace,rows,step:index===0?51:38};
 });
 const nameY=stop.type==='Bus stand'?390:400;
 const textHeight=nameRows.reduce((sum,part)=>sum+part.rows.length*part.step,0);
 const nameHeight=Math.max(125,textHeight+18);
 const textTop=nameY+(nameHeight-textHeight)/2;
 const namePanel=<>
  <rect y={nameY} width={width} height={nameHeight} fill="#53565a"/>
  <g fill="white" textAnchor="middle">{nameRows.map(({rows,size,icons,iconWidth,iconSpace,step},partIndex)=>{
   const precedingHeight=nameRows.slice(0,partIndex).reduce((sum,part)=>sum+part.rows.length*part.step,0);
   return rows.map((line,index)=>{
    const last=index===rows.length-1;
    const reserved=last?iconSpace:0;
    if(context)context.font=`${size}px Railway, Arial`;
    const measured=context?.measureText(line).width??line.length*size*.55;
    const fitted=Math.min(measured,panelTextWidth-reserved);
    const y=textTop+precedingHeight+(partIndex===0?40.5:30)+index*step;
    return <g key={partIndex+'-'+index}><text x={(width-reserved)/2} y={y} fontSize={size} textLength={fitted<measured?fitted:undefined} lengthAdjust="spacingAndGlyphs">{line}</text>
     {last&&icons.map((symbol,i)=>{
      const x=(width+fitted-reserved)/2+i*(iconWidth+stationSymbolGap)+stationSymbolGap;
      if(symbol.icon==='dlr')return <text key="dlr" x={x} y={y} textAnchor="start" fontSize={size} fontStyle="italic" style={{fontSynthesis:'style'}}>DLR</text>;
      return <image key={symbol.icon} href={`/icons/transport/${symbol.icon}.svg`} x={x} y={y-size*.76} width={iconWidth} height={size*.8} style={{filter:'brightness(0) invert(1)'}}/>;
     })}
    </g>;
   });
  })}</g>
 </>;
 if(stop.type==='Bus stand')return <BusStandFlag height={nameY+nameHeight} name={nameParts.join(', ')}>{namePanel}<line x1="0" x2={width} y1={nameY} y2={nameY} stroke="black" vectorEffect="non-scaling-stroke"/></BusStandFlag>;
 const towards=stop.towards?.replace(/\bor\b/gi,'or');
 const destinationSize=38;
 const towardsSize=31;
 const directionTextWidth=width-2*12;
 const header=towardsLayout==='header';
 const directions=towards?.trim()?destinationLines(towards.trim(),destinationSize,context,directionTextWidth,header?'':'towards '):[];
 const routes=Array.from(new Set(stop.services)).map(id=>({id,name:names.get(id)??id.slice(4)}))
 const services=routes.filter(route=>!/^6\d{2}$/.test(route.name))
  .sort((a,b)=>Number(night(a.name))-Number(night(b.name))||routeOrder.compare(a.name,b.name));
 const tiles:(typeof services[number]|'school')[]=[...services];
 if(services.length<routes.length){
  const firstNight=services.findIndex(route=>night(route.name));
  tiles.splice(firstNight<0?tiles.length:firstNight,0,'school');
 }
 const directionY=nameY+nameHeight;
 const directionLineSpacing=43;
 const directionHeight=directions.length?Math.max(125,55+directions.length*directionLineSpacing):0;
 let headingAscent=header?23:28;
 let lastDescent=8;
 if(context&&directions.length){
  context.font=`${destinationSize}px Railway, Arial`;
  lastDescent=context.measureText(directions[directions.length-1]).actualBoundingBoxDescent;
  context.font=`${header?towardsSize:destinationSize}px Railway, Arial`;
  headingAscent=context.measureText(header?'towards':directions[0]).actualBoundingBoxAscent;
 }
 const destinationBaselineOffset=header?directionLineSpacing:0;
 const baselineSpan=destinationBaselineOffset+directionLineSpacing*(directions.length-1);
 const headingY=directionY+(directionHeight+headingAscent-baselineSpan-lastDescent)/2;
 const tilesY=directionY+directionHeight;
 const rowCount=Math.ceil(tiles.length/3);
 const height=tilesY+rowCount*rowHeight;
 const horizontalDividers=[nameY,...(directionHeight?[directionY]:[]),...Array.from({length:rowCount},(_,row)=>tilesY+row*rowHeight)];
 const lines=(rows:string[],y:number,size:number,step:number)=>rows.map((line,index)=>{
  if(context)context.font=`${size}px Railway, Arial`;
  const measured=context?.measureText(line).width??line.length*size*.55;
  const fit=measured>directionTextWidth?directionTextWidth:undefined;
  return <text key={index} x={width/2} y={y+step*index} fontSize={size} textLength={fit} lengthAdjust="spacingAndGlyphs">{line}</text>;
 });
 return <svg className="bus-stop-flag" preserveAspectRatio="none" viewBox={`0 0 ${width} ${height}`} textAnchor="middle" role={onRoute?'group':'img'} aria-label={[...nameParts,...symbols.map(symbol=>symbol.label),stop.pointLetter&&'Stop '+stop.pointLetter,towards&&'towards '+towards,...tiles.map(s=>s==='school'?'School Buses stop here':[expressColour(s.name)&&'Express',s.name,stop.serviceHours?.[s.id]&&'24 hours '+stop.serviceHours[s.id]].filter(Boolean).join(' '))].filter(Boolean).join(', ')}>
  <rect width={width} height={height} fill="white"/>
  <image href="/icons/transport/bus_stop_roundel.svg" x="43.5" y="49.5" width="370" height="301"/>
  {namePanel}
  {directions.length>0&&<g><rect y={directionY} width={width} height={directionHeight} fill="#e4e3df"/>
   {header&&<text x={width/2} y={headingY} fontSize={towardsSize}>towards</text>}
   {lines(directions,headingY+destinationBaselineOffset,destinationSize,directionLineSpacing)}</g>}
  {Array.from({length:rowCount*3},(_,index)=>{
   const tile=tiles[index];
   const route=tile==='school'?undefined:tile;
   const isNight=route&&night(route.name);
   const expressFill=route&&expressColour(route.name);
   const caption=expressFill?'Express':isNight?'Night Bus':undefined;
   const hours=route&&stop.serviceHours?.[route.id];
   const activate=route&&onRoute?()=>onRoute(route.id):undefined;
   return <g key={index} {...(activate&&route?{
    role:'button',tabIndex:0,'aria-label':`Show route ${route.name} on the map`,
    onClick:activate,onKeyDown:(event:React.KeyboardEvent<SVGGElement>)=>{
     if(event.key==='Enter'||event.key===' '){event.preventDefault();if(!event.repeat)activate();}
    }
   }:{})} transform={`translate(${index%3*cellWidth} ${tilesY+Math.floor(index/3)*rowHeight})`} fill={expressFill?'white':undefined}>
    <rect width={cellWidth} height={rowHeight} fill={expressFill??(isNight?'#b9d9ec':'white')}/>
    {tile==='school'&&<text x={cellWidth/2} fontSize="27">
     {['School','Buses stop','here'].map((line,i)=><tspan key={line} x={cellWidth/2} y={rowHeight/2+(i-1)*32} dy="0.5cap">{line}</tspan>)}
    </text>}
    {caption&&<text x={cellWidth/2} y="30" fontSize="22">{caption}</text>}
    {route&&<text x={cellWidth/2} y={rowHeight/2} dy="0.5cap" fontSize={Math.min(60,205/route.name.length)}>{route.name}</text>}
    {hours&&<image x={(cellWidth-114)/2} y={caption?94:7} width="114" height="24" href={`/icons/transport/24h_${hours}.svg`}/>}
   </g>;
  })}
  <g stroke="black" pointerEvents="none">
   {horizontalDividers.map(y=><line key={y} x1="0" x2={width} y1={y} y2={y} vectorEffect="non-scaling-stroke"/>)}
   {rowCount>0&&[cellWidth,2*cellWidth].map(x=><line key={x} x1={x} x2={x} y1={tilesY} y2={height} vectorEffect="non-scaling-stroke"/>)}
   <rect width={width} height={height} fill="none" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
  </g>
 </svg>;
}
