'use client';

import React, { useState } from 'react';

export interface GisAssetPin {
  id: string;
  name: string;
  type: 'water' | 'energy' | 'irrigation' | 'health';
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
    id: 'BW-704',
    name: 'Dual-Pump Borewell Standpost',
    type: 'water',
    status: 'warning',
    scheme: 'Jal Jeevan Mission (JJM)',
    village: 'Pipri Gram Panchayat, Ward 03',
    district: 'Rajanna Sircilla',
    lat: 18.52043,
    lng: 73.85674,
    activeTicketId: 'GD-CIV-22535',
    reportedDaysAgo: 1,
  },
  {
    id: 'TX-102',
    name: '25 kVA Distribution Transformer',
    type: 'energy',
    status: 'outage',
    scheme: 'PM-KUSUM Solar Feeder',
    village: 'Vemulawada Rural',
    district: 'Rajanna Sircilla',
    lat: 18.46821,
    lng: 78.86812,
    activeTicketId: 'GD-CIV-58291',
    reportedDaysAgo: 3,
  },
  {
    id: 'SG-405',
    name: 'Canal Distributary Sluice Gate #04',
    type: 'irrigation',
    status: 'operational',
    scheme: 'State Irrigation Ayacut Fund',
    village: 'Rampur Panchayat',
    district: 'Jagtial',
    lat: 18.61452,
    lng: 78.79123,
  },
  {
    id: 'HP-012',
    name: 'Deep Aquifer Community Handpump',
    type: 'water',
    status: 'operational',
    scheme: 'Rural Water Supply Grant',
    village: 'Koremula Hamlet',
    district: 'Medchal',
    lat: 17.38504,
    lng: 78.48671,
  },
  {
    id: 'FU-890',
    name: 'Solar Fluoride Water Treatment Unit',
    type: 'water',
    status: 'operational',
    scheme: 'National Water Quality Sub-Mission',
    village: 'Pipri Ward 01',
    district: 'Rajanna Sircilla',
    lat: 18.5221,
    lng: 73.8591,
  },
];

interface RuralGisMapProps {
  onSelectAsset?: (asset: GisAssetPin) => void;
  selectedAssetId?: string;
  height?: number;
}

