import type { TransformStyleFunction } from 'maplibre-gl';

// Filter before the style is committed, so administrative lines never flash
// underneath our selectable borough overlays. Also applies on map retries.
export const withoutBasemapBoundaries: TransformStyleFunction = (_previous, style) => ({
  ...style,
  layers: style.layers.filter(
    (layer) => !('source-layer' in layer && layer['source-layer'] === 'boundary'),
  ),
});
