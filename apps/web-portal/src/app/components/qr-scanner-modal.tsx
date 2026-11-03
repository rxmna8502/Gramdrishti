'use client';

// Purpose: High-speed, camera-based QR code scanner modal for GramDristi.
// Why it exists: Enables citizens and rural field officers to scan physical asset QR codes on infrastructure.
// Architecture fit: Decodes QR codes via BarcodeDetector / jsQR and populates grievance & inspection workflows.

import React, { useEffect, useRef, useState, useCallback } from 'react';
import jsQR from 'jsqr';
import { useTranslation } from '../i18n/context';

export interface ScannedAssetData {
  raw: string;
  assetId?: string;
  infraType?: string;
  location?: string;
  district?: string;
  scheme?: string;
  lat?: number;
  lng?: number;
}

export function parseAssetQrPayload(raw: string): ScannedAssetData {
  const result: ScannedAssetData = { raw };

  // 1. Try URL parameters (e.g. https://gramdristi.gov.in/report?asset_id=JJM-TS-0492&type=Borewell...)
  try {
    if (raw.includes('?') || raw.startsWith('http')) {
      const url = new URL(raw.startsWith('http') ? raw : `https://gramdristi.local/${raw}`);
      const assetId = url.searchParams.get('asset_id') || url.searchParams.get('id');
      const infraType = url.searchParams.get('infra_type') || url.searchParams.get('type');
      const location = url.searchParams.get('location') || url.searchParams.get('village');
      const district = url.searchParams.get('district');
      const scheme = url.searchParams.get('scheme');
      const latStr = url.searchParams.get('lat');
      const lngStr = url.searchParams.get('lng');

      if (assetId) result.assetId = assetId;
      if (infraType) result.infraType = infraType;
      if (location) result.location = location;
      if (district) result.district = district;
      if (scheme) result.scheme = scheme;
      if (latStr) result.lat = parseFloat(latStr);
      if (lngStr) result.lng = parseFloat(lngStr);

      if (result.assetId) return result;
    }
  } catch {
    // Not a standard URL, continue to JSON parsing
  }

  // 2. Try JSON payload
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed === 'object' && parsed !== null) {
      return {
        raw,
        assetId: parsed.assetId || parsed.asset_id || parsed.id,
        infraType: parsed.infraType || parsed.infra_type || parsed.type,
        location: parsed.location || parsed.village,
        district: parsed.district,
        scheme: parsed.scheme,
        lat: parsed.lat || parsed.latitude,
        lng: parsed.lng || parsed.longitude,
      };
    }
  } catch {
    // Not JSON, continue to raw token check
  }

  // 3. Fallback: Raw text identifier (e.g. JJM-TS-0492 or BOREWELL-302)
  const cleaned = raw.trim();
  if (cleaned.length > 2) {
    result.assetId = cleaned;
  }

  return result;
}

