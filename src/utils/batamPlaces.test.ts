import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BATAM_PICKUP_HUBS,
  filterPlacesByZone,
  mapNominatimToBatamPins,
  resolveMapTileConfig,
  searchLocalBatamPlaces,
} from './batamPlaces.ts';

test('BATAM_PICKUP_HUBS includes key Batam airports, ports, and business districts', () => {
  assert.ok(BATAM_PICKUP_HUBS.length >= 10);
  const hangNadim = BATAM_PICKUP_HUBS.find((h) => h.id === 'hang-nadim');
  assert.ok(hangNadim);
  assert.ok(hangNadim.location.lat > 1.0 && hangNadim.location.lat < 1.2);
  assert.ok(hangNadim.location.lng > 104.0 && hangNadim.location.lng < 104.2);
});

test('searchLocalBatamPlaces finds matching hubs case-insensitively', () => {
  const harbour = searchLocalBatamPlaces('harbour bay');
  assert.ok(harbour.some((h) => h.id === 'harbour-bay'));

  const airport = searchLocalBatamPlaces('bandara');
  assert.ok(airport.some((h) => h.id === 'hang-nadim'));
});

test('filterPlacesByZone returns airport & ferry hubs for bandara and zone-specific hubs otherwise', () => {
  const ports = filterPlacesByZone('bandara');
  assert.ok(ports.some((h) => h.id === 'hang-nadim'));
  assert.ok(ports.some((h) => h.id === 'batam-centre-ferry'));

  const nagoya = filterPlacesByZone('nagoya');
  assert.ok(nagoya.length > 0);
  assert.ok(nagoya.every((h) => h.zone === 'nagoya'));
});

test('resolveMapTileConfig returns free keyless tile URLs for light, dark, and satellite views', () => {
  const lightRoad = resolveMapTileConfig('roadmap', 'light');
  const darkRoad = resolveMapTileConfig('roadmap', 'dark');
  const satellite = resolveMapTileConfig('satellite', 'light');

  assert.ok(lightRoad.url.includes('tile.openstreetmap.org'));
  assert.equal(lightRoad.className, undefined);
  assert.ok(darkRoad.url.includes('tile.openstreetmap.org'));
  assert.equal(darkRoad.className, 'nusadrive-osm-dark-tiles');
  assert.ok(satellite.url.includes('arcgisonline.com'));
});

test('mapNominatimToBatamPins filters out out-of-Batam coordinates and maps valid ones', () => {
  const mapped = mapNominatimToBatamPins([
    {
      place_id: 101,
      name: 'Mega Mall Batam',
      display_name: 'Mega Mall Batam, Batam Kota, Kepulauan Riau, Indonesia',
      lat: '1.1294',
      lon: '104.0537',
    },
    {
      place_id: 202,
      name: 'Monas Jakarta',
      display_name: 'Monas, Jakarta Pusat',
      lat: '-6.1754',
      lon: '106.8272',
    },
  ]);

  assert.equal(mapped.length, 1);
  assert.equal(mapped[0].id, 'osm-101');
  assert.equal(mapped[0].name, 'Mega Mall Batam');
  assert.equal(mapped[0].location.lat, 1.1294);
});
