import type { FeatureCollection, Point } from 'geojson';

export type BusStopType = 'Bus stop' | 'Bus stand';
export type BusStop = {
  id: string;
  name: string;
  type: BusStopType;
  stopName?: string;
  pointLetter?: string;
  towards?: string;
  serviceHours?: Record<string, 'daily' | 'weekend'>;
  coordinates: [number, number];
  services: string[];
};
export function validateBusStops(stops: BusStop[]) {
  if (
    !Array.isArray(stops) ||
    !stops.length ||
    stops.some(
      (p) =>
        !p.id.startsWith('bus-stop:') ||
        !p.name ||
        !['Bus stop', 'Bus stand'].includes(p.type) ||
        p.coordinates.length !== 2 ||
        !p.coordinates.every(Number.isFinite) ||
        !Array.isArray(p.services),
    )
  )
    throw Error('Invalid bus stops');
  return stops;
}
export function busStopMarkers(
  stops: BusStop[],
  enabled: Set<string>,
): FeatureCollection<Point, { id: string }> {
  return {
    type: 'FeatureCollection',
    features: stops
      .filter((p) => enabled.has(p.id))
      .map(({ id, coordinates }) => ({
        type: 'Feature',
        properties: { id },
        geometry: { type: 'Point', coordinates },
      })),
  };
}
export async function busStopIcon() {
  const image = new Image();
  image.src = '/icons/transport/bus_stop.svg';
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(image, 0, 0, 32, 32);
  return ctx.getImageData(0, 0, 32, 32);
}
