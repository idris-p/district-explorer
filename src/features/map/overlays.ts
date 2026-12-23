import type { Map, LayerSpecification, FilterSpecification } from 'maplibre-gl';
const overlayOrder = [
  'county-fill',
  'county-outline',
  'postcode-fill',
  'borough-fill',
  'postcode-outline',
  'borough-outline',
  'road-hover',
  'road-selected',
  'bus-lines',
  'bus-endpoints',
  'national-rail-casing',
  'national-rail-lines',
  'tube-casing',
  'tube-lines',
  'overground-casing',
  'overground-lines',
  'mode-casing',
  'mode-lines',
  'rail-low-casing',
  'rail-high-casing',
  'rail-low-lines',
  'rail-high-lines',
  'bus-stop-points',
  'station-points',
];
export const filteredLayers = [
  'national-rail-lines',
  'national-rail-casing',
  'county-fill',
  'county-outline',
  'borough-fill',
  'borough-outline',
  'postcode-fill',
  'postcode-outline',
  'tube-casing',
  'tube-lines',
  'overground-casing',
  'overground-lines',
  'mode-casing',
  'mode-lines',
];
export function overlayFilter(key: string): FilterSpecification {
  return ['in', ['get', 'id'], ['literal', key ? key.split('|') : []]];
}
// Read the full style only when inserting an overlay that needs a label anchor.
export function overlayInserter(map: Map) {
  let label: string | null | undefined;
  return (layer: LayerSpecification) => {
    const higher = overlayOrder.slice(overlayOrder.indexOf(layer.id) + 1).find((id) => map.getLayer(id));
    if (!higher && label === undefined)
      label =
        map.getStyle().layers.find((l) => l.type === 'symbol' && l.layout?.['text-field'])?.id ?? null;
    map.addLayer(layer, higher ?? label ?? undefined);
  };
}
