import { readdir, readFile, writeFile } from 'node:fs/promises';
import mapshaper from 'mapshaper';
import GeoJSONReader from 'jsts/org/locationtech/jts/io/GeoJSONReader.js';
import RelateOp from 'jsts/org/locationtech/jts/operation/relate/RelateOp.js';

const sourceDir = 'data-sources/postcodes';
const outputDir = 'public/data';
const features = [];
const excludedCodes = ['NW1W', 'SE1P'];
const areas = (await readdir(sourceDir, { withFileTypes: true }))
  .filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
for (const area of areas) {
  for (const file of await readdir(`${sourceDir}/${area}`)) {
    if (!file.endsWith('.geojson')) continue;
    const code = file.slice(0, -'.geojson'.length);
    if (excludedCodes.includes(code)) continue;
    const { geometry } = JSON.parse(await readFile(`${sourceDir}/${area}/${file}`, 'utf8'));
    if (area !== code.match(/^[A-Z]+/)?.[0] || !['Polygon', 'MultiPolygon'].includes(geometry?.type)) {
      throw new Error(`Invalid postcode boundary in ${area}/${file}`);
    }
    features.push({ type: 'Feature', properties: { id: `postcode:${code}`, code, area, category: 'postcode' }, geometry });
  }
}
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
const windowRing = [[-0.14,51.51],[-0.10,51.51],[-0.10,51.53],[-0.14,51.53],[-0.14,51.51]];
const windowGeometry = { type: 'Polygon', coordinates: [windowRing] };
const windowShape = reader.read(windowGeometry);
const nearby = features.filter(f => reader.read(f.geometry).getEnvelopeInternal().intersects(windowShape.getEnvelopeInternal()));
const gaps = await mapshaper.applyCommands(
  '-i window.json -erase districts.json -o gaps.json format=geojson geojson-type=FeatureCollection',
  { 'window.json': JSON.stringify(windowGeometry), 'districts.json': JSON.stringify({type:'FeatureCollection', features:nearby}) }
);
const gapPolygons = JSON.parse(gaps['gaps.json']).features.flatMap(({geometry}) =>
  geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates);
for (const [code, coordinates] of Object.entries(inferredDistricts)) {
  if (features.some(f => f.properties.code === code)) continue;
  const point = reader.read({type:'Point', coordinates});
  const matches = gapPolygons.filter(rings => RelateOp.contains(reader.read({type:'Polygon',coordinates:rings}), point));
  if (matches.length !== 1) throw Error(`Cannot locate gap for ${code}`);
  const geometry = {type:'Polygon', coordinates:matches[0]};
  if (RelateOp.intersects(windowShape.getBoundary(), reader.read(geometry))) throw Error(`Unenclosed gap for ${code}`);
  features.push({type:'Feature', properties:{id:`postcode:${code}`,code,area:'WC',category:'postcode'}, geometry});
}
features.sort((a, b) => order.compare(a.properties.code, b.properties.code));
await writeFile(`${outputDir}/postcodes.geojson`, JSON.stringify({ type: 'FeatureCollection', features }));
await mapshaper.runCommands("-i public/data/postcodes.geojson -lines where='!!(A && B && A.area != B.area)' each='first=A.id,second=B.id' -filter-fields first,second -o public/data/postcode-borders.geojson format=geojson force");
const manifest = { source: 'Supplied Google Maps postcode district boundaries', sourceDir, inferredCodes: features.filter(f => f.properties.code in inferredDistricts && !nearby.includes(f)).map(f => f.properties.code), excludedCodes, removedPieces, removedRectangles, includedDistricts: features.length, includedAreas: [...new Set(features.map(f => f.properties.area))] };
await writeFile(`${outputDir}/postcodes-sources.json`, JSON.stringify(manifest, null, 2) + '\n');