export function RuralGisMap({
  onSelectAsset,
  selectedAssetId,
  height = 360,
}: RuralGisMapProps) {
  const [sectorFilter, setSectorFilter] = useState<'all' | 'water' | 'energy' | 'irrigation'>('all');
  const [activePin, setActivePin] = useState<GisAssetPin | null>(() => {
    if (selectedAssetId) {
      return DEFAULT_PINS.find((p) => p.id === selectedAssetId) || null;
    }
    return null;
  });

  React.useEffect(() => {
    if (selectedAssetId) {
      const pin = DEFAULT_PINS.find((p) => p.id === selectedAssetId);
      if (pin) setActivePin(pin);
    }
  }, [selectedAssetId]);

  const filteredPins = sectorFilter === 'all'
    ? DEFAULT_PINS
    : DEFAULT_PINS.filter((p) => p.type === sectorFilter);

  const handlePinClick = (pin: GisAssetPin) => {
    setActivePin(pin);
    if (onSelectAsset) onSelectAsset(pin);
  };

  return (
    <div
      style={{
        background: '#173D32',
        borderRadius: 14,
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
          background: 'rgba(15, 38, 31, 0.95)',
          padding: '10px 16px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
          borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <strong style={{ fontSize: 13, color: '#e8e5d9', letterSpacing: '0.03em' }}>
            RURAL INFRASTRUCTURE GIS TELEMETRY
          </strong>
          <span style={{ fontSize: 11, background: '#235446', color: '#b7a16a', padding: '2px 8px', borderRadius: 10, fontWeight: 700 }}>
            {filteredPins.length} Monitored Assets
          </span>
        </div>

        {/* Sector Filter Chips */}
        <div style={{ display: 'flex', gap: 6 }}>
          {(['all', 'water', 'energy', 'irrigation'] as const).map((filter) => (
            <button
              key={filter}
              type="button"
              onClick={() => setSectorFilter(filter)}
              style={{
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
        </div>
      </div>

      {/* SVG Interactive Map Area */}
      <div style={{ position: 'relative', width: '100%', height, background: '#112b23' }}>
        <svg
          viewBox="0 0 800 400"
          style={{ width: '100%', height: '100%', display: 'block' }}
          preserveAspectRatio="xMidYMid slice"
        >
          {/* Subtle Topographic Contours */}
          <path
            d="M-50,220 Q200,160 400,260 T850,200 L850,450 L-50,450 Z"
            fill="#16382e"
            opacity="0.6"
          />
          <path
            d="M-50,140 Q300,90 550,180 T850,120 L850,450 L-50,450 Z"
            fill="#133027"
            opacity="0.8"
          />

          {/* Rural Canal / Water Body */}
          <path
            d="M 50,420 C 180,310 240,240 380,210 C 520,180 620,100 750,-20"
            fill="none"
            stroke="#2563eb"
            strokeWidth="8"
            strokeLinecap="round"
            opacity="0.45"
          />
          <text x="320" y="240" fill="#60a5fa" fontSize="10" fontWeight="700" letterSpacing="0.1em" opacity="0.6">
            NORTH GRAM DISTRIBUTARY CANAL
          </text>

          {/* Gram Panchayat Road Network */}
          <path
            d="M 120,-20 L 260,180 L 480,210 L 780,360"
            fill="none"
            stroke="#78716c"
            strokeWidth="3.5"
            strokeDasharray="6,4"
            opacity="0.5"
          />
          <path
            d="M 260,180 L 150,380"
            fill="none"
            stroke="#78716c"
            strokeWidth="3"
            strokeDasharray="6,4"
            opacity="0.4"
          />
          <path
            d="M 480,210 L 590,-20"
            fill="none"
            stroke="#78716c"
            strokeWidth="3"
            strokeDasharray="6,4"
            opacity="0.4"
          />

          {/* Village Revenue Boundaries */}
          <circle cx="260" cy="180" r="70" fill="none" stroke="#b7a16a" strokeWidth="1" strokeDasharray="3,3" opacity="0.4" />
          <text x="220" y="120" fill="#e8e5d9" fontSize="10" fontWeight="700" opacity="0.5">
            PIPRI GRAM PANCHAYAT
          </text>

          <circle cx="560" cy="270" r="90" fill="none" stroke="#b7a16a" strokeWidth="1" strokeDasharray="3,3" opacity="0.4" />
          <text x="520" y="200" fill="#e8e5d9" fontSize="10" fontWeight="700" opacity="0.5">
            VEMULAWADA SECTOR
          </text>

          {/* Asset Markers */}
          {filteredPins.map((pin, i) => {
            const xCoords = [260, 560, 420, 160, 310];
            const yCoords = [180, 270, 150, 310, 210];
            const cx = xCoords[i % xCoords.length];
            const cy = yCoords[i % yCoords.length];

            const isSelected = selectedAssetId === pin.id || activePin?.id === pin.id;
            const pinColor =
              pin.status === 'operational'
                ? '#22c55e'
                : pin.status === 'warning'
                ? '#f59e0b'
                : '#ef4444';

            return (
              <g
                key={pin.id}
                onClick={() => handlePinClick(pin)}
                style={{ cursor: 'pointer' }}
              >
                {/* Ping wave for active outages */}
                {pin.status !== 'operational' && (
                  <circle cx={cx} cy={cy} r="18" fill="none" stroke={pinColor} strokeWidth="1.5" opacity="0.7">
                    <animate attributeName="r" values="8;24;8" dur="2.4s" repeatCount="indefinite" />
                    <animate attributeName="opacity" values="0.8;0;0.8" dur="2.4s" repeatCount="indefinite" />
                  </circle>
                )}

                {/* Outer halo */}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isSelected ? 14 : 10}
                  fill={pinColor}
                  stroke="#ffffff"
                  strokeWidth={isSelected ? 3 : 2}
                  opacity="0.95"
                />

                {/* Inner dot */}
                <circle cx={cx} cy={cy} r={isSelected ? 5 : 3.5} fill="#ffffff" />

                {/* Label Tag */}
                <rect
                  x={cx + 12}
                  y={cy - 12}
                  width={pin.id.length * 8 + 14}
                  height="20"
                  rx="4"
                  fill="rgba(15, 23, 42, 0.85)"
                  stroke={pinColor}
                  strokeWidth="1"
                />
                <text
                  x={cx + 18}
                  y={cy + 2}
                  fill="#ffffff"
                  fontSize="10"
                  fontWeight="700"
                  fontFamily="monospace"
                >
                  {pin.id}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Selected Asset Floating Detail Card */}
        {activePin && (
          <div
            style={{
              position: 'absolute',
              bottom: 12,
              left: 12,
              right: 12,
              background: 'rgba(255, 255, 255, 0.98)',
              borderRadius: 10,
              padding: '12px 16px',
              color: '#0f172a',
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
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
                {activePin.village} &bull; Scheme: <strong>{activePin.scheme}</strong> &bull; GPS: ({activePin.lat}&deg; N, {activePin.lng}&deg; E)
              </span>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              {activePin.activeTicketId && (
                <a
                  href={`/report?ticket=${activePin.activeTicketId}`}
                  style={{
                    background: '#173D32',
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
          background: 'rgba(15, 38, 31, 0.95)',
          padding: '8px 16px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: 11,
          color: '#e8e5d9',
          borderTop: '1px solid rgba(255, 255, 255, 0.1)',
        }}
      >
        <div style={{ display: 'flex', gap: 16 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#22c55e' }}></span>
            Operational (Healthy)
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#f59e0b' }}></span>
            Inspection Scheduled
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#ef4444' }}></span>
            Active Breakdown
          </span>
        </div>
        <span style={{ color: '#b7a16a', fontWeight: 600 }}>Click any pin to inspect</span>
      </div>
    </div>
  );
}
