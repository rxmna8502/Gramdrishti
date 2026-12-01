'use client';

// Purpose: Notion-grade Universal Civic Grievance Intake.
// Why it exists: Enables clean, calm, beautifully styled civic complaints without broken styles.
// Architecture fit: Standardized intake component replacing clunky legacy survey forms.

import React, { useState, useEffect } from 'react';
import { useTranslation } from '../i18n/context';
import type { ScannedAssetData } from './qr-scanner-modal';

export interface CivicGrievanceDraft {
  category: 'water_sanitation' | 'rural_healthcare' | 'rural_energy_livelihood' | 'agriculture';
  latitude: number | null;
  longitude: number | null;
  locationName: string;
  citizenPhone: string;
  description: string;
  photoFile: File | null;
}

export function UniversalCivicIntake({
  onSubmitGrievance,
  isSubmitting = false,
  scannedAsset,
  onOpenScanner,
}: Readonly<{
  onSubmitGrievance: (draft: CivicGrievanceDraft) => Promise<{ ticketId?: string } | string | void>;
  isSubmitting?: boolean;
  scannedAsset?: ScannedAssetData | null;
  onOpenScanner?: () => void;
}>) {
  const { t } = useTranslation();
  const [category, setCategory] = useState<CivicGrievanceDraft['category']>('water_sanitation');
  const [description, setDescription] = useState('');
  const [locationName, setLocationName] = useState('Konaraopet Gram Panchayat, Ward 03');
  const [citizenPhone, setCitizenPhone] = useState('');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'acquiring' | 'locked' | 'manual' | 'denied'>('acquiring');
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [submittedTicket, setSubmittedTicket] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [localSubmitting, setLocalSubmitting] = useState(false);

  const acquireLocation = (highAccuracy = false) => {
    setGpsStatus('acquiring');
    if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setLatitude(Number(position.coords.latitude.toFixed(6)));
          setLongitude(Number(position.coords.longitude.toFixed(6)));
          setGpsAccuracy(Math.round(position.coords.accuracy));
          setGpsStatus('locked');
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            setGpsStatus('denied');
          } else {
            setGpsStatus('manual');
          }
          if (latitude === null) {
            setLatitude(18.4865);
            setLongitude(78.7652);
          }
        },
        { enableHighAccuracy: highAccuracy, timeout: highAccuracy ? 10000 : 7000 }
      );
    } else {
      setLatitude(18.4865);
      setLongitude(78.7652);
      setGpsStatus('manual');
    }
  };

  useEffect(() => {
    if (scannedAsset) {
      if (scannedAsset.location) setLocationName(scannedAsset.location);
      if (scannedAsset.lat && scannedAsset.lng) {
        setLatitude(scannedAsset.lat);
        setLongitude(scannedAsset.lng);
        setGpsStatus('locked');
      }
    }
  }, [scannedAsset]);

  useEffect(() => {
    acquireLocation(false);
  }, []);

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setPhotoFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setPhotoPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const clearPhoto = () => {
    setPhotoFile(null);
    setPhotoPreview(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) return;
    setSubmitError(null);
    setLocalSubmitting(true);
    try {
      const normalizedPhone = citizenPhone.replace(/\D/g, '').slice(0, 10);
      const result = await onSubmitGrievance({
        category,
        latitude,
        longitude,
        locationName,
        citizenPhone: normalizedPhone.length === 10 ? normalizedPhone : '9000000000',
        description,
        photoFile,
      });
      const resolvedTicket =
        typeof result === 'string'
          ? result
          : result && typeof result === 'object' && result.ticketId
            ? result.ticketId
            : 'Saved';
      setSubmittedTicket(resolvedTicket);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit grievance.');
    } finally {
      setLocalSubmitting(false);
    }
  };

  if (submittedTicket) {
    return (
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #e2ece4',
          borderRadius: 8,
          padding: '24px 28px',
          marginTop: 20,
        }}
      >
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#f0fdf4', color: '#166534', padding: '3px 10px', borderRadius: 4, fontSize: 12, fontWeight: 600, marginBottom: 12 }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#16a34a' }} />
          <span>{t('common.report_registered', undefined, 'Report Registered')}</span>
        </div>
        <h3 style={{ fontSize: 20, fontWeight: 600, color: '#0f172a', margin: '0 0 6px 0' }}>
          {t('common.acknowledgment_receipt', undefined, 'Civic Grievance Logged')}
        </h3>
        <p style={{ fontSize: 14, color: '#475569', margin: '0 0 20px 0', lineHeight: 1.5 }}>
          {t(
            'common.receipt_description',
            undefined,
            'Your ground report has been stamped with GPS coordinates and automatically linked into the local village issue radar.'
          )}
        </p>

        <div
          style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: 6,
            padding: 16,
            fontFamily: 'var(--font-mono)',
            fontSize: 12,
            lineHeight: 1.9,
            marginBottom: 20,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: 6 }}>
            <span style={{ color: '#64748b' }}>TICKET REFERENCE</span>
            <strong style={{ color: '#0f172a' }}>{submittedTicket}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', padding: '6px 0' }}>
            <span style={{ color: '#64748b' }}>LOCATION</span>
            <span style={{ color: '#0f172a' }}>{locationName}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 6 }}>
            <span style={{ color: '#64748b' }}>GPS COORDINATES</span>
            <span style={{ color: '#0f172a' }}>{latitude}° N, {longitude}° E</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setSubmittedTicket(null);
            setDescription('');
            setPhotoFile(null);
            setPhotoPreview(null);
          }}
          style={{
            background: '#f8fafc',
            border: '1px solid #cbd5e1',
            borderRadius: 6,
            color: '#1e293b',
            padding: '10px 20px',
            fontSize: 13,
            fontWeight: 500,
            cursor: 'pointer',
            width: '100%',
          }}
        >
          {t('common.submit_another_report', undefined, 'Submit Another Report')}
        </button>
      </div>
    );
  }

  const sectors = [
    { id: 'water_sanitation', label: 'Drinking Water & Sanitation', sub: 'Handpumps, taps, pipeline leaks' },
    { id: 'agriculture', label: 'Irrigation & Agriculture', sub: 'Canal sluices, borewells, crop blight' },
    { id: 'rural_energy_livelihood', label: 'Electricity & Feeder Lines', sub: 'Low voltage, phase cuts, solar' },
    { id: 'rural_healthcare', label: 'Public Health & Drainage', sub: 'Open drains, stagnant water' },
  ] as const;

  return (
    <form
      onSubmit={handleSubmit}
      style={{
        background: '#ffffff',
        border: '1px solid #e2ece4',
        borderRadius: 8,
        padding: '24px 28px',
        marginTop: 24,
      }}
    >
      {/* Header */}
      <div style={{ borderBottom: '1px solid #f1f5f9', paddingBottom: 16, marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <h3 style={{ fontSize: 18, fontWeight: 600, color: '#0f172a', margin: 0 }}>
            {t('common.civic_grievance_intake', undefined, 'Universal Civic Intake')}
          </h3>
          <span
            style={{
              background: gpsStatus === 'locked' ? '#f0fdf4' : '#f8fafc',
              border: `1px solid ${gpsStatus === 'locked' ? '#bbf7d0' : '#e2e8f0'}`,
              color: gpsStatus === 'locked' ? '#166534' : '#64748b',
              padding: '2px 8px',
              borderRadius: 4,
              fontSize: 11,
              fontFamily: 'var(--font-mono)',
              fontWeight: 600,
            }}
          >
            {gpsStatus === 'locked' ? 'GPS LOCKED' : 'APPROX GPS'}
          </span>
        </div>
        <p style={{ fontSize: 13, color: '#64748b', margin: 0 }}>
          {t('common.intake_subline', undefined, 'Log direct village observations. Automatically cross-referenced with nearby complaints within 50m–250m.')}
        </p>
      </div>

      {/* Scanned Physical Asset Banner or Scan Trigger */}
      {scannedAsset?.assetId ? (
        <div
          style={{
            background: '#f0fdf4',
            border: '1px solid #bbf7d0',
            borderRadius: 6,
            padding: '10px 14px',
            marginBottom: 20,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div>
            <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: '#166534', letterSpacing: '0.04em' }}>
              Scanned Public Asset
            </span>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#14532d' }}>
              {scannedAsset.assetId} {scannedAsset.infraType ? `· ${scannedAsset.infraType}` : ''}
            </div>
            {scannedAsset.scheme && (
              <span style={{ fontSize: 11, color: '#166534' }}>{scannedAsset.scheme}</span>
            )}
          </div>
          {onOpenScanner && (
            <button
              type="button"
              onClick={onOpenScanner}
              style={{
                background: '#ffffff',
                border: '1px solid #bbf7d0',
                borderRadius: 4,
                padding: '4px 10px',
                fontSize: 11,
                fontWeight: 600,
                color: '#166534',
                cursor: 'pointer',
              }}
            >
              Scan Another Tag
            </button>
          )}
        </div>
      ) : onOpenScanner ? (
        <div
          style={{
            background: '#fcfbf8',
            border: '1px dashed #b7a16a',
            borderRadius: 6,
            padding: '10px 14px',
            marginBottom: 20,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span style={{ fontSize: 12, color: '#64748b' }}>
            Standing near equipment? Scan its weatherproof QR sticker to auto-fill asset specs.
          </span>
          <button
            type="button"
            onClick={onOpenScanner}
            style={{
              background: '#173D32',
              color: '#ffffff',
              border: 'none',
              borderRadius: 5,
              padding: '6px 12px',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            Scan Asset QR
          </button>
        </div>
      ) : null}

      {/* Geolocation Section */}
      <div style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', marginBottom: 6 }}>
          <span>Location Stamping</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ color: '#0f172a', fontFamily: 'var(--font-mono)' }}>
              {latitude ? `${latitude}° N, ${longitude}° E` : 'Detecting GPS...'}
              {gpsAccuracy ? ` (±${gpsAccuracy}m)` : ''}
            </span>
            <button
              type="button"
              onClick={() => acquireLocation(false)}
              style={{
                minHeight: 'auto',
                background: '#f0fdf4',
                color: '#166534',
                border: '1px solid #bbf7d0',
                borderRadius: 4,
                padding: '2px 8px',
                fontSize: 10,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Refresh GPS
            </button>
            <button
              type="button"
              onClick={() => acquireLocation(true)}
              style={{
                minHeight: 'auto',
                background: '#f8fafc',
                color: '#475569',
                border: '1px solid #cbd5e1',
                borderRadius: 4,
                padding: '2px 8px',
                fontSize: 10,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              High-Precision Fix
            </button>
          </div>
        </div>
        <input
          type="text"
          value={locationName}
          onChange={(e) => setLocationName(e.target.value)}
          placeholder="Village name / Ward / Hamlet"
          style={{
            width: '100%',
            background: '#ffffff',
            border: '1px solid #cbd5e1',
            borderRadius: 6,
            padding: '9px 12px',
            fontSize: 13,
            color: '#0f172a',
            outline: 'none',
            boxSizing: 'border-box',
          }}
        />
        <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 10, color: '#64748b', textTransform: 'uppercase', fontWeight: 600, alignSelf: 'center' }}>
            Presets:
          </span>
          {[
            { name: 'Konaraopet Ward 03', lat: 18.4865, lng: 78.7652 },
            { name: 'Vemulawada Rural', lat: 18.46821, lng: 78.86812 },
            { name: 'Rampur Panchayat', lat: 18.61452, lng: 78.79123 },
          ].map((preset) => (
            <button
              key={preset.name}
              type="button"
              onClick={() => {
                setLocationName(preset.name);
                setLatitude(preset.lat);
                setLongitude(preset.lng);
                setGpsStatus('locked');
                setGpsAccuracy(12);
              }}
              style={{
                minHeight: 'auto',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 4,
                padding: '2px 8px',
                fontSize: 10,
                color: '#334155',
                cursor: 'pointer',
              }}
            >
              {preset.name}
            </button>
          ))}
        </div>
      </div>

      {/* Category Grid */}
      <div style={{ marginBottom: 20 }}>
        <label style={{ display: 'block', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: '#64748b', marginBottom: 8 }}>
          {t('common.sector_category', undefined, 'Civic Sector')}
        </label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
          {sectors.map((cat) => {
            const isSelected = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                style={{
                  minHeight: 'auto',
                  background: isSelected ? '#f0fdf4' : '#ffffff',
                  border: isSelected ? '1.5px solid #16a34a' : '1px solid #e2e8f0',
                  borderRadius: 6,
                  padding: '12px 14px',
                  cursor: 'pointer',
                  textAlign: 'left',
                  display: 'flex',
                  flexDirection: 'column',
                  transition: 'all 0.15s ease',
                  boxShadow: isSelected ? '0 1px 3px rgba(22, 163, 74, 0.1)' : 'none',
                }}
              >
                <strong style={{ fontSize: 13, fontWeight: 600, color: isSelected ? '#15803d' : '#0f172a', marginBottom: 2, display: 'block' }}>
                  {cat.label}
                </strong>
                <span style={{ fontSize: 11, color: isSelected ? '#166534' : '#64748b', display: 'block', fontWeight: 'normal' }}>
                  {cat.sub}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Observation Description */}
      <div style={{ marginBottom: 20 }}>
        <label style={{ display: 'block', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: '#64748b', marginBottom: 8 }}>
          {t('common.observation_details', undefined, 'Observed Problem Details')}
        </label>
        <textarea
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={t(
            'common.problem_placeholder',
            undefined,
            'Describe what is broken, e.g. pump handle stiff with air sputtering, or muddy outflow...'
          )}
          style={{
            width: '100%',
            padding: '10px 12px',
            borderRadius: 6,
            border: '1px solid #cbd5e1',
            background: '#ffffff',
            fontSize: 13,
            color: '#0f172a',
            lineHeight: 1.5,
            outline: 'none',
            boxSizing: 'border-box',
          }}
          required
        />
      </div>

      {/* Ground Evidence Photograph */}
      <div style={{ marginBottom: 24 }}>
        <label style={{ display: 'block', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: '#64748b', marginBottom: 8 }}>
          {t('common.ground_photograph', undefined, 'Ground Evidence Photograph')}
        </label>
        
        {photoPreview ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 12, border: '1px solid #e2e8f0', borderRadius: 6, background: '#f8fafc' }}>
            <img
              src={photoPreview}
              alt="Evidence preview"
              style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 4, border: '1px solid #cbd5e1' }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {photoFile?.name}
              </div>
              <div style={{ fontSize: 11, color: '#64748b' }}>
                {photoFile ? `${(photoFile.size / 1024).toFixed(1)} KB` : ''} · Stamped with GPS
              </div>
            </div>
            <button
              type="button"
              onClick={clearPhoto}
              style={{
                minHeight: 'auto',
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: 4,
                padding: '5px 10px',
                fontSize: 12,
                color: '#dc2626',
                cursor: 'pointer',
              }}
            >
              Remove
            </button>
          </div>
        ) : (
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              background: '#f8fafc',
              border: '1px dashed #cbd5e1',
              borderRadius: 6,
              padding: '12px 18px',
              cursor: 'pointer',
              fontSize: 13,
              fontWeight: 500,
              color: '#334155',
            }}
          >
            <span>{t('common.attach_ground_photo', undefined, 'Attach Ground Evidence Photo')}</span>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoSelect}
              style={{ display: 'none' }}
            />
          </label>
        )}
      </div>

      {/* Reporter Phone (Optional 10-digit) */}
      <div style={{ marginBottom: 20 }}>
        <label style={{ display: 'block', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: '#64748b', marginBottom: 8 }}>
          Citizen / Contact Phone (10-digit, optional)
        </label>
        <input
          type="tel"
          maxLength={10}
          value={citizenPhone}
          onChange={(e) => setCitizenPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
          placeholder="e.g. 9848011223 (for SMS ticket tracking)"
          style={{
            width: '100%',
            padding: '9px 12px',
            borderRadius: 6,
            border: '1px solid #cbd5e1',
            background: '#ffffff',
            fontSize: 13,
            color: '#0f172a',
            boxSizing: 'border-box',
          }}
        />
      </div>

      {submitError ? (
        <div
          role="alert"
          style={{
            marginBottom: 16,
            padding: '10px 12px',
            borderRadius: 6,
            background: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#991b1b',
            fontSize: 12,
          }}
        >
          {submitError}
        </div>
      ) : null}

      {/* Submit Button */}
      <button
        type="submit"
        disabled={isSubmitting || localSubmitting || !description.trim()}
        style={{
          minHeight: 'auto',
          width: '100%',
          padding: '11px 18px',
          background: !description.trim() || isSubmitting || localSubmitting ? '#94a3b8' : '#205f49',
          color: '#ffffff',
          border: 'none',
          borderRadius: 6,
          fontSize: 14,
          fontWeight: 600,
          cursor: !description.trim() || isSubmitting || localSubmitting ? 'not-allowed' : 'pointer',
          transition: 'background 0.15s ease',
        }}
      >
        {isSubmitting || localSubmitting
          ? t('common.registering_report', undefined, 'Stamping & Registering...')
          : t('common.submit_ground_report', undefined, 'Submit Ground Report')}
      </button>
    </form>
  );
}
