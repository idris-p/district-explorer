import type { Geometry, Position } from 'geojson';
import STRtree from 'jsts/org/locationtech/jts/index/strtree/STRtree.js';
import Envelope from 'jsts/org/locationtech/jts/geom/Envelope.js';

// Project to local metres at London's latitude. Compare near-parallel segments only:
// an ordinary crossing or a nearby parallel street must not count as a shared route.
export const routeTolerance = { offsetMetres: 2, angleDegrees: 5, minimumMetres: 25 };
type Segment = { x: number; y: number; dx: number; dy: number; length: number; bounds: Envelope };
function segments(g: Geometry) {
  const paths =
    g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
  const result: Segment[] = [];
  const project = ([x, y]: Position) => [69000 * x, 111200 * y];
  for (const path of paths)
    for (let i = 1; i < path.length; i++) {
      const [x, y] = project(path[i - 1]),
        [u, v] = project(path[i]),
        length = Math.hypot(u - x, v - y);
      if (length)
        result.push({
          x,
          y,
          dx: (u - x) / length,
          dy: (v - y) / length,
          length,
          bounds: new Envelope(x, u, y, v),
        });
    }
  return result;
}
const indexes = new WeakMap<Geometry, STRtree>();
export function sharesRoute(g: Geometry, h: Geometry) {
  return sharedSegments(g, h, false);
}
const boundaries = new WeakMap<Geometry, Geometry>();
function orientedBoundary(g: Geometry): Geometry {
  const cached = boundaries.get(g);
  if (cached) return cached;
  const polygons =
    g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
  const coordinates = polygons.flatMap((polygon) =>
    polygon.map((ring, i) => {
      // Orient each ring with the district interior on its left, including holes.
      let area = 0;
      for (let j = 1; j < ring.length; j++)
        area +=
          (ring[j - 1][0] - ring[0][0]) * (ring[j][1] - ring[0][1]) -
          (ring[j][0] - ring[0][0]) * (ring[j - 1][1] - ring[0][1]);
      return area > 0 === (i === 0) ? ring : [...ring].reverse();
    }),
  );
  const boundary: Geometry = { type: 'MultiLineString', coordinates };
  boundaries.set(g, boundary);
  return boundary;
}
export function sharesDistrictBorder(g: Geometry, h: Geometry) {
  return sharedSegments(orientedBoundary(g), orientedBoundary(h), true);
}
function sharedSegments(g: Geometry, h: Geometry, border: boolean) {
  let tree = indexes.get(h);
  if (!tree) {
    tree = new STRtree();
    for (const seg of segments(h)) tree.insert(seg.bounds, seg);
    indexes.set(h, tree);
  }
  let shared = 0,
    exact = 0;
  for (const a of segments(g)) {
    a.bounds.expandBy(routeTolerance.offsetMetres);
    const intervals: number[][] = [];
    const exactIntervals: number[][] = [];
    for (const b of tree.query(a.bounds).toArray() as Segment[]) {
      const cosine = a.dx * b.dx + a.dy * b.dy;
      if (border && cosine >= 0) continue;
      if (Math.abs(cosine) < Math.cos((routeTolerance.angleDegrees * Math.PI) / 180)) continue;
      const x = b.x - a.x,
        y = b.y - a.y,
        start = x * a.dx + y * a.dy,
        end = start + b.length * cosine;
      const lo = Math.max(0, Math.min(start, end)),
        hi = Math.min(a.length, Math.max(start, end));
      if (hi <= lo) continue;
      const normal = x * a.dy - y * a.dx,
        slope = (b.dx * a.dy - b.dy * a.dx) / cosine;
      const offset = Math.max(
        Math.abs(normal + (lo - start) * slope),
        Math.abs(normal + (hi - start) * slope),
      );
      if (offset <= routeTolerance.offsetMetres) intervals.push([lo, hi]);
      if (border && offset < 1e-7) exactIntervals.push([lo, hi]);
    }
    shared += coveredLength(intervals);
    exact += coveredLength(exactIntervals);
    if (exact >= 1 || shared >= routeTolerance.minimumMetres) return true;
  }
  return false;
}
function coveredLength(intervals: number[][]) {
  let length = 0,
    covered = 0;
  for (const [lo, hi] of intervals.sort((u, v) => u[0] - v[0])) {
    length += Math.max(0, hi - Math.max(covered, lo));
    covered = Math.max(covered, hi);
  }
  return length;
}
