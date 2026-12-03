'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface GisAssetPin {
  id: string;
  name: string;
  type: 'water' | 'energy' | 'irrigation' | 'health' | 'roads';
  status: 'operational' | 'warning' | 'outage';
  scheme: string;
  village: string;
  district: string;
  lat: number;
  lng: number;
  activeTicketId?: string;
  reportedDaysAgo?: number;
}

const DEFAULT_PINS: GisAssetPin[] = [
  {
    id: 'OHT-03',
    name: 'Overhead Tank Valve #3',
    type: 'water',
    status: 'outage',
    scheme: 'Jal Jeevan Mission (JJM)',
    village: 'Vemulawada Rural, Ward 01',
    district: 'Rajanna Sircilla',
    lat: 18.4691,
    lng: 78.8672,
    activeTicketId: 'GD-CIV-22535',
    reportedDaysAgo: 1,
  },
  {
    id: 'TX-112',
    name: '25 kVA Distribution Transformer',
    type: 'energy',
    status: 'warning',
    scheme: 'PM-KUSUM Feeder Solarization',
    village: 'Mustabad, Ward 02',
    district: 'Rajanna Sircilla',
    lat: 18.3951,
    lng: 78.7902,
    activeTicketId: 'GD-CIV-58291',
    reportedDaysAgo: 2,
  },
  {
    id: 'BW-704',
    name: 'Dual-Pump Borewell Standpost',
    type: 'water',
    status: 'outage',
    scheme: 'Jal Jeevan Mission (JJM)',
    village: 'Konaraopet, Ward 03',
    district: 'Rajanna Sircilla',
    lat: 18.4865,
    lng: 78.7652,
    reportedDaysAgo: 1,
  },
  {
    id: 'PHC-601',
    name: 'Gollapalli Sub-Center ILR Cold Chain',
    type: 'health',
    status: 'warning',
    scheme: 'National Health Mission (NHM)',
    village: 'Gollapalli, Ward 06',
    district: 'Rajanna Sircilla',
    lat: 18.4921,
    lng: 78.9022,
    reportedDaysAgo: 1,
  },
  {
    id: 'SG-405',
    name: 'Canal Distributary Sluice Gate #04',
    type: 'irrigation',
    status: 'operational',
    scheme: 'State Irrigation Ayacut Fund',
    village: 'Rampur Panchayat, Ward 04',
    district: 'Jagtial',
    lat: 18.61452,
    lng: 78.79123,
  },
];

function mapGrievanceCategory(raw?: string): GisAssetPin['type'] {
  const value = (raw || '').toLowerCase();
  if (value.includes('energy') || value.includes('power') || value.includes('solar')) return 'energy';
  if (value.includes('irrig')) return 'irrigation';
  if (value.includes('health') || value.includes('phc')) return 'health';
  if (value.includes('road')) return 'roads';
  return 'water';
}

function mapGrievanceStatus(raw?: string): GisAssetPin['status'] {
  const value = (raw || '').toLowerCase();
  if (value === 'resolved') return 'operational';
  if (value === 'dispatched' || value === 'work_order_issued') return 'warning';
  return 'outage';
}

function isValidIndiaCoordinate(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= 6 && lat <= 37 && lng >= 68 && lng <= 98;
}

interface RuralGisMapProps {
  onSelectAsset?: (asset: GisAssetPin) => void;
  selectedAssetId?: string;
  height?: number;
}

