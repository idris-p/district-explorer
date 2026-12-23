import type { FeatureCollection, MultiLineString } from 'geojson';
export type NationalRailData = FeatureCollection<
  MultiLineString,
  Pick<RailOperator, 'id' | 'name' | 'colour'>
>;
export type RailOperator = {
  id: string;
  name: string;
  colour: string;
  bounds: [number, number, number, number];
};

export function validateRailOperators(operators: RailOperator[]) {
  if (
    !Array.isArray(operators) ||
    !operators.length ||
    new Set(operators.map((o) => o.id)).size !== operators.length
  )
    throw Error('Invalid National Rail catalogue');
  for (const o of operators) {
    if (
      !o.id.startsWith('national-rail:') ||
      !o.name ||
      !/^#[0-9a-f]{6}$/i.test(o.colour) ||
      o.bounds.length !== 4 ||
      !o.bounds.every(Number.isFinite) ||
      o.bounds[0] >= o.bounds[2] ||
      o.bounds[1] >= o.bounds[3]
    )
      throw Error('Invalid National Rail operator');
  }
  return operators;
}
