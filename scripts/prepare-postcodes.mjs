import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import mapshaper from 'mapshaper';
import GeoJSONReader from 'jsts/org/locationtech/jts/io/GeoJSONReader.js';
import RelateOp from 'jsts/org/locationtech/jts/operation/relate/RelateOp.js';

const sourceDir = 'data-sources/postcodes';
const outputDir = 'public/data';
const features = [];
const excludedCodes = ['NW1W', 'SE1P'];
async function readDistricts(directory, reserved = new Set()) {
  const result = [];
  const areas = (await readdir(directory, { withFileTypes: true }))
    .filter(entry => entry.isDirectory() && entry.name !== 'gb' && entry.name !== 'BT').map(entry => entry.name).sort();
  for (const area of areas) {
    for (const file of await readdir(`${directory}/${area}`)) {
      if (!file.endsWith('.geojson')) continue;
      const code = file.slice(0, -'.geojson'.length);
      if (excludedCodes.includes(code) || reserved.has(code)) continue;
      const { geometry } = JSON.parse(await readFile(`${directory}/${area}/${file}`, 'utf8'));
      if (!/^[A-Z]{1,2}\d{1,2}[A-Z]?$/.test(code) || area !== code.match(/^[A-Z]+/)?.[0] || !['Polygon', 'MultiPolygon'].includes(geometry?.type)) {
        throw new Error(`Invalid postcode boundary in ${area}/${file}`);
      }
      const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
      if (!polygons.length || polygons.some(p => !p.length || p.some(r => r.length < 4 ||
        r.some(([x,y]) => !Number.isFinite(x) || !Number.isFinite(y)) ||
        r[0][0] !== r.at(-1)[0] || r[0][1] !== r.at(-1)[1]))) throw Error(`Invalid rings for ${code}`);
      result.push({ type: 'Feature', properties: { id: `postcode:${code}`, code, area, category: 'postcode' }, geometry });
    }
  }
  return result;
}
features.push(...await readDistricts(sourceDir));
if (!features.length) throw new Error('No postcode boundaries found');
const order = new Intl.Collator('en', { numeric: true });
features.sort((a, b) => order.compare(a.properties.code, b.properties.code));
// Build the coverage index before removing any pieces.
const reader = new GeoJSONReader();
const districts = features.map(feature => {
  const { type, coordinates } = feature.geometry;
  const parts = (type === 'Polygon' ? [coordinates] : coordinates).map(rings => {
    const shape = reader.read({ type: 'Polygon', coordinates: rings });
    return { feature, rings, shape, bounds: shape.getEnvelopeInternal(), area: shape.getArea() };
  });
  return { feature, parts };
});
const allParts = districts.flatMap(district => district.parts);
function isRectangle([ring, ...holes]) {
  if (holes.length) return false;
  const edges = [];
  // Convert longitude and latitude differences to the same local scale.
  const scale = Math.cos(ring[0][1] * Math.PI / 180);
  for (let i = 1; i < ring.length; i++) {
    const x = (ring[i][0] - ring[i - 1][0]) * scale;
    const y = ring[i][1] - ring[i - 1][1];
    const length = Math.hypot(x, y);
    if (length) edges.push([x / length, y / length]);
  }
  let corners = 0, winding = 0;
  for (let i = 0; i < edges.length; i++) {
    const [x, y] = edges[i], [u, v] = edges[(i + 1) % edges.length];
    const dot = x * u + y * v, cross = x * v - y * u;
    if (Math.abs(cross) < 1e-10 && dot > 0) continue;
    if (Math.abs(dot) > 1e-10) return false;
    corners++;
    winding += Math.sign(cross);
  }
  return corners === 4 && Math.abs(winding) === 4;
}
let removedPieces = 0;
const removedRectangles = [];
for (const { feature, parts } of districts) {
  const largest = parts.reduce((a, b) => a.area >= b.area ? a : b);
  const uncovered = parts.filter(part => part === largest || !allParts.some(other =>
    other.feature !== feature && other.bounds.covers(part.bounds) && RelateOp.covers(other.shape, part.shape)
  ));
  const retained = uncovered.filter(part => {
    if (!isRectangle(part.rings)) return true;
    removedRectangles.push(feature.properties.code);
    return false;
  });
  if (retained.length === parts.length) continue;
  removedPieces += parts.length - retained.length;
  if (!retained.length) {
    features.splice(features.indexOf(feature), 1);
    continue;
  }
  feature.geometry = retained.length === 1
    ? { type: 'Polygon', coordinates: retained[0].rings }
    : { type: 'MultiPolygon', coordinates: retained.map(part => part.rings) };
}
// Interior points identify the two requested gaps. A local window limits
// the overlay work; its edges must never become district boundaries.
const inferredDistricts = { WC1R: [-0.116, 51.52], WC1A: [-0.12329, 51.51808] };
async function enclosedGaps(windowRing) {
  const windowGeometry = { type: 'Polygon', coordinates: [windowRing] };
  const windowShape = reader.read(windowGeometry);
  const nearby = features.filter(f => reader.read(f.geometry).getEnvelopeInternal().intersects(windowShape.getEnvelopeInternal()));
  const gaps = await mapshaper.applyCommands(
    '-i window.json -erase districts.json -o gaps.json format=geojson geojson-type=FeatureCollection',
    { 'window.json': JSON.stringify(windowGeometry), 'districts.json': JSON.stringify({type:'FeatureCollection', features:nearby}) }
  );
  const polygons = JSON.parse(gaps['gaps.json']).features.flatMap(({geometry}) =>
    geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates);
  return polygons.filter(rings => !RelateOp.intersects(windowShape.getBoundary(), reader.read({type:"Polygon", coordinates:rings})));
}
const gapPolygons = await enclosedGaps([[-0.14,51.51],[-0.10,51.51],[-0.10,51.53],[-0.14,51.53],[-0.14,51.51]]);
const inferredCodes = [];
for (const [code, coordinates] of Object.entries(inferredDistricts)) {
  if (features.some(f => f.properties.code === code)) continue;
  const point = reader.read({type:'Point', coordinates});
  const matches = gapPolygons.filter(rings => RelateOp.contains(reader.read({type:'Polygon',coordinates:rings}), point));
  if (matches.length !== 1) throw Error(`Cannot locate gap for ${code}`);
  const geometry = {type:'Polygon', coordinates:matches[0]};
  inferredCodes.push(code);
  features.push({type:'Feature', properties:{id:`postcode:${code}`,code,area:'WC',category:'postcode'}, geometry});
}
// The enclosed Stratford gap surrounds the Wikipedia E20 polygon.
const stratfordGaps = await enclosedGaps([[-.04,51.52],[.03,51.52],[.03,51.57],[-.04,51.57],[-.04,51.52]]);
const e20Point = reader.read({type:'Point', coordinates:[-.009,51.545]});
const surrounding = stratfordGaps.filter(([, ...holes]) => holes.some(hole =>
  RelateOp.contains(reader.read({type:'Polygon',coordinates:[hole]}), e20Point)));
