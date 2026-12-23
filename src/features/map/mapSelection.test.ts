import { expect, it } from 'vitest';
import { mapSelectionKeys } from './mapSelection';
it('keeps marker order and stable route keys without filtering hidden markers into overlays', () => {
  const ids = [
    'station:b',
    'bus:9',
    'bus-stop:d',
    'tube:central',
    'station:a',
    'postcode:E1',
    'bus:2',
    'bus-stop:a',
    'E09000001',
  ];
  expect(mapSelectionKeys(ids)).toEqual({
    busIds: 'bus:2|bus:9',
    stopIds: 'bus-stop:d|bus-stop:a',
    stationIds: 'station:b|station:a',
    postcodeIds: 'postcode:E1',
    railIds: 'tube:central',
    overlayKey: 'tube:central|postcode:E1|E09000001',
  });
  expect(mapSelectionKeys([...ids, 'bus-stop:extra']).overlayKey).toBe(mapSelectionKeys(ids).overlayKey);
});
it('clears all map selections', () =>
  expect(Object.values(mapSelectionKeys([]))).toEqual(Array(6).fill('')));
