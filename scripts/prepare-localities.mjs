import AdmZip from 'adm-zip';
import {cleanLocalities} from './locality-filter.mjs';
import {parse} from 'csv-parse/sync';
import proj4 from 'proj4';
import {gzipSync} from 'node:zlib';
import {readFileSync,writeFileSync} from 'node:fs';

const archive=new AdmZip(process.argv[2]??'.data-temp/opname_csv_gb.zip');
// OSGB36 National Grid with the seven-parameter Helmert transform.
const convert=proj4('+proj=tmerc +lat_0=49 +lon_0=-2 +k=0.9996012717 +x_0=400000 +y_0=-100000 +ellps=airy +towgs84=446.448,-125.157,542.06,0.150,0.247,0.842,-20.489 +units=m','EPSG:4326');
const [columns]=parse(archive.readAsText('Doc/OS_Open_Names_Header.csv'),{bom:true});
const rows=[],boroughs=new Set();
const places=JSON.parse(readFileSync('.data-temp/osm-places.json','utf8'));
const types=new Set(['Town','Village','Suburban Area','Other Settlement','Hamlet']);
// 20 km squares covering Greater London. Check the administrative area within each.
for(const entry of archive.getEntries()){
 if(!/^Data\/(TQ[0246][468]|TL[0246]0)\.csv$/i.test(entry.entryName))continue;
 const lines=archive.readAsText(entry.entryName).split(/\r?\n/).filter(line=>line.includes('Named Road')||line.includes(',populatedPlace,'));
 for(const r of parse(lines.join('\n'),{columns,bom:true})){
  if(r.COUNTY_UNITARY!=='Greater London')continue;
  const [lng,lat]=convert.forward([Number(r.GEOMETRY_X),Number(r.GEOMETRY_Y)]);
  if(!Number.isFinite(lng+lat))throw Error(r.ID);
  if(types.has(r.LOCAL_TYPE)){
   // Extent is a size hint only. The OS bounding box is not a boundary.
   const span=Math.sqrt((r.MBR_XMAX-r.MBR_XMIN)*(r.MBR_YMAX-r.MBR_YMIN));
   places.points.push([r.NAME1,+lng.toFixed(6),+lat.toFixed(6),r.LOCAL_TYPE,r.DISTRICT_BOROUGH,'OS',Math.round(span)]);
   continue;
  }
  if(!['Named Road','Section Of Named Road'].includes(r.LOCAL_TYPE))continue;
  boroughs.add(r.DISTRICT_BOROUGH);
  rows.push([r.NAME1,+lng.toFixed(6),+lat.toFixed(6),r.POPULATED_PLACE,r.POPULATED_PLACE_TYPE.split('#').pop(),r.DISTRICT_BOROUGH,r.LOCAL_TYPE==='Named Road'?0:1]);
 }
}
const cleaned=cleanLocalities(places,rows);
if(boroughs.size!==33)throw Error('Check borough coverage');
writeFileSync('public/data/road-localities.json.gz',gzipSync(JSON.stringify(rows),{level:9}));
writeFileSync('public/data/settlements.json.gz',gzipSync(JSON.stringify(cleaned),{level:9}));
