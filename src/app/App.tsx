import { Analytics } from '@vercel/analytics/react';
import { ObjectDetails } from './ObjectDetails';
import { useCatalogue } from './useCatalogue';
import { stationSelection } from '../features/transport/stations';
import type { BusStop } from '../features/transport/busStops';
import { toggle, selectGroup, clearGroup } from '../features/geography/geography';
import ObjectSearch from '../features/search/ObjectSearch';
import type { RoadHit } from '../features/roads/roads';
import { useLiveLocation, LocationDetails } from '../features/location/LiveLocation';
import { QuerySession } from '../features/queries/querySession';
import { Builder, Results } from '../features/queries/CustomQuery';
import {
  sharedStopMarkers,
  referenceGroups,
  catalogue,
  extent,
  type Box,
  type Entry,
  type Result,
} from '../features/queries/query';

import { useCallback, useEffect, useMemo, useState } from 'react';
import MapView from '../features/map/MapView';

import PanelMenu from '../features/search/PanelMenu';

export default function App() {
  const {
    counties,
    boroughs,
    tube,
    postcodes,
    modes,
    overground,
    rail,
    buses,
    stops,
    stations,
    groups,
    names,
    objects,
    sortedObjects,
  } = useCatalogue();
  const [selected, setSelected] = useState<string[]>([]),
    [open, setOpen] = useState(false),
    [focus, setFocus] = useState<{ id: string | null; serial: number; box?: Box }>({
      id: null,
      serial: 0,
    });
  const [road, setRoad] = useState<RoadHit | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(true);
  const [stop, setStop] = useState<BusStop | null>(null);
  const live = useLiveLocation(counties.data);
  const chooseLocation = () => {
    setRoad(null);
    setStop(null);
    live.select(true);
    setDetailsOpen(true);
  };
  const chooseStop = useCallback(
    (id: string) => {
      const hit = stops.data?.find((s) => s.id === id);
      if (hit) {
        live.select(false);
        setStop(hit);
        setRoad(null);
        setDetailsOpen(true);
      }
    },
    [live.select, stops.data],
  );
  const chooseRoad = useCallback(
    (hit: RoadHit) => {
      live.select(false);
      setStop(null);
      setRoad(hit);
      setDetailsOpen(true);
    },
    [live.select],
  );
  const paneOpen = road || stop || live.selected ? detailsOpen : open;
  const [builder, setBuilder] = useState(false),
    [result, setResult] = useState<Result | null>(null),
    [exact, setExact] = useState(false);

  const onToggle = (id: string) => {
    if (!result) setExact(false);
    setSelected((ids) => toggle(ids, id));
  };
  const zoom = (id: string | null, showDetails = false) => {
    if (id?.startsWith('bus-stop:')) chooseStop(id);
    setFocus((f) => ({ id, serial: f.serial + 1 }));
    setOpen(false);
    setDetailsOpen(showDetails);
  };
  const showBusRoutes = (routes: string[]) => {
    setSelected((ids) => selectGroup(ids, routes));
    if (routes.length === 1) zoom(routes[0]);
  };
  const entries = useMemo(
    () =>
      builder || result
        ? catalogue(
            groups,
            [
              counties.data,
              boroughs.data,
              postcodes.data,
              tube.data,
              overground.data,
              modes.data,
              stations.data,
            ],
            stops.data ?? [],
            [...(buses.data ?? []), ...(rail.data ?? [])],
          )
        : new Map<string, Entry>(),
    [
      !!(builder || result),
      counties.data,
      boroughs.data,
      postcodes.data,
      tube.data,
      overground.data,
      modes.data,
      stations.data,
      stops.data,
      buses.data,
      rail.data,
    ],
  );
  const mapSelection = useMemo(() => {
    if (!result) return selected;
    if (result.query.relation === 'stops') {
      const enabled = new Set(selected);
      const matches = result.ids.filter((id) => enabled.has(id));
      const references = new Set(referenceGroups(result.query).flat());
      return [
        ...new Set([
          ...selected,
          ...[...references].flatMap((ref) => sharedStopMarkers(entries, ref, matches)),
        ]),
      ];
    }
    return selected;
  }, [entries, result, selected]);
  const { visible, forced } = useMemo(
    () =>
      exact
        ? { visible: mapSelection, forced: new Map<string, string>() }
        : stationSelection(stations.data, mapSelection, names, stops.data),
    [exact, mapSelection, names, stations.data, stops.data],
  );
  const session = useMemo(() => new QuerySession(entries), [entries]);
  useEffect(() => () => session.dispose(), [session]);
  function fitQuery(r: Result, all = false) {
    const ref = entries.get(r.reference)!;
    const references = referenceGroups(r.query).flat();
    const box = extent(
      (all || references.length > 1 || ref.kind === 'point'
        ? [...references, ...r.ids]
        : references
      ).map((id) => entries.get(id)!.box),
    );
    setFocus((f) => ({ id: null, serial: f.serial + 1, box }));
  }
  function showResult(r: Result) {
    setExact(true);
    setResult(r);
    live.select(false);
    setBuilder(false);
    setRoad(null);
    setStop(null);
    setOpen(true);
    setSelected([...new Set([...referenceGroups(r.query).flat(), ...r.ids])]);
    fitQuery(r);
  }
  const hasData = groups.some((group) => group.dataset.data);
  const firstError = groups.find((group) => group.dataset.error)?.dataset.error ?? '';
  return (
    <>
      <header className="app-header">
        <h1>District Explorer</h1>
      </header>
      <main>
        <aside className={paneOpen ? 'open' : ''}>
          <button
            className="mobile-toggle"
            aria-expanded={paneOpen}
            onClick={() =>
              road || stop || live.selected ? setDetailsOpen(!detailsOpen) : setOpen(!open)
            }
          >
            {live.selected
              ? 'Current Location'
              : road
                ? 'Road details'
                : stop
                  ? stop.type + ' details'
                  : 'Map objects'}{' '}
            <span aria-hidden="true">{paneOpen ? '−' : '+'}</span>
          </button>
          {live.selected && live.position && (
            <LocationDetails
              position={live.position}
              boroughs={boroughs.data}
              counties={counties.data}
              postcodes={postcodes.data}
              close={() => live.select(false)}
            />
          )}
          <ObjectDetails
            {...{ names, stations, counties, boroughs, postcodes, road, stop, showBusRoutes }}
            closeRoad={() => setRoad(null)}
            closeStop={() => setStop(null)}
          />
          <div
            className={result ? 'panel query-results' : 'panel'}
            hidden={live.selected || !!road || !!stop}
          >
            {result ? (
              <Results
                key={JSON.stringify(result.query)}
                result={result}
                entries={entries}
                selected={selected}
                toggle={onToggle}
                group={(ids, checked) =>
                  setSelected((old) => (checked ? selectGroup(old, ids) : clearGroup(old, ids)))
                }
                focus={(id) => {
                  setFocus((f) => ({ id, serial: f.serial + 1 }));
                  setOpen(false);
                }}
                close={() => {
                  setSelected(mapSelection);
                  setResult(null);
                  setBuilder(false);
                }}
                fit={() => {
                  fitQuery(result, true);
                  setOpen(false);
                }}
              />
            ) : (
              <PanelMenu
                groups={groups}
                explicitIds={selected}
                selected={visible}
                forced={forced}
                onToggle={onToggle}
                onClear={() => {
                  setSelected([]);
                  setExact(false);
                }}
                onSelectGroup={(members, checked) => {
                  setExact(false);
                  setSelected((ids) => (checked ? selectGroup(ids, members) : clearGroup(ids, members)));
                }}
                onFocus={zoom}
              />
            )}
            <footer>
              <a href="/data/sources.html">Data sources & licence</a>
            </footer>
          </div>
        </aside>
        <div className="map-area">
          <>
            {builder ? (
              <Builder
                datasetError={firstError}
                session={session}
                entries={entries}
                initial={result?.query}
                onClose={() => setBuilder(false)}
                onDone={showResult}
              />
            ) : result ? (
              <button className="query-active" onClick={() => setBuilder(true)}>
                Custom Query · Edit
              </button>
            ) : (
              <div className="query-search">
                <ObjectSearch
                  onFocus={zoom}
                  objects={sortedObjects}
                  selectedIds={visible}
                  forced={forced}
                  onToggle={onToggle}
                  loading={!hasData && !firstError}
                  error={hasData ? '' : firstError}
                />
                <button className="query-launch" onClick={() => setBuilder(true)}>
                  Custom Query
                </button>
              </div>
            )}
          </>
          <MapView
            startupCounty={live.startupCounty}
            focusRequest={live.focusRequest}
            position={live.position}
            onLocation={chooseLocation}
            queryActive={!!result}
            onStop={chooseStop}
            road={road}
            onRoad={chooseRoad}
            stops={stops.data}
            stations={stations.data}
            rail={rail.data}
            counties={counties.data}
            objects={objects}
            data={boroughs.data}
            underground={tube.data}
            modes={modes.data}
            overground={overground.data}
            buses={buses.data}
            postcodes={postcodes.data}
            selected={visible}
            focus={focus}
          />
          {live.control}
        </div>
      </main>
      <Analytics />
    </>
  );
}
