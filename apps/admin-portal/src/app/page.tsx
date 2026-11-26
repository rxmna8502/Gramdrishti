'use client';

/*
 * GramDristi - Executive Operations Command Center
 * Tagline: Insight Beyond the Obvious.
 * Purpose: RBAC-protected administrative cockpit providing fleet health, grievance oversight,
 * work order monitoring, sovereign AI telemetry, diagnostic probes, and identity/access administration.
 */

import React, { useState, useEffect, useCallback, FormEvent } from 'react';

interface AdminUser {
  id: string;
  username: string;
  email: string;
  fullName: string;
  phoneNumber?: string | null;
  status?: string;
  roles: string[];
  permissions: string[];
  lastLoginAt?: string | null;
}

interface RoleCatalogItem {
  id: string;
  name: string;
  description?: string;
  permissions: string[];
}

interface ServiceProbe {
  name: string;
  url: string;
  status: 'UP' | 'DOWN';
  latencyMs: number;
}

interface PlatformStatusData {
  platform: string;
  tagline: string;
  status: 'HEALTHY' | 'DEGRADED';
  healthyServices: number;
  totalServices: number;
  totalExecutionTimeMs: number;
  kpis: {
    totalGrievances: number;
    totalWorkOrders: number;
    activeModelsCount: number;
    activeModels: string[];
    activeCollectionsCount: number;
    activeCollections: string[];
    notificationsSpool: number;
  };
  services: ServiceProbe[];
  grievancesSample: Array<{
    id: string;
    ticketId: string;
    citizenName: string;
    citizenPhone: string;
    village: string;
    ward: string;
    category: string;
    priority: string;
    status: string;
    scheme: string;
    assignedLineman?: {
      name: string;
      phone: string;
    };
    linemanEtaHours?: number;
    createdAt: string;
  }>;
}

interface AuditReport {
  summary: {
    total: number;
    passed: number;
    warned: number;
    failed: number;
    operationalStatus: string;
    totalExecutionTimeMs: number;
  };
  checks: Array<{
    id: string;
    subsystem: string;
    component: string;
    status: 'PASS' | 'WARN' | 'FAIL';
    latencyMs: number;
    message: string;
  }>;
}

interface LiveFeedEvent {
  id: string;
  type: 'GRIEVANCE' | 'DISPATCH' | 'WORK_ORDER' | 'SYSTEM' | 'HEARTBEAT';
  timestamp: string;
  title: string;
  subtitle: string;
}

const ACTIVITY_PORTAL_URL = process.env.NEXT_PUBLIC_ACTIVITY_PORTAL_URL || 'http://localhost:3002';
const WEB_PORTAL_URL = process.env.NEXT_PUBLIC_WEB_PORTAL_URL || 'http://localhost:3000';

