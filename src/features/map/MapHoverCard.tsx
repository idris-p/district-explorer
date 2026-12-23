import { useEffect, useRef, useState } from 'react';
import type { Map as LondonMap, MapMouseEvent, MapTouchEvent, GeoJSONSource } from 'maplibre-gl';
import type { SearchObject } from '../search/ObjectSearch';

import {
  emptyRoads,
  loadRoads,
  nearestRoad,
  selectableRoad,
  tileKey,
  type Road,
  type RoadHit,
} from '../roads/roads';

const hoverLayers = [
  'bus-stop-points',
  'station-points',
  'county-fill',
  'county-outline',
  'borough-fill',
  'borough-outline',
  'postcode-fill',
  'postcode-outline',
  'rail-high-lines',
  'rail-high-casing',
  'bus-lines',
  'bus-endpoints',
  'national-rail-lines',
  'national-rail-casing',
  'tube-lines',
  'tube-casing',
  'overground-lines',
  'overground-casing',
  'mode-lines',
  'mode-casing',
];

const routeOrder = new Intl.Collator('en', { numeric: true });
export function hoverObjects(
  features: { layer: { id: string }; properties: Record<string, unknown> }[],
  catalogue: Map<string, SearchObject>,
) {
  const stations = new Set<string>();
  const interchanges = new Set<string>();
  const lines = new Set<string>();
  const polygons = new Set<string>();
  const endpoints = new Map<
    string,
    { id: string; name: string; colour: string; type: string; route: string; rank: number }
  >();
  for (const { layer, properties } of features) {
    const id = properties.id;
    const object = typeof id === 'string' && catalogue.get(id);
    if (!object) continue;
    if (
      layer.id === 'bus-endpoints' &&
      typeof properties.destination === 'string' &&
      properties.destination
    ) {
      const role = properties.role;
      const type =
        role === 'both'
          ? 'Bus route start and end'
          : role === 'start' || role === 'end'
            ? 'Bus route ' + role
            : object.type;
      const origin =
        properties.departureOnly && properties.departureArea ? ' from ' + properties.departureArea : '';
      const key = object.id + '|' + origin + '|' + properties.destination + '|' + type;
      const rank = role === 'end' ? 0 : role === 'both' ? 1 : 2;
      endpoints.set(key, {
        ...object,
        id: key,
        type,
        route: object.name,
        rank,
        name: object.name + origin + ' to ' + properties.destination,
      });
      continue;
    }
    if (layer.id === 'station-points' && object.interchange) interchanges.add(object.interchange);
    const group =
      layer.id === 'bus-stop-points' || layer.id === 'station-points'
        ? stations
        : object.type === 'County' || object.type === 'Borough' || object.type === 'Postcode district'
          ? polygons
          : lines;
    group.add(object.id);
  }
  // MapLibre returns the topmost feature first. Keep the list stable across
  // draw orders and show each route's arrivals before its departures.
  const endpointRows = [...endpoints.values()].sort(
    (a, b) =>
      routeOrder.compare(a.route, b.route) || a.rank - b.rank || routeOrder.compare(a.name, b.name),
  );
  if (endpoints.size && !stations.size) return endpointRows;
  const hits = stations.size ? stations : lines.size ? lines : polygons;
  const rows: SearchObject[] = [];
  if (hits.size === 1 && !interchanges.size) {
    for (const id of hits) rows.push(catalogue.get(id)!);
  } else if (hits.size) {
    for (const object of catalogue.values())
      if (hits.has(object.id) || (object.interchange && interchanges.has(object.interchange)))
        rows.push(object);
  }
  return endpoints.size ? [...endpointRows, ...rows] : rows;
}

