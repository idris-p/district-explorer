import type { Feature, FeatureCollection, MultiLineString, Polygon, MultiPolygon } from 'geojson';
import type { Map as LondonMap } from 'maplibre-gl';

export type Road = Feature<MultiLineString, { id: number; name: string; outsideLondon?: boolean }>;
export type RoadHit = { road: Road; location: [number, number] };
export function selectableRoad(road: Road) {
  const name = road.properties.name.trim();
  return name !== '' && name.toLowerCase() !== 'unnamed road';
}
export const emptyRoads: FeatureCollection = { type: 'FeatureCollection', features: [] };

export function tileKey(lng: number, lat: number) {
  const x = Math.floor(((lng + 180) / 360) * 16384);
  const y = Math.floor((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) * 8192);
  return x + '-' + y;
}

function gbTileKey(londonKey: string) {
  return londonKey
    .split('-')
    .map((n) => Math.floor(Number(n) / 8))
    .join('-');
}

// The national tiles store each line as signed longitude/latitude deltas.
function decodeLine(encoded: string) {
  let i = 0,
    x = 0,
    y = 0;
  const points: number[][] = [];
  function delta() {
    let value = 0,
      shift = 0,
      part;
    do {
      part = encoded.charCodeAt(i++) - 63;
      value |= (part & 31) << shift;
      shift += 5;
    } while (part >= 32);
    return (value >>> 1) ^ -(value & 1);
  }
  while (i < encoded.length) {
    x += delta();
    y += delta();
    points.push([x / 1e6, y / 1e6]);
  }
  return points;
}
function decodeGBRoads(rows: [number, string | null, string[]][]): Road[] {
  return rows.map(([id, name, lines]) => ({
    type: 'Feature',
    properties: { id, name: name || 'Unnamed road', outsideLondon: true },
    geometry: { type: 'MultiLineString', coordinates: lines.map(decodeLine) },
  }));
}

function tileLoader<T>(directory: string, decode: (data: T) => Road[], capacity: number) {
  let index: Promise<Set<string>> | undefined;
  const tiles = new Map<string, Promise<Road[]>>();
  async function response(path: string) {
    const result = await fetch('/data/' + directory + '/' + path);
    if (!result.ok) throw Error('Road tile unavailable');
    return result;
  }
  return function load(key: string) {
    const existing = tiles.get(key);
    if (existing) return existing;
    index ??= response('index.json')
      .then((r) => r.json())
      .then((keys) => new Set<string>(keys))
      .catch((error) => {
        index = undefined;
        throw error;
      });
    const promise = index
      .then(async (keys) => {
        if (!keys.has(key)) return [];
        const data = await response(key + '.json.gz');
        const bytes = new Uint8Array(await data.arrayBuffer());
        const blob = new Blob([bytes]);
        const stream =
          bytes[0] === 0x1f && bytes[1] === 0x8b
            ? blob.stream().pipeThrough(new DecompressionStream('gzip'))
            : blob.stream();
        return decode(await new Response(stream).json());
      })
      .catch((error) => {
        tiles.delete(key);
        throw error;
      });
    if (tiles.size >= capacity) tiles.delete(tiles.keys().next().value!);
    tiles.set(key, promise);
    return promise;
  };
}
const loadLondon = tileLoader('roads', (data: { features: Road[] }) => data.features, 16);
const loadGB = tileLoader('roads-gb', decodeGBRoads, 4);
// Cache only the local candidates for pointer movement within a large GB tile.
const candidates = new WeakMap<Road[], Map<string, Road[]>>();
function localRoads(roads: Road[], key: string) {
  if (!roads.length) return roads;
  let cache = candidates.get(roads);
  if (!cache) candidates.set(roads, (cache = new Map()));
  const existing = cache.get(key);
  if (existing) return existing;
  const [x, y] = key.split('-').map(Number);
  const longitude = (x: number) => (x / 16384) * 360 - 180;
  const latitude = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - y / 8192))) * 180) / Math.PI;
  const west = longitude(x - 0.004),
    east = longitude(x + 1.004);
  const north = latitude(y - 0.004),
    south = latitude(y + 1.004);
  const result = roads.filter((road) =>
    road.geometry.coordinates.some((line) => {
      const [w, s, e, n] = boundsOf(line);
      return e >= west && w <= east && n >= south && s <= north;
    }),
  );
  cache.set(key, result);
  return result;
}
export async function loadRoads(keys: string[]) {
  const national = keys.map(async (key) => localRoads(await loadGB(gbTileKey(key)), key));
  const tiles = await Promise.allSettled([...keys.map(loadLondon), ...national]);
  return tiles.flatMap((tile) => (tile.status === 'fulfilled' ? tile.value : []));
}

