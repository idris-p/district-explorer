import {readFile,writeFile,mkdir} from 'node:fs/promises';
import mapshaper from 'mapshaper';

const service='https://services1.arcgis.com/ESMARspQHYMw9BZ9/arcgis/rest/services/Local_Authority_Districts_December_2024_Boundaries_UK_BFE/FeatureServer/0/query';
const dir='.data-official/county-districts';
await mkdir(dir,{recursive:true});
async function query(key,options){
 const path=dir+'/'+key+'.json';
 try{return JSON.parse(await readFile(path,'utf8'));}
 catch(error){if(error.code!=='ENOENT')throw error;}
 for(let attempt=1;;attempt++){
  try{
   const response=await fetch(service+'?'+new URLSearchParams({outFields:'LAD24CD,LAD24NM',...options}));
   const data=await response.json();
   if(!data.features?.length||data.exceededTransferLimit)throw Error(JSON.stringify(data.error??response.status));
   await writeFile(path,JSON.stringify(data));
   return data;
  }catch(error){if(attempt>=4)throw error;console.warn(key,error.message);}
 }
}
const index=await query('index',{where:'1=1',returnGeometry:false,f:'json'});
const codes=index.features.map(f=>f.attributes.LAD24CD).filter(code=>/^[ESW]/.test(code)).sort();
if(codes.length!==350)throw Error('Unexpected district count '+codes.length);
const batches=[];
for(let i=0;i<codes.length;){
 const batch=codes.slice(i,i+(codes[i].startsWith('S')?2:10));
 batches.push(batch);
 i+=batch.length;
}
const all=[];
async function download(){
 while(batches.length){
  const batch=batches.shift();
  const data=await query(batch.join('-'),{where:"LAD24CD IN ('"+batch.join("','")+"')",outSR:'4326',geometryPrecision:'7',f:'geojson'});
  if(data.features.map(f=>f.properties.LAD24CD).sort().join()!==batch.join())throw Error('Missing districts '+batch);
  all.push(...data.features);
  console.log(all.length);
 }
}
await Promise.all(Array.from({length:4},download));

