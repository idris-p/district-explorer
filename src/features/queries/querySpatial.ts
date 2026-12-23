import GeometryFactory from 'jsts/org/locationtech/jts/geom/GeometryFactory.js';
import { sharesDistrictBorder, sharesRoute, routeTolerance } from './queryRoute';
import BufferOp from 'jsts/org/locationtech/jts/operation/buffer/BufferOp.js';
import GeoJSONReader from 'jsts/org/locationtech/jts/io/GeoJSONReader.js';
import RelateOp from 'jsts/org/locationtech/jts/operation/relate/RelateOp.js';
import OverlayOp from 'jsts/org/locationtech/jts/operation/overlay/OverlayOp.js';
import type { Geometry } from 'geojson';
import type { Entry } from './query';
const reader = new GeoJSONReader(new GeometryFactory());
// Local equirectangular metres for length and area thresholds in Great Britain.
const metres = (c: unknown[]): unknown[] =>
  typeof c[0] === 'number'
    ? [(c[0] as number) * 69000, (c[1] as number) * 111200]
    : c.map((v) => metres(v as unknown[]));
const cache = new WeakMap<Geometry, ReturnType<typeof reader.read>>();
function shape(g: Geometry) {
  if (!cache.has(g) && 'coordinates' in g)
    cache.set(g, reader.read({ ...g, coordinates: metres(g.coordinates) }));
  return cache.get(g);
}
export const thresholds = { containmentMetres: 2, borderMetres: 1, overlapSquareMetres: 1 };
export function spatialMatch(t: Entry, r: Entry, rel: string, endpoints?: Geometry[]) {
  if (rel === 'endpoints') {
    if (!endpoints?.length || !r.parts.length)
      throw Error('Endpoint geometry unavailable for this query.');
    const [w, s, e, n] = r.box;
    return endpoints.some((point) => {
      if (point.type !== 'Point') throw Error('Invalid route endpoint.');
      const [x, y] = point.coordinates;
      return (
        x >= w &&
        x <= e &&
        y >= s &&
        y <= n &&
        r.parts.some((area) => covered(shape(point), shape(area), false))
      );
    });
  }
  const [a, b, c, d] = t.box,
    [w, s, e, n] = r.box;
  const districtBorder =
    rel === 'border' && (t.type === 'Postcode district' || r.type === 'Postcode district');
  const sharedAlignment = rel === 'shareRoad' || rel === 'shareTrack';
  const pad = sharedAlignment || districtBorder ? routeTolerance.offsetMetres / 69000 : 0;
  if (a > e + pad || b > n + pad || c < w - pad || d < s - pad) return false;
  if (!t.parts.length || !r.parts.length) throw Error('Geometry unavailable for this query.');
  return t.parts.some((g) =>
    r.parts.some((h) => {
      if (sharedAlignment) return sharesRoute(g, h);
      if (districtBorder) return sharesDistrictBorder(g, h);
      const x = shape(g),
        y = shape(h);
      if (!x.getEnvelopeInternal().intersects(y.getEnvelopeInternal())) return false;
      if (rel === 'within') return covered(x, y, t.kind === 'polygon');
      if (rel === 'contains') return covered(y, x, r.kind === 'polygon');
      const matrix = RelateOp.relate(x, y);
      if (rel === 'intersects') return matrix.isIntersects();
      if (rel === 'passes' || rel === 'traversed') return matrix.get(0, 0) === 1;
      if (rel === 'border')
        return (
          matrix.get(0, 0) < 0 &&
          matrix.get(1, 1) === 1 &&
          OverlayOp.intersection(x.getBoundary(), y.getBoundary()).getLength() >= thresholds.borderMetres
        );
      if (rel === 'overlap')
        return (
          matrix.get(0, 0) === 2 &&
          OverlayOp.intersection(x, y).getArea() >= thresholds.overlapSquareMetres
        );
      throw Error('Unsupported spatial relationship');
    }),
  );
}

// Independent boundary datasets can disagree by a few metres along coincident edges.
const buffered = new WeakMap<object, ReturnType<typeof reader.read>>();
function covered(
  inner: ReturnType<typeof reader.read>,
  outer: ReturnType<typeof reader.read>,
  allowTolerance: boolean,
) {
  if (RelateOp.covers(outer, inner)) return true;
  if (!allowTolerance) return false;
  const bounds = outer.getEnvelopeInternal().copy();
  bounds.expandBy(thresholds.containmentMetres);
  if (!bounds.covers(inner.getEnvelopeInternal())) return false;
  if (!buffered.has(outer)) buffered.set(outer, BufferOp.bufferOp(outer, thresholds.containmentMetres));
  return RelateOp.covers(buffered.get(outer), inner);
}
