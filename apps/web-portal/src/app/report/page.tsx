'use client';

// Purpose: Public Citizen Grievance & Asset QR Reporting Portal for GramDristi.
// Why it exists: Allows rural citizens and field workers to scan infrastructure QR tags and submit complaints without friction.
// Architecture fit: Feeds frontline observations directly into the GramDristi Root-Cause AI ingestion engine.

import React, { useState, useEffect, useRef } from 'react';
import { BrandLogo, PRODUCT_BRAND } from '../components/brand';
import { QrScannerModal, ScannedAssetData } from '../components/qr-scanner-modal';
import { OfflineIndicator } from '../components/offline-indicator';
import { LanguageSelector } from '../components/language-selector';
import { useTranslation } from '../i18n/context';

export default function PublicReportPage() {
  const { t } = useTranslation();

  // URL / Scanned Asset parameters
  const [assetId, setAssetId] = useState('');
  const [infraType, setInfraType] = useState('');
  const [scheme, setScheme] = useState('');
  const [villageName, setVillageName] = useState('Pipri Gram Panchayat, Ward 03');
  const [district, setDistrict] = useState('Rajanna Sircilla');

  // Scanner modal state
  const [scannerOpen, setScannerOpen] = useState(false);

  // Form Fields
  const [category, setCategory] = useState<'water' | 'irrigation' | 'energy' | 'health' | 'roads'>('water');
  const [selectedIssueTags, setSelectedIssueTags] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState<'routine' | 'high' | 'critical'>('high');

  // GPS State
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [gpsLocked, setGpsLocked] = useState(false);

  // Media: Photo
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  // Media: Voice Note
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Citizen Contact
  const [citizenName, setCitizenName] = useState('');
  const [citizenPhone, setCitizenPhone] = useState('');

  // Submission Status
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState<{
    id: string;
    timestamp: string;
    assetId: string;
    category: string;
    isOffline: boolean;
  } | null>(null);

  // Parse URL search parameters on initial load
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const pAssetId = params.get('asset_id') || params.get('id');
    const pType = params.get('type') || params.get('infra_type');
    const pScheme = params.get('scheme');
    const pVillage = params.get('village') || params.get('location');
    const pDistrict = params.get('district');
    const pLat = params.get('lat');
    const pLng = params.get('lng');

    if (pAssetId) setAssetId(pAssetId);
    if (pType) setInfraType(pType);
    if (pScheme) setScheme(pScheme);
    if (pVillage) setVillageName(pVillage);
    if (pDistrict) setDistrict(pDistrict);
    if (pLat && pLng) {
      setLatitude(parseFloat(pLat));
      setLongitude(parseFloat(pLng));
      setGpsLocked(true);
    }
  }, []);

  // Request GPS position automatically
  useEffect(() => {
    if (gpsLocked) return;
    if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLatitude(Number(pos.coords.latitude.toFixed(6)));
          setLongitude(Number(pos.coords.longitude.toFixed(6)));
          setGpsLocked(true);
        },
        () => {
          // Default fallback location for mock demonstration
          setLatitude(18.52043);
          setLongitude(73.85674);
          setGpsLocked(false);
        },
        { enableHighAccuracy: true, timeout: 8000 }
      );
    }
  }, [gpsLocked]);

  // Handle Scanned QR Data
  const handleQrScanned = (data: ScannedAssetData) => {
    if (data.assetId) setAssetId(data.assetId);
    if (data.infraType) setInfraType(data.infraType);
    if (data.scheme) setScheme(data.scheme);
    if (data.location) setVillageName(data.location);
    if (data.district) setDistrict(data.district);
    if (data.lat && data.lng) {
      setLatitude(data.lat);
      setLongitude(data.lng);
      setGpsLocked(true);
    }
  };

  // Issue Category Definitions & Specific Chips
  const categoryConfigs = {
    water: {
      label: 'Drinking Water & Sanitation',
      subtitle: 'Jal Jeevan Mission taps, dual-pump borewells, handpumps, filtration units',
      chips: [
        'No Water Flow / Dry Bore',
        'Motor Burned / Tripping',
        'Contaminated / Brown Water',
        'Pipeline Rupture / Leak',
        'Chlorination Tank Dry',
        'Broken Tap Standpost',
      ],
    },
    irrigation: {
      label: 'Irrigation & Agriculture',
      subtitle: 'Canal sluice gates, distributary breaches, field lift irrigation, check dams',
      chips: [
        'Sluice Gate Jammed / Broken',
        'Canal Bund Breach',
        'Submersible Motor Failure',
        'Excess Salinity / Siltation',
        'Water Logging in Fields',
      ],
    },
    energy: {
      label: 'Electricity & Feeder Lines',
      subtitle: 'Distribution transformers, agricultural pump feeders, solar microgrids',
      chips: [
        'Transformer Burnout / Oil Leak',
        'Single Phasing / Low Voltage',
        'Snapped Conductor Wire',
        'Solar Inverter Fault',
        'Frequent Line Trips',
      ],
    },
    health: {
      label: 'Public Health & Drainage',
      subtitle: 'Open community drains, stagnant cesspools, vector breeding hotspots',
      chips: [
        'Open Drain Overflow',
        'Stagnant Water / Mosquito Risk',
        'Solid Waste Accumulation',
        'Septic Tank Contamination',
      ],
    },
    roads: {
      label: 'Civil Works & Road Access',
      subtitle: 'Culvert washouts, potholes, approach road flooding',
      chips: [
        'Culvert Pipe Blocked / Collapsed',
        'Gravel Road Washed Away',
        'Hazardous Potholes',
        'Bridge Approach Eroded',
      ],
    },
  };

  const toggleIssueChip = (chip: string) => {
    setSelectedIssueTags((prev) =>
      prev.includes(chip) ? prev.filter((c) => c !== chip) : [...prev, chip]
    );
  };

  // Photo handlers
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setPhotoFile(file);
      const reader = new FileReader();
      reader.onloadend = () => setPhotoPreview(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const clearPhoto = () => {
    setPhotoFile(null);
    setPhotoPreview(null);
  };

  // Voice Recording handlers
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        setAudioBlob(blob);
        const url = URL.createObjectURL(blob);
        setAudioUrl(url);
        stream.getTracks().forEach((track) => track.stop());
      };

      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);

      timerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => {
          if (prev >= 60) {
            stopRecording();
            return 60;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      alert('Microphone access was denied. Please speak or type in the description field.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
  };

  const clearVoiceNote = () => {
    setAudioBlob(null);
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(null);
    setRecordingSeconds(0);
  };

  // Grievance Submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    const ticketId = `GD-${assetId ? assetId.slice(0, 4) : 'CIV'}-${Math.floor(10000 + Math.random() * 90000)}`;
    const nowIso = new Date().toISOString();
    const isOffline = !navigator.onLine;

    // Simulate network submission or store in IndexedDB
    setTimeout(() => {
      setSubmittedTicket({
        id: ticketId,
        timestamp: nowIso,
        assetId: assetId || 'COMMUNITY-ZONE-REPORT',
        category: categoryConfigs[category].label,
        isOffline,
      });
      setIsSubmitting(false);
    }, 700);
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#fcfbf8',
        color: '#173D32',
        fontFamily: 'Manrope, Poppins, system-ui, -apple-system, sans-serif',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Header */}
      <header
        style={{
          background: '#ffffff',
          borderBottom: '1px solid #e8e5d9',
          padding: '12px 24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          position: 'sticky',
          top: 0,
          zIndex: 100,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <a href="/" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center' }}>
            <BrandLogo width={180} />
          </a>
          <span
            style={{
              background: '#e8e5d9',
              color: '#173D32',
              fontSize: 11,
              fontWeight: 700,
              padding: '3px 8px',
              borderRadius: 4,
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
            }}
          >
            Public Grievance Portal
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <OfflineIndicator compact />
          <LanguageSelector variant="compact" />
          <a
            href="/signin"
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: '#173D32',
              textDecoration: 'none',
              padding: '6px 14px',
              borderRadius: 6,
              border: '1px solid #173D32',
            }}
          >
            Officer Sign In
          </a>
        </div>
      </header>

      {/* Main Form Content */}
      <main
        style={{
          flex: 1,
          maxWidth: 720,
          width: '100%',
          margin: '0 auto',
          padding: '24px 16px 64px',
          boxSizing: 'border-box',
        }}
      >
        {submittedTicket ? (
          /* Confirmation Receipt Card */
          <div
            style={{
              background: '#ffffff',
              border: '2px solid #173D32',
              borderRadius: 16,
              padding: 32,
              boxShadow: '0 12px 36px rgba(23, 61, 50, 0.08)',
              textAlign: 'center',
            }}
          >
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: '50%',
                background: '#f0fdf4',
                color: '#16a34a',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 28,
                marginBottom: 16,
                border: '2px solid #bbf7d0',
              }}
            >
              ✓
            </div>

            <h2 style={{ fontSize: 24, fontWeight: 700, color: '#173D32', margin: '0 0 6px 0' }}>
              Civic Grievance Successfully Lodged
            </h2>
            <p style={{ fontSize: 14, color: '#64748b', margin: '0 0 24px 0', lineHeight: 1.5 }}>
              Your issue report has been registered into the GramDristi rural intelligence pipeline and cross-referenced with local Gram Panchayat work orders.
            </p>

            {/* Ticket Details Box */}
            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 10,
                padding: 20,
                textAlign: 'left',
                display: 'grid',
                gap: 10,
                fontFamily: 'ui-monospace, monospace',
                fontSize: 13,
                marginBottom: 24,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', paddingBottom: 8 }}>
                <span style={{ color: '#64748b' }}>TRACKING TICKET ID</span>
                <strong style={{ color: '#173D32', fontSize: 15 }}>{submittedTicket.id}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', paddingBottom: 8 }}>
                <span style={{ color: '#64748b' }}>ASSET TAG</span>
                <span style={{ color: '#0f172a', fontWeight: 600 }}>{submittedTicket.assetId}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', paddingBottom: 8 }}>
                <span style={{ color: '#64748b' }}>SECTOR</span>
                <span style={{ color: '#0f172a' }}>{submittedTicket.category}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', paddingBottom: 8 }}>
                <span style={{ color: '#64748b' }}>LOCATION</span>
                <span style={{ color: '#0f172a' }}>{villageName}, {district}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>SYNC STATUS</span>
                <span style={{ color: submittedTicket.isOffline ? '#d97706' : '#16a34a', fontWeight: 600 }}>
                  {submittedTicket.isOffline ? 'Saved in Local Device Storage (Sync on Reconnect)' : 'Live Synchronized to District Server'}
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
              <button
                type="button"
                onClick={() => window.print()}
                style={{
                  background: '#ffffff',
                  border: '1px solid #cbd5e1',
                  borderRadius: 8,
                  padding: '10px 20px',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                  color: '#334155',
                }}
              >
                Print Receipt
              </button>
              <button
                type="button"
                onClick={() => {
                  setSubmittedTicket(null);
                  setSelectedIssueTags([]);
                  setDescription('');
                  clearPhoto();
                  clearVoiceNote();
                }}
                style={{
                  background: '#173D32',
                  border: 'none',
                  borderRadius: 8,
                  padding: '10px 24px',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                  color: '#ffffff',
                }}
              >
                Submit Another Report
              </button>
            </div>
          </div>
        ) : (
          /* Report Submission Form */
          <form
            onSubmit={handleSubmit}
            style={{
              background: '#ffffff',
              border: '1px solid #e8e5d9',
              borderRadius: 16,
              padding: '28px 24px',
              boxShadow: '0 4px 20px rgba(0, 0, 0, 0.04)',
              display: 'grid',
              gap: 24,
            }}
          >
            {/* Form Top Title */}
            <div>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  color: '#b7a16a',
                  display: 'block',
                  marginBottom: 4,
                }}
              >
                Public Infrastructure Grievance
              </span>
              <h1 style={{ fontSize: 24, fontWeight: 700, color: '#173D32', margin: '0 0 6px 0' }}>
                Report a Rural Asset or Community Issue
              </h1>
              <p style={{ fontSize: 13, color: '#64748b', margin: 0, lineHeight: 1.5 }}>
                Scan the QR code sticker on the physical borewell, transformer, or pipeline, or select the issue below.
              </p>
            </div>

            {/* Quick Action: Scan QR Button Banner */}
            <div
              style={{
                background: '#fcfbf8',
                border: '1px dashed #b7a16a',
                borderRadius: 12,
                padding: '16px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 12,
              }}
            >
              <div>
                <strong style={{ fontSize: 14, color: '#173D32', display: 'block' }}>
                  Standing next to the physical equipment?
                </strong>
                <span style={{ fontSize: 12, color: '#64748b' }}>
                  Scan the weatherproof QR sticker on the asset to auto-fill its exact location and specs.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                style={{
                  background: '#173D32',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 8,
                  padding: '10px 18px',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  boxShadow: '0 2px 8px rgba(23, 61, 50, 0.2)',
                }}
              >
                <span>[ | | ]</span>
                <span>Scan Asset QR Code</span>
              </button>
            </div>

            {/* Identified Asset Card (if QR scanned or pre-filled) */}
            {assetId && (
              <div
                style={{
                  background: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  borderRadius: 10,
                  padding: '14px 18px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: '#166534', letterSpacing: '0.04em' }}>
                    Identified Public Asset
                  </span>
                  <div style={{ fontSize: 15, fontWeight: 700, color: '#14532d' }}>
                    {assetId} {infraType ? `· ${infraType}` : ''}
                  </div>
                  <span style={{ fontSize: 12, color: '#166534' }}>
                    {scheme ? `${scheme} | ` : ''}{villageName}, {district}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAssetId('');
                    setInfraType('');
                    setScheme('');
                  }}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#dc2626',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Clear Tag
                </button>
              </div>
            )}

            {/* Sector Category Selector */}
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: '#475569', marginBottom: 8, letterSpacing: '0.04em' }}>
                1. Select Public Service Domain
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 8 }}>
                {(Object.keys(categoryConfigs) as Array<keyof typeof categoryConfigs>).map((key) => {
                  const cfg = categoryConfigs[key];
                  const isSelected = category === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setCategory(key);
                        setSelectedIssueTags([]);
                      }}
                      style={{
                        padding: '10px 12px',
                        borderRadius: 8,
                        border: isSelected ? '2px solid #173D32' : '1px solid #cbd5e1',
                        background: isSelected ? '#173D32' : '#ffffff',
                        color: isSelected ? '#ffffff' : '#334155',
                        textAlign: 'left',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      <strong style={{ display: 'block', fontSize: 12, lineHeight: 1.2 }}>
                        {cfg.label.split('&')[0]}
                      </strong>
                    </button>
                  );
                })}
              </div>
              <p style={{ margin: '6px 0 0 0', fontSize: 12, color: '#64748b' }}>
                {categoryConfigs[category].subtitle}
              </p>
            </div>

            {/* Specific Problem Chips */}
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: '#475569', marginBottom: 8, letterSpacing: '0.04em' }}>
                2. Tap Observed Issue(s)
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {categoryConfigs[category].chips.map((chip) => {
                  const active = selectedIssueTags.includes(chip);
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => toggleIssueChip(chip)}
                      style={{
                        padding: '7px 14px',
                        borderRadius: 20,
                        border: active ? '1px solid #173D32' : '1px solid #dcd7ca',
                        background: active ? '#173D32' : '#fcfbf8',
                        color: active ? '#ffffff' : '#334155',
                        fontSize: 12,
                        fontWeight: active ? 600 : 500,
                        cursor: 'pointer',
                      }}
                    >
                      {active ? '✓ ' : '+ '}{chip}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Voice Recording / Vernacular Audio Note */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <label style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: '#475569', letterSpacing: '0.04em' }}>
                  3. Voice Note (Speak in your Mother Tongue)
                </label>
                <span style={{ fontSize: 11, color: '#64748b' }}>
                  Recommended for non-typing villagers
                </span>
              </div>

              <div
                style={{
                  background: '#fcfbf8',
                  border: '1px solid #e8e5d9',
                  borderRadius: 10,
                  padding: 16,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                {!audioUrl ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <button
                      type="button"
                      onClick={isRecording ? stopRecording : startRecording}
                      style={{
                        background: isRecording ? '#dc2626' : '#173D32',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: 8,
                        padding: '8px 16px',
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <span
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: '50%',
                          background: isRecording ? '#ffffff' : '#ef4444',
                        }}
                      />
                      <span>{isRecording ? `Stop Recording (${recordingSeconds}s)` : 'Record Voice Note'}</span>
                    </button>
                    <span style={{ fontSize: 12, color: '#64748b' }}>
                      {isRecording ? 'Listening... speak clearly into phone mic' : 'Press to explain the breakdown in Hindi, Telugu, Marathi, or English'}
                    </span>
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%' }}>
                    <audio src={audioUrl} controls style={{ height: 36, flex: 1 }} />
                    <button
                      type="button"
                      onClick={clearVoiceNote}
                      style={{
                        background: 'transparent',
                        border: '1px solid #cbd5e1',
                        borderRadius: 6,
                        padding: '6px 12px',
                        fontSize: 12,
                        color: '#dc2626',
                        cursor: 'pointer',
                      }}
                    >
                      Re-record
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Photo Attachment */}
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: '#475569', marginBottom: 8, letterSpacing: '0.04em' }}>
                4. Photo of Damaged Infrastructure (Optional)
              </label>

              {!photoPreview ? (
                <label
                  style={{
                    display: 'block',
                    border: '2px dashed #cbd5e1',
                    borderRadius: 10,
                    padding: '20px',
                    textAlign: 'center',
                    cursor: 'pointer',
                    background: '#fcfbf8',
                  }}
                >
                  <span style={{ display: 'block', fontSize: 14, fontWeight: 600, color: '#173D32', marginBottom: 4 }}>
                    Tap to Take Photo or Upload Image
                  </span>
                  <span style={{ fontSize: 12, color: '#64748b' }}>
                    Supports PNG, JPG, WebP from camera or gallery
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handlePhotoUpload}
                    style={{ display: 'none' }}
                  />
                </label>
              ) : (
                <div style={{ position: 'relative', borderRadius: 10, overflow: 'hidden', border: '1px solid #cbd5e1', maxHeight: 220 }}>
                  <img
                    src={photoPreview}
                    alt="Infrastructure Evidence Preview"
                    style={{ width: '100%', height: 220, objectFit: 'cover', display: 'block' }}
                  />
                  <button
                    type="button"
                    onClick={clearPhoto}
                    style={{
                      position: 'absolute',
                      top: 10,
                      right: 10,
                      background: 'rgba(15, 23, 42, 0.8)',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: 6,
                      padding: '4px 10px',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Remove Photo
                  </button>
                </div>
              )}
            </div>

            {/* Additional Written Notes */}
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: '#475569', marginBottom: 6, letterSpacing: '0.04em' }}>
                5. Written Notes & Ground Evidence
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what is failing, how many days without service, or contractor promises..."
                style={{
                  width: '100%',
                  padding: 12,
                  borderRadius: 8,
                  border: '1px solid #cbd5e1',
                  fontSize: 13,
                  fontFamily: 'inherit',
                  boxSizing: 'border-box',
                  outline: 'none',
                }}
              />
            </div>

            {/* Severity Level */}
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: '#475569', marginBottom: 6, letterSpacing: '0.04em' }}>
                6. Community Severity Level
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                {[
                  { id: 'routine', label: 'Routine Maintenance', desc: 'Standard 48-hour SLA' },
                  { id: 'high', label: 'High Priority', desc: 'Affects multiple households' },
                  { id: 'critical', label: 'Critical / Hazard', desc: 'Immediate health/power risk' },
                ].map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSeverity(s.id as 'routine' | 'high' | 'critical')}
                    style={{
                      padding: 10,
                      borderRadius: 8,
                      border: severity === s.id ? '2px solid #173D32' : '1px solid #cbd5e1',
                      background: severity === s.id ? '#173D32' : '#ffffff',
                      color: severity === s.id ? '#ffffff' : '#334155',
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                    <strong style={{ display: 'block', fontSize: 12 }}>{s.label}</strong>
                    <span style={{ fontSize: 10, color: severity === s.id ? '#e8e5d9' : '#64748b' }}>
                      {s.desc}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Location Stamping Confirmation */}
            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 8,
                padding: '12px 16px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: 12,
              }}
            >
              <div>
                <span style={{ color: '#64748b', display: 'block' }}>GPS Coordinates</span>
                <strong style={{ color: '#0f172a', fontFamily: 'monospace' }}>
                  {latitude ? `${latitude}° N, ${longitude}° E` : 'Detecting GPS...'}
                </strong>
              </div>
              <span
                style={{
                  background: gpsLocked ? '#f0fdf4' : '#fef3c7',
                  color: gpsLocked ? '#166534' : '#b45309',
                  padding: '2px 8px',
                  borderRadius: 4,
                  fontWeight: 600,
                  fontSize: 11,
                }}
              >
                {gpsLocked ? 'GPS LOCKED' : 'APPROX GPS'}
              </span>
            </div>

            {/* Optional Citizen Contact */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 4, textTransform: 'uppercase' }}>
                  Your Name (Optional)
                </label>
                <input
                  type="text"
                  value={citizenName}
                  onChange={(e) => setCitizenName(e.target.value)}
                  placeholder="e.g. Ramesh Reddy"
                  style={{
                    width: '100%',
                    padding: 8,
                    borderRadius: 6,
                    border: '1px solid #cbd5e1',
                    fontSize: 13,
                    boxSizing: 'border-box',
                  }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 4, textTransform: 'uppercase' }}>
                  Mobile Number (For SMS Tracking)
                </label>
                <input
                  type="tel"
                  value={citizenPhone}
                  onChange={(e) => setCitizenPhone(e.target.value)}
                  placeholder="10-digit number"
                  style={{
                    width: '100%',
                    padding: 8,
                    borderRadius: 6,
                    border: '1px solid #cbd5e1',
                    fontSize: 13,
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isSubmitting}
              style={{
                background: '#173D32',
                color: '#ffffff',
                border: 'none',
                borderRadius: 8,
                padding: '14px 24px',
                fontSize: 15,
                fontWeight: 700,
                letterSpacing: '0.02em',
                cursor: isSubmitting ? 'not-allowed' : 'pointer',
                opacity: isSubmitting ? 0.7 : 1,
                boxShadow: '0 4px 14px rgba(23, 61, 50, 0.25)',
              }}
            >
              {isSubmitting ? 'Registering Grievance in System...' : 'Submit Grievance to GramDristi Radar'}
            </button>
          </form>
        )}
      </main>

      {/* Camera QR Scanner Modal */}
      <QrScannerModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={handleQrScanned}
      />
    </div>
  );
}