export function RuralGisMap({
  onSelectAsset,
  selectedAssetId,
  height = 420,
}: RuralGisMapProps) {
  const [sectorFilter, setSectorFilter] = useState<'all' | 'water' | 'energy' | 'irrigation' | 'health' | 'roads'>('all');
  const [pins, setPins] = useState<GisAssetPin[]>(DEFAULT_PINS);
  const [isLiveSynced, setIsLiveSynced] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activePin, setActivePin] = useState<GisAssetPin | null>(() => {
    if (selectedAssetId) {
      return DEFAULT_PINS.find((p) => p.id === selectedAssetId) || null;
    }
    return null;
  });

  const [mapReady, setMapReady] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<import('leaflet').Map | null>(null);
  const markersLayerRef = useRef<import('leaflet').LayerGroup | null>(null);
  const shouldFitBoundsRef = useRef(true);
  const hasSyncedLiveRef = useRef(false);
  const prevSectorFilterRef = useRef(sectorFilter);

  const loadLivePins = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch('/api/grievances?size=100');
      if (!res.ok) return;
      const json = await res.json();
      const items = json?.data?.content || [];
      if (!Array.isArray(items) || items.length === 0) return;

      const mapped: GisAssetPin[] = items
        .filter((item: Record<string, unknown>) =>
          isValidIndiaCoordinate(Number(item.latitude), Number(item.longitude)),
        )
        .map((item: Record<string, unknown>, idx: number) => {
          const lat = Number(item.latitude);
          const lng = Number(item.longitude);
          return {
            id: String(item.assetTag || item.ticketId || `AST-${idx + 1}`),
            name: String(item.infraTitle || item.category || 'Rural Asset'),
            type: mapGrievanceCategory(String(item.category || '')),
            status: mapGrievanceStatus(String(item.status || '')),
            scheme: String(item.scheme || 'Jal Jeevan Mission (JJM)'),
            village: item.ward ? `${String(item.village || '')}, ${String(item.ward)}` : String(item.village || 'Vemulawada Rural'),
            district: String(item.district || 'Rajanna Sircilla'),
            lat,
            lng,
            activeTicketId: item.ticketId ? String(item.ticketId) : undefined,
            reportedDaysAgo: item.createdAt
              ? Math.max(0, Math.floor((Date.now() - new Date(String(item.createdAt)).getTime()) / 86400000))
              : undefined,
          };
        });

      if (mapped.length > 0) {
        if (!hasSyncedLiveRef.current) {
          hasSyncedLiveRef.current = true;
          shouldFitBoundsRef.current = true;
        }
        setPins(mapped);
        setIsLiveSynced(true);
        setLastSyncedAt(
          new Date().toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
        );
        setActivePin((current) => {
          if (selectedAssetId) {
            return mapped.find((p) => p.id === selectedAssetId) || current || mapped[0];
          }
          return current ? mapped.find((p) => p.activeTicketId === current.activeTicketId || p.id === current.id) || mapped[0] : mapped[0];
        });
      }
    } catch {
      // Keep current pins if polling transiently fails
    } finally {
      setIsRefreshing(false);
    }
  }, [selectedAssetId]);

  useEffect(() => {
    void loadLivePins();
    const timer = window.setInterval(() => {
      void loadLivePins();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [loadLivePins]);

  useEffect(() => {
    if (selectedAssetId) {
      const pin = pins.find((p) => p.id === selectedAssetId);
      if (pin) setActivePin(pin);
    }
  }, [selectedAssetId, pins]);

  const filteredPins =
    sectorFilter === 'all' ? pins : pins.filter((p) => p.type === sectorFilter);

  const handlePinClick = useCallback(
    (pin: GisAssetPin) => {
      setActivePin(pin);
      if (onSelectAsset) onSelectAsset(pin);
    },
    [onSelectAsset],
  );

  // Initialize real OpenStreetMap India Leaflet canvas
  useEffect(() => {
    let cancelled = false;
    async function initMap() {
      if (!mapContainerRef.current || leafletMapRef.current) return;
      try {
        const L = await import('leaflet');
        if (cancelled || !mapContainerRef.current) return;
        const map = L.map(mapContainerRef.current, {
          center: [18.472, 78.83],
          zoom: 11,
          zoomControl: true,
        });
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors',
          maxZoom: 18,
        }).addTo(map);
        const layerGroup = L.layerGroup().addTo(map);
        leafletMapRef.current = map;
        markersLayerRef.current = layerGroup;
        shouldFitBoundsRef.current = true;
        setMapReady(true);
      } catch {
        // Non-browser test environments (Node/jsdom without canvas) skip Leaflet mount safely
      }
    }
    void initMap();
    return () => {
      cancelled = true;
      setMapReady(false);
      if (leafletMapRef.current) {
        try {
          leafletMapRef.current.remove();
        } catch {
          // Ignore Leaflet cleanup errors when detached in headless/jsdom environments
        }
        leafletMapRef.current = null;
        markersLayerRef.current = null;
      }
    };
  }, []);

  // Plot and sync real-time pins onto the India OpenStreetMap layer
  useEffect(() => {
    let cancelled = false;
    if (prevSectorFilterRef.current !== sectorFilter) {
      prevSectorFilterRef.current = sectorFilter;
      shouldFitBoundsRef.current = true;
    }
    async function syncMarkers() {
      const map = leafletMapRef.current;
      const layer = markersLayerRef.current;
      if (!map || !layer || !mapReady) return;
      try {
        const L = await import('leaflet');
        if (cancelled) return;
        layer.clearLayers();
        const bounds: Array<[number, number]> = [];
        for (const pin of filteredPins) {
          const isSelected = selectedAssetId === pin.id || activePin?.id === pin.id;
          const pinColor =
            pin.status === 'operational'
              ? '#16a34a'
              : pin.status === 'warning'
                ? '#d97706'
                : '#dc2626';
          const marker = L.circleMarker([pin.lat, pin.lng], {
            radius: isSelected ? 10 : 8,
            color: '#ffffff',
            weight: isSelected ? 3 : 2,
            fillColor: pinColor,
            fillOpacity: 0.95,
          });
          marker.bindTooltip(`${pin.id} · ${pin.village}`, { direction: 'top', offset: [0, -8] });
          marker.on('click', () => handlePinClick(pin));
          marker.addTo(layer);
          bounds.push([pin.lat, pin.lng]);
        }
        if (shouldFitBoundsRef.current && bounds.length > 0) {
          if (bounds.length === 1) {
            map.setView(bounds[0], 13);
          } else {
            map.fitBounds(bounds, { padding: [36, 36], maxZoom: 13 });
          }
          shouldFitBoundsRef.current = false;
        }
      } catch {
        // ignore
      }
    }
    void syncMarkers();
    return () => {
      cancelled = true;
    };
  }, [mapReady, filteredPins, sectorFilter, activePin?.id, selectedAssetId, handlePinClick]);

  return (
    <div
      style={{
        background: '#173D32',
        borderRadius: 12,
        overflow: 'hidden',
        border: '1px solid #235446',
        color: '#ffffff',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Top Controls Bar */}
      <div
        style={{
          background: 'rgba(15, 38, 31, 0.96)',
          padding: '10px 16px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
          borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <strong style={{ fontSize: 13, color: '#f8fafc', letterSpacing: '0.02em' }}>
            India Live Infrastructure GIS Map · Rajanna Sircilla & Jagtial, Telangana
          </strong>
          <span
            style={{
              fontSize: 11,
              background: '#235446',
              color: '#fde68a',
              padding: '2px 8px',
              borderRadius: 10,
              fontWeight: 700,
            }}
          >
            {filteredPins.length} Monitored Assets
          </span>
          <span
            style={{
              fontSize: 11,
              background: isLiveSynced ? '#14532d' : '#1e293b',
              color: isLiveSynced ? '#bbf7d0' : '#cbd5e1',
              padding: '2px 8px',
              borderRadius: 10,
              fontWeight: 600,
            }}
          >
            {isLiveSynced ? `Live Sync (15s)${lastSyncedAt ? ` · ${lastSyncedAt}` : ''}` : 'Baseline Telemetry'}
          </span>
        </div>

        {/* Sector Filter Chips & Refresh */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          {(['all', 'water', 'energy', 'irrigation', 'health', 'roads'] as const).map((filter) => (
            <button
              key={filter}
              type="button"
              onClick={() => setSectorFilter(filter)}
              style={{
                minHeight: 'auto',
                background: sectorFilter === filter ? '#b7a16a' : 'transparent',
                color: sectorFilter === filter ? '#173D32' : '#e8e5d9',
                border: '1px solid rgba(183, 161, 106, 0.4)',
                borderRadius: 12,
                padding: '3px 10px',
                fontSize: 11,
                fontWeight: 700,
                cursor: 'pointer',
                textTransform: 'capitalize',
              }}
            >
              {filter}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void loadLivePins()}
            disabled={isRefreshing}
            style={{
              minHeight: 'auto',
              background: '#205f49',
              color: '#ffffff',
              border: '1px solid #2e7d61',
              borderRadius: 12,
              padding: '3px 10px',
              fontSize: 11,
              fontWeight: 600,
              cursor: isRefreshing ? 'wait' : 'pointer',
            }}
          >
            {isRefreshing ? 'Syncing...' : 'Refresh Map'}
          </button>
        </div>
      </div>

      {/* Real India OpenStreetMap Area */}
      <div style={{ position: 'relative', width: '100%', height, background: '#e2ece4' }}>
        <div
          ref={mapContainerRef}
          aria-label="Live Indian Rural GIS Map"
          style={{ width: '100%', height: '100%', zIndex: 1 }}
        />

        {/* Selected Asset Floating Detail Card */}
        {activePin && (
          <div
            style={{
              position: 'absolute',
              bottom: 12,
              left: 12,
              right: 12,
              zIndex: 1000,
              background: 'rgba(255, 255, 255, 0.97)',
              borderRadius: 10,
              padding: '12px 16px',
              color: '#0f172a',
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.25)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span
                  style={{
                    background:
                      activePin.status === 'operational'
                        ? '#dcfce7'
                        : activePin.status === 'warning'
                          ? '#fef3c7'
                          : '#fee2e2',
                    color:
                      activePin.status === 'operational'
                        ? '#166534'
                        : activePin.status === 'warning'
                          ? '#b45309'
                          : '#991b1b',
                    fontSize: 10,
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: 4,
                    textTransform: 'uppercase',
                  }}
                >
                  {activePin.status === 'operational'
                    ? 'Operational'
                    : activePin.status === 'warning'
                      ? 'Inspection Dispatched'
                      : 'Active Outage'}
                </span>
                <strong style={{ fontSize: 13, color: '#173D32' }}>
                  {activePin.id} &bull; {activePin.name}
                </strong>
              </div>
              <span style={{ fontSize: 11, color: '#64748b', display: 'block', marginTop: 2 }}>
                {activePin.village}, {activePin.district} &bull; Scheme: <strong>{activePin.scheme}</strong> &bull; GPS: ({activePin.lat.toFixed(5)}&deg; N, {activePin.lng.toFixed(5)}&deg; E)
              </span>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              {activePin.activeTicketId && (
                <a
                  href={`/report?ticket=${activePin.activeTicketId}`}
                  style={{
                    background: '#205f49',
                    color: '#ffffff',
                    padding: '6px 12px',
                    borderRadius: 6,
                    fontSize: 11,
                    fontWeight: 700,
                    textDecoration: 'none',
                  }}
                >
                  Track Ticket #{activePin.activeTicketId}
                </a>
              )}
              <a
                href={`/report?asset_id=${activePin.id}&type=${activePin.type}&scheme=${encodeURIComponent(activePin.scheme)}&village=${encodeURIComponent(activePin.village)}&district=${encodeURIComponent(activePin.district)}&lat=${activePin.lat}&lng=${activePin.lng}`}
                style={{
                  background: '#f1f5f9',
                  color: '#173D32',
                  padding: '6px 12px',
                  borderRadius: 6,
                  fontSize: 11,
                  fontWeight: 700,
                  textDecoration: 'none',
                  border: '1px solid #cbd5e1',
                }}
              >
                Lodge Grievance
              </a>
            </div>
          </div>
        )}
      </div>

      {/* Map Legend Footer */}
      <div
        style={{
          background: 'rgba(15, 38, 31, 0.96)',
          padding: '8px 16px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: 11,
          color: '#e8e5d9',
          borderTop: '1px solid rgba(255, 255, 255, 0.1)',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', gap: 16 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#22c55e' }} />
            Operational (Healthy)
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#f59e0b' }} />
            Inspection Scheduled
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#ef4444' }} />
            Active Breakdown
          </span>
        </div>
        <span style={{ color: '#b7a16a', fontWeight: 600 }}>OpenStreetMap India · Real-time GPS telemetry</span>
      </div>
    </div>
  );
}
