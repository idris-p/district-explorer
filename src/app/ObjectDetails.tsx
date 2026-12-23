import { RoadSigns, IllustrationNote } from '../features/street-signs/RoadSigns';
import BusStopFlag from '../features/transport/BusStopFlag';
import { streetSignPostcode } from '../features/street-signs/streetSignPostcode';
import { loadLocalities, signsWithLocality } from '../features/roads/roadLocalities';
import { areaNames, type RoadHit } from '../features/roads/roads';
import { useMemo, useState, useEffect } from 'react';
import type { BusStop } from '../features/transport/busStops';
import type { useCatalogue } from './useCatalogue';
type Props = Pick<
  ReturnType<typeof useCatalogue>,
  'names' | 'stations' | 'counties' | 'boroughs' | 'postcodes'
> & {
  road: RoadHit | null;
  stop: BusStop | null;
  closeRoad: () => void;
  closeStop: () => void;
  showBusRoutes: (routes: string[]) => void;
};
export function ObjectDetails({
  names,
  stations,
  counties,
  boroughs,
  postcodes,
  road,
  stop,
  closeRoad,
  closeStop,
  showBusRoutes,
}: Props) {
  const borough = useMemo(
    () => (road ? areaNames(road.location, boroughs.data) : 'Unavailable'),
    [road, boroughs.data],
  );
  const county = useMemo(
    () => (road ? areaNames(road.location, counties.data) : 'Unavailable'),
    [road, counties.data],
  );
  const postcode = useMemo(
    () => (road ? areaNames(road.location, postcodes.data) : 'Unavailable'),
    [road, postcodes.data],
  );
  const signPostcode = streetSignPostcode(postcode);
  const signBoroughs = (county === 'City of London' ? county : borough).split(', ');
  const outsideLondon = road?.road.properties.outsideLondon;
  const signRoad =
    road && !outsideLondon && signBoroughs.some((name) => signsWithLocality.has(name)) ? road : null;
  const [lookup, setLookup] = useState<Awaited<ReturnType<typeof loadLocalities>>>();
  useEffect(() => {
    if (!signRoad || lookup) return;
    let active = true;
    loadLocalities().then(
      (index) => {
        if (active) setLookup(() => index);
      },
      () => {
        /* Render the sign without a place name. */
      },
    );
    return () => {
      active = false;
    };
  }, [signRoad, lookup]);
  const signLocality = signRoad && lookup ? lookup(signRoad, signBoroughs) : null;
  const details = [
    ['Borough', borough],
    ['County', county],
    ['Postcode district', postcode],
  ];
  return (
    <>
      {' '}
      {stop && (
        <section className="panel object-details" aria-label={stop.type + ' details'}>
          <div className="details-sign-row">
            <BusStopFlag stop={stop} names={names} stations={stations.data} onRoutes={showBusRoutes} />
            <button aria-label={'Close ' + stop.type.toLowerCase() + ' details'} onClick={closeStop}>
              &times;
            </button>
            <IllustrationNote />
          </div>
          <dl>
            <dt>Name</dt>
            <dd>{stop.stopName ?? stop.name}</dd>
            <dt>Stop letter</dt>
            <dd>{stop.pointLetter || '—'}</dd>
            <dt>Stop ID</dt>
            <dd>{stop.id.replace(/^bus-stop:/, '')}</dd>
            <dt>Routes</dt>
            <dd>
              {stop.services
                .map((id) => names.get(id) ?? id.replace(/^bus:/, '').toUpperCase())
                .join(', ') || '—'}
            </dd>
          </dl>
        </section>
      )}
      {road && (
        <section className="panel object-details" aria-label="Road details">
          <div className="details-sign-row">
            {!outsideLondon && (
              <RoadSigns
                boroughs={signBoroughs}
                county={county}
                name={road.road.properties.name}
                postcode={signPostcode}
                locality={signLocality?.place}
              />
            )}
            <button aria-label="Close road details" onClick={closeRoad}>
              &times;
            </button>
          </div>
          <dl>
            <div>
              <dt>Name</dt>
              <dd>{road.road.properties.name}</dd>
            </div>
            {details.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </>
  );
}
