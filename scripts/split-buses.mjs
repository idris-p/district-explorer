import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';

const directory = 'public/data/bus-routes';
const routes = new Map();
for (const file of ['bus-routes', 'bus-endpoints']) {
  const data = JSON.parse(readFileSync(`public/data/${file}.geojson`, 'utf8'));
  for (const feature of data.features) {
    const {id} = feature.properties;
    if (!/^bus:[a-z0-9]+$/i.test(id)) throw Error(`Invalid route ID: ${id}`);
    if (!routes.has(id)) routes.set(id, []);
    routes.get(id).push(feature);
  }
}
mkdirSync(directory, {recursive:true});
for (const [id, features] of routes) {
  writeFileSync(`${directory}/${id.slice(4)}.geojson`, JSON.stringify({type:'FeatureCollection', features}));
}
