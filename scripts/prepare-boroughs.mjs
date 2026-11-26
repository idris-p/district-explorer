import {DatabaseSync} from 'node:sqlite';
import {mkdir,writeFile} from 'node:fs/promises';
import mapshaper from 'mapshaper';
const url='https://data.london.gov.uk/download/e55pw/9502cdec-5df0-46e3-8aa1-2b5c5233a31f/London_Boroughs.gpkg';
await mkdir('.data-official',{recursive:true});
const response=await fetch(url);if(!response.ok)throw Error(`Boundary download failed: ${response.status}`);
const path='.data-official/London_Boroughs.gpkg';await writeFile(path,Buffer.from(await response.arrayBuffer()));
const db=new DatabaseSync(path,{readOnly:true});
// This published GeoPackage contains 2D Polygon geometries in British National Grid.
// Read its standard GeoPackage header and WKB payload; reject schema changes.
function polygon(bytes){
 const b=Buffer.from(bytes);if(b.toString('ascii',0,2)!=='GP')throw Error('Invalid GeoPackage geometry');
 const envelope=(b[3]>>1)&7;if(envelope>4)throw Error('Unsupported envelope');
 let offset=8+[0,32,48,48,64][envelope];const little=b[offset++]===1;
 const uint=()=>{const value=little?b.readUInt32LE(offset):b.readUInt32BE(offset);offset+=4;return value;};
 const double=()=>{const value=little?b.readDoubleLE(offset):b.readDoubleBE(offset);offset+=8;return value;};
 if(uint()!==3)throw Error('Expected 2D Polygon');
 const rings=uint(),coordinates=[];
 for(let i=0;i<rings;i++){const count=uint(),ring=[];for(let j=0;j<count;j++)ring.push([double(),double()]);coordinates.push(ring);}
 return {type:'Polygon',coordinates};
}
try{
 const schema=db.prepare('select * from gpkg_geometry_columns').get();
 if(schema.table_name!=='london_boroughs'||schema.srs_id!==27700||schema.geometry_type_name!=='POLYGON')throw Error('Unexpected boundary schema');
 const features=db.prepare('select name,gss_code,geom from london_boroughs').all().map(row=>({type:'Feature',id:row.gss_code,properties:{id:row.gss_code,name:row.name,category:'borough'},geometry:polygon(row.geom)}));
 if(features.length!==33||new Set(features.map(f=>f.id)).size!==33)throw Error('Expected 33 unique authorities');
 await writeFile('.data-official/boroughs-full.json',JSON.stringify({type:'FeatureCollection',features}));
}finally{db.close();}
await mapshaper.runCommands('-i .data-official/boroughs-full.json -proj wgs84 from=EPSG:27700 -o public/data/boroughs.geojson format=geojson');
console.log('Exported all 33 boroughs with river coverage and no simplification.');
