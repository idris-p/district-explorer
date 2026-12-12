import {expect,it} from 'vitest';
import {validateStyleMin} from '@maplibre/maplibre-gl-style-spec';
import {railLayers} from './railLayers';

it('accepts every layer used in the rail zoom transition',()=>{
 const layers=railLayers();
 expect(layers).toHaveLength(4);
 expect(validateStyleMin({version:8,sources:{'rail-display':{
  type:'geojson',data:{type:'FeatureCollection',features:[]}
 }},layers})).toEqual([]);
});
