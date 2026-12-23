import type { Feature, FeatureCollection, LineString, Point } from 'geojson';

type Shape = Feature<
  LineString | Point,
  {
    id: string;
    destination?: string;
    departureOnly?: boolean;
    departureArea?: string;
    role?: 'start' | 'end' | 'both';
  }
>;
type Result = {
  lines: FeatureCollection<LineString>;
  endpoints: FeatureCollection<Point>;
  loading: boolean;
  failed: boolean;
};

async function download(path: string, signal: AbortSignal): Promise<Shape[]> {
  const response = await fetch('/data/' + path + '.geojson', { signal });
  if (!response.ok) throw Error('Bus geometry unavailable');
  return (await response.json()).features;
}

export function createBusLoader() {
  const cache = new Map<string, Shape[]>();
  const pending = new Map<string, { controller: AbortController; done: Promise<void> }>();

  function request(key: string) {
    const existing = pending.get(key);
    if (existing) return existing.done;
    const controller = new AbortController();
    const { signal } = controller;
    const paths = key === 'bulk' ? ['bus-routes', 'bus-endpoints'] : ['bus-routes/' + key.slice(4)];
    const done = Promise.all(paths.map((path) => download(path, signal)))
      .then((parts) => {
        if (signal.aborted) return;
        const groups = new Map<string, Shape[]>();
        for (const features of parts)
          for (const feature of features) {
            const id = feature.properties.id;
            if (key !== 'bulk' && id !== key) throw Error('Unexpected route');
            if (!groups.has(id)) groups.set(id, []);
            groups.get(id)!.push(feature);
          }
        for (const [id, features] of groups) cache.set(id, features);
      })
      .finally(() => {
        if (pending.get(key)?.controller === controller) pending.delete(key);
      });
    pending.set(key, { controller, done });
    return done;
  }

  let generation = 0;
  return function select(ids: string[], render: (result: Result) => void) {
    const current = ++generation;
    const missing = ids.filter((id) => !cache.has(id));
    const queue = ids.length >= 100 && missing.length ? ['bulk'] : missing;
    queue.sort((a, b) => Number(pending.has(b)) - Number(pending.has(a)));
    for (const [key, job] of pending)
      if (!queue.includes(key)) {
        job.controller.abort();
        pending.delete(key);
      }
    let active = true,
      frame = 0,
      remaining = queue.length;
    function paint() {
      frame = 0;
      const lines: Result['lines'] = { type: 'FeatureCollection', features: [] };
      const endpoints: Result['endpoints'] = { type: 'FeatureCollection', features: [] };
      for (const id of ids)
        for (const feature of cache.get(id) ?? []) {
          if (feature.geometry.type === 'Point') endpoints.features.push(feature as Feature<Point>);
          else lines.features.push(feature as Feature<LineString>);
        }
      render({
        lines,
        endpoints,
        loading: remaining > 0,
        failed: remaining === 0 && ids.some((id) => !cache.has(id)),
      });
    }
    async function worker() {
      while (active && queue.length) {
        const key = queue.shift()!;
        try {
          await request(key);
        } catch {
          /* Missing routes are reported after the queue drains. */
        }
        remaining--;
        if (active && !frame) frame = requestAnimationFrame(paint);
      }
    }
    paint();
    for (let i = 0; i < Math.min(6, remaining); i++) void worker();
    return () => {
      active = false;
      if (frame) cancelAnimationFrame(frame);
      // A replacement selection in the same React commit can reuse requests.
      queueMicrotask(() => {
        if (current !== generation) return;
        for (const job of pending.values()) job.controller.abort();
        pending.clear();
      });
    };
  };
}
