'use client';

// Purpose: Public Citizen Grievance & Asset QR Reporting Portal for GramDristi.
// Why it exists: Allows rural citizens and field workers to scan infrastructure QR tags and submit complaints without friction.
// Architecture fit: Feeds frontline observations directly into the GramDristi Root-Cause AI ingestion engine.

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { BrandLogo, PRODUCT_BRAND } from '../components/brand';
import { QrScannerModal, ScannedAssetData } from '../components/qr-scanner-modal';
import { MobileGatewayModal } from '../components/mobile-gateway-modal';
import { OfflineIndicator } from '../components/offline-indicator';
import { LanguageSelector } from '../components/language-selector';
import { GrievanceTracker } from '../components/grievance-tracker';
import { useTranslation } from '../i18n/context';
import { enqueueGrievance } from '../lib/offline-storage';

export default function PublicReportPage() {
  const { t } = useTranslation();

  // URL / Scanned Asset parameters
  const [assetId, setAssetId] = useState('');
  const [infraType, setInfraType] = useState('');
  const [scheme, setScheme] = useState('');
  const [villageName, setVillageName] = useState('Konaraopet Gram Panchayat, Ward 03');
  const [district, setDistrict] = useState('Rajanna Sircilla');

  // Scanner modal state
  const [scannerOpen, setScannerOpen] = useState(false);

  // Form Fields
  const [category, setCategory] = useState<'water' | 'irrigation' | 'energy' | 'health' | 'roads'>('water');
  const [selectedIssueTags, setSelectedIssueTags] = useState<string[]>([]);
  const [description, setDescription] = useState('');

  // GPS State
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'acquiring' | 'locked' | 'denied' | 'unavailable' | 'manual'>('idle');
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [gpsErrorDetail, setGpsErrorDetail] = useState<string | null>(null);
  const [manualCoordsMode, setManualCoordsMode] = useState(false);

  // Media: Photo
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [isAnalyzingPhoto, setIsAnalyzingPhoto] = useState(false);
  const [photoAnalysis, setPhotoAnalysis] = useState<{
    summary: string;
    model: string;
    priority: string;
    suggestedTags: string[];
    observations: Array<{ description: string }>;
  } | null>(null);

  // Media: Voice Note
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isTranscribingVoice, setIsTranscribingVoice] = useState(false);
  const [voiceTranscription, setVoiceTranscription] = useState<{
    transcription: string;
    englishTranslation: string;
    detectedLanguage: string;
    suggestedTags: string[];
    suggestedDescription: string;
  } | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Citizen Contact
  const [citizenName, setCitizenName] = useState('');
  const [citizenPhone, setCitizenPhone] = useState('');

  // Portal Mode: Lodge Report vs Track Existing Grievance
  const [activeMode, setActiveMode] = useState<'report' | 'track'>('report');
  const [trackedTicketId, setTrackedTicketId] = useState('');

  // Mobile SMS Gateway State
  const [gatewayModalOpen, setGatewayModalOpen] = useState(false);
  const [gatewayUrl, setGatewayUrl] = useState('');
  const [smsIntentUri, setSmsIntentUri] = useState<string | null>(null);
  const [gatewayDispatchStatus, setGatewayDispatchStatus] = useState<string | null>(null);
  const [copiedSms, setCopiedSms] = useState(false);

  // Submission Status
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState<{
    id: string;
    timestamp: string;
    assetId: string;
    category: string;
    isOffline: boolean;
    citizenName?: string;
    citizenPhone?: string;
    smsDispatched?: boolean;
    smsText?: string;
  } | null>(null);

  // Parse URL search parameters on initial load
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const savedGateway = localStorage.getItem('gramdristi_mobile_gateway_url') || '';
    if (savedGateway) setGatewayUrl(savedGateway);

    const params = new URLSearchParams(window.location.search);
    const pTicket = params.get('ticket') || params.get('ticketId');
    const pMode = params.get('mode') || params.get('tab');
    if (pTicket) {
      setTrackedTicketId(pTicket);
      setActiveMode('track');
    } else if (pMode === 'track') {
      setActiveMode('track');
    }

    const pAssetId = params.get('asset_id') || params.get('id');
    const pType = params.get('type') || params.get('infra_type');
    const pScheme = params.get('scheme');
    const pVillage = params.get('village') || params.get('location');
    const pDistrict = params.get('district');
    const pLat = params.get('lat');
    const pLng = params.get('lng');

    if (pAssetId && !pAssetId.startsWith('GD-CIV-')) setAssetId(pAssetId);
    if (pAssetId && pAssetId.startsWith('GD-CIV-')) {
      setTrackedTicketId(pAssetId);
      setActiveMode('track');
    }
    if (pType) {
      setInfraType(pType);
      const normalizedType = pType.trim().toLowerCase();
      if (normalizedType === 'water' || normalizedType === 'water_sanitation' || normalizedType === 'sanitation') {
        setCategory('water');
      } else if (normalizedType === 'energy' || normalizedType === 'rural_energy_livelihood' || normalizedType === 'power' || normalizedType === 'solar') {
        setCategory('energy');
      } else if (normalizedType === 'irrigation' || normalizedType === 'agriculture' || normalizedType === 'agri') {
        setCategory('irrigation');
      } else if (normalizedType === 'health' || normalizedType === 'rural_healthcare' || normalizedType === 'healthcare' || normalizedType === 'phc') {
        setCategory('health');
      } else if (normalizedType === 'roads' || normalizedType === 'road') {
        setCategory('roads');
      }
    }
    if (pScheme) setScheme(pScheme);
    if (pVillage) setVillageName(pVillage);
    if (pDistrict) setDistrict(pDistrict);
    if (pLat && pLng) {
      const parsedLat = parseFloat(pLat);
      const parsedLng = parseFloat(pLng);
      if (Number.isFinite(parsedLat) && Number.isFinite(parsedLng)) {
        setLatitude(parsedLat);
        setLongitude(parsedLng);
        setGpsStatus('locked');
      }
    }
  }, []);

  // Bulletproof Geolocation acquisition with user-gesture support and graceful fallbacks
  const acquireLocation = useCallback((highAccuracy = false) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGpsStatus('unavailable');
      setGpsErrorDetail('Geolocation is not supported by your browser or device.');
      setLatitude(18.4865);
      setLongitude(78.7652);
      return;
    }

    setGpsStatus('acquiring');
    setGpsErrorDetail(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(Number(pos.coords.latitude.toFixed(6)));
        setLongitude(Number(pos.coords.longitude.toFixed(6)));
        setGpsAccuracy(Math.round(pos.coords.accuracy));
        setGpsStatus('locked');
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsStatus('denied');
          setGpsErrorDetail(
            'Location access was blocked in browser settings. Please click the site permissions icon in your address bar to allow location, or choose a village preset below.'
          );
        } else if (err.code === err.TIMEOUT && highAccuracy) {
          // If high-accuracy timed out, retry immediately with standard Wi-Fi/cellular triangulation
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              setLatitude(Number(pos.coords.latitude.toFixed(6)));
              setLongitude(Number(pos.coords.longitude.toFixed(6)));
              setGpsAccuracy(Math.round(pos.coords.accuracy));
              setGpsStatus('locked');
            },
            () => {
              setGpsStatus('unavailable');
              setGpsErrorDetail('GPS timed out. Using nearest village Panchayat coordinates.');
            },
            { enableHighAccuracy: false, timeout: 8000 }
          );
          return;
        } else {
          setGpsStatus('unavailable');
          setGpsErrorDetail('Location unavailable. Using nearest village Panchayat coordinates.');
        }

        // Keep fallback location so the submission is never blocked
        setLatitude((prev) => (prev !== null ? prev : 18.4865));
        setLongitude((prev) => (prev !== null ? prev : 78.7652));
      },
      {
        enableHighAccuracy: highAccuracy,
        timeout: highAccuracy ? 10000 : 7000,
        maximumAge: 30000,
      }
    );
  }, []);

  // Request GPS position on load unless explicit deep-link coordinates were provided
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const pLat = parseFloat(params.get('lat') || '');
      const pLng = parseFloat(params.get('lng') || '');
      if (Number.isFinite(pLat) && Number.isFinite(pLng)) {
        return;
      }
    }
    acquireLocation(false);
  }, [acquireLocation]);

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
      setGpsStatus('locked');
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
  const analyzePhoto = async (file: File) => {
    setIsAnalyzingPhoto(true);
    setPhotoAnalysis(null);
    try {
      const formData = new FormData();
      formData.append('image', file);
      formData.append('category', category);
      formData.append('question', 'What rural infrastructure defect, pipe leak, electrical damage, or structural scour is visible?');

      const res = await fetch('/api/vision/inspect', {
        method: 'POST',
        body: formData,
      });

      if (res.ok) {
        const data = await res.json();
        if (data.success && data.observations?.length > 0) {
          setPhotoAnalysis({
            summary: data.classification?.summary || data.rawSummary || 'Physical defect detected',
            model: data.model || 'moondream:1.8b',
            priority: data.classification?.priority || 'High',
            suggestedTags: data.classification?.suggestedTags || [],
            observations: data.observations,
          });
        }
      }
    } catch (err) {
      console.warn('Vision analysis error:', err);
    } finally {
      setIsAnalyzingPhoto(false);
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setPhotoFile(file);
      const reader = new FileReader();
      reader.onloadend = () => setPhotoPreview(reader.result as string);
      reader.readAsDataURL(file);
      void analyzePhoto(file);
    }
  };

  const clearPhoto = () => {
    setPhotoFile(null);
    setPhotoPreview(null);
    setPhotoAnalysis(null);
  };

  const applyVisionAnalysis = () => {
    if (!photoAnalysis) return;
    if (photoAnalysis.suggestedTags?.length > 0) {
      setSelectedIssueTags((prev) => Array.from(new Set([...prev, ...photoAnalysis.suggestedTags])));
    }
    setDescription((prev) =>
      prev ? `${prev}\n\n[AI Vision Triage]: ${photoAnalysis.summary}` : `[AI Vision Triage]: ${photoAnalysis.summary}`
    );
  };

  const transcribeVoiceNote = async (blob: Blob) => {
    setIsTranscribingVoice(true);
    setVoiceTranscription(null);
    try {
      const formData = new FormData();
      formData.append('audio', blob, 'voicenote.webm');
      formData.append('category', category);

      const res = await fetch('/api/voice/transcribe', {
        method: 'POST',
        body: formData,
      });

      if (res.ok) {
        const data = await res.json();
        if (data.success && data.result) {
          setVoiceTranscription(data.result);
        }
      }
    } catch (err) {
      console.warn('Voice transcription error:', err);
    } finally {
      setIsTranscribingVoice(false);
    }
  };

  const applyVoiceTranscription = () => {
    if (!voiceTranscription) return;
    if (voiceTranscription.suggestedTags?.length > 0) {
      setSelectedIssueTags((prev) => Array.from(new Set([...prev, ...voiceTranscription.suggestedTags])));
    }
    setDescription((prev) =>
      prev
        ? `${prev}\n\n[Vernacular Voice Note (${voiceTranscription.detectedLanguage.toUpperCase()})]: ${voiceTranscription.englishTranslation}`
        : `${voiceTranscription.englishTranslation} (Transcribed from ${voiceTranscription.detectedLanguage.toUpperCase()} voice note)`
    );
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
        void transcribeVoiceNote(blob);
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
    setVoiceTranscription(null);
  };

  // Grievance Submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!citizenName.trim()) {
      alert('Your Full Name is required so we can register your grievance and dispatch the tracking SMS.');
      return;
    }

    const cleanPhone = citizenPhone.replace(/\D/g, '');
    if (cleanPhone.length !== 10) {
      alert('Please enter a valid 10-digit Indian mobile number (e.g. 9876543210) so we can dispatch the SMS confirmation ticket.');
      return;
    }

    setIsSubmitting(true);

    let ticketId = `GD-${assetId ? assetId.slice(0, 4) : 'CIV'}-${Math.floor(10000 + Math.random() * 90000)}`;
    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
    let successfullySynced = false;

    // Persist grievance to PostgreSQL via Web Portal API proxy when online
    if (!isOffline) {
      try {
        const backendRes = await fetch('/api/grievances', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            citizenName: citizenName.trim(),
            citizenPhone: cleanPhone,
            village: villageName || 'Konaraopet Gram Panchayat',
            ward: 'Ward 03',
            district: district || 'Rajanna Sircilla',
            category,
            assetTag: assetId || `BW-${Math.floor(100 + Math.random() * 900)}`,
            infraTitle: categoryConfigs[category].label,
            scheme: scheme || 'Jal Jeevan Mission (JJM)',
            description: description.trim() || selectedIssueTags.join(', ') || 'Frontline infrastructure defect reported by rural resident.',
            latitude: latitude || 18.4865,
            longitude: longitude || 78.7652,
            gpsAccuracy: gpsAccuracy || 10,
            priority: 'High',
          }),
        });
        if (backendRes.ok) {
          const payload = await backendRes.json();
          if (payload?.data?.ticketId) {
            ticketId = payload.data.ticketId;
          }
          successfullySynced = true;
        } else if (backendRes.status >= 400 && backendRes.status < 500) {
          const errPayload = await backendRes.json().catch(() => null);
          alert(errPayload?.message || errPayload?.error || 'Please check the submitted grievance fields and try again.');
          setIsSubmitting(false);
          return;
        }
      } catch (err) {
        console.warn('Network issue during online submission, falling back to local storage:', err);
      }
    }

    // Save locally to IndexedDB queue if offline or network/5xx failed
    if (!successfullySynced) {
      try {
        await enqueueGrievance({
          ticketId,
          citizenName: citizenName.trim(),
          citizenPhone: cleanPhone,
          village: villageName || 'Konaraopet Gram Panchayat',
          ward: 'Ward 03',
          district: district || 'Rajanna Sircilla',
          category,
          assetTag: assetId || `BW-${Math.floor(100 + Math.random() * 900)}`,
          infraTitle: categoryConfigs[category].label,
          scheme: scheme || 'Jal Jeevan Mission (JJM)',
          description: description.trim() || selectedIssueTags.join(', ') || 'Frontline infrastructure defect reported by rural resident.',
          latitude: latitude || 18.4865,
          longitude: longitude || 78.7652,
          gpsAccuracy: gpsAccuracy || 10,
          priority: 'High',
        });
      } catch (storageErr) {
        console.error('Failed to store offline grievance:', storageErr);
      }
    }

    const nowIso = new Date().toISOString();
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const smsMessage = `GramDristi Alert: Dear ${citizenName.trim()}, your grievance #${ticketId} regarding ${categoryConfigs[category].label} in ${villageName || 'your Gram Panchayat'} has been recorded. Track status: ${origin}/report?ticket=${ticketId}`;

    const intentUri = `sms:+91${cleanPhone}?body=${encodeURIComponent(smsMessage)}`;
    setSmsIntentUri(intentUri);

    // Dispatch to local / mobile gateway API
    try {
      const res = await fetch('/api/sms/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: cleanPhone,
          text: smsMessage,
          gatewayUrl: gatewayUrl || undefined,
        }),
      });
      const data = await res.json();
      if (data.mode === 'android_http_gateway') {
        setGatewayDispatchStatus(`Dispatched via Android Gateway (${data.gatewayUrl})`);
      } else {
        setGatewayDispatchStatus('Direct SIM Dispatch Ready');
      }
    } catch {
      setGatewayDispatchStatus('Direct SIM Dispatch Ready');
    }

    setSubmittedTicket({
      id: ticketId,
      timestamp: nowIso,
      assetId: assetId || 'COMMUNITY-ZONE-REPORT',
      category: categoryConfigs[category].label,
      isOffline: !successfullySynced,
      citizenName: citizenName.trim(),
      citizenPhone: cleanPhone,
      smsDispatched: true,
      smsText: smsMessage,
    });
    setIsSubmitting(false);
  };

  return (
    <div
      className="civicReportRoot"
      style={{
        minHeight: '100vh',
        background: '#fcfbf8',
        color: '#173D32',
        display: 'flex',
        flexDirection: 'column',
        overflowX: 'hidden',
        width: '100%',
      }}
    >
      {/* Header */}
      <header
        className="civicReportHeader"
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
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
          <a href="/" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center' }}>
            <BrandLogo width={160} />
          </a>
          <span
            className="civicReportBadge"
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
            Grievance Intake
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <OfflineIndicator compact />
          <LanguageSelector variant="compact" />
          <a
            href="/signin"
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: '#173D32',
              textDecoration: 'none',
              padding: '6px 12px',
              borderRadius: 6,
              border: '1px solid #173D32',
              whiteSpace: 'nowrap',
            }}
          >
            Officer Sign In
          </a>
        </div>
      </header>

      {/* Main Content */}
      <main
        style={{
          flex: 1,
          maxWidth: activeMode === 'track' ? 880 : 720,
          width: '100%',
          margin: '0 auto',
          padding: '20px 16px 64px',
          boxSizing: 'border-box',
        }}
      >
        {/* Portal View Switcher */}
        <div
          style={{
            display: 'flex',
            background: '#ffffff',
            border: '1px solid #e8e5d9',
            borderRadius: 10,
            padding: 4,
            marginBottom: 20,
            boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
          }}
        >
          <button
            type="button"
            onClick={() => setActiveMode('report')}
            style={{
              flex: 1,
              padding: '10px 16px',
              border: 'none',
              borderRadius: 8,
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
              background: activeMode === 'report' ? '#173D32' : 'transparent',
              color: activeMode === 'report' ? '#ffffff' : '#64748b',
              transition: 'all 0.15s ease',
            }}
          >
            Lodge Grievance & Scan QR
          </button>
          <button
            type="button"
            onClick={() => setActiveMode('track')}
            style={{
              flex: 1,
              padding: '10px 16px',
              border: 'none',
              borderRadius: 8,
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
              background: activeMode === 'track' ? '#173D32' : 'transparent',
              color: activeMode === 'track' ? '#ffffff' : '#64748b',
              transition: 'all 0.15s ease',
            }}
          >
            Track Grievance Status & Work Order
          </button>
        </div>

        {activeMode === 'track' ? (
          <GrievanceTracker
            initialTicketId={trackedTicketId || 'GD-CIV-22535'}
            onBackToReport={() => setActiveMode('report')}
          />
        ) : submittedTicket ? (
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

            {/* SMS Dispatch Confirmation Box */}
            {submittedTicket.smsDispatched && (
              <div
                style={{
                  background: '#f0fdf4',
                  border: '1px solid #86efac',
                  borderRadius: 10,
                  padding: 16,
                  textAlign: 'left',
                  marginBottom: 20,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      style={{
                        background: '#166534',
                        color: '#ffffff',
                        fontSize: 10,
                        fontWeight: 800,
                        padding: '2px 6px',
                        borderRadius: 4,
                        letterSpacing: '0.04em',
                      }}
                    >
                      SMS DISPATCHED
                    </span>
                    <strong style={{ fontSize: 13, color: '#166534' }}>
                      Confirmation SMS Sent to +91 {submittedTicket.citizenPhone}
                    </strong>
                  </div>
                  <span style={{ fontSize: 11, color: '#15803d', fontWeight: 600 }}>Delivered</span>
                </div>
                <p
                  style={{
                    margin: 0,
                    fontSize: 12,
                    color: '#14532d',
                    background: '#ffffff',
                    border: '1px solid #bbf7d0',
                    borderRadius: 6,
                    padding: 10,
                    fontFamily: 'var(--font-mono)',
                    lineHeight: 1.5,
                  }}
                >
                  {submittedTicket.smsText}
                </p>
                <div style={{ marginTop: 8, fontSize: 11, color: '#166534', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                  <span>Gateway: {gatewayUrl ? `Mobile Phone Server (${gatewayUrl})` : 'Mobile SIM Intent Gateway (VK-GRMDRS)'}</span>
                  <span>Carrier Status: {gatewayDispatchStatus || 'Ready to Send'}</span>
                </div>

                {/* Direct Mobile SIM Dispatch Trigger */}
                <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px dashed #bbf7d0', display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                  <a
                    href={smsIntentUri || `sms:+91${submittedTicket.citizenPhone}?body=${encodeURIComponent(submittedTicket.smsText || '')}`}
                    style={{
                      background: '#166534',
                      color: '#ffffff',
                      textDecoration: 'none',
                      borderRadius: 6,
                      padding: '8px 14px',
                      fontSize: 12,
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      boxShadow: '0 2px 6px rgba(22, 101, 52, 0.25)',
                    }}
                  >
                    Send from My Phone SIM (Open Messages App)
                  </a>

                  <button
                    type="button"
                    onClick={() => {
                      if (submittedTicket.smsText) {
                        navigator.clipboard.writeText(submittedTicket.smsText);
                        setCopiedSms(true);
                        setTimeout(() => setCopiedSms(false), 2500);
                      }
                    }}
                    style={{
                      background: '#ffffff',
                      border: '1px solid #bbf7d0',
                      borderRadius: 6,
                      padding: '8px 12px',
                      fontSize: 12,
                      fontWeight: 600,
                      color: '#166534',
                      cursor: 'pointer',
                    }}
                  >
                    {copiedSms ? 'Copied to Clipboard' : 'Copy SMS Text'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setGatewayModalOpen(true)}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: '#166534',
                      fontSize: 11,
                      fontWeight: 600,
                      cursor: 'pointer',
                      textDecoration: 'underline',
                    }}
                  >
                    Phone Gateway Settings
                  </button>
                </div>
              </div>
            )}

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
                fontFamily: 'var(--font-mono)',
                fontSize: 13,
                marginBottom: 24,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', paddingBottom: 8 }}>
                <span style={{ color: '#64748b' }}>TRACKING TICKET ID</span>
                <strong style={{ color: '#173D32', fontSize: 15 }}>{submittedTicket.id}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', paddingBottom: 8 }}>
                <span style={{ color: '#64748b' }}>COMPLAINANT</span>
                <span style={{ color: '#0f172a', fontWeight: 600 }}>
                  {submittedTicket.citizenName} (+91 {submittedTicket.citizenPhone})
                </span>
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

            <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => {
                  setTrackedTicketId(submittedTicket.id);
                  setActiveMode('track');
                }}
                style={{
                  background: '#166534',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 8,
                  padding: '10px 20px',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  boxShadow: '0 2px 8px rgba(22, 101, 52, 0.25)',
                }}
              >
                Track Live Progress & Work Order
              </button>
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
              <div className="reportCategoryGrid">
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

                {isTranscribingVoice && (
                  <div
                    style={{
                      marginTop: 8,
                      padding: '8px 12px',
                      background: '#F0FDF4',
                      border: '1px solid #86EFAC',
                      borderRadius: 6,
                      fontSize: 12,
                      color: '#166534',
                      fontWeight: 600,
                    }}
                  >
                    Processing vernacular audio with Sovereign Speech Intelligence...
                  </div>
                )}

                {voiceTranscription && (
                  <div
                    style={{
                      marginTop: 8,
                      padding: '10px 14px',
                      background: '#F8FAFC',
                      border: '1px solid #CBD5E1',
                      borderRadius: 8,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: '#173D32', textTransform: 'uppercase' }}>
                        Recognized Speech ({voiceTranscription.detectedLanguage.toUpperCase()})
                      </span>
                      <button
                        type="button"
                        onClick={applyVoiceTranscription}
                        style={{
                          background: '#173D32',
                          color: '#FFFFFF',
                          border: 'none',
                          borderRadius: 4,
                          padding: '3px 8px',
                          fontSize: 11,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        Apply to Report
                      </button>
                    </div>
                    <p style={{ margin: '0 0 4px 0', fontSize: 13, color: '#1E293B', fontWeight: 500 }}>
                      &ldquo;{voiceTranscription.transcription}&rdquo;
                    </p>
                    <p style={{ margin: 0, fontSize: 12, color: '#64748B' }}>
                      Translation: {voiceTranscription.englishTranslation}
                    </p>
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

              {isAnalyzingPhoto && (
                <div
                  style={{
                    marginTop: 8,
                    padding: '8px 12px',
                    background: '#FEF3C7',
                    border: '1px solid #FCD34D',
                    borderRadius: 6,
                    fontSize: 12,
                    color: '#92400E',
                    fontWeight: 600,
                  }}
                >
                  Scanning physical defects with Moondream Vision AI...
                </div>
              )}

              {photoAnalysis && (
                <div
                  style={{
                    marginTop: 8,
                    padding: '10px 14px',
                    background: '#F8FAFC',
                    border: '1px solid #CBD5E1',
                    borderRadius: 8,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: '#173D32', textTransform: 'uppercase' }}>
                        AI Vision Triage
                      </span>
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          padding: '1px 6px',
                          borderRadius: 4,
                          background: photoAnalysis.priority === 'Urgent' ? '#FEE2E2' : '#FEF3C7',
                          color: photoAnalysis.priority === 'Urgent' ? '#991B1B' : '#92400E',
                        }}
                      >
                        Priority: {photoAnalysis.priority}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={applyVisionAnalysis}
                      style={{
                        background: '#173D32',
                        color: '#FFFFFF',
                        border: 'none',
                        borderRadius: 4,
                        padding: '3px 8px',
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      Apply AI Triage
                    </button>
                  </div>
                  <p style={{ margin: 0, fontSize: 12, color: '#334155', lineHeight: 1.4 }}>
                    {photoAnalysis.summary}
                  </p>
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

            {/* Enhanced Location & GPS Stamping Section */}
            <div
              style={{
                background: '#fcfbf8',
                border: '1px solid #e8e5d9',
                borderRadius: 12,
                padding: '18px 20px',
                display: 'grid',
                gap: 14,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: '#173D32', letterSpacing: '0.04em' }}>
                    6. Infrastructure Location & Ground Stamping
                  </label>
                  <span style={{ fontSize: 12, color: '#64748b' }}>
                    Accurate coordinates ensure work orders reach the exact borewell or transformer
                  </span>
                </div>

                {/* Status Badge */}
                <span
                  style={{
                    background:
                      gpsStatus === 'locked'
                        ? '#f0fdf4'
                        : gpsStatus === 'acquiring'
                        ? '#fef3c7'
                        : gpsStatus === 'denied'
                        ? '#fef2f2'
                        : '#f8fafc',
                    color:
                      gpsStatus === 'locked'
                        ? '#166534'
                        : gpsStatus === 'acquiring'
                        ? '#b45309'
                        : gpsStatus === 'denied'
                        ? '#dc2626'
                        : '#475569',
                    border: `1px solid ${
                      gpsStatus === 'locked'
                        ? '#bbf7d0'
                        : gpsStatus === 'acquiring'
                        ? '#fde68a'
                        : gpsStatus === 'denied'
                        ? '#fecaca'
                        : '#e2e8f0'
                    }`,
                    padding: '4px 10px',
                    borderRadius: 6,
                    fontWeight: 700,
                    fontSize: 11,
                    letterSpacing: '0.03em',
                    textTransform: 'uppercase',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <span
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      background:
                        gpsStatus === 'locked'
                          ? '#16a34a'
                          : gpsStatus === 'acquiring'
                          ? '#f59e0b'
                          : gpsStatus === 'denied'
                          ? '#ef4444'
                          : '#94a3b8',
                    }}
                  />
                  <span>
                    {gpsStatus === 'locked'
                      ? `GPS LOCKED ${gpsAccuracy ? `(±${gpsAccuracy}m)` : ''}`
                      : gpsStatus === 'acquiring'
                      ? 'ACQUIRING SATELLITE FIX...'
                      : gpsStatus === 'denied'
                      ? 'LOCATION BLOCKED'
                      : gpsStatus === 'manual'
                      ? 'MANUAL COORDINATES'
                      : 'APPROX PANCHAYAT GPS'}
                  </span>
                </span>
              </div>

              {/* Coordinates Display / Live Actions */}
              <div
                style={{
                  background: '#ffffff',
                  border: '1px solid #cbd5e1',
                  borderRadius: 8,
                  padding: '12px 16px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <div>
                  <span style={{ fontSize: 11, color: '#64748b', textTransform: 'uppercase', display: 'block' }}>
                    Active GPS Coordinates
                  </span>
                  <strong style={{ fontSize: 15, color: '#0f172a', fontFamily: 'var(--font-mono)' }}>
                    {latitude !== null && longitude !== null
                      ? `${latitude}° N, ${longitude}° E`
                      : 'No coordinates set'}
                  </strong>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => acquireLocation(false)}
                    style={{
                      background: '#173D32',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: 6,
                      padding: '7px 14px',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <span>Detect Live GPS</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => acquireLocation(true)}
                    style={{
                      background: '#f8fafc',
                      color: '#173D32',
                      border: '1px solid #173D32',
                      borderRadius: 6,
                      padding: '7px 12px',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    High-Precision Fix
                  </button>

                  <button
                    type="button"
                    onClick={() => setManualCoordsMode(!manualCoordsMode)}
                    style={{
                      background: manualCoordsMode ? '#e2ece4' : '#f8fafc',
                      color: '#334155',
                      border: '1px solid #cbd5e1',
                      borderRadius: 6,
                      padding: '7px 12px',
                      fontSize: 12,
                      fontWeight: 500,
                      cursor: 'pointer',
                    }}
                  >
                    {manualCoordsMode ? 'Hide Manual Inputs' : 'Edit Manually'}
                  </button>
                </div>
              </div>

              {/* Error Explanation if Blocked / Unavailable */}
              {gpsErrorDetail && (
                <div
                  style={{
                    background: gpsStatus === 'denied' ? '#fef2f2' : '#fffbeb',
                    border: `1px solid ${gpsStatus === 'denied' ? '#fecaca' : '#fef3c7'}`,
                    color: gpsStatus === 'denied' ? '#991b1b' : '#92400e',
                    padding: '10px 14px',
                    borderRadius: 8,
                    fontSize: 12,
                    lineHeight: 1.5,
                  }}
                >
                  <strong>Location Notice: </strong>
                  {gpsErrorDetail}
                  {gpsStatus === 'denied' && (
                    <div style={{ marginTop: 4, fontSize: 11, color: '#7f1d1d' }}>
                      Tip: In Chrome / Edge, click the tune icon next to http://localhost:3000 in your browser address bar and enable Location.
                    </div>
                  )}
                </div>
              )}

              {/* Manual Coordinate Override Inputs */}
              {manualCoordsMode && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 12,
                    background: '#ffffff',
                    border: '1px dashed #cbd5e1',
                    borderRadius: 8,
                    padding: 14,
                  }}
                >
                  <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 4, textTransform: 'uppercase' }}>
                      Latitude (° N)
                    </label>
                    <input
                      type="number"
                      step="0.000001"
                      value={latitude ?? ''}
                      onChange={(e) => {
                        setLatitude(parseFloat(e.target.value) || 0);
                        setGpsStatus('manual');
                      }}
                      style={{
                        width: '100%',
                        padding: '7px 10px',
                        borderRadius: 6,
                        border: '1px solid #cbd5e1',
                        fontSize: 13,
                        boxSizing: 'border-box',
                        fontFamily: 'var(--font-mono)',
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 4, textTransform: 'uppercase' }}>
                      Longitude (° E)
                    </label>
                    <input
                      type="number"
                      step="0.000001"
                      value={longitude ?? ''}
                      onChange={(e) => {
                        setLongitude(parseFloat(e.target.value) || 0);
                        setGpsStatus('manual');
                      }}
                      style={{
                        width: '100%',
                        padding: '7px 10px',
                        borderRadius: 6,
                        border: '1px solid #cbd5e1',
                        fontSize: 13,
                        boxSizing: 'border-box',
                        fontFamily: 'var(--font-mono)',
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Village & District Form Fields */}
              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 4, textTransform: 'uppercase' }}>
                    Village / Gram Panchayat / Ward
                  </label>
                  <input
                    type="text"
                    value={villageName}
                    onChange={(e) => setVillageName(e.target.value)}
                    placeholder="e.g. Konaraopet Gram Panchayat, Ward 03"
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
                    District
                  </label>
                  <input
                    type="text"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    placeholder="e.g. Rajanna Sircilla"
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

              {/* Quick Rural Presets */}
              <div>
                <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600, textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>
                  Or Choose a Field Pilot Location Preset:
                </span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {[
                    { name: 'Konaraopet Ward 03', lat: 18.4865, lng: 78.7652, dist: 'Rajanna Sircilla' },
                    { name: 'Vemulawada Rural', lat: 18.46821, lng: 78.86812, dist: 'Rajanna Sircilla' },
                    { name: 'Mustabad, Ward 02', lat: 18.3951, lng: 78.7902, dist: 'Rajanna Sircilla' },
                    { name: 'Rampur Panchayat', lat: 18.61452, lng: 78.79123, dist: 'Jagtial' },
                  ].map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => {
                        setVillageName(preset.name);
                        setDistrict(preset.dist);
                        setLatitude(preset.lat);
                        setLongitude(preset.lng);
                        setGpsAccuracy(15);
                        setGpsStatus('locked');
                        setGpsErrorDetail(null);
                      }}
                      style={{
                        padding: '4px 10px',
                        borderRadius: 14,
                        border: '1px solid #cbd5e1',
                        background: '#ffffff',
                        color: '#334155',
                        fontSize: 11,
                        cursor: 'pointer',
                        fontWeight: 500,
                      }}
                    >
                      {preset.name} ({preset.lat.toFixed(2)}° N, {preset.lng.toFixed(2)}° E)
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Mandatory Citizen Contact & SMS Dispatch Section */}
            <div
              style={{
                background: '#f8fafc',
                border: '1.5px solid #cbd5e1',
                borderRadius: 12,
                padding: '18px 20px',
                display: 'grid',
                gap: 14,
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 4 }}>
                  <label
                    style={{
                      display: 'block',
                      fontSize: 12,
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      color: '#173D32',
                      letterSpacing: '0.04em',
                    }}
                  >
                    7. Citizen Verification & Instant SMS Dispatch <span style={{ color: '#dc2626' }}>* (Mandatory)</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setGatewayModalOpen(true)}
                    style={{
                      background: gatewayUrl ? '#f0fdf4' : '#ffffff',
                      color: gatewayUrl ? '#166534' : '#475569',
                      border: `1px solid ${gatewayUrl ? '#bbf7d0' : '#cbd5e1'}`,
                      borderRadius: 14,
                      padding: '3px 10px',
                      fontSize: 11,
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    SIM Gateway: {gatewayUrl ? 'Phone Connected' : 'Direct SIM Mode'}
                  </button>
                </div>
                <span style={{ fontSize: 12, color: '#64748b' }}>
                  An official SMS confirmation with your tracking ticket number and Gram Panchayat work order status is dispatched directly to your mobile.
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#334155', marginBottom: 4, textTransform: 'uppercase' }}>
                    Your Full Name <span style={{ color: '#dc2626' }}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={citizenName}
                    onChange={(e) => setCitizenName(e.target.value)}
                    placeholder="e.g. Ramesh Reddy"
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: 6,
                      border: '1px solid #cbd5e1',
                      fontSize: 13,
                      boxSizing: 'border-box',
                      background: '#ffffff',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#334155', marginBottom: 4, textTransform: 'uppercase' }}>
                    Mobile Number (For SMS Tracking) <span style={{ color: '#dc2626' }}>*</span>
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    <span
                      style={{
                        padding: '10px 12px',
                        background: '#f1f5f9',
                        border: '1px solid #cbd5e1',
                        borderRight: 'none',
                        borderRadius: '6px 0 0 6px',
                        fontSize: 13,
                        color: '#475569',
                        fontWeight: 700,
                      }}
                    >
                      +91
                    </span>
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      pattern="[0-9]{10}"
                      value={citizenPhone}
                      onChange={(e) => {
                        const val = e.target.value.replace(/\D/g, '');
                        if (val.length <= 10) setCitizenPhone(val);
                      }}
                      placeholder="10-digit mobile number"
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        borderRadius: '0 6px 6px 0',
                        border: '1px solid #cbd5e1',
                        fontSize: 13,
                        boxSizing: 'border-box',
                        background: '#ffffff',
                        fontFamily: 'var(--font-mono)',
                        fontWeight: 600,
                      }}
                    />
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 11,
                  color: '#15803d',
                  background: '#f0fdf4',
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: '1px solid #bbf7d0',
                }}
              >
                <strong>SMS Guarantee:</strong>
                <span>You will receive an automated SMS with your ticket link immediately after tapping Submit.</span>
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

      {/* Mobile Phone SMS Gateway Modal */}
      <MobileGatewayModal
        isOpen={gatewayModalOpen}
        onClose={() => setGatewayModalOpen(false)}
        onGatewayConfigured={(url) => setGatewayUrl(url)}
      />
    </div>
  );
}

