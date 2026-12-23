import type { FeatureCollection, MultiLineString } from 'geojson';

export type ModeData = FeatureCollection<
  MultiLineString,
  { id: string; name: string; category: 'tfl-mode' | 'overground'; colour: string }
>;
export function validateModes(data: ModeData) {
  return validateServices(data, 'tfl-mode', [
    'tfl:elizabeth',
    'tfl:dlr',
    'tfl:tram',
    'tfl:london-cable-car',
  ]);
}
export function validateOverground(data: ModeData) {
  return validateServices(
    data,
    'overground',
    ['liberty', 'lioness', 'mildmay', 'suffragette', 'weaver', 'windrush'].map(
      (id) => 'overground:' + id,
    ),
  );
}
function validateServices(data: ModeData, category: 'overground' | 'tfl-mode', ids: string[]) {
  const expected = new Set(ids);
  if (data.type !== 'FeatureCollection' || !Array.isArray(data.features))
    throw Error('Invalid TfL modes');
  for (const { properties, geometry } of data.features) {
    if (
      !expected.delete(properties.id) ||
      properties.category !== category ||
      !properties.name ||
      !/^#[a-f0-9]{6}$/i.test(properties.colour)
    )
      throw Error('Invalid TfL mode');
    if (
      geometry.type !== 'MultiLineString' ||
      !geometry.coordinates.length ||
      geometry.coordinates.some(
        (path) =>
          path.length < 2 ||
          path.some(
            ([lon, lat]) =>
              !Number.isFinite(lon) ||
              !Number.isFinite(lat) ||
              lon < -1.1 ||
              lon > 1 ||
              lat < 51 ||
              lat > 52,
          ),
      )
    )
      throw Error('Invalid TfL mode geometry');
  }
  if (expected.size) throw Error('Missing TfL modes');
  return data;
}
