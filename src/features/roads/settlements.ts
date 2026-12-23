import type { MultiPolygon } from 'geojson';
import { covers } from './roads.ts';
import type { RoadLocality } from './roadLocalities';

type Point = [
  name: string,
  lng: number,
  lat: number,
  type: string,
  borough: string,
  source: 'OS' | 'OSM',
  span?: number,
];
type Area = [Point, MultiPolygon];
export type Settlements = { points: Point[]; areas: Area[] };
export const specific = (place: string) =>
  !!place.trim() && !/^(greater )?london$|^unavailable$/i.test(place.trim());
export const boroughName = (name: string) =>
  name === 'City of Westminster'
    ? 'Westminster'
    : name === 'City and County of the City of London'
      ? 'City of London'
      : name;

const x = (lng: number) => Math.floor((lng * 69400) / 1200);
const y = (lat: number) => Math.floor((lat * 111250) / 1200);
function insert<T>(map: Map<string, T[]>, key: string, value: T) {
  const bucket = map.get(key);
  if (bucket) bucket.push(value);
  else map.set(key, [value]);
}

// Limit small neighbourhoods more tightly than towns. OS extent is a size
// estimate, never a containment test. Single-source matches use tighter limits.
function radius(p: Point) {
  if (p[5] === 'OS') return Math.max(220, Math.min(1200, (p[6] || 800) * 0.55));
  return { town: 1200, suburb: 850, village: 650, neighbourhood: 380 }[p[3]] ?? 300;
}
// Avoid projecting a centre across the tidal Thames. Richmond spans both banks.
const south = new Set([
  'Bexley',
  'Bromley',
  'Croydon',
  'Greenwich',
  'Kingston upon Thames',
  'Lambeth',
  'Lewisham',
  'Merton',
  'Southwark',
  'Sutton',
  'Wandsworth',
]);
function sameBank(a: string, b: string) {
  return a === 'Richmond upon Thames' || b === 'Richmond upon Thames' || south.has(a) === south.has(b);
}
function reachable(boroughs: string[], p: Point, lng: number) {
  const target = boroughName(p[4]);
  return boroughs.some((b) => {
    if (b === target || b === 'Unavailable') return true;
    // East of the bend at Kew these boroughs face each other across water.
    if (lng > -0.31 && [b, target].includes('Richmond upon Thames') && [b, target].includes('Hounslow'))
      return false;
    return sameBank(b, target);
  });
}

export function nearestSettlement({ points }: Settlements) {
  const sorted = points.filter((p) => specific(p[0])).sort((a, b) => a[2] - b[2]);
  return ([lng, lat]: [number, number], boroughs: string[]): RoadLocality | null => {
    let lo = 0,
      hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (sorted[mid][2] < lat) lo = mid + 1;
      else hi = mid;
    }
    // Search both sides of the latitude insertion point until latitude
    // alone rules out a closer neighbour, even outside the usual radii.
    let best: Point | undefined,
      limit = Infinity;
    for (const step of [1, -1]) {
      for (let i = step === 1 ? lo : lo - 1; i >= 0 && i < sorted.length; i += step) {
        const p = sorted[i],
          dy = (p[2] - lat) * 111250;
        if (dy * dy > limit) break;
        const d = dy * dy + ((p[1] - lng) * 69400) ** 2;
        if (d >= limit || (boroughs.length && !reachable(boroughs, p, lng))) continue;
        best = p;
        limit = d;
      }
    }
    return best
      ? {
          place: best[0],
          placeType: best[3],
          borough: boroughs[0] ?? 'Unavailable',
          method: 'inferred',
          source: 'Nearest settlement',
          confidence: 'low',
        }
      : null;
  };
}
type Evidence = { point: Point; distance: number; score: number; support: Set<string> };
export function settlementIndex({ points, areas }: Settlements) {
  const nodes = new Map<string, Point[]>(),
    polygons = new Map<string, Area[]>();
  for (const p of points) if (specific(p[0])) insert(nodes, x(p[1]) + ',' + y(p[2]), p);
  for (const area of areas) {
    if (!specific(area[0][0])) continue;
    for (const [outer] of area[1].coordinates) {
      let west = Infinity,
        east = -Infinity,
        south = Infinity,
        north = -Infinity;
      for (const [lng, lat] of outer) {
        west = Math.min(west, x(lng));
        east = Math.max(east, x(lng));
        south = Math.min(south, y(lat));
        north = Math.max(north, y(lat));
      }
      for (let i = west; i <= east; i++)
        for (let j = south; j <= north; j++) insert(polygons, i + ',' + j, area);
    }
  }
  return (location: [number, number], boroughs: string[], roadPlace?: string): RoadLocality | null => {
    const [lng, lat] = location,
      col = x(lng),
      row = y(lat);
    if (!boroughs.length || boroughs[0] === 'Unavailable') return null;
    const local = (p: Point) => boroughs.includes(boroughName(p[4]));
    const result = (
      p: Point,
      source: RoadLocality['source'],
      confidence: RoadLocality['confidence'],
    ): RoadLocality => ({
      place: p[0],
      placeType: p[3],
      borough: local(p) ? boroughName(p[4]) : boroughs[0],
      method: 'inferred',
      source,
      confidence,
    });
    const inside = (polygons.get(col + ',' + row) ?? []).filter(([, g]) => covers(location, g));
    if (!roadPlace && inside.length) {
      const first = inside[0][0];
      return inside.every(([p]) => p[0] === first[0]) ? result(first, 'OSM polygon', 'high') : null;
    }
    const candidates = new Map<string, Evidence>();
    for (let i = col - 1; i <= col + 1; i++)
      for (let j = row - 1; j <= row + 1; j++) {
        for (const p of nodes.get(i + ',' + j) ?? []) {
          const distance = Math.hypot((p[1] - lng) * 69400, (p[2] - lat) * 111250);
          const cross = !local(p);
          // Guard a specific OS road label near its own centre. A large parent town
          // may otherwise mask a more precise suburb confirmed by both gazetteers.
          if (roadPlace === p[0] && distance <= 900) return null;
          if (distance > radius(p)) continue;
          if (cross && (distance > 850 || !reachable(boroughs, p, lng))) continue;
          const authoritative = p[5] === 'OS' && ['Town', 'Village', 'Suburban Area'].includes(p[3]);
          const score = distance + (cross ? 100 : 0) + (authoritative ? 0 : p[5] === 'OSM' ? 90 : 30);
          const key = p[0].toLowerCase();
          const existing = candidates.get(key);
          const support = existing?.support ?? new Set<string>();
          support.add(p[5]);
          if (!existing || score < existing.score)
            candidates.set(key, { point: p, distance, score, support });
        }
      }
    const [best, next] = [...candidates.values()].sort((a, b) => a.score - b.score);
    if (!best || (next && next.score - best.score < Math.max(45, best.distance * 0.15))) return null;
    const { point, distance, support } = best;
    if (roadPlace && (distance > 400 || !support.has('OS') || !support.has('OSM'))) return null;
    if (!local(point) && !support.has('OS')) return null;
    if (support.size > 1) return result(point, 'OS + OSM points', 'medium');
    if (distance > radius(point) * 0.8) return null;
    return result(
      point,
      point[5] === 'OS' ? 'OS point' : 'OSM point',
      distance <= 250 ? 'medium' : 'low',
    );
  };
}
