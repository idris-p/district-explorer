import type { FeatureCollection, LineString, Position } from 'geojson';
import type { UndergroundData } from './underground';
import type { ModeData } from './tflModes';
import runs from '../../data/railCorridors.json?raw';
import type { NationalRailData } from './nationalRail';

type SharedRun = [start: number, end: number, group: number, lanes: number];
type Corridors = { groups: string[][]; paths: Record<string, (SharedRun[] | null)[]> };
let cached: Corridors | undefined;
export function railDisplay(
  underground: UndergroundData | undefined,
  overground: ModeData | undefined,
  modes: ModeData | undefined,
  selected: string[],
  nationalRail?: NationalRailData,
) {
  const enabled = new Set(selected),
    colours = new Map<string, string>();
  const output: FeatureCollection<LineString> = { type: 'FeatureCollection', features: [] };
  if (!selected.some(Boolean)) return output;
  const corridors = (cached ??= JSON.parse(runs) as Corridors);
  const datasets = [
    ['underground', underground],
    ['overground', overground],
    ['tfl-modes', modes],
    ['national-rail', nationalRail],
  ] as const;
  for (const [, data] of datasets)
    for (const f of data?.features ?? []) colours.set(f.properties.id, f.properties.colour);
  const blends = new Map<string[], string>();
  function blend(group: string[]) {
    let colour = blends.get(group);
    if (colour === undefined) {
      const rgb = [1, 3, 5].map((start) =>
        Math.round(
          group.reduce(
            (sum, line) => sum + parseInt(colours.get(line)!.slice(start, start + 2), 16),
            0,
          ) / group.length,
        ),
      );
      colour = 'rgb(' + rgb.join(',') + ')';
      blends.set(group, colour);
    }
    return colour;
  }
  const visibleGroups = corridors.groups.map((group) =>
    group.filter((line) => enabled.has(line) && colours.has(line)),
  );
  for (const [file, data] of datasets)
    for (const [i, f] of (data?.features ?? []).entries()) {
      const { id, colour } = f.properties;
      if (!enabled.has(id)) continue;
      const solo = [id];
      const paths = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates;
      for (const [p, path] of paths.entries()) {
        function emit(coordinates: Position[], group = solo, lanes = solo) {
          const a = coordinates[0],
            b = coordinates[coordinates.length - 1];
          const direction = Math.sign(b[0] - a[0]) || Math.sign(b[1] - a[1]) || 1;
          const offset = (lanes.indexOf(id) - (lanes.length - 1) / 2) * 3 * direction;
          output.features.push({
            type: 'Feature',
            geometry: { type: 'LineString', coordinates },
            properties: {
              id,
              colour,
              blend: blend(group),
              offset,
              primary: id === group[0],
            },
          });
        }
        let cursor = 0;
        for (const [start, end, group, lanes] of corridors.paths[file + '/' + i]?.[p] ?? []) {
          const visible = visibleGroups[group];
          if (visible.length < 2) continue;
          if (start > cursor) emit(path.slice(cursor, start + 1));
          emit(path.slice(start, end + 1), visible, visibleGroups[lanes]);
          cursor = end;
        }
        if (cursor < path.length - 1) emit(path.slice(cursor));
      }
    }
  return output.features.some((f) => f.properties?.offset) ? taperRailJoins(output) : output;
}

// The map draws offsets in screen pixels. Split only the approaches to a
// junction so the lateral movement stays subpixel at every zoom.
export function taperRailJoins(data: FeatureCollection<LineString>): FeatureCollection<LineString> {
  const centredEnds = new Set<string>();
  const key = (id: string, point: Position) => id + '|' + point.join(',');
  for (const f of data.features) {
    if (f.properties?.offset !== 0) continue;
    const path = f.geometry.coordinates;
    centredEnds.add(key(f.properties.id, path[0]));
    centredEnds.add(key(f.properties.id, path[path.length - 1]));
  }
  const features = data.features.flatMap((f) => {
    const props = f.properties!,
      path = f.geometry.coordinates;
    if (!props.offset) return [f];
    const start = centredEnds.has(key(props.id, path[0])),
      end = centredEnds.has(key(props.id, path[path.length - 1]));
    if (!start && !end) return [f];
    const distances = [0];
    for (let i = 1; i < path.length; i++) {
      const dx = (path[i][0] - path[i - 1][0]) * 69000,
        dy = (path[i][1] - path[i - 1][1]) * 111200;
      distances.push(distances[i - 1] + Math.hypot(dx, dy));
    }
    const length = distances[distances.length - 1];
    if (!length) return [f];
    const ramp = Math.min(30, length / (start && end ? 2 : 1));
    const cuts = new Set([0, length]);
    for (let i = 1; i <= 8; i++) {
      if (start) cuts.add((ramp * i) / 8);
      if (end) cuts.add(length - (ramp * i) / 8);
    }
    const sorted = [...cuts].sort((a, b) => a - b);
    let vertex = 1,
      first = path[0];
    return sorted.slice(1).map((to, i) => {
      const coordinates = [first];
      while (vertex < path.length - 1 && distances[vertex] < to) coordinates.push(path[vertex++]);
      const a = path[vertex - 1],
        b = path[vertex];
      const fraction = (to - distances[vertex - 1]) / (distances[vertex] - distances[vertex - 1] || 1);
      first = [a[0] + fraction * (b[0] - a[0]), a[1] + fraction * (b[1] - a[1])];
      coordinates.push(first);
      if (to === distances[vertex] && vertex < path.length - 1) vertex++;
      const mid = (sorted[i] + to) / 2;
      const weight = Math.min(1, start ? mid / 30 : 1, end ? (length - mid) / 30 : 1);
      return {
        ...f,
        geometry: { ...f.geometry, coordinates },
        properties: { ...props, offset: props.offset * weight },
      };
    });
  });
  return { ...data, features };
}