type Bounds = [number, number, number, number];
const lineBounds = new WeakMap<number[][], Bounds>();
function boundsOf(line: number[][]) {
  const cached = lineBounds.get(line);
  if (cached) return cached;
  const bounds: Bounds = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of line) {
    bounds[0] = Math.min(bounds[0], x);
    bounds[1] = Math.min(bounds[1], y);
    bounds[2] = Math.max(bounds[2], x);
    bounds[3] = Math.max(bounds[3], y);
  }
  lineBounds.set(line, bounds);
  return bounds;
}

export function nearestRoad(
  map: Pick<LondonMap, 'project' | 'unproject'>,
  roads: Road[],
  point: { x: number; y: number },
): RoadHit | null {
  // The map is north-up, with rotation and pitch disabled.
  const nw = map.unproject([point.x - 6, point.y - 6]);
  const se = map.unproject([point.x + 6, point.y + 6]);
  let best = 36,
    hit: RoadHit | null = null;
  for (const road of roads) {
    for (const line of road.geometry.coordinates) {
      const [west, south, east, north] = boundsOf(line);
      if (east < nw.lng || west > se.lng || north < se.lat || south > nw.lat) continue;
      let a = map.project([line[0][0], line[0][1]]);
      for (let i = 1; i < line.length; i++) {
        const b = map.project([line[i][0], line[i][1]]);
        const dx = b.x - a.x,
          dy = b.y - a.y;
        const t = Math.max(
          0,
          Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy || 1)),
        );
        const x = a.x + t * dx,
          y = a.y + t * dy;
        const distance = (point.x - x) ** 2 + (point.y - y) ** 2;
        if (
          distance < best ||
          (distance === best && (!hit || road.properties.id < hit.road.properties.id))
        ) {
          best = distance;
          hit = { road, location: map.unproject([x, y]).toArray() };
        }
        a = b;
      }
    }
  }
  return hit;
}
export function areaNames(
  location: [number, number],
  data?: FeatureCollection<Polygon | MultiPolygon, { name?: string; code?: string }>,
) {
  return (
    data?.features
      .filter((f) => covers(location, f.geometry))
      .map((f) => f.properties.name ?? f.properties.code)
      .join(', ') || 'Unavailable'
  );
}

function ringPosition([x, y]: [number, number], ring: number[][]) {
  let interior = false;
  for (let i = 1; i < ring.length; i++) {
    const [ax, ay] = ring[i - 1],
      [bx, by] = ring[i];
    const dx = bx - ax,
      dy = by - ay;
    const cross = (x - ax) * dy - (y - ay) * dx;
    // Allow for roundoff when a projected point is converted back to longitude and latitude.
    const eps = 1e-8;
    if (
      Math.abs(cross) <= eps * (Math.abs(dx) + Math.abs(dy)) &&
      x >= Math.min(ax, bx) - eps &&
      x <= Math.max(ax, bx) + eps &&
      y >= Math.min(ay, by) - eps &&
      y <= Math.max(ay, by) + eps
    )
      return 0;
    if (ay > y !== by > y && x < ax + ((y - ay) * dx) / dy) interior = !interior;
  }
  return interior ? 1 : -1;
}
export function covers(point: [number, number], geometry: Polygon | MultiPolygon) {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  return polygons.some(([outer, ...holes]) => {
    const position = ringPosition(point, outer);
    return position === 0 || (position === 1 && !holes.some((hole) => ringPosition(point, hole) === 1));
  });
}
