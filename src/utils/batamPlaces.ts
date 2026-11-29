import type { ThemeMode } from './theme.ts';

export interface BatamPlacePin {
  id: string;
  name: string;
  address: string;
  zone: 'bandara' | 'batam-centre' | 'nagoya' | 'nongsa' | 'industri';
  location: { lat: number; lng: number };
}

export type MapLayerType = 'roadmap' | 'satellite';

export interface MapTileConfig {
  url: string;
  attribution: string;
  maxZoom: number;
  subdomains?: string;
  className?: string;
}

export const BATAM_CENTER = { lat: 1.114, lng: 104.035 };
export const BATAM_DEFAULT_ZOOM = 12;

export const BATAM_PRESET_ZONES = [
  { id: 'all', label: 'Bandara & Pelabuhan', zone: 'bandara' as const },
  { id: 'batam-centre', label: 'Batam Centre', zone: 'batam-centre' as const },
  { id: 'nagoya', label: 'Nagoya & Jodoh', zone: 'nagoya' as const },
  { id: 'nongsa', label: 'Nongsa & Sekupang', zone: 'nongsa' as const },
  { id: 'industri', label: 'Batamindo & Barelang', zone: 'industri' as const },
];

export const BATAM_PICKUP_HUBS: BatamPlacePin[] = [
  {
    id: 'hang-nadim',
    name: 'Bandara Internasional Hang Nadim (BTH)',
    address: 'Jl. Hang Nadim, Batu Besar, Kec. Nongsa, Kota Batam',
    zone: 'bandara',
    location: { lat: 1.121, lng: 104.1186 },
  },
  {
    id: 'batam-centre-ferry',
    name: 'Pelabuhan Ferry Batam Centre',
    address: 'Jl. Engku Putri, Teluk Tering, Kec. Batam Kota, Kota Batam',
    zone: 'batam-centre',
    location: { lat: 1.1306, lng: 104.0548 },
  },
  {
    id: 'harbour-bay',
    name: 'Pelabuhan Ferry Harbour Bay',
    address: 'Jl. Duyung, Sungai Jodoh, Kec. Batu Ampar, Kota Batam',
    zone: 'nagoya',
    location: { lat: 1.1536, lng: 103.9986 },
  },
  {
    id: 'nagoya-hill',
    name: 'Nagoya Hill Shopping Mall',
    address: 'Jl. Teuku Umar, Lubuk Baja Kota, Kec. Lubuk Baja, Kota Batam',
    zone: 'nagoya',
    location: { lat: 1.1476, lng: 104.0124 },
  },
  {
    id: 'grand-batam',
    name: 'Grand Batam Mall',
    address: 'Jl. Pembangunan, Batu Selicin, Kec. Lubuk Baja, Kota Batam',
    zone: 'nagoya',
    location: { lat: 1.1387, lng: 104.0061 },
  },
  {
    id: 'mega-mall-bc',
    name: 'Mega Mall Batam Centre',
    address: 'Jl. Engku Putri No. 1, Belian, Kec. Batam Kota, Kota Batam',
    zone: 'batam-centre',
    location: { lat: 1.1294, lng: 104.0537 },
  },
  {
    id: 'radisson-batam',
    name: 'Hotel Radisson Golf & Convention',
    address: 'Jl. Jend. Sudirman, Sukajadi, Kec. Batam Kota, Kota Batam',
    zone: 'batam-centre',
    location: { lat: 1.1167, lng: 104.0398 },
  },
  {
    id: 'nongsa-pura',
    name: 'Pelabuhan Nongsa Pura & Resort Coast',
    address: 'Jl. Hang Lekiu, Sambau, Kec. Nongsa, Kota Batam',
    zone: 'nongsa',
    location: { lat: 1.1965, lng: 104.0956 },
  },
  {
    id: 'sekupang-ferry',
    name: 'Pelabuhan Ferry Sekupang',
    address: 'Jl. RE Martadinata, Tanjung Pinggir, Kec. Sekupang, Kota Batam',
    zone: 'nongsa',
    location: { lat: 1.1257, lng: 103.9275 },
  },
  {
    id: 'batamindo-muka-kuning',
    name: 'Kawasan Industri Batamindo (Muka Kuning)',
    address: 'Jl. S. Parman, Muka Kuning, Kec. Sei Beduk, Kota Batam',
    zone: 'industri',
    location: { lat: 1.0558, lng: 104.0338 },
  },
  {
    id: 'kabil-port',
    name: 'Kawasan Industri & Pelabuhan Kabil',
    address: 'Jl. Hang Kesturi, Kabil, Kec. Nongsa, Kota Batam',
    zone: 'industri',
    location: { lat: 1.0872, lng: 104.1325 },
  },
  {
    id: 'jembatan-barelang',
    name: 'Jembatan 1 Barelang (Tengku Fisabilillah)',
    address: 'Jl. Trans Barelang, Tembesi, Kec. Sagulung, Kota Batam',
    zone: 'industri',
    location: { lat: 0.9818, lng: 104.0419 },
  },
];

