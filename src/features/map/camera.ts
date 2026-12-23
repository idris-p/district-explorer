import type { Map } from 'maplibre-gl';
import type { ComponentProps } from 'react';
import type MapView from './MapView';
import { bounds, londonBoroughs } from '../geography/geography';
type CameraData = Pick<
  ComponentProps<typeof MapView>,
  | 'stops'
  | 'stations'
  | 'counties'
  | 'overground'
  | 'modes'
  | 'underground'
  | 'postcodes'
  | 'data'
  | 'rail'
  | 'buses'
>;
export function fitObject(
  m: Map,
  id: string | null,
  {
    stops,
    stations,
    counties,
    overground,
    modes,
    underground,
    postcodes,
    data,
    rail,
    buses,
  }: CameraData,
) {
  if (id?.startsWith('station:') || id?.startsWith('bus-stop:')) {
    const point = id.startsWith('bus-stop:')
      ? stops?.find((p) => p.id === id)?.coordinates
      : stations?.features.find((f) => f.properties.id === id)?.geometry.coordinates;
    if (point)
      m.easeTo({
        center: [point[0], point[1]],
        zoom: 16,
        duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 450,
      });
    return;
  }
  const features = id
    ? (id.startsWith('county:')
        ? counties?.features
        : id.startsWith('overground:')
          ? overground?.features
          : id.startsWith('tfl:')
            ? modes?.features
            : id.startsWith('tube:')
              ? underground?.features
              : id.startsWith('postcode:')
                ? postcodes?.features
                : data?.features
      )?.filter((f) => f.properties.id === id)
    : data
      ? londonBoroughs(data)
      : undefined;
  const indexedBounds = id?.startsWith('national-rail:')
    ? rail?.find((o) => o.id === id)?.bounds
    : id?.startsWith('bus:')
      ? buses?.find((route) => route.id === id)?.bounds
      : undefined;
  m.fitBounds(indexedBounds ?? (features?.length ? bounds({ features }) : [-0.51, 51.28, 0.34, 51.7]), {
    padding: 40,
    duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 500,
  });
}
