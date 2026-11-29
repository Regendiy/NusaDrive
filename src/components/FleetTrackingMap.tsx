import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Compass,
  Gauge,
  Minus,
  Navigation,
  Plus,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import type { Vehicle } from '../types';
import type { ThemeMode } from '../utils/theme';
import {
  BATAM_CENTER,
  BATAM_DEFAULT_ZOOM,
  type MapLayerType,
  resolveMapTileConfig,
} from '../utils/batamPlaces';

interface FleetTrackingMapProps {
  vehicles: Vehicle[];
  theme: ThemeMode;
  title?: string;
  subtitle?: string;
  canSimulatePing?: boolean;
  onSimulateVehiclePing?: (vehicleId: number, requestedStatus?: string) => Promise<void>;
}

function createVehiclePinIcon(isSelected: boolean, isMoving: boolean): L.DivIcon {
  const fill = isSelected ? '#1d4ed8' : isMoving ? '#15803d' : '#0f172a';
  const stroke = isSelected ? '#1e3a8a' : isMoving ? '#14532d' : '#334155';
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

function buildVehiclePopupElement(
  vehicle: Vehicle,
  canSimulatePing: boolean,
  simulatingId: number | null,
  onPing: (id: number, status?: string) => Promise<void>
): HTMLElement {
  const isMoving = vehicle.trackingStatus === 'en_route';
  const wrapper = document.createElement('div');
  wrapper.className = 'p-1 min-w-[210px] max-w-[250px] space-y-2';

  const header = document.createElement('div');
  const titleEl = document.createElement('p');
  titleEl.className = 'font-display text-sm font-bold leading-snug text-slate-900 dark:text-slate-100';
  titleEl.textContent = vehicle.name;

  const subEl = document.createElement('p');
  subEl.className = 'font-mono text-[11px] text-slate-600 dark:text-slate-400 mt-0.5';
  subEl.textContent = `${vehicle.plateNumber} · ${vehicle.ownerName || 'Mitra Batam'}`;
  header.appendChild(titleEl);
  header.appendChild(subEl);

  const infoBox = document.createElement('div');
  infoBox.className = 'text-xs text-slate-700 dark:text-slate-300 space-y-0.5';

  const locLine = document.createElement('p');
  locLine.textContent = `Lokasi: ${vehicle.trackingLocationLabel || 'Pool Batam Centre'}`;

  const statusLine = document.createElement('p');
  statusLine.className = 'font-mono tabular-nums';
  statusLine.textContent = isMoving
    ? `Status: Bergerak (${vehicle.currentSpeedKmh || 0} km/j)`
    : 'Status: Parkir / Standby';

  infoBox.appendChild(locLine);
  infoBox.appendChild(statusLine);

  wrapper.appendChild(header);
  wrapper.appendChild(infoBox);

  if (canSimulatePing) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.disabled = simulatingId === vehicle.id;
    btn.className =
      'w-full px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors cursor-pointer disabled:opacity-60';
    btn.textContent =
      simulatingId === vehicle.id ? 'Memperbarui GPS...' : 'Simulasi Pergerakan GPS';
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      void onPing(vehicle.id);
    });
    wrapper.appendChild(btn);
  }

  return wrapper;
}

