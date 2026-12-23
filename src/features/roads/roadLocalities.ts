import type { RoadHit } from './roads';
import {
  boroughName,
  nearestSettlement,
  settlementIndex,
  specific,
  type Settlements,
} from './settlements.ts';

export const signsWithLocality = new Set([
  'Kingston upon Thames',
  'Richmond upon Thames',
  'Hounslow',
  'Hillingdon',
]);

export type LocalityRow = [
  name: string,
  lng: number,
  lat: number,
  place: string,
  placeType: string,
  borough: string,
  section: 0 | 1,
];
export type RoadLocality = {
  place: string;
  placeType: string;
  borough: string;
  method: 'direct' | 'inferred';
  source:
    | 'OS road'
    | 'Nearby OS roads'
    | 'OSM polygon'
    | 'OS + OSM points'
    | 'OS point'
    | 'OSM point'
    | 'Nearest settlement';
  confidence: 'high' | 'medium' | 'low';
};

const normalize = (name: string) =>
  name
    .toLowerCase()
    .replace(/['\u2019.]/g, '')
    .replace(/[\s-]+/g, ' ')
    .trim();

// London-scale metres per degree. The 3x3 neighbourhood covers the 350 m search radius.
const xScale = 69400,
  yScale = 111250,
  cell = 400;
type Candidate = { row: LocalityRow; key: string; distance: number };
export function localityIndex(rows: LocalityRow[], places: Settlements = { points: [], areas: [] }) {
  const infer = settlementIndex(places);
  const nearest = nearestSettlement(places);
  const grid = new Map<string, LocalityRow[]>();
  for (const row of rows) {
    const key = Math.floor((row[1] * xScale) / cell) + ',' + Math.floor((row[2] * yScale) / cell);
    const bucket = grid.get(key);
    if (bucket) bucket.push(row);
    else grid.set(key, [row]);
  }
  return function lookup(
    { location: [lng, lat], road }: RoadHit,
    boroughs: string[],
  ): RoadLocality | null {
    const fallback = () => infer([lng, lat], boroughs) ?? nearest([lng, lat], boroughs);
    const x = Math.floor((lng * xScale) / cell),
      y = Math.floor((lat * yScale) / cell);
    const name = normalize(road.properties.name);
    const direct: Candidate[] = [],
      nearby: Candidate[] = [];
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = y - 1; j <= y + 1; j++) {
        for (const row of grid.get(i + ',' + j) ?? []) {
          if (!boroughs.includes(boroughName(row[5]))) continue;
          const distance = Math.hypot((row[1] - lng) * xScale, (row[2] - lat) * yScale);
          if (distance > 350) continue;
          const key = normalize(row[0]);
          if (key === name) direct.push({ row, key, distance });
          else if (distance <= 200) nearby.push({ row, key, distance });
        }
      }
    const byDistance = (a: Candidate, b: Candidate) => a.distance - b.distance || b.row[6] - a.row[6];
    const result = ({ row, distance }: Candidate, method: RoadLocality['method']): RoadLocality => ({
      place: row[3],
      placeType: row[4],
      borough: boroughName(row[5]),
      method,
      source: method === 'direct' ? 'OS road' : 'Nearby OS roads',
      confidence: method === 'direct' && distance <= 150 ? 'high' : 'medium',
    });
    if (direct.length) {
      const best = direct.sort(byDistance)[0];
      if (specific(best.row[3])) {
        if (
          direct.some(
            (c) => specific(c.row[3]) && c.row[3] !== best.row[3] && c.distance - best.distance < 30,
          )
        )
          return fallback();
        return infer([lng, lat], boroughs, best.row[3]) ?? result(best, 'direct');
      }
    }
    // Sections of one street must never count as independent evidence.
    const streets = new Map<string, Candidate>();
    for (const c of nearby.sort(byDistance)) {
      if (!streets.has(c.key)) streets.set(c.key, c);
      if (streets.size === 5) break;
    }
    // Generic labels do not vote, but still limit how far we reach for evidence.
    const votes = [...streets.values()].filter((c) => specific(c.row[3]));
    if (votes.length < 3 || votes[0].distance > 100) return fallback();
    const best = votes[0];
    if (
      votes.slice(0, 3).some((c) => c.row[3] !== best.row[3]) ||
      votes.filter((c) => c.row[3] === best.row[3]).length < votes.length * 0.8
    )
      return fallback();
    return infer([lng, lat], boroughs, best.row[3]) ?? result(best, 'inferred');
  };
}

let cached: Promise<ReturnType<typeof localityIndex>> | undefined;
async function load<T>(file: string): Promise<T> {
  const response = await fetch('/data/' + file + '.json.gz');
  if (!response.ok) throw Error('Localities unavailable');
  const blob = await response.blob();
  const [first, second] = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  const stream =
    first === 31 && second === 139
      ? blob.stream().pipeThrough(new DecompressionStream('gzip'))
      : blob.stream();
  return new Response(stream).json();
}
export function loadLocalities() {
  return (cached ??= Promise.all([
    load<LocalityRow[]>('road-localities'),
    load<Settlements>('settlements'),
  ])
    .then(([rows, places]) => localityIndex(rows, places))
    .catch((error) => {
      cached = undefined;
      throw error;
    }));
}
