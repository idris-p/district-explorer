import {describe,it,expect} from 'vitest';
import {parseKml} from './postcode-kml.mjs';

const polygon=(outer,inner='')=>`<Polygon><outerBoundaryIs><LinearRing><coordinates>${outer}</coordinates></LinearRing></outerBoundaryIs>${inner?`<innerBoundaryIs><LinearRing><coordinates>${inner}</coordinates></LinearRing></innerBoundaryIs>`:''}</Polygon>`;

describe('Wikipedia KML parser',()=>{
 it('keeps lettered codes, polygon holes and multipart geometry',()=>{
  const outer='0,0 4,0 4,4 0,4 0,0';
  const hole='1,1 2,1 2,2 1,2 1,1';
  const xml=`<kml><Placemark><name>EC1A</name><MultiGeometry>${polygon(outer,hole)}${polygon('5,5 6,5 6,6 5,6 5,5')}</MultiGeometry></Placemark><Placemark><name>EC0</name></Placemark></kml>`;
  const features=parseKml(xml,'EC');
  expect(features).toHaveLength(1);
  expect(features[0].properties.id).toBe('postcode:EC1A');
  expect(features[0].geometry.type).toBe('MultiPolygon');
  expect(features[0].geometry.coordinates[0]).toHaveLength(2);
 });
 it('closes open rings and ignores placemarks without valid geographic polygons',()=>{
  const xml=`<kml><Placemark><name>SE1</name>${polygon('0,0 1,0 1,1 0,1')}</Placemark><Placemark><name>SE99</name><Point/></Placemark></kml>`;
  const features=parseKml(xml,'SE');
  expect(features).toHaveLength(1);
  expect(features[0].geometry.coordinates[0][0]).toEqual(features[0].geometry.coordinates[0].at(-1));
 });
});
