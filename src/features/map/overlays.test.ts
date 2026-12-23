import { it, expect, vi } from 'vitest';
import type { Map } from 'maplibre-gl';
import { overlayInserter, overlayFilter } from './overlays';
it('inserts overlays below labels and respects existing overlay order without repeated style reads', () => {
  const getStyle = vi.fn(() => ({
    layers: [{ id: 'labels', type: 'symbol', layout: { 'text-field': 'name' } }],
  }));
  const addLayer = vi.fn();
  const insert = overlayInserter({
    getStyle,
    addLayer,
    getLayer: (id: string) => id === 'bus-lines',
  } as unknown as Map);
  insert({ id: 'road-hover', type: 'line', source: 'roads' });
  expect(addLayer.mock.calls[0][1]).toBe('bus-lines');
  expect(getStyle).not.toHaveBeenCalled();
  insert({ id: 'station-points', type: 'symbol', source: 'stations' });
  insert({ id: 'bus-stop-points', type: 'symbol', source: 'stops' });
  expect(getStyle).toHaveBeenCalledTimes(1);
  expect(addLayer.mock.calls[1][1]).toBe('labels');
  expect(overlayFilter('')).toEqual(['in', ['get', 'id'], ['literal', []]]);
});