if (surrounding.length !== 1) throw Error('Cannot identify the enclosed gap around E20');
const e15 = features.find(f => f.properties.code === 'E15');
const merged = await mapshaper.applyCommands('-i parts.json -dissolve2 gap-fill-area=0 -o merged.json format=geojson geojson-type=FeatureCollection', {
  'parts.json': JSON.stringify({type:'FeatureCollection',features:[e15,{type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:surrounding[0]}}]})
});
e15.geometry = JSON.parse(merged['merged.json']).features[0].geometry;
features.sort((a, b) => order.compare(a.properties.code, b.properties.code));
const base = JSON.stringify({type:'FeatureCollection', features});
if (process.argv.includes('--base-stdout')) {
  process.stdout.write(base);
} else if (process.argv.includes('--gap-inputs')) {
  await mkdir('.data-temp', {recursive:true});
  await writeFile('.data-temp/postcodes-base.geojson', base);
  await mapshaper.runCommands('-i .data-temp/postcodes-base.geojson -dissolve2 gap-fill-area=0 -o .data-temp/coverage.json format=geojson geojson-type=FeatureCollection force');
} else {
  const repairs = JSON.parse(await readFile('data-sources/postcode-gap-repairs.geojson','utf8'));
  if (repairs.baseHash !== createHash('sha256').update(base).digest('hex')) {
    throw Error('District boundaries have changed. Regenerate the gap repairs as described in data-sources/sources.md.');
  }
  const byCode = Map.groupBy(repairs.features, patch => patch.properties.code);
  for (const feature of features) {
    const patches = byCode.get(feature.properties.code);
    if (!patches) continue;
    const union = await mapshaper.applyCommands('-i parts.json -dissolve2 gap-fill-area=0 -o merged.json format=geojson geojson-type=FeatureCollection', {
      'parts.json': JSON.stringify({type:'FeatureCollection',features:[feature,...patches]})
    });
    feature.geometry = JSON.parse(union['merged.json']).features[0].geometry;
  }
  // Protect shared edges with the repaired London districts during simplification.
  const reserved = new Set(features.map(f => f.properties.code));
  const additions = await readDistricts(`${sourceDir}/gb`, reserved);
  const display = await mapshaper.applyCommands(
    "-i districts.json -proj init=wgs84 -simplify variable dp interval='original ? 0 : 10' keep-shapes -o display.json format=geojson geojson-type=FeatureCollection",
    { 'districts.json': {type:'FeatureCollection', features: [...features, ...additions].map(f => ({
      ...f, properties: {...f.properties, original: reserved.has(f.properties.code)}
    }))} }
  );
  const simplified = JSON.parse(display['display.json']).features.filter(f => !f.properties.original);
  if (simplified.length !== additions.length || simplified.some(f => !f.geometry)) throw Error('Lost postcode geometry');
  for (const f of simplified) {
    delete f.properties.original;
    features.push(f);
  }
  features.sort((a,b) => order.compare(a.properties.code,b.properties.code));
  await mkdir('.data-temp', {recursive:true});
  const raw = '.data-temp/postcodes-before-cleanup.geojson';
  await writeFile(raw, JSON.stringify({ type: 'FeatureCollection', features }));
  const cleanup = 'postcode-cleanup.json';
  const args = ['scripts/clean-postcodes.py', raw, `${outputDir}/postcodes.geojson`, `${outputDir}/${cleanup}`];
  if (process.env.PYTHON) execFileSync(process.env.PYTHON, args, {stdio:'inherit'});
  else execFileSync('uv', ['run', '--no-project', '--with', 'shapely==2.2.0', 'python', ...args], {stdio:'inherit'});
  await mapshaper.runCommands("-i public/data/postcodes.geojson -lines where='!!(A && B && A.area != B.area)' each='first=A.id,second=B.id' -filter-fields first,second -o public/data/postcode-borders.geojson format=geojson force");
  const manifest = { source: 'Supplied Google Maps postcode district boundaries', sourceDir, repairedSquareGaps: new Set(repairs.features.map(patch => patch.properties.gap)).size, e20Source: 'https://en.wikipedia.org/w/index.php?oldid=1327761907', inferredExtensions: ['E15'], inferredCodes: inferredCodes.sort(), excludedCodes, removedPieces, removedRectangles, includedDistricts: features.length, includedAreas: [...new Set(features.map(f => f.properties.area))] };
  // The original input remains part of the hash-checked London repairs.
  // Only the final cleanup retires CR9 and transfers its footprint to CR0.
  const published = new Set(features.map(f => f.properties.code));
  published.delete('CR9');
  manifest.excludedCodes = [...excludedCodes, 'CR9'];
  manifest.includedDistricts = published.size;
  const failed = await readFile(sourceDir + '/gb/failed_downloads.txt', 'utf8');
  manifest.unavailableCodes = failed.trim().split(/\s+/).filter(code => !published.has(code));
  manifest.addedDistricts = additions.length;
  manifest.cleanup = cleanup;
  await writeFile(`${outputDir}/postcodes-sources.json`, JSON.stringify(manifest, null, 2) + '\n');
}
