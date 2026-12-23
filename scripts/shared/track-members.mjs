import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {smoothPath} from './route-geometry.mjs';

export const memberArchive='data-sources/route-member-ways.json.gz';
export const {relations,ways}=JSON.parse(gunzipSync(readFileSync(memberArchive)).toString());
export function trackPath(wayId){
 // Each path is a single mapped way. Smoothing never crosses a way boundary.
 const coordinates=ways[wayId].coordinates;
 return smoothPath(coordinates.filter(([x,y],i)=>!i||x!==coordinates[i-1][0]||y!==coordinates[i-1][1]));
}
