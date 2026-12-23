import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import { busStopIcon } from '../transport/busStops';
import { registerStationIcons } from '../transport/stations';
import { withoutBasemapBoundaries } from './basemap';
export function useMap() {
  const host = useRef<HTMLDivElement>(null),
    map = useRef<maplibregl.Map | null>(null);
  const [status, setStatus] = useState('Loading map…'),
    [attempt, setAttempt] = useState(0),
    [ready, setReady] = useState(false);
  const initialFit = useRef<string | null | undefined>(undefined);
  const userMoved = useRef(false);
  useEffect(() => {
    let m: maplibregl.Map;
    let observer: ResizeObserver;
    let disposed = false,
      styleLoaded = false;
    setReady(false);
    setStatus('Loading map…');
    initialFit.current = undefined;
    userMoved.current = false;
    try {
      m = new maplibregl.Map({
        container: host.current!,
        style: 'https://tiles.openfreemap.org/styles/positron',
        transformStyle: withoutBasemapBoundaries,
        center: [-0.1276, 51.5072],
        zoom: 9.5,
        dragRotate: false,
        touchPitch: false,
        pitchWithRotate: false,
        attributionControl: false,
      });
      map.current = m;
      m.on('movestart', (e) => {
        if (e.originalEvent) userMoved.current = true;
      });
      m.on('dragstart', () => m.getCanvas().classList.add('is-dragging'));
      m.on('dragend', () => m.getCanvas().classList.remove('is-dragging'));
      m.touchZoomRotate.disableRotation();
      m.keyboard.disableRotation();
      m.addControl(new maplibregl.NavigationControl({ showCompass: false }));
      m.on('error', (e) => {
        if (!disposed && !styleLoaded && !('tile' in e))
          setStatus('Map unavailable. Check your connection and retry.');
      });
      m.on('style.load', async () => {
        styleLoaded = true;
        try {
          const [icon] = await Promise.all([busStopIcon(), registerStationIcons(m, () => !disposed)]);
          if (!disposed) {
            m.addImage('bus-stop', icon, { pixelRatio: 2 });
            setReady(true);
            setStatus('');
          }
        } catch {
          if (!disposed) setStatus('Station artwork could not load. Retry map.');
        }
      });
      observer = new ResizeObserver(() => m.resize());
      observer.observe(host.current!);
    } catch {
      setStatus('This browser could not start the map. Enable WebGL or try another browser.');
    }
    return () => {
      disposed = true;
      observer?.disconnect();
      m?.remove();
      map.current = null;
    };
  }, [attempt]);
  return { map, host, status, setStatus, attempt, setAttempt, ready, initialFit, userMoved };
}
