import type { Entry, Query, Result } from './query';
import {
  relations,
  targetCategories,
  eligibleForRelation,
  referenceFilter,
  referenceGroups,
  memberships,
  serviceMatch,
} from './query';
import { spatialMatch } from './querySpatial';
import type { FeatureCollection, Geometry } from 'geojson';

const routeFiles = new Map<string, Promise<Map<string, Geometry[]>>>();
async function routeParts(file: string) {
  if (!routeFiles.has(file))
    routeFiles.set(
      file,
      (async () => {
        const response = await fetch('/data/' + file + '.geojson');
        if (!response.ok) throw Error('Unable to load route geometry.');
        const data: FeatureCollection = await response.json(),
          map = new Map<string, Geometry[]>();
        for (const f of data.features) {
          const id = f.properties?.id;
          if (!map.has(id)) map.set(id, []);
          map.get(id)!.push(f.geometry);
        }
        return map;
      })().catch((error) => {
        routeFiles.delete(file);
        throw error;
      }),
    );
  return routeFiles.get(file)!;
}
export async function execute(
  query: Query,
  entries: Map<string, Entry>,
  index = memberships(entries),
): Promise<Result> {
  const start = performance.now(),
    targets = [...entries.values()].filter(
      (t) => targetCategories(t).includes(query.category) && eligibleForRelation(t, query.relation),
    );
  const groups = referenceGroups(query);
  const compatible = referenceFilter(targets, query.relation, index, query.category);
  const references = [...new Set(groups.flat())].map((id) => {
    const ref = entries.get(id);
    if (!ref || !compatible(ref))
      throw Error('This relationship is unavailable for the selected objects.');
    return ref;
  });
  const service = relations.find((rule) => rule[0] === query.relation)?.[4] === 'membership';
  // Endpoint files are much smaller than the full networks. Keep their points
  // separate so later queries still see the original track or road geometry.
  let terminals: Map<string, Geometry[]> | undefined;
  if (query.relation === 'endpoints') {
    const file = targets[0].type === 'Bus route' ? 'bus-endpoints' : 'rail-endpoints';
    terminals = await routeParts(file);
    for (const t of targets) {
      if (!terminals.get(t.id)?.length) throw Error('Missing endpoints for ' + t.name);
    }
  } else if (!service) {
    for (const o of [...references, ...targets])
      if (!o.parts.length) {
        const file =
          o.type === 'Bus route'
            ? 'bus-routes'
            : o.type === 'National Rail operator'
              ? 'national-rail'
              : '';
        if (!file) throw Error('Missing geometry for ' + o.name);
        o.parts = (await routeParts(file)).get(o.id) ?? [];
        if (!o.parts.length) throw Error('Missing geometry for ' + o.name);
      }
  }
  const matches = new Map(
    references.map((ref) => [
      ref.id,
      new Set(
        targets
          .filter(
            (t) =>
              t.id !== ref.id &&
              (service
                ? serviceMatch(t, ref, query.relation, index, query.category)
                : spatialMatch(t, ref, query.relation, terminals?.get(t.id))),
          )
          .map((t) => t.id),
      ),
    ]),
  );
  const ids = targets
    .filter((t) => groups.some((group) => group.every((id) => matches.get(id)!.has(t.id))))
    .map((t) => t.id);
  return {
    query,
    reference: query.reference,
    ids,
    status: 'success',
    duration: performance.now() - start,
  };
}
