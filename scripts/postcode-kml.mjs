import {DOMParser} from '@xmldom/xmldom';

function ring(element){
 const value=element?.getElementsByTagName('coordinates')[0]?.textContent?.trim();
 if(!value)return null;
 const points=value.split(/\s+/).map(point=>point.split(',').slice(0,2).map(Number));
 if(points.length<4||points.some(p=>p.length!==2||p.some(n=>!Number.isFinite(n))))return null;
 if(points[0][0]!==points.at(-1)[0]||points[0][1]!==points.at(-1)[1])points.push([...points[0]]);
 return points;
}

export function parseKml(xml,area){
 const document=new DOMParser({onError:()=>{}}).parseFromString(xml,'application/xml');
 const features=[];
 for(const place of Array.from(document.getElementsByTagName('Placemark'))){
  const code=place.getElementsByTagName('name')[0]?.textContent?.trim();
  if(!code?.match(new RegExp(`^${area}[0-9]{1,2}[A-Z]?$`)))continue;
  const polygons=[];
  for(const polygon of Array.from(place.getElementsByTagName('Polygon'))){
   const outer=ring(polygon.getElementsByTagName('outerBoundaryIs')[0]);
   if(!outer)continue;
   const holes=Array.from(polygon.getElementsByTagName('innerBoundaryIs')).map(ring).filter(Boolean);
   polygons.push([outer,...holes]);
  }
  if(polygons.length)features.push({type:'Feature',properties:{id:`postcode:${code}`,code,area,category:'postcode'},geometry:polygons.length===1?{type:'Polygon',coordinates:polygons[0]}:{type:'MultiPolygon',coordinates:polygons}});
 }
 return features;
}
