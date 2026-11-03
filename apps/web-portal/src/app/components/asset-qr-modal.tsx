'use client';

// Purpose: Official Civic Infrastructure QR Code Sticker Generator for GramDristi.
// Why it exists: Enables platform administrators and field engineers to generate and print weatherproof asset stickers.
// Architecture fit: Bridges physical rural infrastructure to the digital GramDristi complaint/root-cause pipeline.

import React, { useState, useEffect, useRef } from 'react';
import QRCode from 'qrcode';
import { PRODUCT_BRAND } from './brand';

export interface AssetTagSpec {
  assetId: string;
  infraType: string;
  scheme: string;
  gramPanchayat: string;
  block: string;
  district: string;
  state: string;
  installationDate: string;
}

export function AssetQrModal({
  isOpen,
  onClose,
  initialSpec,
}: Readonly<{
  isOpen: boolean;
  onClose: () => void;
  initialSpec?: Partial<AssetTagSpec>;
}>) {
  const [spec, setSpec] = useState<AssetTagSpec>({
    assetId: initialSpec?.assetId || 'JJM-TS-0492',
    infraType: initialSpec?.infraType || 'Solar Dual-Pump Borewell',
    scheme: initialSpec?.scheme || 'Jal Jeevan Mission (JJM)',
    gramPanchayat: initialSpec?.gramPanchayat || 'Pipri Gram Panchayat, Ward 03',
    block: initialSpec?.block || 'Vemulawada',
    district: initialSpec?.district || 'Rajanna Sircilla',
    state: initialSpec?.state || 'Telangana',
    installationDate: initialSpec?.installationDate || '2024-03-15',
  });

  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const stickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    // Generate destination URL with embedded parameters
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://gramdristi.gov.in';
    const destinationUrl = `${origin}/report?asset_id=${encodeURIComponent(spec.assetId)}&type=${encodeURIComponent(spec.infraType)}&scheme=${encodeURIComponent(spec.scheme)}&village=${encodeURIComponent(spec.gramPanchayat)}&district=${encodeURIComponent(spec.district)}`;

    QRCode.toDataURL(destinationUrl, {
      width: 400,
      margin: 1,
      color: {
        dark: '#173D32', // GramDristi Forest Green
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'H', // High error correction for weathered physical field stickers
    })
      .then((url) => setQrDataUrl(url))
      .catch((err) => console.error('Failed to generate QR code', err));
  }, [isOpen, spec]);

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `GramDristi_AssetTag_${spec.assetId}.png`;
    a.click();
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Civic Asset QR Sticker Generator"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(15, 23, 42, 0.85)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        fontFamily: 'Manrope, Poppins, system-ui, -apple-system, sans-serif',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 640,
          background: '#ffffff',
          borderRadius: 16,
          overflow: 'hidden',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.4)',
          display: 'flex',
          flexDirection: 'column',
          maxHeight: '90vh',
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: '16px 24px',
            background: '#173D32',
            color: '#ffffff',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
              Physical Asset QR Sticker Generator
            </h3>
            <p style={{ margin: '2px 0 0 0', fontSize: 12, color: '#e8e5d9' }}>
              Print and affix to public infrastructure for direct citizen complaint reporting
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'rgba(255, 255, 255, 0.15)',
              border: 'none',
              borderRadius: '50%',
              width: 32,
              height: 32,
              color: '#ffffff',
              fontSize: 18,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            ×
          </button>
        </div>

        {/* Modal Body */}
        <div style={{ padding: 24, overflowY: 'auto', display: 'grid', gap: 20 }}>
          {/* Printable Sticker Preview Card */}
          <div
            ref={stickerRef}
            className="printableSticker"
            style={{
              border: '2px solid #173D32',
              borderRadius: 12,
              padding: 20,
              background: '#fcfbf8',
              display: 'grid',
              gridTemplateColumns: '160px 1fr',
              gap: 20,
              alignItems: 'center',
              boxShadow: '0 4px 16px rgba(23, 61, 50, 0.08)',
            }}
          >
            {/* QR Code Container */}
            <div
              style={{
                background: '#ffffff',
                border: '1px solid #dcd7ca',
                borderRadius: 8,
                padding: 8,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                textAlign: 'center',
              }}
            >
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`QR code for asset ${spec.assetId}`}
                  style={{ width: '100%', height: 'auto', display: 'block' }}
                />
              ) : (
                <div style={{ height: 140, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, color: '#94a3b8' }}>
                  Generating QR...
                </div>
              )}
              <span
                style={{
                  marginTop: 6,
                  fontSize: 10,
                  fontWeight: 700,
                  letterSpacing: '0.04em',
                  color: '#173D32',
                  textTransform: 'uppercase',
                }}
              >
                Scan to Report Issue
              </span>
            </div>

            {/* Sticker Official Details */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {/* Brand Header */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, borderBottom: '1px solid #e8e5d9', paddingBottom: 6 }}>
                <img
                  src="/brand/authentic_emblem_light_4x.png"
                  alt="GramDristi Emblem"
                  style={{ width: 28, height: 28, objectFit: 'contain' }}
                />
                <div>
                  <strong style={{ fontSize: 14, color: '#173D32', display: 'block', letterSpacing: '0.02em' }}>
                    {PRODUCT_BRAND.name.toUpperCase()} CIVIC ASSET
                  </strong>
                  <span style={{ fontSize: 10, color: '#64748b' }}>
                    Department of Rural Development & Public Utilities
                  </span>
                </div>
              </div>

              {/* Asset Fields */}
              <div style={{ display: 'grid', gap: 4, marginTop: 4, fontSize: 12 }}>
                <div>
                  <span style={{ color: '#64748b', fontSize: 10, textTransform: 'uppercase' }}>Asset ID:</span>{' '}
                  <strong style={{ color: '#0f172a', fontFamily: 'monospace' }}>{spec.assetId}</strong>
                </div>
                <div>
                  <span style={{ color: '#64748b', fontSize: 10, textTransform: 'uppercase' }}>Type:</span>{' '}
                  <span style={{ color: '#0f172a', fontWeight: 600 }}>{spec.infraType}</span>
                </div>
                <div>
                  <span style={{ color: '#64748b', fontSize: 10, textTransform: 'uppercase' }}>Scheme:</span>{' '}
                  <span style={{ color: '#173D32', fontWeight: 600 }}>{spec.scheme}</span>
                </div>
                <div>
                  <span style={{ color: '#64748b', fontSize: 10, textTransform: 'uppercase' }}>Location:</span>{' '}
                  <span style={{ color: '#334155' }}>{spec.gramPanchayat}, {spec.district}</span>
                </div>
              </div>

              {/* Toll-free / Grievance Footer */}
              <div
                style={{
                  marginTop: 6,
                  paddingTop: 6,
                  borderTop: '1px solid #e8e5d9',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: 10,
                  color: '#64748b',
                }}
              >
                <span>Installed: {spec.installationDate}</span>
                <span style={{ fontWeight: 600, color: '#173D32' }}>Panchayat Toll-free: 1800-425-4726</span>
              </div>
            </div>
          </div>

          {/* Configuration Form */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 4, textTransform: 'uppercase' }}>
                Asset Identifier
              </label>
              <input
                type="text"
                value={spec.assetId}
                onChange={(e) => setSpec({ ...spec, assetId: e.target.value })}
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  borderRadius: 6,
                  border: '1px solid #cbd5e1',
                  fontSize: 13,
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 4, textTransform: 'uppercase' }}>
                Infrastructure Type
              </label>
              <input
                type="text"
                value={spec.infraType}
                onChange={(e) => setSpec({ ...spec, infraType: e.target.value })}
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  borderRadius: 6,
                  border: '1px solid #cbd5e1',
                  fontSize: 13,
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 4, textTransform: 'uppercase' }}>
                Governing Scheme
              </label>
              <input
                type="text"
                value={spec.scheme}
                onChange={(e) => setSpec({ ...spec, scheme: e.target.value })}
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  borderRadius: 6,
                  border: '1px solid #cbd5e1',
                  fontSize: 13,
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 4, textTransform: 'uppercase' }}>
                Gram Panchayat / Ward
              </label>
              <input
                type="text"
                value={spec.gramPanchayat}
                onChange={(e) => setSpec({ ...spec, gramPanchayat: e.target.value })}
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  borderRadius: 6,
                  border: '1px solid #cbd5e1',
                  fontSize: 13,
                  boxSizing: 'border-box',
                }}
              />
            </div>
          </div>
        </div>

        {/* Modal Actions */}
        <div
          style={{
            padding: '16px 24px',
            background: '#f8fafc',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '10px 18px',
              borderRadius: 6,
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              color: '#475569',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Close
          </button>

          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              onClick={handleDownload}
              style={{
                padding: '10px 18px',
                borderRadius: 6,
                border: '1px solid #b7a16a',
                background: '#ffffff',
                color: '#173D32',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Download QR Image
            </button>

            <button
              type="button"
              onClick={handlePrint}
              style={{
                padding: '10px 20px',
                borderRadius: 6,
                border: 'none',
                background: '#173D32',
                color: '#ffffff',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Print Weatherproof Sticker
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