export default function MapHoverCard({
  map,
  objects,
  selected,
  onStop,
  onRoad,
}: {
  onStop: (id: string) => void;
  onRoad: (hit: RoadHit) => void;
  map: LondonMap;
  objects: SearchObject[];
  selected: string[];
}) {
  const [hover, setHover] = useState<{
    x: number;
    y: number;
    rows: { id: string; name: string; colour: string; type: string }[];
  } | null>(null);
  const lastTap = useRef(-Infinity);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const selection = new Set(selected);
    const catalogue = new Map(objects.filter((o) => selection.has(o.id)).map((o) => [o.id, o]));
    const hasBusRoutes = selected.some((id) => id.startsWith('bus:'));
    const canvas = map.getCanvas();
    let frame = 0;
    let hoverVersion = 0,
      clickVersion = 0;
    let highlighted: number | undefined;
    const highlight = (road?: Road) => {
      if (highlighted === road?.properties.id) return;
      highlighted = road?.properties.id;
      map.getSource<GeoJSONSource>('road-hover')?.setData(road ?? emptyRoads);
    };
    const pick = async (point: { x: number; y: number }, click: boolean) => {
      const version = click ? ++clickVersion : ++hoverVersion;
      const showBusHover = (routes: ReturnType<typeof hoverObjects>) => {
        if (click) {
          hoverVersion++;
          pointer.current = point;
        }
        canvas.classList.remove('is-clickable');
        highlight();
        setHover({ ...point, rows: routes });
      };
      const layers = hoverLayers.filter((id) => map.getLayer(id));
      const rows = layers.length
        ? hoverObjects(map.queryRenderedFeatures([point.x, point.y], { layers }), catalogue)
        : [];
      const stop = rows.find((row) => row.type === 'Bus stop' || row.type === 'Bus stand');
      if (click && stop) {
        onStop(stop.id);
        return;
      }
      const top = rows[0];
      if (click && rows.some((row) => row.type.startsWith('Bus route'))) {
        showBusHover(rows);
        return;
      }
      if (
        map.getZoom() >= 16 &&
        (!top || ['County', 'Borough', 'Postcode district'].includes(top.type))
      ) {
        const { lng, lat } = map.unproject([point.x, point.y]);
        let roads: Road[] = [];
        try {
          roads = await loadRoads([tileKey(lng, lat)]);
        } catch {
          /* Retain area hover when a tile request fails. */
        }
        if (version !== (click ? clickVersion : hoverVersion)) return;
        const hit = nearestRoad(map, roads, point);
        if (hit) {
          // Road picking extends beyond the painted bus line. Check the snapped
          // road point so a nearby parallel street can still be selected.
          if (hasBusRoutes && map.getLayer('bus-lines')) {
            const snapped = map.project(hit.location);
            const routes = hoverObjects(
              map.queryRenderedFeatures([snapped.x, snapped.y], { layers: ['bus-lines'] }),
              catalogue,
            );
            if (routes.length) {
              showBusHover(routes);
              return;
            }
          }
          const clickable = selectableRoad(hit.road);
          if (click) {
            if (clickable) onRoad(hit);
          } else {
            canvas.classList.toggle('is-clickable', clickable);
            highlight(clickable ? hit.road : undefined);
            setHover({
              ...point,
              rows: [
                {
                  id: String(hit.road.properties.id),
                  name: hit.road.properties.name,
                  colour: '#2779ce',
                  type: 'Road',
                },
              ],
            });
          }
          return;
        }
      }
      if (!click) {
        canvas.classList.toggle('is-clickable', !!stop);
        highlight();
        setHover(rows.length ? { ...point, rows } : null);
      }
    };
    const refresh = () => {
      frame = 0;
      if (pointer.current && !map.isMoving()) void pick(pointer.current, false);
    };
    const schedule = () => {
      if (pointer.current && !frame) frame = requestAnimationFrame(refresh);
    };
    const move = (event: MapMouseEvent) => {
      pointer.current = event.point;
      schedule();
    };
    let touchStart: { x: number; y: number } | null = null;

    const click = (event: MapMouseEvent) => {
      if (performance.now() - lastTap.current > 500) void pick(event.point, true);
    };
    const touch = (event: MapTouchEvent) => {
      touchStart = event.points.length === 1 ? event.point : null;
    };
    const cancelTouch = () => {
      touchStart = null;
    };
    const touchMove = (event: MapTouchEvent) => {
      if (
        touchStart &&
        (event.points.length !== 1 ||
          Math.hypot(event.point.x - touchStart.x, event.point.y - touchStart.y) > 3)
      )
        cancelTouch();
    };
    const tap = (event: MapTouchEvent) => {
      if (
        touchStart &&
        event.originalEvent.touches.length === 0 &&
        Math.hypot(event.point.x - touchStart.x, event.point.y - touchStart.y) <= 3
      ) {
        lastTap.current = performance.now();
        hide();
        void pick(event.point, true);
      }
      cancelTouch();
    };
    map.on('touchstart', touch);
    map.on('touchmove', touchMove);
    map.on('touchend', tap);
    map.on('touchcancel', cancelTouch);
    const hide = () => {
      hoverVersion++;
      pointer.current = null;
      canvas.classList.remove('is-clickable');
      highlight();
      setHover(null);
    };
    const moving = () => {
      clickVersion++;
      hide();
    };
    map.on('click', click);
    map.on('mousemove', move);
    map.on('idle', schedule);
    map.on('movestart', moving);
    canvas.addEventListener('mouseleave', hide);
    refresh();
    return () => {
      hoverVersion++;
      clickVersion++;
      canvas.classList.remove('is-clickable');
      highlight();
      map.off('touchstart', touch);
      map.off('touchmove', touchMove);
      map.off('touchend', tap);
      map.off('touchcancel', cancelTouch);
      map.off('click', click);
      cancelAnimationFrame(frame);
      map.off('mousemove', move);
      map.off('idle', schedule);
      map.off('movestart', moving);
      canvas.removeEventListener('mouseleave', hide);
    };
  }, [map, objects, selected, onStop, onRoad]);
  if (!hover) return null;
  return (
    <div
      className="map-hover-card"
      style={{
        transform: `translate(min(${hover.x + 15}px, calc(100cqw - 100% - 4px)), max(4px, calc(${hover.y - 15}px - 100%)))`,
      }}
    >
      <div className="hover-rows">
        {hover.rows.map((o) => (
          <div className="hover-object" key={o.id}>
            <span className="search-result-swatch" style={{ backgroundColor: o.colour }} />
            <div className="search-result-text">
              {o.name}
              <small>{o.type}</small>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
