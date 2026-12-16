import {readFile,writeFile} from 'node:fs/promises';
import mapshaper from 'mapshaper';

async function icon(layer,colour,count,interval,latitude){
 const data=JSON.parse(await readFile('public/data/'+layer+'.geojson','utf8'));
 data.features=data.features.filter(({properties})=>layer==='boroughs'
  ?properties.county==='Greater London'
  :properties.country==='England');
 // Simplify shared edges together, preserving even the smallest districts.
 const output=await mapshaper.applyCommands(
  `-i in.geojson -simplify interval=${interval}m keep-shapes -o out.geojson format=geojson`,
  {'in.geojson':JSON.stringify(data)}
 );
 const {features}=JSON.parse(output['out.geojson']);
 if(features.length!==count||features.some(f=>!f.geometry))throw Error('Incomplete '+layer);
 const aspect=Math.cos(latitude*Math.PI/180);
 const regions=features.map(({geometry:g})=>{
  const polygons=g.type==='Polygon'?[g.coordinates]:g.coordinates;
  return polygons.flat().map(ring=>ring.map(([x,y])=>[x*aspect,-y]));
 });
 const points=regions.flat(2);
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
 const left=Math.min(...xs),top=Math.min(...ys);
 const width=Math.max(...xs)-left,height=Math.max(...ys)-top;
 const scale=94/Math.max(width,height);
 const coord=(v,min,size)=>+(50+(v-min-size/2)*scale).toFixed(2);
 const paths=regions.map(rings=>{
  const d=rings.map(ring=>'M'+ring.slice(0,-1).map(([x,y])=>
   coord(x,left,width)+','+coord(y,top,height)).join(' ')+'Z').join('');
  return '<path d="'+d+'"/>';
 });
 const stroke=layer==='counties'?0.65:1.25;
 await writeFile('public/menu/'+layer+'.svg',`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="${colour}" fill-opacity=".22" stroke="${colour}" stroke-width="${stroke}" stroke-linejoin="round" fill-rule="evenodd">
${paths.join('\n')}
</svg>\n`);
}

await icon('counties','#455EA8',48,2200,52.5);
await icon('boroughs','#238447',32,280,51.5);
