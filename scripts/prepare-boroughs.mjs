import {readFile,writeFile,mkdir} from 'node:fs/promises';
import mapshaper from 'mapshaper';

const service='https://services1.arcgis.com/ESMARspQHYMw9BZ9/arcgis/rest/services/Local_Authority_Districts_December_2024_Boundaries_UK_BFE/FeatureServer/0/query';
const districts={
 Berkshire:'Bracknell Forest|Reading|Slough|West Berkshire|Windsor and Maidenhead|Wokingham',
 Buckinghamshire:'Buckinghamshire|Milton Keynes',
 Essex:'Basildon|Braintree|Brentwood|Castle Point|Chelmsford|Colchester|Epping Forest|Harlow|Maldon|Rochford|Tendring|Uttlesford|Thurrock|Southend-on-Sea',
 Hertfordshire:'Broxbourne|Dacorum|East Hertfordshire|Hertsmere|North Hertfordshire|St Albans|Stevenage|Three Rivers|Watford|Welwyn Hatfield',
 Kent:'Ashford|Canterbury|Dartford|Dover|Folkestone and Hythe|Gravesham|Maidstone|Sevenoaks|Swale|Thanet|Tonbridge and Malling|Tunbridge Wells|Medway',
 Surrey:'Elmbridge|Epsom and Ewell|Guildford|Mole Valley|Reigate and Banstead|Runnymede|Spelthorne|Surrey Heath|Tandridge|Waverley|Woking'
};
const dir='.data-official/county-districts';
await mkdir(dir,{recursive:true});
const groups=[['London',null],...Object.entries(districts)];
const all=[];
for(const [county,names] of groups){
 const path=dir+'/'+county+'.geojson';
 let collection;
 try{collection=JSON.parse(await readFile(path,'utf8'));}
 catch(error){
  if(error.code!=='ENOENT')throw error;
  const where=names?"LAD24NM IN ("+names.split('|').map(n=>"'"+n+"'").join(',')+")":"LAD24CD LIKE 'E09%'";
  const params=new URLSearchParams({where,outFields:'LAD24CD,LAD24NM',outSR:'4326',geometryPrecision:'7',f:'geojson'});
  const response=await fetch(service+'?'+params);
  if(!response.ok)throw Error(county+' '+response.status);
  collection=await response.json();
  if(!collection.features)throw Error(JSON.stringify(collection));
  await writeFile(path,JSON.stringify(collection));
 }
 if(collection.features.length!==(names?names.split('|').length:33))throw Error('Incomplete '+county+': '+collection.features.map(f=>f.properties.LAD24NM));
 for(const f of collection.features){
  const {LAD24CD:id,LAD24NM:name}=f.properties;
  const london=county==='London',city=id==='E09000001';
  f.properties={id,name,category:'borough',county:london?(city?'City of London':'Greater London'):county,borough:london&&!city};
  all.push(f);
 }
}
await writeFile(dir+'/districts.json',JSON.stringify({type:'FeatureCollection',features:all}));
// Build topology once so both levels inherit exactly the same arcs.
await mapshaper.runCommands(`-i ${dir}/districts.json -clean -filter 'borough' + name=boroughs -filter-fields id,name,category -o public/data/boroughs.geojson format=geojson force -target districts -dissolve county -each 'name=county,id="county:"+county.toLowerCase().replace(/ /g,"-"),category="county"' -filter-fields id,name,category -o public/data/counties.geojson format=geojson force`);
