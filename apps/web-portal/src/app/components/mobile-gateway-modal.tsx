'use client';

import React, { useState, useEffect } from 'react';

interface MobileGatewayModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGatewayConfigured?: (url: string) => void;
}

export function MobileGatewayModal({
  isOpen,
  onClose,
  onGatewayConfigured,
}: MobileGatewayModalProps) {
  const [gatewayUrl, setGatewayUrl] = useState('');
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    status: 'connected' | 'unreachable' | 'idle';
    message: string;
  }>({ status: 'idle', message: '' });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('gramdristi_mobile_gateway_url') || '';
      setGatewayUrl(saved);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const testConnection = async () => {
    if (!gatewayUrl.trim()) {
      setTestResult({
        status: 'unreachable',
        message: 'Please enter your phone gateway URL (e.g. http://192.168.10.XX:8080).',
      });
      return;
    }

    setIsTesting(true);
    setTestResult({ status: 'idle', message: 'Pinging phone gateway...' });

    try {
      let cleanUrl = gatewayUrl.trim().replace(/\/+$/, '');
      if (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
        cleanUrl = `http://${cleanUrl}`;
      }
      // Force plain http:// for local LAN IP addresses to prevent TLS handshake errors
      cleanUrl = cleanUrl.replace(/^https:\/\/(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[0-1])\.|localhost|127\.0\.0\.1)/i, 'http://$1');

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);

      const res = await fetch(`${cleanUrl}/health`, {
        method: 'GET',
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (res.ok) {
        setTestResult({
          status: 'connected',
          message: 'Connected successfully to Android Gateway Server.',
        });
        localStorage.setItem('gramdristi_mobile_gateway_url', cleanUrl);
        if (onGatewayConfigured) onGatewayConfigured(cleanUrl);
      } else {
        setTestResult({
          status: 'unreachable',
          message: `Gateway responded with HTTP status ${res.status}. Check phone server logs.`,
        });
      }
    } catch {
      setTestResult({
        status: 'unreachable',
        message:
          'Could not reach phone gateway. Ensure your Android phone and PC are on the same Wi-Fi network.',
      });
    } finally {
      setIsTesting(false);
    }
  };

  const saveConfiguration = () => {
    let cleanUrl = gatewayUrl.trim().replace(/\/+$/, '');
    if (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
      cleanUrl = `http://${cleanUrl}`;
    }
    cleanUrl = cleanUrl.replace(/^https:\/\/(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[0-1])\.|localhost|127\.0\.0\.1)/i, 'http://$1');
    localStorage.setItem('gramdristi_mobile_gateway_url', cleanUrl);
    if (onGatewayConfigured) onGatewayConfigured(cleanUrl);
    onClose();
  };

  const clearGateway = () => {
    localStorage.removeItem('gramdristi_mobile_gateway_url');
    setGatewayUrl('');
    setTestResult({
      status: 'idle',
      message: 'Reverted to Direct 1-Tap SIM dispatch mode.',
    });
    if (onGatewayConfigured) onGatewayConfigured('');
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        background: 'rgba(15, 23, 42, 0.75)',
        backdropFilter: 'blur(4px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          background: '#ffffff',
          borderRadius: 16,
          maxWidth: 620,
          width: '100%',
          maxHeight: '90vh',
          overflowY: 'auto',
          boxShadow: '0 20px 45px rgba(0, 0, 0, 0.25)',
          padding: 24,
          boxSizing: 'border-box',
          display: 'grid',
          gap: 18,
          color: '#173D32',
          fontFamily: 'Manrope, Poppins, system-ui, sans-serif',
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: '#b7a16a',
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                display: 'block',
              }}
            >
              Hardware Integration
            </span>
            <h2 style={{ fontSize: 20, fontWeight: 700, margin: '2px 0 0 0', color: '#173D32' }}>
              Mobile Phone SMS Sender Gateway
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: '#f1f5f9',
              border: 'none',
              borderRadius: '50%',
              width: 32,
              height: 32,
              cursor: 'pointer',
              fontWeight: 700,
              color: '#64748b',
            }}
          >
            ✕
          </button>
        </div>

        {/* Intro */}
        <p style={{ margin: 0, fontSize: 13, color: '#64748b', lineHeight: 1.5 }}>
          Configure your personal mobile phone and SIM card as the SMS dispatch engine for GramDristi complaint notifications.
        </p>

        {/* 3 Supported Modes Banner */}
        <div
          style={{
            background: '#fcfbf8',
            border: '1px solid #e8e5d9',
            borderRadius: 10,
            padding: 14,
            display: 'grid',
            gap: 10,
            fontSize: 12,
          }}
        >
          <strong style={{ fontSize: 13, color: '#173D32' }}>Supported Dispatch Methods:</strong>
          <div style={{ display: 'grid', gap: 8 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <span style={{ background: '#173D32', color: '#fff', fontSize: 10, padding: '2px 6px', borderRadius: 4, fontWeight: 700 }}>
                1
              </span>
              <div>
                <strong>Direct 1-Tap SIM Link (Default)</strong>: Zero setup. When you submit a report, tap the generated button to launch your phone messages app pre-filled with the ticket.
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <span style={{ background: '#b7a16a', color: '#fff', fontSize: 10, padding: '2px 6px', borderRadius: 4, fontWeight: 700 }}>
                2
              </span>
              <div>
                <strong>Wi-Fi Android HTTP Gateway</strong>: Run the lightweight Python gateway script (or any Android SMS Gateway app) on your phone. Connect via Wi-Fi URL.
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <span style={{ background: '#475569', color: '#fff', fontSize: 10, padding: '2px 6px', borderRadius: 4, fontWeight: 700 }}>
                3
              </span>
              <div>
                <strong>USB ADB Relay</strong>: Connect your Android phone to this PC via USB with USB debugging enabled.
              </div>
            </div>
          </div>
        </div>

        {/* Gateway URL Input */}
        <div>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', marginBottom: 6, color: '#334155' }}>
            Android Phone Gateway Local URL (Optional)
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              type="text"
              value={gatewayUrl}
              onChange={(e) => setGatewayUrl(e.target.value)}
              placeholder="e.g. http://192.168.1.15:8080 or http://localhost:8080"
              style={{
                flex: 1,
                padding: '10px 12px',
                borderRadius: 8,
                border: '1px solid #cbd5e1',
                fontSize: 13,
                fontFamily: 'monospace',
                outline: 'none',
              }}
            />
            <button
              type="button"
              disabled={isTesting}
              onClick={testConnection}
              style={{
                background: '#f1f5f9',
                border: '1px solid #cbd5e1',
                borderRadius: 8,
                padding: '0 16px',
                fontSize: 12,
                fontWeight: 600,
                color: '#334155',
                cursor: isTesting ? 'wait' : 'pointer',
              }}
            >
              {isTesting ? 'Testing...' : 'Test Connection'}
            </button>
          </div>
        </div>

        {/* Test Result Message */}
        {testResult.message && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: 8,
              fontSize: 12,
              background:
                testResult.status === 'connected'
                  ? '#f0fdf4'
                  : testResult.status === 'unreachable'
                  ? '#fef2f2'
                  : '#f8fafc',
              border: `1px solid ${
                testResult.status === 'connected'
                  ? '#bbf7d0'
                  : testResult.status === 'unreachable'
                  ? '#fecaca'
                  : '#e2e8f0'
              }`,
              color:
                testResult.status === 'connected'
                  ? '#166534'
                  : testResult.status === 'unreachable'
                  ? '#991b1b'
                  : '#475569',
            }}
          >
            {testResult.message}
          </div>
        )}

        {/* Quick Setup Instructions for Phone Server */}
        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: 12, fontSize: 11, fontFamily: 'monospace' }}>
          <div style={{ color: '#0f172a', fontWeight: 700, marginBottom: 4 }}>
            Quick Termux Android Command (To Run on Phone):
          </div>
          <div style={{ background: '#0f172a', color: '#e2e8f0', padding: 8, borderRadius: 6, userSelect: 'all' }}>
            pkg install python termux-api -y && python tools/mobile-sms-gateway/android_sms_gateway.py --port 8080
          </div>
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
          <button
            type="button"
            onClick={clearGateway}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#64748b',
              fontSize: 12,
              cursor: 'pointer',
              textDecoration: 'underline',
            }}
          >
            Reset to Direct 1-Tap SIM Mode
          </button>

          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: 8,
                padding: '9px 16px',
                fontSize: 13,
                fontWeight: 600,
                color: '#475569',
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={saveConfiguration}
              style={{
                background: '#173D32',
                border: 'none',
                borderRadius: 8,
                padding: '9px 20px',
                fontSize: 13,
                fontWeight: 600,
                color: '#ffffff',
                cursor: 'pointer',
              }}
            >
              Save Gateway Configuration
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

