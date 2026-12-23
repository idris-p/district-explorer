import { validateBusStops, type BusStop } from '../features/transport/busStops';
import {
  stationModes,
  validateStations,
  type Stations,
  type StationType,
} from '../features/transport/stations';
import { type SearchObject } from '../features/search/ObjectSearch';
import { objectSubgroups } from '../features/search/ObjectGroup';
import { countyColour, boroughColour, postcodeColour } from '../features/geography/boroughColours';
import {
  validate,
  validateCounties,
  type CountyData,
  type BoroughData,
} from '../features/geography/geography';
import { validateUnderground, type UndergroundData } from '../features/transport/underground';
import { validatePostcodes, postcodeOrder, type PostcodeData } from '../features/geography/postcodes';
import { validateModes, validateOverground, type ModeData } from '../features/transport/tflModes';
import { type RailOperator, validateRailOperators } from '../features/transport/nationalRail';
import { busColour, validateBusIndex, type BusRoute } from '../features/transport/buses';
import { useMemo } from 'react';
import { useDataset } from '../hooks/useDataset';
export function useCatalogue() {
  const counties = useDataset<CountyData>('/data/counties.geojson', validateCounties);
  const countyObjects = useMemo<SearchObject[]>(
    () =>
      (counties.data?.features ?? [])
        .map(({ properties: { id, name, country } }) => ({
          id,
          name,
          area: country,
          type: 'County' as const,
          colour: countyColour,
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [counties.data],
  );
  const boroughs = useDataset<BoroughData>('/data/boroughs.geojson', validate),
    tube = useDataset<UndergroundData>('/data/underground.geojson', validateUnderground),
    postcodes = useDataset<PostcodeData>('/data/postcodes.geojson', validatePostcodes);
  const modes = useDataset<ModeData>('/data/tfl-modes.geojson', validateModes);
  const overground = useDataset<ModeData>('/data/overground.geojson', validateOverground);
  const overgroundObjects = useMemo<SearchObject[]>(
    () =>
      (overground.data?.features ?? []).map(({ properties: { id, name, colour } }) => ({
        id,
        name,
        colour,
        type: 'Overground line',
      })),
    [overground.data],
  );
  const rail = useDataset<RailOperator[]>('/data/national-rail-index.json', validateRailOperators);
  const railObjects = useMemo<SearchObject[]>(
    () =>
      (rail.data ?? []).map(({ id, name, colour }) => ({
        id,
        name,
        colour,
        type: 'National Rail operator',
      })),
    [rail.data],
  );
  const buses = useDataset<BusRoute[]>('/data/bus-index.json', validateBusIndex);
  const stops = useDataset<BusStop[]>('/data/bus-stops.json', validateBusStops);
  const stopObjects = useMemo<SearchObject[]>(
    () =>
      (stops.data ?? []).map(({ id, name, type }) => ({
        id,
        name,
        type,
        colour: busColour,
        area: name.match(/^[a-z]/i)?.[0].toUpperCase() ?? '#',
      })),
    [stops.data],
  );
  const busObjects = useMemo<SearchObject[]>(
    () => (buses.data ?? []).map(({ id, name }) => ({ id, name, type: 'Bus route', colour: busColour })),
    [buses.data],
  );
  const modeObjects = useMemo<SearchObject[]>(
    () =>
      (modes.data?.features ?? []).map(({ properties: { id, name, colour } }) => ({
        id,
        name,
        colour,
        type: 'TfL mode',
      })),
    [modes.data],
  );
  const boroughObjects = useMemo<SearchObject[]>(
    () =>
      (boroughs.data?.features ?? [])
        .map((f) => ({
          id: f.properties.id,
          name: f.properties.name,
          area: f.properties.county,
          type: 'Borough' as const,
          colour: boroughColour,
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [boroughs.data],
  );
  const tubeObjects = useMemo<SearchObject[]>(
    () =>
      Array.from(
        new Map(
          (tube.data?.features ?? []).map((f) => [
            f.properties.id,
            {
              id: f.properties.id,
              name: f.properties.name,
              type: 'Underground line' as const,
              colour: f.properties.colour,
            },
          ]),
        ).values(),
      ).sort((a, b) => a.name.localeCompare(b.name)),
    [tube.data],
  );
  const postcodeObjects = useMemo<SearchObject[]>(
    () =>
      (postcodes.data?.features ?? [])
        .map((f) => ({
          id: f.properties.id,
          name: f.properties.code,
          area: f.properties.area,
          type: 'Postcode district' as const,
          colour: postcodeColour,
        }))
        .sort((a, b) => postcodeOrder.compare(a.name, b.name)),
    [postcodes.data],
  );
  const stations = useDataset<Stations>('/data/stations.geojson', validateStations);
  const stationModeGroups: Partial<Record<keyof typeof stationModes, string>> = {
    dlr: 'DLR',
    elizabeth: 'Elizabeth line',
    tram: 'Trams',
  };
  const stationObjects = useMemo<SearchObject[]>(
    () =>
      (stations.data?.features ?? []).map(({ properties: p }) => ({
        id: p.id,
        name: p.name,
        area: stationModeGroups[p.mode],
        interchange: p.interchange,
        ...stationModes[p.mode],
      })),
    [stations.data],
  );
  const groups = useMemo(() => {
    const stationGroup = (title: string, type: StationType) => ({
      title,
      objects: stationObjects.filter((o) => o.type === type),
      dataset: stations,
    });
    return [
      { title: 'Counties', objects: countyObjects, dataset: counties },
      { title: 'Boroughs', objects: boroughObjects, dataset: boroughs },
      { title: 'Postcode districts', objects: postcodeObjects, dataset: postcodes },
      { title: 'Underground lines', objects: tubeObjects, dataset: tube },
      stationGroup('Underground stations', 'Underground station'),
      { title: 'Overground lines', objects: overgroundObjects, dataset: overground },
      stationGroup('Overground stations', 'Overground station'),
      { title: 'TfL modes', objects: modeObjects, dataset: modes },
      stationGroup('DLR stations', 'DLR station'),
      stationGroup('Elizabeth line stations', 'Elizabeth line station'),
      stationGroup('Tram stops', 'Tram stop'),
      { title: 'National Rail operators', objects: railObjects, dataset: rail },
      stationGroup('National Rail stations', 'National Rail station'),
      { title: 'Bus routes', objects: busObjects, dataset: buses },
      { title: 'Bus stops', objects: stopObjects, dataset: stops },
    ].map((group) => ({ ...group, subgroups: objectSubgroups(group.objects) }));
  }, [counties, boroughs, tube, postcodes, modes, overground, rail, buses, stops, stations]);
  const names = useMemo(
    () =>
      new Map(
        [...tubeObjects, ...overgroundObjects, ...modeObjects, ...railObjects, ...busObjects].map(
          (o) => [o.id, o.name],
        ),
      ),
    [tubeObjects, overgroundObjects, modeObjects, railObjects, busObjects],
  );
  const objects = useMemo(
    () =>
      groups.flatMap((group) =>
        group.subgroups.length ? group.subgroups.flatMap(([, members]) => members) : group.objects,
      ),
    [groups],
  );
  const sortedObjects = useMemo(
    () => [...objects].sort((a, b) => postcodeOrder.compare(a.name, b.name)),
    [objects],
  );
  return {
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
  };
}