export function FleetTrackingMap({
  vehicles,
  theme,
  title = 'Pelacakan GPS Armada Real-Time Batam',
  subtitle = 'Pantau posisi terkini unit di jalan raya, kecepatan, serta lokasi parkir resmi di seluruh koridor Kota Batam.',
  canSimulatePing = false,
  onSimulateVehiclePing,
}: FleetTrackingMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const markerMapRef = useRef<Map<number, L.Marker>>(new Map());
  const pendingPopupVehicleIdRef = useRef<number | null>(null);

  const [statusFilter, setStatusFilter] = useState<'all' | 'en_route' | 'parked'>('all');
  const [selectedId, setSelectedId] = useState<number | null>(vehicles[0]?.id ?? null);
  const [simulatingId, setSimulatingId] = useState<number | null>(null);
  const [zoom, setZoom] = useState(BATAM_DEFAULT_ZOOM);
  const [mapTypeId, setMapTypeId] = useState<MapLayerType>('roadmap');

  const filteredVehicles = useMemo(() => {
    if (statusFilter === 'all') return vehicles;
    if (statusFilter === 'en_route') {
      return vehicles.filter((v) => v.trackingStatus === 'en_route');
    }
    return vehicles.filter((v) => v.trackingStatus !== 'en_route');
  }, [vehicles, statusFilter]);

  useEffect(() => {
    if (filteredVehicles.length > 0 && !filteredVehicles.some((v) => v.id === selectedId)) {
      setSelectedId(filteredVehicles[0].id);
    }
  }, [filteredVehicles, selectedId]);

  const handlePing = useCallback(
    async (vehicleId: number, requestedStatus?: string) => {
      if (!onSimulateVehiclePing) return;
      setSimulatingId(vehicleId);
      try {
        await onSimulateVehiclePing(vehicleId, requestedStatus);
      } finally {
        setSimulatingId(null);
      }
    },
    [onSimulateVehiclePing]
  );

  // Initialize Leaflet tracking map once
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

  // Sync map tiles with theme and layer selector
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

  // Sync live vehicle markers
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layerGroup = markerLayerRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();
    markerMapRef.current.clear();

    filteredVehicles.forEach((v) => {
      const lat = Number(v.currentLat) || 1.1286;
      const lng = Number(v.currentLng) || 104.0539;
      const isSelected = selectedId === v.id;
      const isMoving = v.trackingStatus === 'en_route';

      const marker = L.marker([lat, lng], {
        icon: createVehiclePinIcon(isSelected, isMoving),
        title: `${v.name} (${v.plateNumber})`,
      });

      marker.bindPopup(
        () => buildVehiclePopupElement(v, canSimulatePing, simulatingId, handlePing),
        { maxWidth: 270 }
      );

      marker.on('click', () => {
        pendingPopupVehicleIdRef.current = v.id;
        setSelectedId(v.id);
      });

      marker.addTo(layerGroup);
      markerMapRef.current.set(v.id, marker);
    });

    if (pendingPopupVehicleIdRef.current !== null) {
      const targetMarker = markerMapRef.current.get(pendingPopupVehicleIdRef.current);
      if (targetMarker) {
        targetMarker.openPopup();
      }
      pendingPopupVehicleIdRef.current = null;
    }
  }, [filteredVehicles, selectedId, canSimulatePing, simulatingId, handlePing]);

  const focusVehicle = useCallback((v: Vehicle) => {
    pendingPopupVehicleIdRef.current = v.id;
    setSelectedId(v.id);
    const lat = Number(v.currentLat) || BATAM_CENTER.lat;
    const lng = Number(v.currentLng) || BATAM_CENTER.lng;
    const map = mapInstanceRef.current;
    if (map) {
      map.setView([lat, lng], 14, { animate: true });
      setZoom(14);
    }
  }, []);

  return (
    <div
      data-testid="fleet-tracking-section"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-blue-700 dark:text-blue-400 flex items-center gap-1.5">
            <Navigation className="w-3.5 h-3.5" />
            <span>Telemetri GPS Armada</span>
          </p>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">
            {title}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{subtitle}</p>
        </div>

        <div
          role="group"
          aria-label="Filter status pelacakan GPS"
          className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start"
        >
          {[
            { id: 'all' as const, label: `Semua (${vehicles.length})` },
            {
              id: 'en_route' as const,
              label: `Sedang Jalan (${vehicles.filter((v) => v.trackingStatus === 'en_route').length})`,
            },
            {
              id: 'parked' as const,
              label: `Standby (${vehicles.filter((v) => v.trackingStatus !== 'en_route').length})`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Live Telemetry Unit List */}
        <div className="lg:col-span-4 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-slate-50/50 dark:bg-slate-950/60 flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
            <span>Daftar Unit Terlacak</span>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {filteredVehicles.length} unit
            </span>
          </div>

          {filteredVehicles.length === 0 ? (
            <div className="p-6 text-xs text-slate-500 dark:text-slate-400 text-center">
              Tidak ada unit pada status pelacakan ini.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[420px] overflow-y-auto">
              {filteredVehicles.map((v) => {
                const isSelected = selectedId === v.id;
                const isMoving = v.trackingStatus === 'en_route';
                const latNum = Number(v.currentLat) || 1.1286;
                const lngNum = Number(v.currentLng) || 104.0539;

                return (
                  <div
                    key={v.id}
                    className={`p-3.5 transition-colors ${
                      isSelected
                        ? 'bg-blue-50/75 dark:bg-blue-950/40'
                        : 'hover:bg-white dark:hover:bg-slate-900'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => focusVehicle(v)}
                      className="w-full text-left space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {v.name}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-medium shrink-0 ${
                            isMoving
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              isMoving ? 'bg-emerald-600' : 'bg-slate-400'
                            }`}
                          />
                          <span>{isMoving ? 'Bergerak' : 'Standby'}</span>
                        </span>
                      </div>
                      <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {v.plateNumber} · {v.trackingLocationLabel || 'Pool Batam Centre'}
                      </p>
                      <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Gauge className="w-3 h-3" />
                          <span>{v.currentSpeedKmh || 0} km/j</span>
                        </span>
                        <span>
                          {latNum.toFixed(4)}, {lngNum.toFixed(4)}
                        </span>
                      </div>
                    </button>

                    {canSimulatePing && (
                      <div className="mt-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          disabled={simulatingId === v.id}
                          onClick={() => handlePing(v.id)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline disabled:opacity-50"
                        >
                          <RefreshCw
                            className={`w-3 h-3 ${simulatingId === v.id ? 'animate-spin' : ''}`}
                          />
                          <span>
                            {simulatingId === v.id ? 'Mengirim ping...' : 'Update Rute Batam'}
                          </span>
                        </button>
                        {isMoving && (
                          <button
                            type="button"
                            disabled={simulatingId === v.id}
                            onClick={() => handlePing(v.id, 'parked')}
                            className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                          >
                            Set Parkir
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Interactive Leaflet Map Canvas */}
        <div className="lg:col-span-8 relative">
          <div
            data-testid="fleet-tracking-map"
            className="isolate z-0 w-full h-[440px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 relative"
          >
            <div ref={mapContainerRef} className="w-full h-full" />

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
            </div>

            <div className="absolute bottom-8 right-3 z-[401] flex flex-col gap-1.5">
              <button
                type="button"
                aria-label="Perbesar peta pelacakan"
                onClick={() => {
                  const map = mapInstanceRef.current;
                  if (!map) return;
                  const next = Math.min(18, Math.round(map.getZoom()) + 1);
                  map.setZoom(next);
                  setZoom(next);
                }}
                className="w-10 h-10 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg shadow-sm flex items-center justify-center text-slate-800 dark:text-slate-100"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Perkecil peta pelacakan"
                onClick={() => {
                  const map = mapInstanceRef.current;
                  if (!map) return;
                  const next = Math.max(10, Math.round(map.getZoom()) - 1);
                  map.setZoom(next);
                  setZoom(next);
                }}
                className="w-10 h-10 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg shadow-sm flex items-center justify-center text-slate-800 dark:text-slate-100"
              >
                <Minus className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Pusatkan peta pelacakan Batam"
                onClick={() => {
                  const map = mapInstanceRef.current;
                  setZoom(BATAM_DEFAULT_ZOOM);
                  map?.setView([BATAM_CENTER.lat, BATAM_CENTER.lng], BATAM_DEFAULT_ZOOM, {
                    animate: true,
                  });
                }}
                className="w-10 h-10 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg shadow-sm flex items-center justify-center text-blue-700 dark:text-blue-400"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
              <span>Pin hijau: unit sedang berjalan · Pin hitam/biru: unit standby/terpilih</span>
            </span>
            <span className="font-mono text-[11px] tabular-nums">
              Zoom {Math.round(zoom)}x · Pulau Batam
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
