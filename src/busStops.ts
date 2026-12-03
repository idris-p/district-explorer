import type {FeatureCollection,Point} from 'geojson';
import {busColour} from './buses';

export type BusStopType='Bus stop'|'Bus stand'|'Bus stop and stand';
export type BusStop={id:string;name:string;type:BusStopType;coordinates:[number,number];services:string[]};
export function validateBusStops(stops:BusStop[]){
 if(!Array.isArray(stops)||!stops.length||stops.some(p=>!p.id.startsWith('bus-stop:')||!p.name||!['Bus stop','Bus stand','Bus stop and stand'].includes(p.type)||p.coordinates.length!==2||!p.coordinates.every(Number.isFinite)||!Array.isArray(p.services)))throw Error('Invalid bus stops');
 return stops;
}
export function busStopMarkers(stops:BusStop[],enabled:Set<string>):FeatureCollection<Point,{id:string}>{
 return {type:'FeatureCollection',features:stops.filter(p=>enabled.has(p.id)).map(({id,coordinates})=>({
  type:'Feature',properties:{id},geometry:{type:'Point',coordinates}
 }))};
}
export function busStopIcon(){
 const canvas=document.createElement('canvas');
 canvas.width=32;canvas.height=32;
 const ctx=canvas.getContext('2d')!;
 ctx.fillStyle=busColour;
 ctx.beginPath();ctx.arc(16,16,15,0,2*Math.PI);ctx.fill();
 ctx.strokeStyle='white';ctx.lineWidth=3;
 ctx.beginPath();ctx.arc(16,16,7,0,2*Math.PI);ctx.stroke();
 ctx.fillStyle='white';ctx.fillRect(5,14.5,22,3);
 return ctx.getImageData(0,0,32,32);
}
