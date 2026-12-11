import { readdir, readFile, writeFile } from 'node:fs/promises';
import mapshaper from 'mapshaper';

const sourceDir = 'data-sources/postcodes';
const outputDir = 'public/data';
const features = [];
const areas = (await readdir(sourceDir, { withFileTypes: true }))
  .filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
for (const area of areas) {
  for (const file of await readdir(`${sourceDir}/${area}`)) {
    if (!file.endsWith('.geojson')) continue;
    const code = file.slice(0, -'.geojson'.length);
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
await writeFile(`${outputDir}/postcodes.geojson`, JSON.stringify({ type: 'FeatureCollection', features }));
await mapshaper.runCommands("-i public/data/postcodes.geojson -lines where='!!(A && B && A.area != B.area)' each='first=A.id,second=B.id' -filter-fields first,second -o public/data/postcode-borders.geojson format=geojson force");
const manifest = { source: 'Supplied Google Maps postcode district boundaries', sourceDir, includedDistricts: features.length, includedAreas: [...new Set(features.map(f => f.properties.area))] };
await writeFile(`${outputDir}/postcodes-sources.json`, JSON.stringify(manifest, null, 2) + '\n');
