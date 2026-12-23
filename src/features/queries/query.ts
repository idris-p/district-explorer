import type { Geometry, FeatureCollection } from 'geojson';
import type { SearchObject } from '../search/ObjectSearch';
import type { BusStop } from '../transport/busStops';

export type Kind = 'point' | 'line' | 'polygon';
export type Box = [number, number, number, number];
export interface Entry extends SearchObject {
  category: string;
  kind: Kind;
  box: Box;
  services: string[];
  parts: Geometry[];
}
export type Operator = 'AND' | 'OR';
export type Condition = { operator: Operator; reference: string };
export type Query = { category: string; relation: string; reference: string; conditions?: Condition[] };
export function referenceGroups(query: Query) {
  const groups = [[query.reference]];
  for (const condition of query.conditions ?? []) {
    if (condition.operator === 'OR') groups.push([]);
    groups[groups.length - 1].push(condition.reference);
  }
  return groups;
}
export type Result = {
  query: Query;
  reference: string;
  ids: string[];
  status: 'success';
  duration: number;
};
const kinds: Partial<Record<SearchObject['type'], Kind>> = {
  County: 'polygon',
  Borough: 'polygon',
  'Postcode district': 'polygon',
  'Bus route': 'line',
  'National Rail operator': 'line',
  'TfL mode': 'line',
  'Underground line': 'line',
  'Overground line': 'line',
};
export function extent(boxes: Box[]): Box {
  return boxes.reduce<Box>(
    (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])],
    [Infinity, Infinity, -Infinity, -Infinity],
  );
}
function geometryBox(g: Geometry): Box {
  const b: Box = [Infinity, Infinity, -Infinity, -Infinity];
  function visit(c: number[] | unknown[]) {
    if (typeof c[0] === 'number') {
      const [x, y] = c as number[];
      b[0] = Math.min(b[0], x);
      b[1] = Math.min(b[1], y);
      b[2] = Math.max(b[2], x);
      b[3] = Math.max(b[3], y);
    } else for (const child of c) visit(child as unknown[]);
  }
  if ('coordinates' in g) visit(g.coordinates);
  return b;
}
export function catalogue(
  groups: { title: string; objects: SearchObject[] }[],
  datasets: (FeatureCollection | undefined)[],
  stops: BusStop[],
  routes: { id: string; bounds: Box }[],
) {
  const entries = new Map<string, Entry>();
  for (const group of groups)
    for (const obj of group.objects)
      entries.set(obj.id, {
        ...obj,
        category: group.title,
        kind: kinds[obj.type] ?? 'point',
        box: extent([]),
        services: [],
        parts: [],
      });
  for (const dataset of datasets)
    for (const f of dataset?.features ?? []) {
      const o = entries.get(f.properties?.id);
      if (o) {
        o.parts.push(f.geometry);
        o.box = extent([o.box, geometryBox(f.geometry)]);
        o.services = f.properties?.services ?? [];
      }
    }
  for (const stop of stops) {
    const o = entries.get(stop.id);
    if (o) {
      o.parts = [{ type: 'Point', coordinates: stop.coordinates }];
      o.box = [...stop.coordinates, ...stop.coordinates];
      o.services = stop.services;
    }
  }
  for (const route of routes) {
    const o = entries.get(route.id);
    if (o) o.box = route.bounds;
  }
  return entries;
}
const tflStationTypes = new Set<Entry['type']>([
  'Underground station',
  'Overground station',
  'Elizabeth line station',
  'DLR station',
  'Tram stop',
]);
export function targetCategories(o: Entry) {
  if (tflStationTypes.has(o.type)) return [o.category, 'TfL stations'];
  if (o.type === 'Underground line' || o.type === 'Overground line') return [o.category, 'TfL modes'];
  return [o.category];
}
export function memberships(entries: Map<string, Entry>) {
  const stops = new Map<string, Set<string>>(),
    stations = new Map<string, Set<string>>();
  // Only "TfL modes that serve" uses all eligible services at the interchange.
  const tflHubs = new Map<string, Set<string>>();
  for (const o of entries.values())
    for (const route of o.services) {
      if (!stops.has(route)) {
        stops.set(route, new Set());
        stations.set(route, new Set());
      }
      stops.get(route)!.add(o.id);
      const hub = o.interchange ?? o.id;
      stations.get(route)!.add(hub);
      if (tflStationTypes.has(o.type)) {
        if (!tflHubs.has(route)) tflHubs.set(route, new Set());
        tflHubs.get(route)!.add(hub);
      }
    }
  return { stops, stations, tflHubs };
}
type Memberships = ReturnType<typeof memberships>;
export const relations = [
  ['served', 'are served by', 'point', 'line', 'membership'],
  ['serve', 'serve', 'line', 'point', 'membership'],
  ['stops', 'share stops with', 'line', 'line', 'membership'],
  ['intersects', 'intersect', 'line', 'line', 'spatial'],
  ['shareRoad', 'share road with', 'line', 'line', 'spatial'],
  ['shareTrack', 'share track with', 'line', 'line', 'spatial'],
  ['within', 'are within', 'point polygon', 'polygon', 'spatial'],
  ['passes', 'pass through', 'line', 'polygon', 'spatial'],
  ['endpoints', 'start/end in', 'line', 'polygon', 'spatial'],
  ['traversed', 'are traversed by', 'polygon', 'line', 'spatial'],
  ['overlap', 'overlap', 'polygon', 'polygon', 'spatial'],
  ['border', 'border', 'polygon', 'polygon', 'spatial'],
  ['contains', 'contain', 'polygon', 'point polygon', 'spatial'],
] as const;
function serviceStops(index: Memberships, category: string) {
  return category === 'TfL modes' ? index.tflHubs : index.stops;
}
function referenceKey(ref: Entry, category: string) {
  if (category !== 'TfL modes') return ref.id;
  return tflStationTypes.has(ref.type) ? (ref.interchange ?? ref.id) : undefined;
}
export function eligibleForRelation(entry: Entry, relation: string) {
  if (relation === 'shareRoad') return entry.type === 'Bus route';
  if (relation === 'shareTrack')
    return (
      entry.type === 'Underground line' ||
      entry.type === 'Overground line' ||
      entry.type === 'National Rail operator' ||
      (entry.type === 'TfL mode' && entry.id !== 'tfl:london-cable-car')
    );
  return true;
}
export function referenceFilter(
  targets: Entry[],
  relation: string,
  index: Memberships,
  category: string,
) {
  const rule = relations.find((r) => r[0] === relation);
  if (!rule || !targets.some((t) => rule[2].includes(t.kind) && eligibleForRelation(t, relation)))
    return () => false;
  const services = new Set<string>(),
    stopIds = new Set<string>(),
    routeTypes = new Set<string>();
  for (const target of targets) {
    if (relation === 'served') for (const id of target.services) services.add(id);
    if (relation === 'serve' || relation === 'stops')
      for (const id of (relation === 'serve' ? serviceStops(index, category) : index.stations).get(
        target.id,
      ) ?? [])
        stopIds.add(id);
    if (relation === 'stops' && index.stops.has(target.id)) routeTypes.add(target.type);
  }
  return (ref: Entry) => {
    if (!rule[3].includes(ref.kind) || !eligibleForRelation(ref, relation)) return false;
    const target = targets[0].type;
    if (targets[0].kind === 'polygon') {
      if (
        relation === 'within' &&
        (target === 'County' || (target === 'Borough' && ref.type === 'Borough'))
      )
        return false;
      if (
        (relation === 'overlap' || relation === 'contains') &&
        (target === ref.type || (target === 'Borough' && ref.type === 'County'))
      )
        return false;
      if (
        relation === 'border' &&
        (target === 'Postcode district') !== (ref.type === 'Postcode district')
      )
        return false;
    }
    if (relation === 'served') return services.has(ref.id);
    if (relation === 'serve') {
      const key = referenceKey(ref, category);
      return key !== undefined && stopIds.has(key);
    }
    if (relation === 'stops')
      return (
        index.stops.has(ref.id) &&
        (routeTypes.has(ref.type) ||
          Array.from(index.stations.get(ref.id)!).some((id) => stopIds.has(id)))
      );
    return true;
  };
}
export function serviceMatch(
  t: Entry,
  r: Entry,
  relation: string,
  index: Memberships,
  category: string,
) {
  if (relation === 'served') return t.services.includes(r.id);
  if (relation === 'serve') {
    const key = referenceKey(r, category);
    return key !== undefined && serviceStops(index, category).get(t.id)?.has(key) === true;
  }
  const other = index.stations.get(r.id);
  return !!other && Array.from(index.stations.get(t.id) ?? []).some((id) => other.has(id));
}

export function sharedStopMarkers(entries: Map<string, Entry>, reference: string, selected: string[]) {
  const matches = new Set(selected);
  matches.delete(reference);
  const referenceStops = new Set<string>(),
    matchStops = new Set<string>();
  const candidates: Entry[] = [];
  for (const point of entries.values()) {
    if (point.kind !== 'point') continue;
    const key = point.interchange ?? point.id;
    const onReference = point.services.includes(reference);
    const onMatch = point.services.some((service) => matches.has(service));
    if (onReference) referenceStops.add(key);
    if (onMatch) matchStops.add(key);
    if (onReference || onMatch) candidates.push(point);
  }
  return candidates
    .filter((point) => {
      const key = point.interchange ?? point.id;
      return referenceStops.has(key) && matchStops.has(key);
    })
    .map((point) => point.id);
}