export default function AdminPortalPage() {
  const [authState, setAuthState] = useState<'checking' | 'unauthenticated' | 'authenticated'>(
    'checking',
  );
  const [currentUser, setCurrentUser] = useState<AdminUser | null>(null);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  const [activeTab, setActiveTab] = useState<
    'fleet' | 'grievances' | 'live' | 'ai' | 'audit' | 'users'
  >('fleet');
  const [data, setData] = useState<PlatformStatusData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Real-Time SSE Telemetry State
  const [sseStatus, setSseStatus] = useState<'CONNECTED' | 'CONNECTING' | 'DISCONNECTED'>(
    'CONNECTING',
  );
  const [liveEvents, setLiveEvents] = useState<LiveFeedEvent[]>([]);
  const [lastHeartbeat, setLastHeartbeat] = useState<string | null>(null);

  // Diagnostic Audit State
  const [auditReport, setAuditReport] = useState<AuditReport | null>(null);
  const [runningAudit, setRunningAudit] = useState(false);

  // Identity & User Access Management State
  const [managedUsers, setManagedUsers] = useState<AdminUser[]>([]);
  const [roleCatalog, setRoleCatalog] = useState<RoleCatalogItem[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userActionNotice, setUserActionNotice] = useState('');
  const [userActionError, setUserActionError] = useState('');
  const [resetTarget, setResetTarget] = useState<AdminUser | null>(null);
  const [resetPasswordInput, setResetPasswordInput] = useState('');
  const [roleTarget, setRoleTarget] = useState<AdminUser | null>(null);
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [userActionBusy, setUserActionBusy] = useState(false);

  const handleUnauthorized = useCallback((message?: string) => {
    setCurrentUser(null);
    setData(null);
    setManagedUsers([]);
    setAuditReport(null);
    setLiveEvents([]);
    setAuthState('unauthenticated');
    if (message) setAuthError(message);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch('/api/auth/session', { cache: 'no-store' });
        const body = (await res.json().catch(() => null)) as {
          authenticated?: boolean;
          user?: AdminUser;
          error?: string;
        } | null;
        if (cancelled) return;
        if (res.ok && body?.authenticated && body.user) {
          setCurrentUser(body.user);
          setAuthState('authenticated');
          setAuthError('');
        } else {
          setCurrentUser(null);
          setAuthState('unauthenticated');
          if (res.status === 403 && body?.error) {
            setAuthError(body.error);
          }
        }
      } catch {
        if (!cancelled) {
          setCurrentUser(null);
          setAuthState('unauthenticated');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSignIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail.trim(), password: loginPassword }),
      });
      const body = (await res.json().catch(() => null)) as {
        authenticated?: boolean;
        user?: AdminUser;
        error?: string;
      } | null;
      if (!res.ok || !body?.authenticated || !body.user) {
        setAuthError(body?.error || 'Sign-in failed. Verify administrator credentials.');
        return;
      }
      setCurrentUser(body.user);
      setLoginPassword('');
      setAuthState('authenticated');
    } catch {
      setAuthError('Unable to reach administrator authentication service.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless
    }
    handleUnauthorized('');
  };

  const fetchStatus = useCallback(async () => {
    try {
      setRefreshing(true);
      const res = await fetch('/api/status', { cache: 'no-store' });
      if (res.status === 401 || res.status === 403) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        handleUnauthorized(errBody?.error || 'Administrator session ended.');
        return;
      }
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (err) {
      console.error('Failed to fetch platform status:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [handleUnauthorized]);

  const fetchUsers = useCallback(async () => {
    try {
      setUsersLoading(true);
      setUserActionError('');
      const res = await fetch('/api/users', { cache: 'no-store' });
      if (res.status === 401 || res.status === 403) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        handleUnauthorized(errBody?.error || 'Administrator session ended.');
        return;
      }
      const body = (await res.json().catch(() => null)) as {
        users?: AdminUser[];
        roles?: RoleCatalogItem[];
        error?: string;
      } | null;
      if (!res.ok) {
        setUserActionError(body?.error || 'Failed to load user directory.');
        return;
      }
      setManagedUsers(body?.users || []);
      setRoleCatalog(body?.roles || []);
    } catch {
      setUserActionError('Failed to query identity directory.');
    } finally {
      setUsersLoading(false);
    }
  }, [handleUnauthorized]);

  const triggerAudit = async () => {
    try {
      setRunningAudit(true);
      const res = await fetch('/api/audit', { method: 'POST' });
      if (res.status === 401 || res.status === 403) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        handleUnauthorized(errBody?.error || 'Administrator session ended.');
        return;
      }
      if (res.ok) {
        const json = await res.json();
        setAuditReport(json);
        setActiveTab('audit');
      }
    } catch (err) {
      console.error('Failed to run audit:', err);
    } finally {
      setRunningAudit(false);
    }
  };

  const runUserAction = async (
    userId: string,
    payload: {
      action: 'activate' | 'deactivate' | 'reset-password' | 'update-roles';
      newPassword?: string;
      roles?: string[];
    },
    successText: string,
  ) => {
    try {
      setUserActionBusy(true);
      setUserActionError('');
      setUserActionNotice('');
      const res = await fetch(`/api/users/${encodeURIComponent(userId)}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.status === 401 || res.status === 403) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        handleUnauthorized(errBody?.error || 'Administrator session ended.');
        return false;
      }
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setUserActionError(body?.error || 'Unable to complete identity operation.');
        return false;
      }
      setUserActionNotice(successText);
      await fetchUsers();
      return true;
    } catch {
      setUserActionError('Identity operation request failed.');
      return false;
    } finally {
      setUserActionBusy(false);
    }
  };

  useEffect(() => {
    if (authState !== 'authenticated') return;
    void fetchStatus();
    void fetchUsers();
    const interval = setInterval(() => {
      void fetchStatus();
    }, 15000);
    return () => clearInterval(interval);
  }, [authState, fetchStatus, fetchUsers]);

  useEffect(() => {
    if (authState !== 'authenticated') return;
    if (typeof window === 'undefined' || !('EventSource' in window)) {
      setSseStatus('DISCONNECTED');
      return;
    }

    let eventSource: EventSource | null = null;
    let retryTimeout: ReturnType<typeof setTimeout> | null = null;

    const connectSSE = () => {
      setSseStatus('CONNECTING');
      try {
        eventSource = new EventSource('/api/status/stream');

        eventSource.onopen = () => {
          setSseStatus('CONNECTED');
        };

        eventSource.onerror = () => {
          setSseStatus('DISCONNECTED');
          if (eventSource) {
            eventSource.close();
          }
          retryTimeout = setTimeout(connectSSE, 6000);
        };

        eventSource.addEventListener('connection.established', (e: MessageEvent) => {
          try {
            const payload = JSON.parse(e.data);
            setLiveEvents((prev) => [
              {
                id: payload.id || `conn-${Date.now()}`,
                type: 'SYSTEM',
                timestamp: new Date().toLocaleTimeString(),
                title: 'Telemetry Stream Connected',
                subtitle: `Active Subscribers: ${payload.data?.activeSubscribers ?? 1}`,
              },
              ...prev.slice(0, 24),
            ]);
          } catch {}
        });

        eventSource.addEventListener('telemetry.heartbeat', () => {
          setLastHeartbeat(new Date().toLocaleTimeString());
        });

        eventSource.addEventListener('grievance.created', (e: MessageEvent) => {
          try {
            const payload = JSON.parse(e.data);
            const d = payload.data || {};
            setLiveEvents((prev) => [
              {
                id: payload.id || `grv-${Date.now()}`,
                type: 'GRIEVANCE',
                timestamp: new Date().toLocaleTimeString(),
                title: `Grievance #${d.ticketId || 'N/A'} Reported`,
                subtitle: `${d.citizenName || 'Citizen'} (${d.village || 'Village'}) - ${d.infraTitle || d.category || 'Asset'}`,
              },
              ...prev.slice(0, 24),
            ]);
          } catch {}
        });

        eventSource.addEventListener('grievance.dispatched', (e: MessageEvent) => {
          try {
            const payload = JSON.parse(e.data);
            const d = payload.data || {};
            setLiveEvents((prev) => [
              {
                id: payload.id || `dsp-${Date.now()}`,
                type: 'DISPATCH',
                timestamp: new Date().toLocaleTimeString(),
                title: `Lineman Dispatched #${d.ticketId || 'N/A'}`,
                subtitle: `${d.linemanName || 'Field Technician'} assigned. ETA: ${d.etaHours || 3}h`,
              },
              ...prev.slice(0, 24),
            ]);
          } catch {}
        });

        eventSource.addEventListener('workorder.created', (e: MessageEvent) => {
          try {
            const payload = JSON.parse(e.data);
            const d = payload.data || {};
            setLiveEvents((prev) => [
              {
                id: payload.id || `wo-${Date.now()}`,
                type: 'WORK_ORDER',
                timestamp: new Date().toLocaleTimeString(),
                title: `Work Order Approved #${d.orderId || 'N/A'}`,
                subtitle: `Contractor: ${d.contractor || 'Panchayat Cell'} | Budget: INR ${d.budget || '14,200'}`,
              },
              ...prev.slice(0, 24),
            ]);
          } catch {}
        });
      } catch {
        setSseStatus('DISCONNECTED');
      }
    };

    connectSSE();

    return () => {
      if (eventSource) eventSource.close();
      if (retryTimeout) clearTimeout(retryTimeout);
    };
  }, [authState]);

  if (authState === 'checking') {
    return (
      <main
        style={{
          minHeight: '100vh',
          background: '#f8fafc',
          color: '#0f172a',
          fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
        }}
      >
        <div
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 12,
            padding: '28px 32px',
            textAlign: 'center',
            boxShadow: '0 4px 12px rgba(15, 23, 42, 0.05)',
          }}
        >
          <div style={{ fontSize: 18, fontWeight: 800, color: '#166534' }}>GramDristi</div>
          <div style={{ fontSize: 13, color: '#64748b', marginTop: 6 }}>
            Verifying administrator credentials and RBAC clearance...
          </div>
        </div>
      </main>
    );
  }

  if (authState === 'unauthenticated') {
    return (
      <main
        style={{
          minHeight: '100vh',
          background: 'linear-gradient(180deg, #f8fafc 0%, #eef2f6 100%)',
          color: '#0f172a',
          fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
        }}
      >
        <section
          aria-label="Administrator authentication gate"
          style={{
            width: '100%',
            maxWidth: 440,
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 14,
            padding: '32px',
            boxShadow: '0 10px 28px rgba(15, 23, 42, 0.08)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: 8,
                background: '#166534',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                fontSize: 17,
              }}
            >
              GD
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 18, fontWeight: 800, color: '#0f172a' }}>GramDristi</span>
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    background: '#f1f5f9',
                    color: '#475569',
                    padding: '2px 7px',
                    borderRadius: 4,
                    border: '1px solid #cbd5e1',
                  }}
                >
                  ADMIN PORTAL
                </span>
              </div>
              <div style={{ fontSize: 12, color: '#64748b' }}>Insight Beyond the Obvious.</div>
            </div>
          </div>

          <h1 style={{ fontSize: 20, fontWeight: 800, margin: '0 0 6px 0', color: '#0f172a' }}>
            Operations Command Sign-In
          </h1>
          <p style={{ fontSize: 13, color: '#475569', margin: '0 0 20px 0', lineHeight: 1.5 }}>
            Protected administration surface. Sign in with an account holding{' '}
            <strong>ADMINISTRATOR</strong> or <strong>USER_MANAGE</strong> clearance.
          </p>

          {authError && (
            <div
              role="alert"
              style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#991b1b',
                borderRadius: 8,
                padding: '10px 12px',
                fontSize: 13,
                fontWeight: 600,
                marginBottom: 16,
              }}
            >
              {authError}
            </div>
          )}

          <form onSubmit={(e) => void handleSignIn(e)} style={{ display: 'grid', gap: 14 }}>
            <div>
              <label
                htmlFor="admin-email"
                style={{
                  display: 'block',
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#334155',
                  marginBottom: 6,
                }}
              >
                Administrator Email
              </label>
              <input
                id="admin-email"
                type="email"
                required
                autoComplete="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="admin@platform.local"
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: '1px solid #cbd5e1',
                  fontSize: 14,
                  color: '#0f172a',
                }}
              />
            </div>

            <div>
              <label
                htmlFor="admin-password"
                style={{
                  display: 'block',
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#334155',
                  marginBottom: 6,
                }}
              >
                Password
              </label>
              <input
                id="admin-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: '1px solid #cbd5e1',
                  fontSize: 14,
                  color: '#0f172a',
                }}
              />
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  marginTop: 8,
                  fontSize: 12,
                  color: '#475569',
                }}
              >
                <input
                  type="checkbox"
                  checked={showPassword}
                  onChange={(e) => setShowPassword(e.target.checked)}
                />
                Show password
              </label>
            </div>

            <button
              type="submit"
              disabled={authBusy}
              style={{
                background: '#166534',
                color: '#ffffff',
                border: 'none',
                borderRadius: 8,
                padding: '11px 16px',
                fontSize: 14,
                fontWeight: 700,
                cursor: authBusy ? 'not-allowed' : 'pointer',
                marginTop: 4,
              }}
            >
              {authBusy ? 'Verifying Clearance...' : 'Sign In to Operations Command'}
            </button>
          </form>

          <div
            style={{
              marginTop: 20,
              paddingTop: 16,
              borderTop: '1px solid #e2e8f0',
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 12,
              color: '#64748b',
            }}
          >
            <a
              href={WEB_PORTAL_URL}
              style={{ color: '#166534', textDecoration: 'none', fontWeight: 600 }}
            >
              Web Portal (:3000)
            </a>
            <a
              href={ACTIVITY_PORTAL_URL}
              style={{ color: '#166534', textDecoration: 'none', fontWeight: 600 }}
            >
              Activity &amp; Audit Portal (:3002)
            </a>
          </div>
        </section>
      </main>
    );
  }

  return (
    <div
      style={{
        background: '#f8fafc',
        color: '#0f172a',
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        overflowX: 'hidden',
        width: '100%',
      }}
    >
      <style>{`
        @media (min-width: 1024px) {
          .adminKpiGrid {
            grid-template-columns: repeat(6, minmax(0, 1fr)) !important;
          }
        }
        @media (max-width: 768px) {
          .adminHeader {
            flex-direction: column !important;
            align-items: flex-start !important;
            padding: 16px !important;
            gap: 12px !important;
          }
        }
      `}</style>
      {/* Top Header */}
      <header
        className="adminHeader"
        style={{
          background: '#ffffff',
          borderBottom: '1px solid #e2e8f0',
          padding: '16px 32px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 8,
              background: '#166534',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontSize: 18,
              letterSpacing: '-0.03em',
            }}
          >
            GD
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span
                style={{
                  fontSize: 18,
                  fontWeight: 800,
                  color: '#0f172a',
                  letterSpacing: '-0.02em',
                }}
              >
                GramDristi
              </span>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  background: '#f1f5f9',
                  color: '#475569',
                  padding: '2px 8px',
                  borderRadius: 4,
                  border: '1px solid #cbd5e1',
                }}
              >
                OPERATIONS COMMAND
              </span>
            </div>
            <div style={{ fontSize: 12, color: '#64748b' }}>Insight Beyond the Obvious.</div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              background: data?.status === 'HEALTHY' ? '#f0fdf4' : '#fef2f2',
              color: data?.status === 'HEALTHY' ? '#166534' : '#991b1b',
              border: `1px solid ${data?.status === 'HEALTHY' ? '#bbf7d0' : '#fecaca'}`,
              borderRadius: 20,
              padding: '6px 12px',
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: data?.status === 'HEALTHY' ? '#22c55e' : '#ef4444',
              }}
            />
            <span>{data?.status === 'HEALTHY' ? '100% OPERATIONAL' : 'DEGRADED'}</span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              background:
                sseStatus === 'CONNECTED'
                  ? '#f0fdf4'
                  : sseStatus === 'CONNECTING'
                    ? '#fefce8'
                    : '#fef2f2',
              color:
                sseStatus === 'CONNECTED'
                  ? '#166534'
                  : sseStatus === 'CONNECTING'
                    ? '#854d0e'
                    : '#991b1b',
              border: `1px solid ${sseStatus === 'CONNECTED' ? '#bbf7d0' : sseStatus === 'CONNECTING' ? '#fef08a' : '#fecaca'}`,
              borderRadius: 20,
              padding: '6px 12px',
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background:
                  sseStatus === 'CONNECTED'
                    ? '#22c55e'
                    : sseStatus === 'CONNECTING'
                      ? '#eab308'
                      : '#ef4444',
              }}
            />
            <span>
              {sseStatus === 'CONNECTED'
                ? `SSE LIVE (${liveEvents.length})`
                : sseStatus === 'CONNECTING'
                  ? 'CONNECTING SSE...'
                  : 'SSE OFFLINE'}
            </span>
          </div>

          <button
            onClick={() => void fetchStatus()}
            disabled={refreshing}
            style={{
              background: '#ffffff',
              border: '1px solid #cbd5e1',
              borderRadius: 6,
              padding: '7px 12px',
              fontSize: 12,
              fontWeight: 600,
              color: '#334155',
              cursor: refreshing ? 'not-allowed' : 'pointer',
            }}
          >
            {refreshing ? 'Refreshing...' : 'Refresh Telemetry'}
          </button>

          <button
            onClick={() => void triggerAudit()}
            disabled={runningAudit}
            style={{
              background: '#166534',
              border: 'none',
              borderRadius: 6,
              padding: '8px 14px',
              fontSize: 12,
              fontWeight: 700,
              color: '#ffffff',
              cursor: runningAudit ? 'not-allowed' : 'pointer',
            }}
          >
            {runningAudit ? 'Probing Subsystems...' : 'Run Full Diagnostic Audit'}
          </button>

          <a
            href={ACTIVITY_PORTAL_URL}
            style={{
              background: '#0f172a',
              color: '#ffffff',
              textDecoration: 'none',
              borderRadius: 6,
              padding: '8px 12px',
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            Activity &amp; Audit Portal
          </a>

          {currentUser && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '5px 10px',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 8,
              }}
            >
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#0f172a' }}>
                  {currentUser.fullName}
                </div>
                <div style={{ fontSize: 10, color: '#64748b' }}>
                  {currentUser.email} ({currentUser.roles[0] || 'ADMIN'})
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                style={{
                  background: '#ffffff',
                  border: '1px solid #cbd5e1',
                  borderRadius: 6,
                  padding: '5px 10px',
                  fontSize: 11,
                  fontWeight: 700,
                  color: '#991b1b',
                  cursor: 'pointer',
                }}
              >
                Sign out
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Main Container */}
      <main
        style={{
          padding: '32px',
          maxWidth: 1280,
          margin: '0 auto',
          width: '100%',
          boxSizing: 'border-box',
        }}
      >
        {/* KPI Counter Grid */}
        <section
          className="adminKpiGrid"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
            gap: 16,
            marginBottom: 28,
          }}
        >
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: '20px 24px',
            }}
          >
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: '#64748b',
                textTransform: 'uppercase',
              }}
            >
              Relational Grievances
            </div>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
              {loading ? '...' : (data?.kpis.totalGrievances ?? 0)}
            </div>
            <div style={{ fontSize: 12, color: '#16a34a', marginTop: 4 }}>
              PostgreSQL persistent store
            </div>
          </div>

          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: '20px 24px',
            }}
          >
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: '#64748b',
                textTransform: 'uppercase',
              }}
            >
              Official Work Orders
            </div>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
              {loading ? '...' : (data?.kpis.totalWorkOrders ?? 0)}
            </div>
            <div style={{ fontSize: 12, color: '#2563eb', marginTop: 4 }}>
              Gram Panchayat Tenders
            </div>
          </div>

          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: '20px 24px',
            }}
          >
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: '#64748b',
                textTransform: 'uppercase',
              }}
            >
              Sovereign Neural Models
            </div>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
              {loading ? '...' : (data?.kpis.activeModelsCount ?? 0)}
            </div>
            <div style={{ fontSize: 12, color: '#7c3aed', marginTop: 4 }}>
              Ollama LLM + Moondream
            </div>
          </div>

          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: '20px 24px',
            }}
          >
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: '#64748b',
                textTransform: 'uppercase',
              }}
            >
              Knowledge Collections
            </div>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
              {loading ? '...' : (data?.kpis.activeCollectionsCount ?? 0)}
            </div>
            <div style={{ fontSize: 12, color: '#0891b2', marginTop: 4 }}>Qdrant Vector DB</div>
          </div>

          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: '20px 24px',
            }}
          >
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: '#64748b',
                textTransform: 'uppercase',
              }}
            >
              Microservices Healthy
            </div>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
              {loading ? '...' : `${data?.healthyServices ?? 0}/${data?.totalServices ?? 0}`}
            </div>
            <div style={{ fontSize: 12, color: '#16a34a', marginTop: 4 }}>
              Spring, FastAPI, Kafka, Redis
            </div>
          </div>

          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: '20px 24px',
            }}
          >
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: '#64748b',
                textTransform: 'uppercase',
              }}
            >
              Notification Spool
            </div>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
              {loading ? '...' : (data?.kpis.notificationsSpool ?? 0)}
            </div>
            <div style={{ fontSize: 12, color: '#d97706', marginTop: 4 }}>
              SMS &amp; Mailpit Queue
            </div>
          </div>
        </section>

        {/* Navigation Tabs */}
        <div
          style={{
            display: 'flex',
            gap: 10,
            borderBottom: '1px solid #cbd5e1',
            marginBottom: 24,
            flexWrap: 'wrap',
          }}
        >
          <button
            onClick={() => setActiveTab('fleet')}
            style={{
              padding: '10px 16px',
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'fleet' ? '3px solid #166534' : '3px solid transparent',
              color: activeTab === 'fleet' ? '#166534' : '#64748b',
              fontWeight: 700,
              fontSize: 14,
              cursor: 'pointer',
            }}
          >
            Microservice Fleet Topology
          </button>

          <button
            onClick={() => setActiveTab('grievances')}
            style={{
              padding: '10px 16px',
              background: 'none',
              border: 'none',
              borderBottom:
                activeTab === 'grievances' ? '3px solid #166534' : '3px solid transparent',
              color: activeTab === 'grievances' ? '#166534' : '#64748b',
              fontWeight: 700,
              fontSize: 14,
              cursor: 'pointer',
            }}
          >
            PostgreSQL Grievances &amp; Work Orders
          </button>

          <button
            onClick={() => setActiveTab('live')}
            style={{
              padding: '10px 16px',
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'live' ? '3px solid #166534' : '3px solid transparent',
              color: activeTab === 'live' ? '#166534' : '#64748b',
              fontWeight: 700,
              fontSize: 14,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: sseStatus === 'CONNECTED' ? '#22c55e' : '#eab308',
              }}
            />
            <span>Live Telemetry Stream ({liveEvents.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('ai')}
            style={{
              padding: '10px 16px',
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'ai' ? '3px solid #166534' : '3px solid transparent',
              color: activeTab === 'ai' ? '#166534' : '#64748b',
              fontWeight: 700,
              fontSize: 14,
              cursor: 'pointer',
            }}
          >
            Sovereign Neural Models &amp; Vector RAG
          </button>

          <button
            onClick={() => setActiveTab('audit')}
            style={{
              padding: '10px 16px',
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'audit' ? '3px solid #166534' : '3px solid transparent',
              color: activeTab === 'audit' ? '#166534' : '#64748b',
              fontWeight: 700,
              fontSize: 14,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <span>Diagnostic Audit Console</span>
            {auditReport && (
              <span
                style={{
                  background: auditReport.summary.failed === 0 ? '#dcfce7' : '#fee2e2',
                  color: auditReport.summary.failed === 0 ? '#166534' : '#991b1b',
                  fontSize: 10,
                  padding: '2px 6px',
                  borderRadius: 10,
                  fontWeight: 700,
                }}
              >
                {auditReport.summary.passed}/{auditReport.summary.total}
              </span>
            )}
          </button>

          <button
            onClick={() => {
              setActiveTab('users');
              void fetchUsers();
            }}
            style={{
              padding: '10px 16px',
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'users' ? '3px solid #166534' : '3px solid transparent',
              color: activeTab === 'users' ? '#166534' : '#64748b',
              fontWeight: 700,
              fontSize: 14,
              cursor: 'pointer',
            }}
          >
            Identity &amp; User Access ({managedUsers.length})
          </button>
        </div>

        {/* Tab 1: Microservice Fleet Topology */}
        {activeTab === 'fleet' && (
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: 24,
            }}
          >
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 16px 0', color: '#0f172a' }}>
              Platform Service Mesh &amp; Health Status
            </h2>
            <div style={{ display: 'grid', gap: 12 }}>
              {data?.services.map((svc) => (
                <div
                  key={svc.name}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '14px 18px',
                    borderRadius: 8,
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14, color: '#1e293b' }}>
                      {svc.name}
                    </div>
                    <div style={{ fontSize: 12, color: '#64748b', fontFamily: 'monospace' }}>
                      {svc.url}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
                    <div style={{ fontSize: 12, color: '#475569', fontWeight: 600 }}>
                      {svc.latencyMs} ms
                    </div>
                    <span
                      style={{
                        padding: '4px 10px',
                        borderRadius: 12,
                        fontSize: 11,
                        fontWeight: 700,
                        background: svc.status === 'UP' ? '#dcfce7' : '#fee2e2',
                        color: svc.status === 'UP' ? '#166534' : '#991b1b',
                      }}
                    >
                      {svc.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab 2: PostgreSQL Grievances & Work Orders */}
        {activeTab === 'grievances' && (
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: 24,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 16,
              }}
            >
              <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#0f172a' }}>
                Active Frontline Grievances (Live from PostgreSQL)
              </h2>
              <span style={{ fontSize: 12, color: '#64748b' }}>
                Showing latest {data?.grievancesSample.length ?? 0} records
              </span>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ background: '#f1f5f9', borderBottom: '2px solid #cbd5e1' }}>
                    <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 700 }}>
                      Ticket
                    </th>
                    <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 700 }}>
                      Citizen
                    </th>
                    <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 700 }}>
                      Location
                    </th>
                    <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 700 }}>
                      Category / Scheme
                    </th>
                    <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 700 }}>
                      Priority
                    </th>
                    <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 700 }}>
                      Technician
                    </th>
                    <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 700 }}>
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data?.grievancesSample.map((g) => (
                    <tr key={g.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td
                        style={{
                          padding: '12px',
                          fontWeight: 700,
                          fontFamily: 'monospace',
                          color: '#166534',
                        }}
                      >
                        {g.ticketId}
                      </td>
                      <td style={{ padding: '12px' }}>
                        <div style={{ fontWeight: 600 }}>{g.citizenName}</div>
                        <div style={{ fontSize: 11, color: '#64748b' }}>+91 {g.citizenPhone}</div>
                      </td>
                      <td style={{ padding: '12px' }}>
                        <div>{g.village}</div>
                        <div style={{ fontSize: 11, color: '#64748b' }}>{g.ward}</div>
                      </td>
                      <td style={{ padding: '12px' }}>
                        <div style={{ textTransform: 'capitalize', fontWeight: 600 }}>
                          {g.category}
                        </div>
                        <div style={{ fontSize: 11, color: '#64748b' }}>{g.scheme}</div>
                      </td>
                      <td style={{ padding: '12px' }}>
                        <span
                          style={{
                            padding: '3px 8px',
                            borderRadius: 4,
                            fontSize: 11,
                            fontWeight: 700,
                            background:
                              g.priority === 'Emergency'
                                ? '#fee2e2'
                                : g.priority === 'Urgent'
                                  ? '#ffedd5'
                                  : '#e0f2fe',
                            color:
                              g.priority === 'Emergency'
                                ? '#991b1b'
                                : g.priority === 'Urgent'
                                  ? '#9a3412'
                                  : '#0369a1',
                          }}
                        >
                          {g.priority}
                        </span>
                      </td>
                      <td style={{ padding: '12px' }}>
                        {g.assignedLineman ? (
                          <div>
                            <div style={{ fontWeight: 600 }}>{g.assignedLineman.name}</div>
                            <div style={{ fontSize: 11, color: '#16a34a' }}>
                              ETA: {g.linemanEtaHours}h
                            </div>
                          </div>
                        ) : (
                          <span style={{ color: '#94a3b8' }}>Unassigned</span>
                        )}
                      </td>
                      <td style={{ padding: '12px' }}>
                        <span
                          style={{
                            padding: '3px 8px',
                            borderRadius: 4,
                            fontSize: 11,
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            background: '#f1f5f9',
                            color: '#334155',
                          }}
                        >
                          {g.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 3: Real-Time SSE Stream */}
        {activeTab === 'live' && (
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: 24,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                marginBottom: 20,
                borderBottom: '1px solid #f1f5f9',
                paddingBottom: 16,
              }}
            >
              <div>
                <h2
                  style={{ fontSize: 16, fontWeight: 700, margin: '0 0 4px 0', color: '#0f172a' }}
                >
                  Live Civic &amp; Telemetry Push Stream
                </h2>
                <div style={{ fontSize: 13, color: '#64748b' }}>
                  Authenticated Server-Sent Events (SSE) stream from core-backend.
                </div>
              </div>
              <button
                onClick={() => setLiveEvents([])}
                style={{
                  background: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: 6,
                  padding: '6px 12px',
                  fontSize: 12,
                  fontWeight: 600,
                  color: '#475569',
                  cursor: 'pointer',
                }}
              >
                Clear Buffer
              </button>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: 16,
                marginBottom: 24,
              }}
            >
              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  padding: '12px 16px',
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: '#64748b',
                    textTransform: 'uppercase',
                  }}
                >
                  Connection State
                </div>
                <div
                  style={{
                    fontSize: 16,
                    fontWeight: 800,
                    marginTop: 4,
                    color: sseStatus === 'CONNECTED' ? '#166534' : '#b45309',
                  }}
                >
                  {sseStatus === 'CONNECTED' ? 'ACTIVE & STREAMING' : sseStatus}
                </div>
              </div>
              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  padding: '12px 16px',
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: '#64748b',
                    textTransform: 'uppercase',
                  }}
                >
                  Events Captured
                </div>
                <div style={{ fontSize: 16, fontWeight: 800, marginTop: 4, color: '#0f172a' }}>
                  {liveEvents.length} events
                </div>
              </div>
              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  padding: '12px 16px',
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: '#64748b',
                    textTransform: 'uppercase',
                  }}
                >
                  Last Heartbeat
                </div>
                <div style={{ fontSize: 16, fontWeight: 800, marginTop: 4, color: '#0f172a' }}>
                  {lastHeartbeat || 'Awaiting pulse...'}
                </div>
              </div>
            </div>

            {liveEvents.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: '40px 20px',
                  background: '#f8fafc',
                  borderRadius: 8,
                  border: '1px dashed #cbd5e1',
                  color: '#64748b',
                  fontSize: 14,
                }}
              >
                Waiting for platform telemetry events.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {liveEvents.map((evt) => (
                  <div
                    key={evt.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '12px 16px',
                      background: '#ffffff',
                      border: '1px solid #e2e8f0',
                      borderRadius: 8,
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                        {evt.title}
                      </div>
                      <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                        {evt.subtitle}
                      </div>
                    </div>
                    <div style={{ fontSize: 11, color: '#94a3b8' }}>{evt.timestamp}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 4: Sovereign Neural Models & Vector RAG */}
        {activeTab === 'ai' && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
              gap: 20,
            }}
          >
            <div
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 12,
                padding: 24,
              }}
            >
              <h2 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 16px 0', color: '#0f172a' }}>
                Ollama Sovereign Neural Weights
              </h2>
              <div style={{ display: 'grid', gap: 12 }}>
                {data?.kpis.activeModels.map((model) => (
                  <div
                    key={model}
                    style={{
                      padding: '12px 16px',
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: 8,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13, fontFamily: 'monospace' }}>
                        {model}
                      </div>
                      <div style={{ fontSize: 11, color: '#64748b' }}>
                        {model.includes('moondream')
                          ? 'Vision Defect Triage (Multimodal)'
                          : model.includes('sovereign')
                            ? 'Grievance Root Cause Synthesis'
                            : 'General Ingestion & Policy Analysis'}
                      </div>
                    </div>
                    <span
                      style={{
                        background: '#dcfce7',
                        color: '#166534',
                        padding: '3px 8px',
                        borderRadius: 4,
                        fontSize: 10,
                        fontWeight: 700,
                      }}
                    >
                      ACTIVE
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 12,
                padding: 24,
              }}
            >
              <h2 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 16px 0', color: '#0f172a' }}>
                Qdrant Vector Collections
              </h2>
              <div style={{ display: 'grid', gap: 12 }}>
                {data?.kpis.activeCollections.map((coll) => (
                  <div
                    key={coll}
                    style={{
                      padding: '12px 16px',
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: 8,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13, fontFamily: 'monospace' }}>
                        {coll}
                      </div>
                      <div style={{ fontSize: 11, color: '#64748b' }}>
                        FastEmbed BAAI/bge-small-en-v1.5
                      </div>
                    </div>
                    <span
                      style={{
                        background: '#e0f2fe',
                        color: '#0369a1',
                        padding: '3px 8px',
                        borderRadius: 4,
                        fontSize: 10,
                        fontWeight: 700,
                      }}
                    >
                      ONLINE
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Tab 5: Diagnostic Audit Console */}
        {activeTab === 'audit' && (
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: 24,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 20,
              }}
            >
              <div>
                <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#0f172a' }}>
                  System Health &amp; Diagnostic Audit Probe Console
                </h2>
                <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                  Authenticated subsystem probes across core backend, streaming, AI models, and web
                  edge
                </div>
              </div>
              <button
                onClick={() => void triggerAudit()}
                disabled={runningAudit}
                style={{
                  background: '#166534',
                  border: 'none',
                  borderRadius: 6,
                  padding: '8px 16px',
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#ffffff',
                  cursor: runningAudit ? 'not-allowed' : 'pointer',
                }}
              >
                {runningAudit ? 'Probing...' : 'Re-Run Diagnostic Probes'}
              </button>
            </div>

            {auditReport ? (
              <div>
                <div
                  style={{
                    background: auditReport.summary.failed === 0 ? '#f0fdf4' : '#fef2f2',
                    border: `1px solid ${auditReport.summary.failed === 0 ? '#bbf7d0' : '#fecaca'}`,
                    borderRadius: 8,
                    padding: '16px 20px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 20,
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontSize: 16,
                        fontWeight: 800,
                        color: auditReport.summary.failed === 0 ? '#166534' : '#991b1b',
                      }}
                    >
                      Diagnostic Probe Summary: {auditReport.summary.operationalStatus}
                    </div>
                    <div style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>
                      Completed in {auditReport.summary.totalExecutionTimeMs} ms —{' '}
                      {auditReport.summary.passed} passed, {auditReport.summary.warned} warned,{' '}
                      {auditReport.summary.failed} failed.
                    </div>
                  </div>
                  <div
                    style={{
                      fontSize: 24,
                      fontWeight: 800,
                      color: auditReport.summary.failed === 0 ? '#166534' : '#991b1b',
                    }}
                  >
                    {auditReport.summary.passed}/{auditReport.summary.total}
                  </div>
                </div>
                <div style={{ display: 'grid', gap: 10 }}>
                  {auditReport.checks.map((chk) => (
                    <div
                      key={chk.id}
                      style={{
                        padding: '12px 16px',
                        borderRadius: 6,
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <span
                          style={{
                            padding: '3px 8px',
                            borderRadius: 4,
                            fontSize: 10,
                            fontWeight: 700,
                            background:
                              chk.status === 'PASS'
                                ? '#dcfce7'
                                : chk.status === 'WARN'
                                  ? '#fef3c7'
                                  : '#fee2e2',
                            color:
                              chk.status === 'PASS'
                                ? '#166534'
                                : chk.status === 'WARN'
                                  ? '#92400e'
                                  : '#991b1b',
                          }}
                        >
                          {chk.status}
                        </span>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 13, color: '#0f172a' }}>
                            {chk.subsystem} / {chk.component}
                          </div>
                          <div style={{ fontSize: 12, color: '#475569' }}>{chk.message}</div>
                        </div>
                      </div>
                      <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>
                        {chk.latencyMs} ms
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div
                style={{
                  textAlign: 'center',
                  padding: '48px 24px',
                  color: '#64748b',
                  background: '#f8fafc',
                  borderRadius: 8,
                  border: '1px dashed #cbd5e1',
                }}
              >
                <div style={{ fontSize: 14, fontWeight: 600, color: '#334155' }}>
                  No Active Audit Probe Results
                </div>
                <div style={{ fontSize: 12, marginTop: 4 }}>
                  Click &quot;Run Full Diagnostic Audit&quot; above to probe all subsystems live.
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 6: Identity & User Access Administration */}
        {activeTab === 'users' && (
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: 24,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 16,
              }}
            >
              <div>
                <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#0f172a' }}>
                  Platform Accounts &amp; RBAC Clearance Administration
                </h2>
                <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                  Every account status change, role update, and administrator password reset is
                  audited to the Activity Portal (:3002).
                </div>
              </div>
              <button
                type="button"
                onClick={() => void fetchUsers()}
                disabled={usersLoading}
                style={{
                  background: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: 6,
                  padding: '7px 12px',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {usersLoading ? 'Loading...' : 'Reload Directory'}
              </button>
            </div>

            {userActionNotice && (
              <div
                style={{
                  background: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  color: '#166534',
                  borderRadius: 8,
                  padding: '10px 14px',
                  fontSize: 13,
                  fontWeight: 600,
                  marginBottom: 14,
                }}
              >
                {userActionNotice}
              </div>
            )}
            {userActionError && (
              <div
                style={{
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#991b1b',
                  borderRadius: 8,
                  padding: '10px 14px',
                  fontSize: 13,
                  fontWeight: 600,
                  marginBottom: 14,
                }}
              >
                {userActionError}
              </div>
            )}

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ background: '#f1f5f9', borderBottom: '2px solid #cbd5e1' }}>
                    <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 700 }}>
                      User
                    </th>
                    <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 700 }}>
                      Status
                    </th>
                    <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 700 }}>
                      Assigned Roles
                    </th>
                    <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 700 }}>
                      Last Login
                    </th>
                    <th style={{ textAlign: 'right', padding: '10px 12px', fontWeight: 700 }}>
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {managedUsers.map((u) => {
                    const isSelf = currentUser?.id === u.id;
                    const active = u.status !== 'DEACTIVATED';
                    return (
                      <tr key={u.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                        <td style={{ padding: '12px' }}>
                          <div style={{ fontWeight: 700, color: '#0f172a' }}>{u.fullName}</div>
                          <div style={{ fontSize: 12, color: '#475569' }}>{u.email}</div>
                          <div style={{ fontSize: 11, color: '#94a3b8' }}>@{u.username}</div>
                        </td>
                        <td style={{ padding: '12px' }}>
                          <span
                            style={{
                              padding: '3px 8px',
                              borderRadius: 4,
                              fontSize: 11,
                              fontWeight: 700,
                              background: active ? '#dcfce7' : '#fee2e2',
                              color: active ? '#166534' : '#991b1b',
                            }}
                          >
                            {u.status || 'ACTIVE'}
                          </span>
                        </td>
                        <td style={{ padding: '12px' }}>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                            {u.roles.map((r) => (
                              <span
                                key={r}
                                style={{
                                  background: '#f1f5f9',
                                  color: '#334155',
                                  padding: '2px 6px',
                                  borderRadius: 4,
                                  fontSize: 11,
                                  fontWeight: 700,
                                }}
                              >
                                {r}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td style={{ padding: '12px', fontSize: 12, color: '#475569' }}>
                          {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}
                        </td>
                        <td style={{ padding: '12px', textAlign: 'right' }}>
                          <div
                            style={{
                              display: 'inline-flex',
                              gap: 6,
                              flexWrap: 'wrap',
                              justifyContent: 'flex-end',
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setResetTarget(u);
                                setResetPasswordInput('');
                              }}
                              style={{
                                background: '#ffffff',
                                border: '1px solid #cbd5e1',
                                borderRadius: 6,
                                padding: '5px 10px',
                                fontSize: 11,
                                fontWeight: 600,
                                cursor: 'pointer',
                              }}
                            >
                              Reset Password
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRoleTarget(u);
                                setSelectedRoles(u.roles);
                              }}
                              style={{
                                background: '#ffffff',
                                border: '1px solid #cbd5e1',
                                borderRadius: 6,
                                padding: '5px 10px',
                                fontSize: 11,
                                fontWeight: 600,
                                cursor: 'pointer',
                              }}
                            >
                              Edit Roles
                            </button>
                            {!isSelf && (
                              <button
                                type="button"
                                disabled={userActionBusy}
                                onClick={() =>
                                  void runUserAction(
                                    u.id,
                                    { action: active ? 'deactivate' : 'activate' },
                                    `Account ${u.email} ${active ? 'deactivated and sessions revoked' : 'reactivated'}.`,
                                  )
                                }
                                style={{
                                  background: active ? '#fef2f2' : '#f0fdf4',
                                  border: `1px solid ${active ? '#fecaca' : '#bbf7d0'}`,
                                  color: active ? '#991b1b' : '#166534',
                                  borderRadius: 6,
                                  padding: '5px 10px',
                                  fontSize: 11,
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                {active ? 'Deactivate' : 'Activate'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {resetTarget && (
              <div
                style={{
                  marginTop: 20,
                  padding: 18,
                  background: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: 10,
                }}
              >
                <h3 style={{ margin: '0 0 8px 0', fontSize: 14, fontWeight: 800 }}>
                  Admin Password Reset for {resetTarget.email}
                </h3>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  <input
                    type="password"
                    minLength={12}
                    placeholder="New password (min 12 characters)"
                    value={resetPasswordInput}
                    onChange={(e) => setResetPasswordInput(e.target.value)}
                    style={{
                      flex: '1 1 260px',
                      padding: '8px 12px',
                      borderRadius: 6,
                      border: '1px solid #cbd5e1',
                      fontSize: 13,
                    }}
                  />
                  <button
                    type="button"
                    disabled={userActionBusy || resetPasswordInput.length < 12}
                    onClick={async () => {
                      const ok = await runUserAction(
                        resetTarget.id,
                        { action: 'reset-password', newPassword: resetPasswordInput },
                        `Password reset for ${resetTarget.email} (active refresh sessions revoked).`,
                      );
                      if (ok) setResetTarget(null);
                    }}
                    style={{
                      background: '#166534',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: 6,
                      padding: '8px 14px',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetTarget(null)}
                    style={{
                      background: '#ffffff',
                      border: '1px solid #cbd5e1',
                      borderRadius: 6,
                      padding: '8px 12px',
                      fontSize: 12,
                      cursor: 'pointer',
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {roleTarget && (
              <div
                style={{
                  marginTop: 20,
                  padding: 18,
                  background: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: 10,
                }}
              >
                <h3 style={{ margin: '0 0 10px 0', fontSize: 14, fontWeight: 800 }}>
                  Update RBAC Roles for {roleTarget.email}
                </h3>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 12 }}>
                  {(roleCatalog.length > 0
                    ? roleCatalog.map((r) => r.name)
                    : ['ADMINISTRATOR', 'AUDITOR', 'ANALYST', 'AI_OPERATOR', 'FIELD_SURVEYOR']
                  ).map((roleName) => {
                    const checked = selectedRoles.includes(roleName);
                    return (
                      <label
                        key={roleName}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          fontSize: 13,
                          fontWeight: 600,
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedRoles((prev) => Array.from(new Set([...prev, roleName])));
                            } else {
                              setSelectedRoles((prev) => prev.filter((r) => r !== roleName));
                            }
                          }}
                        />
                        {roleName}
                      </label>
                    );
                  })}
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                  <button
                    type="button"
                    disabled={userActionBusy || selectedRoles.length === 0}
                    onClick={async () => {
                      const ok = await runUserAction(
                        roleTarget.id,
                        { action: 'update-roles', roles: selectedRoles },
                        `Roles updated for ${roleTarget.email}: ${selectedRoles.join(', ')}.`,
                      );
                      if (ok) setRoleTarget(null);
                    }}
                    style={{
                      background: '#166534',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: 6,
                      padding: '8px 14px',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Save Roles
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoleTarget(null)}
                    style={{
                      background: '#ffffff',
                      border: '1px solid #cbd5e1',
                      borderRadius: 6,
                      padding: '8px 12px',
                      fontSize: 12,
                      cursor: 'pointer',
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
