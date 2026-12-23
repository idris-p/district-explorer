import type { FeatureCollection, LineString, MultiLineString } from 'geojson';
export type UndergroundData = FeatureCollection<
  LineString | MultiLineString,
  { id: string; name: string; category: 'underground'; colour: string }
>;
export const tubeIds = [
  'bakerloo',
  'central',
  'circle',
  'district',
  'hammersmith-city',
  'jubilee',
  'metropolitan',
  'northern',
  'piccadilly',
  'victoria',
  'waterloo-city',
].map((id) => `tube:${id}`);
export function validateUnderground(data: UndergroundData) {
  if (data.type !== 'FeatureCollection' || !Array.isArray(data.features))
    throw Error('Invalid Underground data');
  const ids = new Set(data.features.map((f) => f.properties.id));
  if (ids.size !== 11 || tubeIds.some((id) => !ids.has(id)))
    throw Error('Expected all 11 Underground lines');
  for (const f of data.features) {
    if (
      !['LineString', 'MultiLineString'].includes(f.geometry.type) ||
      !f.properties.name ||
      !/^#[0-9a-f]{6}$/i.test(f.properties.colour)
    )
      throw Error('Invalid route');
    const paths = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates;
    if (
      !paths.length ||
      paths.some(
        (p) =>
          p.length < 2 ||
          p.some(
            (c) =>
              !Number.isFinite(c[0]) ||
              !Number.isFinite(c[1]) ||
              c[0] < -1 ||
              c[0] > 1 ||
              c[1] < 51 ||
              c[1] > 52,
          ),
      )
    )
      throw Error('Invalid route coordinates');
  }
  return data;
}
