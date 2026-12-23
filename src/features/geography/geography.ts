import type { FeatureCollection, Polygon, MultiPolygon } from 'geojson';
export type BoroughData = FeatureCollection<
  Polygon | MultiPolygon,
  { id: string; name: string; category: 'borough'; county: string }
>;
export type CountyData = FeatureCollection<
  Polygon | MultiPolygon,
  { id: string; name: string; category: 'county'; country: 'England' | 'Scotland' | 'Wales' }
>;
export function validateCounties(data: CountyData) {
  const ids = new Set<string>();
  // 48 English counties, 32 Scottish council areas and 22 Welsh principal areas.
  if (data.type !== 'FeatureCollection' || data.features.length !== 102)
    throw Error('Incomplete county boundaries');
  for (const {
    properties: { name, id, category, country },
    geometry,
  } of data.features) {
    if (!['England', 'Scotland', 'Wales'].includes(country)) throw Error('Invalid country for ' + name);
    if (
      !name ||
      category !== 'county' ||
      id !== 'county:' + name.toLowerCase().replace(/ /g, '-') ||
      ids.has(id) ||
      !['Polygon', 'MultiPolygon'].includes(geometry.type) ||
      !geometry.coordinates.length
    )
      throw Error('Invalid county boundary ' + id);
    ids.add(id);
  }
  return data;
}
export function matches(name: string, query: string) {
  return name.toLowerCase().startsWith(query.trim().toLowerCase());
}
export const toggle = (ids: string[], id: string) =>
  ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
export const selectGroup = (ids: string[], groupIds: string[]) =>
  Array.from(new Set([...ids, ...groupIds]));
export const clearGroup = (ids: string[], groupIds: string[]) => {
  const removed = new Set(groupIds);
  return ids.filter((id) => !removed.has(id));
};
export function bounds(data: {
  features: Array<{ geometry: { coordinates: unknown } }>;
}): [number, number, number, number] {
  const result: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  function walk(c: any) {
    if (typeof c[0] === 'number') {
      result[0] = Math.min(result[0], c[0]);
      result[1] = Math.min(result[1], c[1]);
      result[2] = Math.max(result[2], c[0]);
      result[3] = Math.max(result[3], c[1]);
    } else c.forEach(walk);
  }
  data.features.forEach((f) => walk(f.geometry.coordinates));
  return result;
}
export function londonBoroughs(data: BoroughData) {
  return data.features.filter((f) => f.properties.county === 'Greater London');
}
export function validate(data: BoroughData) {
  if (data.type !== 'FeatureCollection' || data.features.length !== 296)
    throw Error('Expected 296 English local authorities');
  const ids = new Set<string>();
  for (const {
    properties: { id, name, county, category },
    geometry,
  } of data.features) {
    if (
      !/^E0[6789]\d{6}$/.test(id) ||
      ids.has(id) ||
      !name ||
      !county ||
      category !== 'borough' ||
      !['Polygon', 'MultiPolygon'].includes(geometry.type) ||
      !geometry.coordinates.length
    )
      throw Error('Invalid borough boundary ' + id);
    ids.add(id);
  }
  return data;
}
