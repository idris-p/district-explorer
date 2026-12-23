import { useEffect, useMemo, useRef, useState } from 'react';
import { Marker, type Map } from 'maplibre-gl';
import { areaNames, covers } from '../roads/roads';
import type { BoroughData, CountyData } from '../geography/geography';
import type { PostcodeData } from '../geography/postcodes';

export function useLiveLocation(counties?: CountyData) {
  const [first, setFirst] = useState<[number, number] | null>(null);
  const startupCounty = useMemo(
    () =>
      first ? (counties?.features.find((f) => covers(first, f.geometry))?.properties.id ?? null) : null,
    [first, counties],
  );
  const [position, setPosition] = useState<GeolocationCoordinates | null>(null);
  const [error, setError] = useState('');
  const [selected, select] = useState(false);
  const [focusRequest, setFocusRequest] = useState(0);
  const [dismissed, setDismissed] = useState(0);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    function fail(message: string) {
      if (cancelled) return;
      setError(message);
      setPosition(null);
      select(false);
    }
    const geo = navigator.geolocation;
    if (!geo?.watchPosition) {
      fail('Location requires a supported browser and a secure connection.');
      return;
    }
    try {
      const id = geo.watchPosition(
        ({ coords }) => {
          if (cancelled) return;
          setFirst((previous) => previous ?? [coords.longitude, coords.latitude]);
          setPosition(coords);
          setError('');
        },
        (e) => {
          if (cancelled) return;
          if (e.code === 1) fail('Allow location access in your browser to use live location.');
          else {
            setError('Location unavailable. Check your device settings and try again.');
          }
        },
        { enableHighAccuracy: true, timeout: 20000 },
      );
      return () => {
        cancelled = true;
        geo.clearWatch(id);
      };
    } catch {
      fail('Location access is blocked in this browser.');
    }
  }, [attempt]);
  function focusLocation() {
    setFocusRequest((n) => n + 1);
    if (error && !position) {
      setError('');
      setAttempt((n) => n + 1);
    }
  }
  const label = 'Focus on my location';
  return {
    position,
    startupCounty,
    focusRequest,
    selected,
    select,
    control: (
      <>
        <button className="reset live-focus" title={label} aria-label={label} onClick={focusLocation}>
          <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
            <g stroke="currentColor" strokeWidth="2" fill="none">
              <circle cx="12" cy="12" r="8" />
              <path d="M12 1v3m0 16v3M1 12h3m16 0h3" />
            </g>
            <circle cx="12" cy="12" r="4" fill="currentColor" />
          </svg>
        </button>
        {focusRequest > dismissed && !position && (
          <div className="location-message" role="status">
            {error || 'Finding your location…'}
            {error && (
              <button aria-label="Dismiss location error" onClick={() => setDismissed(focusRequest)}>
                ×
              </button>
            )}
          </div>
        )}
      </>
    ),
  };
}

export function LocationMarker({
  map,
  position,
  onSelect,
  focusRequest,
}: {
  focusRequest: number;
  map: Map;
  position: GeolocationCoordinates;
  onSelect: () => void;
}) {
  const handled = useRef(0);
  const marker = useRef<Marker | null>(null);
  const select = useRef(onSelect);
  useEffect(() => {
    select.current = onSelect;
  }, [onSelect]);
  useEffect(() => {
    const element = document.createElement('button');
    element.className = 'location-dot';
    element.setAttribute('aria-label', 'Current Location');
    element.title = 'Current Location';
    element.onclick = (e) => {
      e.stopPropagation();
      select.current();
    };
    marker.current = new Marker({ element });
    return () => {
      marker.current?.remove();
      marker.current = null;
    };
  }, [map]);
  useEffect(() => {
    const center: [number, number] = [position.longitude, position.latitude];
    const dot = marker.current!;
    dot.setLngLat(center);
    if (!dot.getElement().isConnected) dot.addTo(map);
    if (focusRequest !== handled.current) {
      handled.current = focusRequest;
      map.easeTo({ center, zoom: Math.max(map.getZoom(), 15) });
    }
  }, [map, position, focusRequest]);
  return null;
}

export function LocationDetails({
  position,
  boroughs,
  counties,
  postcodes,
  close,
}: {
  position: GeolocationCoordinates;
  boroughs?: BoroughData;
  counties?: CountyData;
  postcodes?: PostcodeData;
  close: () => void;
}) {
  const { longitude, latitude, accuracy } = position;
  const areas = useMemo(() => {
    const point: [number, number] = [longitude, latitude];
    return [
      ['Borough', areaNames(point, boroughs)],
      ['County', areaNames(point, counties)],
      ['Postcode district', areaNames(point, postcodes)],
    ];
  }, [longitude, latitude, boroughs, counties, postcodes]);
  return (
    <section className="panel object-details" aria-label="Current Location">
      <div className="details-sign-row">
        <h2 className="location-title">Current Location</h2>
        <button aria-label="Close location details" onClick={close}>
          ×
        </button>
      </div>
      <dl>
        {areas.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
        <dt>Latitude, longitude</dt>
        <dd>
          {latitude.toFixed(5)}, {longitude.toFixed(5)}
        </dd>
        <dt>Reported accuracy</dt>
        <dd>Within {Math.ceil(accuracy)} m</dd>
      </dl>
    </section>
  );
}
