import { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Compass,
  MapPin,
  Minus,
  Navigation,
  Plus,
  RotateCcw,
  Search,
} from 'lucide-react';
import type { ThemeMode } from '../utils/theme';
import {
  BATAM_CENTER,
  BATAM_DEFAULT_ZOOM,
  BATAM_PICKUP_HUBS,
  BATAM_PRESET_ZONES,
  type BatamPlacePin,
  filterPlacesByZone,
  type MapLayerType,
  mapNominatimToBatamPins,
  type NominatimSearchResult,
  resolveMapTileConfig,
  searchLocalBatamPlaces,
} from '../utils/batamPlaces';

interface BatamPickupMapProps {
  theme: ThemeMode;
  selectedLocation?: string;
  onSelectPickupLocation: (locationName: string) => void;
}

function createPinIcon(isSelected: boolean): L.DivIcon {
  const fill = isSelected ? '#1d4ed8' : '#0f172a';
  const stroke = isSelected ? '#1e3a8a' : '#334155';
  const size = isSelected ? 34 : 28;
  const height = Math.round(size * 1.25);

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${height}" viewBox="0 0 28 36" fill="none">
      <path d="M14 1C6.82 1 1 6.82 1 14c0 9.6 11.4 20.1 12.2 20.8a1.2 1.2 0 0 0 1.6 0C15.6 34.1 27 23.6 27 14 27 6.82 21.18 1 14 1Z" fill="${fill}" stroke="${stroke}" stroke-width="1.8"/>
      <circle cx="14" cy="13.5" r="4.8" fill="#ffffff"/>
    </svg>
  `.trim();

  return L.divIcon({
    html: svg,
    className: 'nusadrive-leaflet-pin',
    iconSize: [size, height],
    iconAnchor: [size / 2, height - 2],
    popupAnchor: [0, -(height - 4)],
  });
}

function buildPlacePopupElement(
  place: BatamPlacePin,
  onApplyPickup: (place: BatamPlacePin) => void
): HTMLElement {
  const wrapper = document.createElement('div');
  wrapper.className = 'p-1 min-w-[200px] max-w-[240px] space-y-2';

  const titleEl = document.createElement('p');
  titleEl.className = 'font-display text-sm font-bold leading-snug text-slate-900 dark:text-slate-100';
  titleEl.textContent = place.name;

  const addressEl = document.createElement('p');
  addressEl.className = 'text-xs text-slate-600 dark:text-slate-300 leading-relaxed';
  addressEl.textContent = place.address;

  const buttonEl = document.createElement('button');
  buttonEl.type = 'button';
  buttonEl.className =
    'w-full px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors cursor-pointer';
  buttonEl.textContent = 'Pilih sebagai Titik Jemput';
  buttonEl.addEventListener('click', (ev) => {
    ev.stopPropagation();
    onApplyPickup(place);
  });

  wrapper.appendChild(titleEl);
  wrapper.appendChild(addressEl);
  wrapper.appendChild(buttonEl);
  return wrapper;
}

export function BatamPickupMap({
  theme,
  selectedLocation,
  onSelectPickupLocation,
}: BatamPickupMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const markerMapRef = useRef<Map<string, L.Marker>>(new Map());
  const pendingPopupPlaceIdRef = useRef<string | null>(null);

  const [zoom, setZoom] = useState(BATAM_DEFAULT_ZOOM);
  const [mapTypeId, setMapTypeId] = useState<MapLayerType>('roadmap');
  const [searchQuery, setSearchQuery] = useState('');
  const [places, setPlaces] = useState<BatamPlacePin[]>(() => BATAM_PICKUP_HUBS.slice(0, 6));
  const [activePlaceId, setActivePlaceId] = useState<string | null>(BATAM_PICKUP_HUBS[0].id);
  const [searching, setSearching] = useState(false);
  const [searchHint, setSearchHint] = useState<string | null>(null);

  const handleApplyPickup = useCallback(
    (place: BatamPlacePin) => {
      onSelectPickupLocation(`${place.name} — Batam`);
    },
    [onSelectPickupLocation]
  );

  // Initialize Leaflet map once
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapInstanceRef.current) return;

    const map = L.map(container, {
      center: [BATAM_CENTER.lat, BATAM_CENTER.lng],
      zoom: BATAM_DEFAULT_ZOOM,
      minZoom: 10,
      maxZoom: 18,
      zoomControl: false,
      attributionControl: true,
    });

    const markersGroup = L.layerGroup().addTo(map);

    map.on('zoomend', () => {
      setZoom(map.getZoom());
    });

    mapInstanceRef.current = map;
    markerLayerRef.current = markersGroup;

    return () => {
      markerMapRef.current.clear();
      map.remove();
      mapInstanceRef.current = null;
      tileLayerRef.current = null;
      markerLayerRef.current = null;
    };
  }, []);

  // Sync map tile layer whenever Light/Dark theme or Roadmap/Satellite mode changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }

    const tileConfig = resolveMapTileConfig(mapTypeId, theme);
    const layer = L.tileLayer(tileConfig.url, {
      attribution: tileConfig.attribution,
      maxZoom: tileConfig.maxZoom,
      ...(tileConfig.subdomains ? { subdomains: tileConfig.subdomains } : {}),
      ...(tileConfig.className ? { className: tileConfig.className } : {}),
    });
    layer.addTo(map);
    tileLayerRef.current = layer;
  }, [mapTypeId, theme]);

  // Render place markers & popups whenever places or activePlaceId updates
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layerGroup = markerLayerRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();
    markerMapRef.current.clear();

    places.forEach((place) => {
      const isSelected = activePlaceId === place.id;
      const marker = L.marker([place.location.lat, place.location.lng], {
        icon: createPinIcon(isSelected),
        title: place.name,
      });

      marker.bindPopup(() => buildPlacePopupElement(place, handleApplyPickup), {
        maxWidth: 260,
      });

      marker.on('click', () => {
        pendingPopupPlaceIdRef.current = place.id;
        setActivePlaceId(place.id);
      });

      marker.addTo(layerGroup);
      markerMapRef.current.set(place.id, marker);
    });

    if (pendingPopupPlaceIdRef.current) {
      const targetMarker = markerMapRef.current.get(pendingPopupPlaceIdRef.current);
      if (targetMarker) {
        targetMarker.openPopup();
      }
      pendingPopupPlaceIdRef.current = null;
    }
  }, [places, activePlaceId, handleApplyPickup]);

  const handleFocusPlace = useCallback((place: BatamPlacePin) => {
    pendingPopupPlaceIdRef.current = place.id;
    setActivePlaceId(place.id);
    const map = mapInstanceRef.current;
    if (map) {
      map.setView([place.location.lat, place.location.lng], 14, { animate: true });
      setZoom(14);
    }
  }, []);

  const handleZonePreset = (zone: BatamPlacePin['zone'], label: string) => {
    setSearchQuery(label);
    setSearchHint(null);
    const matched = filterPlacesByZone(zone);
    setPlaces(matched);
    if (matched.length > 0) {
      const first = matched[0];
      setActivePlaceId(first.id);
      const map = mapInstanceRef.current;
      if (map) {
        const bounds = L.latLngBounds(matched.map((m) => [m.location.lat, m.location.lng]));
        if (matched.length === 1) {
          map.setView([first.location.lat, first.location.lng], 14, { animate: true });
        } else {
          map.fitBounds(bounds.pad(0.25), { maxZoom: 14, animate: true });
        }
      }
    }
  };

  const runPlaceSearch = async (queryText: string) => {
    const trimmed = queryText.trim();
    if (!trimmed) {
      setPlaces(BATAM_PICKUP_HUBS.slice(0, 6));
      setSearchHint(null);
      return;
    }

    setSearching(true);
    setSearchHint(null);

    const localMatches = searchLocalBatamPlaces(trimmed);

    try {
      const url = new URL('https://nominatim.openstreetmap.org/search');
      url.searchParams.set('q', `${trimmed} Batam`);
      url.searchParams.set('format', 'json');
      url.searchParams.set('limit', '6');
      url.searchParams.set('bounded', '1');
      url.searchParams.set('viewbox', '103.85,1.25,104.25,0.90');

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);
      const response = await fetch(url.toString(), {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      let osmMatches: BatamPlacePin[] = [];
      if (response.ok) {
        const data = (await response.json()) as NominatimSearchResult[];
        osmMatches = mapNominatimToBatamPins(data);
      }

      const combined: BatamPlacePin[] = [...localMatches];
      for (const item of osmMatches) {
        const duplicate = combined.some(
          (existing) =>
            Math.abs(existing.location.lat - item.location.lat) < 0.002 &&
            Math.abs(existing.location.lng - item.location.lng) < 0.002
        );
        if (!duplicate) {
          combined.push(item);
        }
      }

      if (combined.length > 0) {
        const sliced = combined.slice(0, 8);
        setPlaces(sliced);
        const first = sliced[0];
        setActivePlaceId(first.id);
        mapInstanceRef.current?.setView([first.location.lat, first.location.lng], 14, {
          animate: true,
        });
      } else {
        setPlaces([]);
        setSearchHint('Lokasi tidak ditemukan di wilayah Batam. Coba kata kunci lain atau pilih area cepat.');
      }
    } catch {
      if (localMatches.length > 0) {
        setPlaces(localMatches);
        const first = localMatches[0];
        setActivePlaceId(first.id);
        mapInstanceRef.current?.setView([first.location.lat, first.location.lng], 14, {
          animate: true,
        });
      } else {
        setPlaces(BATAM_PICKUP_HUBS.slice(0, 6));
        setSearchHint('Menampilkan titik jemput utama Batam.');
      }
    } finally {
      setSearching(false);
    }
  };

  const handleZoomIn = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const next = Math.min(18, Math.round(map.getZoom()) + 1);
    map.setZoom(next);
    setZoom(next);
  };

  const handleZoomOut = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const next = Math.max(10, Math.round(map.getZoom()) - 1);
    map.setZoom(next);
    setZoom(next);
  };

  const handleResetCenter = () => {
    const map = mapInstanceRef.current;
    setZoom(BATAM_DEFAULT_ZOOM);
    if (map) {
      map.setView([BATAM_CENTER.lat, BATAM_CENTER.lng], BATAM_DEFAULT_ZOOM, { animate: true });
    }
  };

  return (
    <section
      id="peta-batam"
      className="scroll-mt-20 py-14 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 transition-colors"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-blue-700 dark:text-blue-400 flex items-center gap-1.5">
              <Navigation className="w-3.5 h-3.5" />
              <span>Jangkauan Layanan Pulau Batam</span>
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance mt-1">
              Peta Interaktif Titik Pengambilan Batam
            </h2>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-xl">
            Tersedia layanan antar-jemput armada ke Bandara Hang Nadim, terminal ferry internasional, kawasan bisnis Nagoya, hingga area industri Batamindo dan Kabil.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Interactive Place Finder & Batam Hub Selector */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4 transition-colors">
            <div className="space-y-4">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Cari Lokasi Pengambilan di Batam
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                  Geser peta untuk menjelajahi area Batam, gunakan tombol zoom, atau pilih pelabuhan, bandara, hotel, dan kawasan industri.
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runPlaceSearch(searchQuery);
                }}
                className="flex gap-2"
              >
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    aria-label="Cari lokasi jemput di Batam"
                    placeholder="Contoh: Harbour Bay, Nagoya..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-700 dark:focus:ring-blue-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={searching}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  {searching ? 'Mencari...' : 'Cari'}
                </button>
              </form>

              {/* Interactive Zone Presets */}
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Area cepat Batam">
                {BATAM_PRESET_ZONES.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleZonePreset(preset.zone, preset.label)}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {searchHint && (
                <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 rounded-lg p-3">
                  {searchHint}
                </p>
              )}

              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg max-h-[230px] overflow-y-auto">
                {searching && places.length === 0 && (
                  <div className="p-4 text-xs text-slate-500 dark:text-slate-400">
                    Memuat titik lokasi Batam...
                  </div>
                )}

                {!searching && places.length === 0 && !searchHint && (
                  <div className="p-4 text-xs text-slate-500 dark:text-slate-400">
                    Ketik nama tempat di Batam atau pilih area cepat di atas untuk melihat titik jemput pada peta.
                  </div>
                )}

                {places.map((place) => {
                  const selected = activePlaceId === place.id;
                  return (
                    <div
                      key={place.id}
                      className={`p-3 transition-colors ${
                        selected
                          ? 'bg-blue-50/70 dark:bg-blue-950/50'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-900'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleFocusPlace(place)}
                        className="w-full text-left flex items-start gap-2.5"
                      >
                        <MapPin
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            selected
                              ? 'text-blue-700 dark:text-blue-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {place.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                            {place.address}
                          </p>
                        </div>
                      </button>
                      <div className="mt-2 pl-6 flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
                          {place.location.lat.toFixed(4)}, {place.location.lng.toFixed(4)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleApplyPickup(place)}
                          className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:text-blue-900 dark:hover:text-blue-300 whitespace-nowrap"
                        >
                          Pilih Lokasi
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {selectedLocation && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400">Titik Jemput Aktif:</span>
                <span className="font-semibold text-blue-700 dark:text-blue-400 truncate max-w-[190px]">
                  {selectedLocation}
                </span>
              </div>
            )}
          </div>

          {/* Right Interactive OpenStreetMap / Leaflet Map Surface */}
          <div className="lg:col-span-8 relative">
            <div
              data-testid="batam-interactive-map"
              className="isolate z-0 w-full h-[420px] sm:h-[480px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 relative"
            >
              <div ref={mapContainerRef} className="w-full h-full" />

              {/* Top-Left Map Type & Zoom Status Bar */}
              <div className="absolute top-3 left-3 z-[401] flex items-center gap-1.5 bg-white/95 dark:bg-slate-900/95 backdrop-blur border border-slate-200 dark:border-slate-700 rounded-lg p-1 shadow-sm">
                <button
                  type="button"
                  onClick={() => setMapTypeId('roadmap')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    mapTypeId === 'roadmap'
                      ? 'bg-slate-900 dark:bg-blue-600 text-white'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  Peta Jalan
                </button>
                <button
                  type="button"
                  onClick={() => setMapTypeId('satellite')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    mapTypeId === 'satellite'
                      ? 'bg-slate-900 dark:bg-blue-600 text-white'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  Satelit
                </button>
                <span className="px-2 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums border-l border-slate-200 dark:border-slate-700">
                  Zoom {Math.round(zoom)}x
                </span>
              </div>

              {/* Bottom-Right Custom Zoom In / Zoom Out / Reset Batam Controls */}
              <div
                role="group"
                aria-label="Kontrol zoom dan navigasi peta Batam"
                className="absolute bottom-8 right-3 z-[401] flex flex-col gap-1.5"
              >
                <button
                  type="button"
                  aria-label="Perbesar peta"
                  onClick={handleZoomIn}
                  className="w-10 h-10 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg shadow-sm flex items-center justify-center text-slate-800 dark:text-slate-100 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Perkecil peta"
                  onClick={handleZoomOut}
                  className="w-10 h-10 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg shadow-sm flex items-center justify-center text-slate-800 dark:text-slate-100 transition-colors"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Pusatkan peta ke Batam"
                  title="Pusatkan peta ke Batam"
                  onClick={handleResetCenter}
                  className="w-10 h-10 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg shadow-sm flex items-center justify-center text-blue-700 dark:text-blue-400 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
                <span>
                  Peta OpenStreetMap aktif tanpa kunci API · Klik pin atau geser peta untuk menjelajah Batam
                </span>
              </div>
              <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                1.1140° N, 104.0350° E · Kota Batam
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