export function resolveMapTileConfig(
  mapType: MapLayerType,
  theme: ThemeMode
): MapTileConfig {
  if (mapType === 'satellite') {
    return {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      attribution: 'Citra Satelit © Esri, Maxar, Earthstar Geographics',
      maxZoom: 18,
    };
  }

  return {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '© OpenStreetMap contributors',
    maxZoom: 19,
    className: theme === 'dark' ? 'nusadrive-osm-dark-tiles' : undefined,
  };
}

export function searchLocalBatamPlaces(queryText: string): BatamPlacePin[] {
  const normalized = String(queryText || '').trim().toLowerCase();
  if (!normalized) {
    return BATAM_PICKUP_HUBS.slice(0, 6);
  }

  const tokens = normalized
    .split(/[\s,&]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  if (tokens.length === 0) {
    return BATAM_PICKUP_HUBS.slice(0, 6);
  }

  return BATAM_PICKUP_HUBS.filter((hub) => {
    const haystack = `${hub.name} ${hub.address} ${hub.zone}`.toLowerCase();
    return tokens.some((tok) => haystack.includes(tok));
  });
}

export function filterPlacesByZone(
  zone: BatamPlacePin['zone']
): BatamPlacePin[] {
  if (zone === 'bandara') {
    return BATAM_PICKUP_HUBS.filter((h) =>
      ['hang-nadim', 'batam-centre-ferry', 'harbour-bay', 'sekupang-ferry', 'nongsa-pura'].includes(h.id)
    );
  }
  return BATAM_PICKUP_HUBS.filter((h) => h.zone === zone);
}

export interface NominatimSearchResult {
  place_id: number | string;
  display_name?: string;
  name?: string;
  lat?: string;
  lon?: string;
}

export function mapNominatimToBatamPins(
  rows: NominatimSearchResult[]
): BatamPlacePin[] {
  if (!Array.isArray(rows)) return [];
  const pins: BatamPlacePin[] = [];

  for (const row of rows) {
    const lat = Number(row.lat);
    const lng = Number(row.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    // Keep strictly within greater Batam / Barelang coordinates
    if (lat < 0.75 || lat > 1.35 || lng < 103.8 || lng > 104.35) continue;

    const fullDisplay = String(row.display_name || '').trim();
    const parts = fullDisplay.split(',').map((s) => s.trim()).filter(Boolean);
    const title = String(row.name || parts[0] || 'Lokasi Batam').trim();
    const address = parts.slice(1, 4).join(', ') || 'Kota Batam, Kepulauan Riau';

    pins.push({
      id: `osm-${row.place_id}`,
      name: title,
      address,
      zone: 'batam-centre',
      location: { lat, lng },
    });
  }

  return pins;
}
