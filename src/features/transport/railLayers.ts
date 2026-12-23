import type { LayerSpecification } from 'maplibre-gl';

export function railLayers() {
  const layers: LayerSpecification[] = [];
  for (const high of [false, true])
    for (const casing of [true, false]) {
      layers.push({
        id: 'rail-' + (high ? 'high' : 'low') + '-' + (casing ? 'casing' : 'lines'),
        type: 'line',
        source: 'rail-display',
        ...(high ? {} : { filter: ['==', ['get', 'primary'], true] as const }),
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': casing ? '#fff' : ['get', high ? 'colour' : 'blend'],
          'line-width': ['interpolate', ['linear'], ['zoom'], 8, casing ? 4 : 2, 14, casing ? 7 : 4],
          'line-offset': high ? ['interpolate', ['linear'], ['zoom'], 12, 0, 14, ['get', 'offset']] : 0,
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 12, high ? 0 : 1, 14, high ? 1 : 0],
        },
      });
    }
  return layers;
}