// Whole districts only. Stockton-on-Tees spans the Tees and is grouped with County Durham.
const districts={
 "Bedfordshire": "Bedford|Central Bedfordshire|Luton",
 "Berkshire": "Bracknell Forest|Reading|Slough|West Berkshire|Windsor and Maidenhead|Wokingham",
 "Bristol": "Bristol, City of",
 "Buckinghamshire": "Buckinghamshire|Milton Keynes",
 "Cambridgeshire": "Cambridge|East Cambridgeshire|Fenland|Huntingdonshire|Peterborough|South Cambridgeshire",
 "Cheshire": "Cheshire East|Cheshire West and Chester|Halton|Warrington",
 "Cornwall": "Cornwall|Isles of Scilly",
 "County Durham": "County Durham|Darlington|Hartlepool|Stockton-on-Tees",
 "Cumbria": "Cumberland|Westmorland and Furness",
 "Derbyshire": "Amber Valley|Bolsover|Chesterfield|Derby|Derbyshire Dales|Erewash|High Peak|North East Derbyshire|South Derbyshire",
 "Devon": "East Devon|Exeter|Mid Devon|North Devon|Plymouth|South Hams|Teignbridge|Torbay|Torridge|West Devon",
 "Dorset": "Bournemouth, Christchurch and Poole|Dorset",
 "East Riding of Yorkshire": "East Riding of Yorkshire|Kingston upon Hull, City of",
 "East Sussex": "Brighton and Hove|Eastbourne|Hastings|Lewes|Rother|Wealden",
 "Essex": "Basildon|Braintree|Brentwood|Castle Point|Chelmsford|Colchester|Epping Forest|Harlow|Maldon|Rochford|Southend-on-Sea|Tendring|Thurrock|Uttlesford",
 "Gloucestershire": "Cheltenham|Cotswold|Forest of Dean|Gloucester|South Gloucestershire|Stroud|Tewkesbury",
 "Greater Manchester": "Bolton|Bury|Manchester|Oldham|Rochdale|Salford|Stockport|Tameside|Trafford|Wigan",
 "Hampshire": "Basingstoke and Deane|East Hampshire|Eastleigh|Fareham|Gosport|Hart|Havant|New Forest|Portsmouth|Rushmoor|Southampton|Test Valley|Winchester",
 "Herefordshire": "Herefordshire, County of",
 "Hertfordshire": "Broxbourne|Dacorum|East Hertfordshire|Hertsmere|North Hertfordshire|St Albans|Stevenage|Three Rivers|Watford|Welwyn Hatfield",
 "Isle of Wight": "Isle of Wight",
 "Kent": "Ashford|Canterbury|Dartford|Dover|Folkestone and Hythe|Gravesham|Maidstone|Medway|Sevenoaks|Swale|Thanet|Tonbridge and Malling|Tunbridge Wells",
 "Lancashire": "Blackburn with Darwen|Blackpool|Burnley|Chorley|Fylde|Hyndburn|Lancaster|Pendle|Preston|Ribble Valley|Rossendale|South Ribble|West Lancashire|Wyre",
 "Leicestershire": "Blaby|Charnwood|Harborough|Hinckley and Bosworth|Leicester|Melton|North West Leicestershire|Oadby and Wigston",
 "Lincolnshire": "Boston|East Lindsey|Lincoln|North East Lincolnshire|North Kesteven|North Lincolnshire|South Holland|South Kesteven|West Lindsey",
 "Merseyside": "Knowsley|Liverpool|Sefton|St. Helens|Wirral",
 "Norfolk": "Breckland|Broadland|Great Yarmouth|King's Lynn and West Norfolk|North Norfolk|Norwich|South Norfolk",
 "North Yorkshire": "Middlesbrough|North Yorkshire|Redcar and Cleveland|York",
 "Northamptonshire": "North Northamptonshire|West Northamptonshire",
 "Northumberland": "Northumberland",
 "Nottinghamshire": "Ashfield|Bassetlaw|Broxtowe|Gedling|Mansfield|Newark and Sherwood|Nottingham|Rushcliffe",
 "Oxfordshire": "Cherwell|Oxford|South Oxfordshire|Vale of White Horse|West Oxfordshire",
 "Rutland": "Rutland",
 "Shropshire": "Shropshire|Telford and Wrekin",
 "Somerset": "Bath and North East Somerset|North Somerset|Somerset",
 "South Yorkshire": "Barnsley|Doncaster|Rotherham|Sheffield",
 "Staffordshire": "Cannock Chase|East Staffordshire|Lichfield|Newcastle-under-Lyme|South Staffordshire|Stafford|Staffordshire Moorlands|Stoke-on-Trent|Tamworth",
 "Suffolk": "Babergh|East Suffolk|Ipswich|Mid Suffolk|West Suffolk",
 "Surrey": "Elmbridge|Epsom and Ewell|Guildford|Mole Valley|Reigate and Banstead|Runnymede|Spelthorne|Surrey Heath|Tandridge|Waverley|Woking",
 "Tyne and Wear": "Gateshead|Newcastle upon Tyne|North Tyneside|South Tyneside|Sunderland",
 "Warwickshire": "North Warwickshire|Nuneaton and Bedworth|Rugby|Stratford-on-Avon|Warwick",
 "West Midlands": "Birmingham|Coventry|Dudley|Sandwell|Solihull|Walsall|Wolverhampton",
 "West Sussex": "Adur|Arun|Chichester|Crawley|Horsham|Mid Sussex|Worthing",
 "West Yorkshire": "Bradford|Calderdale|Kirklees|Leeds|Wakefield",
 "Wiltshire": "Swindon|Wiltshire",
 "Worcestershire": "Bromsgrove|Malvern Hills|Redditch|Worcester|Wychavon|Wyre Forest"
};
const byName=new Map();
for(const [county,names] of Object.entries(districts)){
 for(const name of names.split('|')){
  if(byName.has(name))throw Error('Duplicate district '+name);
  byName.set(name,county);
 }
}
all.sort((a,b)=>a.properties.LAD24CD.localeCompare(b.properties.LAD24CD));
for(const feature of all){
 const {LAD24CD:id,LAD24NM:name}=feature.properties;
 const london=id.startsWith('E09'),city=id==='E09000001';
 // Scottish council areas and Welsh principal areas are already single districts.
 const county=london?(city?'City of London':'Greater London'):id.startsWith('E')?byName.get(name):name;
 if(!county)throw Error('Unmapped district '+name);
 const country={E: 'England',S: 'Scotland',W: 'Wales'}[id[0]];
 feature.properties={id,name,country,category:'borough',county,london};
}
await writeFile(dir+'/districts.json',JSON.stringify({type:'FeatureCollection',features:all}));
all.length=0;
// Keep London at source precision. Simplify shared arcs once before dissolving.
await mapshaper.runCommands(`-i ${dir}/districts.json -clean
 -simplify variable interval='london ? 0 : 30' keep-shapes
 -filter 'country==="England"' + name=boroughs -filter-fields id,name,category,county
 -o public/data/boroughs.geojson format=geojson force
 -target districts -dissolve county copy-fields=country
 -each 'name=county,id="county:"+county.toLowerCase().replace(/ /g,"-"),category="county"'
 -filter-fields id,name,category,country -sort name
 -o public/data/counties.geojson format=geojson force`);