export function QrScannerModal({
  isOpen,
  onClose,
  onScan,
}: Readonly<{
  isOpen: boolean;
  onClose: () => void;
  onScan: (data: ScannedAssetData) => void;
}>) {
  const { t } = useTranslation();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animFrameRef = useRef<number | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [torchOn, setTorchOn] = useState(false);
  const [scannedFeedback, setScannedFeedback] = useState(false);

  // Play haptic feedback and gentle beep on successful scan
  const triggerSuccessFeedback = useCallback(() => {
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate([80, 40, 80]);
      }
      const audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, audioCtx.currentTime); // A5 note
      gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.16);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.16);
    } catch {
      // Audio or vibration unavailable in this environment
    }
  }, []);

  const handleScanSuccess = useCallback((raw: string) => {
    setScannedFeedback(true);
    triggerSuccessFeedback();
    const parsed = parseAssetQrPayload(raw);
    setTimeout(() => {
      onScan(parsed);
      onClose();
    }, 400);
  }, [onScan, onClose, triggerSuccessFeedback]);

  // Frame processing loop
  const scanFrame = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;

    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'dontInvert',
        });

        if (code && code.data.trim()) {
          handleScanSuccess(code.data);
          return; // Stop animation loop once found
        }
      }
    }

    animFrameRef.current = requestAnimationFrame(scanFrame);
  }, [handleScanSuccess]);

  // Camera initialization
  const startCamera = useCallback(async () => {
    setErrorMessage(null);
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorMessage('Camera access is not supported by your browser.');
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setCameraActive(true);
        animFrameRef.current = requestAnimationFrame(scanFrame);
      }
    } catch (err) {
      const errName = (err as Error).name;
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setErrorMessage('Camera permission was denied. Please allow camera access in your browser settings.');
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setErrorMessage('No camera device found on this system.');
      } else {
        setErrorMessage('Unable to activate camera. You can still upload a QR photo below.');
      }
      setCameraActive(false);
    }
  }, [facingMode, scanFrame]);

  // Stop camera and cleanup
  const stopCamera = useCallback(() => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
    setTorchOn(false);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setScannedFeedback(false);
      startCamera();
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [isOpen, startCamera, stopCamera]);

  // Switch camera front/back
  const toggleFacingMode = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  // Toggle flashlight / torch
  const toggleTorch = async () => {
    if (!streamRef.current) return;
    const track = streamRef.current.getVideoTracks()[0];
    const capabilities = track.getCapabilities?.() as { torch?: boolean };
    if (capabilities?.torch) {
      try {
        const nextState = !torchOn;
        await track.applyConstraints({
          advanced: [{ torch: nextState } as MediaTrackConstraintSet],
        });
        setTorchOn(nextState);
      } catch {
        // Torch constraint failed
      }
    }
  };

  // Gallery image fallback decoder
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, img.width, img.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height);
        if (code && code.data.trim()) {
          handleScanSuccess(code.data);
        } else {
          setErrorMessage('No valid QR code detected in the selected image. Please try another photo.');
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="QR Code Scanner"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(15, 23, 42, 0.88)',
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
          maxWidth: 480,
          background: '#132822',
          border: '1px solid rgba(183, 161, 106, 0.35)',
          borderRadius: 16,
          overflow: 'hidden',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.55)',
          color: '#ffffff',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: 'rgba(23, 61, 50, 0.5)',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: cameraActive ? '#22c55e' : '#eab308',
                }}
              />
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, letterSpacing: '0.02em' }}>
                {t('scanner.title', undefined, 'Scan Infrastructure Tag')}
              </h3>
            </div>
            <p style={{ margin: '2px 0 0 0', fontSize: 12, color: '#94a3b8' }}>
              {t('scanner.subtitle', undefined, 'Align the asset QR code within the frame')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Scanner"
            style={{
              background: 'rgba(255, 255, 255, 0.1)',
              border: 'none',
              borderRadius: '50%',
              width: 32,
              height: 32,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              cursor: 'pointer',
              fontSize: 16,
              fontWeight: 'bold',
            }}
          >
            ×
          </button>
        </div>

        {/* Camera Viewport */}
        <div
          style={{
            position: 'relative',
            width: '100%',
            height: 320,
            background: '#0a1612',
            overflow: 'hidden',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <video
            ref={videoRef}
            playsInline
            muted
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
            }}
          />
          <canvas ref={canvasRef} style={{ display: 'none' }} />

          {/* Scanner Reticle and Guide Overlay */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              pointerEvents: 'none',
            }}
          >
            <div
              style={{
                position: 'relative',
                width: 220,
                height: 220,
                border: scannedFeedback ? '2px solid #22c55e' : '2px solid rgba(183, 161, 106, 0.5)',
                borderRadius: 16,
                boxShadow: scannedFeedback
                  ? '0 0 30px rgba(34, 197, 94, 0.6)'
                  : '0 0 0 9999px rgba(10, 22, 18, 0.6)',
                transition: 'all 0.25s ease',
              }}
            >
              {/* Corner brackets */}
              <div
                style={{
                  position: 'absolute',
                  top: -2,
                  left: -2,
                  width: 24,
                  height: 24,
                  borderTop: '4px solid #b7a16a',
                  borderLeft: '4px solid #b7a16a',
                  borderTopLeftRadius: 16,
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  top: -2,
                  right: -2,
                  width: 24,
                  height: 24,
                  borderTop: '4px solid #b7a16a',
                  borderRight: '4px solid #b7a16a',
                  borderTopRightRadius: 16,
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  bottom: -2,
                  left: -2,
                  width: 24,
                  height: 24,
                  borderBottom: '4px solid #b7a16a',
                  borderLeft: '4px solid #b7a16a',
                  borderBottomLeftRadius: 16,
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  bottom: -2,
                  right: -2,
                  width: 24,
                  height: 24,
                  borderBottom: '4px solid #b7a16a',
                  borderRight: '4px solid #b7a16a',
                  borderBottomRightRadius: 16,
                }}
              />

              {/* Animated laser scan sweep */}
              {!scannedFeedback && (
                <div
                  style={{
                    position: 'absolute',
                    left: 4,
                    right: 4,
                    height: 2,
                    background: 'linear-gradient(90deg, transparent, #22c55e, #b7a16a, transparent)',
                    boxShadow: '0 0 8px #22c55e',
                    animation: 'scanSweep 2.2s ease-in-out infinite alternate',
                  }}
                />
              )}

              {scannedFeedback && (
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background: 'rgba(34, 197, 94, 0.2)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 14,
                    fontWeight: 700,
                    color: '#22c55e',
                    fontSize: 14,
                  }}
                >
                  TAG RECOGNIZED
                </div>
              )}
            </div>
          </div>

          {/* Error Banner */}
          {errorMessage && (
            <div
              style={{
                position: 'absolute',
                bottom: 12,
                left: 16,
                right: 16,
                background: 'rgba(239, 68, 68, 0.95)',
                color: '#ffffff',
                padding: '8px 12px',
                borderRadius: 8,
                fontSize: 12,
                textAlign: 'center',
                boxShadow: '0 4px 12px rgba(0, 0, 0, 0.3)',
              }}
            >
              {errorMessage}
            </div>
          )}
        </div>

        {/* Controls Footer */}
        <div
          style={{
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            background: 'rgba(19, 40, 34, 0.95)',
          }}
        >
          {/* Action Row */}
          <div style={{ display: 'flex', gap: 10, justifyContent: 'space-between' }}>
            <button
              type="button"
              onClick={toggleFacingMode}
              style={{
                flex: 1,
                background: 'rgba(255, 255, 255, 0.08)',
                border: '1px solid rgba(255, 255, 255, 0.15)',
                borderRadius: 8,
                color: '#e2e8f0',
                padding: '8px 12px',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Flip Camera ({facingMode === 'environment' ? 'Back' : 'Front'})
            </button>

            <button
              type="button"
              onClick={toggleTorch}
              style={{
                background: torchOn ? '#b7a16a' : 'rgba(255, 255, 255, 0.08)',
                border: '1px solid rgba(255, 255, 255, 0.15)',
                borderRadius: 8,
                color: torchOn ? '#173d32' : '#e2e8f0',
                padding: '8px 16px',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {torchOn ? 'Torch ON' : 'Torch OFF'}
            </button>
          </div>

          {/* Photo File Fallback */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingTop: 8,
              borderTop: '1px solid rgba(255, 255, 255, 0.08)',
            }}
          >
            <span style={{ fontSize: 12, color: '#94a3b8' }}>
              Have a saved sticker photo?
            </span>
            <label
              style={{
                background: 'transparent',
                border: '1px dashed #b7a16a',
                borderRadius: 6,
                color: '#b7a16a',
                padding: '5px 12px',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Upload Photo
              <input
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                style={{ display: 'none' }}
              />
            </label>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes scanSweep {
          0% { top: 6px; }
          100% { top: 210px; }
        }
      `}</style>
    </div>
  );
}

