import {useEffect,useMemo,useState} from 'react';
import {streetSignLayout} from './streetSignLayout';

const streetFont='"Bexley Kindersley", serif';
const boroughFont='"Bexley Optima", sans-serif';
const borough='London Borough of Bexley';
const textLeft=12; // Six units inside the black frame.
const logoWidth=56,logoRight=16,textGap=12;
const textRightInset=logoRight+logoWidth+textGap;

export default function BexleyStreetSign({name}:{name:string}){
 const [loaded,setLoaded]=useState(false);
 useEffect(()=>{
  let active=true;
  Promise.all([document.fonts.load('36px '+streetFont),document.fonts.load('16px '+boroughFont)])
   .then(()=>{if(active)setLoaded(true);}).catch(()=>{});
  return ()=>{active=false;};
 },[]);

 const {lines,size,width,height,baselines}=useMemo(()=>{
  const ctx=document.createElement('canvas').getContext('2d')!;
  const measure=(value:string)=>ctx.measureText(value).width;
  ctx.font='16px '+boroughFont;
  const heading=ctx.measureText(borough.toUpperCase());
  ctx.font='36px '+streetFont;

  const street=streetSignLayout(name.toUpperCase(),380-textLeft-textRightInset,36,measure);
  ctx.font=street.size+'px '+streetFont;
  const glyphs=street.lines.map(line=>ctx.measureText(line));
  let top=34+heading.actualBoundingBoxDescent+4;
  const baselines=glyphs.map(metrics=>{
   const baseline=top+metrics.actualBoundingBoxAscent;
   top=baseline+metrics.actualBoundingBoxDescent+4;
   return baseline;
  });
  const height=Math.ceil(Math.max(top+6,logoWidth+16));
  return {...street,baselines,height,width:textLeft+Math.ceil(Math.max(heading.width,street.width))+textRightInset};
 },[name,loaded]);
 const textCentre=(textLeft+width-textRightInset)/2;
 return <svg className="street-sign" viewBox={`0 0 ${width} ${height}`} style={{width:Math.min(100,100*width/380)+'%'}} role="img" aria-label={[name,borough].join(', ')}>
  <rect x="3" y="3" width={width-6} height={height-6} fill="#fff" stroke="#000" strokeWidth="6"/>
  <text x={textCentre} y="34" textAnchor="middle" fontFamily={boroughFont} fontSize="16" fill="#0c3274">{borough.toUpperCase()}</text>
  {lines.map((line,i)=><text key={i} x={textCentre} y={baselines[i]} textAnchor="middle" fontSize={size} fontFamily={streetFont} fill="#000">{line}</text>)}
  <image href="/icons/boroughs/bexley_ciu.png" x={width-logoRight-logoWidth} y={(height-logoWidth)/2} width={logoWidth} height={logoWidth}/>
 </svg>;
}
