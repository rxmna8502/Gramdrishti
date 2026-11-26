'use client';

/*
 * GramDristi - Security & Platform Activity Audit Portal
 * Tagline: Insight Beyond the Obvious.
 * Purpose: Dedicated authenticated portal for monitoring logins, failed attempts, password changes,
 * registrations, active sessions, anomaly alerts, and platform audit logs in real time.
 */

import React, { useCallback, useEffect, useState, FormEvent } from 'react';

interface ActivityUser {
  id: string;
  username: string;
  email: string;
  fullName: string;
  roles: string[];
  permissions: string[];
  lastLoginAt?: string | null;
}

interface ActivityEventRecord {
  id: string;
  actorUserId?: string | null;
  actorEmail?: string | null;
  actorUsername?: string | null;
  actorFullName?: string | null;
  actorRoles: string[];
  eventType: string;
  category: string;
  outcome: 'SUCCESS' | 'FAILURE' | string;
  ipAddress?: string | null;
  userAgent?: string | null;
  details?: string | null;
  createdAt: string;
}

interface AnomalyAlert {
  severity: 'HIGH' | 'MEDIUM' | 'INFO' | string;
  code: string;
  title: string;
  description: string;
  target: string;
  count: number;
  lastSeenAt: string;
}

interface ActivitySummary {
  windowHours: number;
  generatedAt: string;
  totalEventsAllTime: number;
  windowEvents: number;
  windowSuccesses: number;
  windowFailures: number;
  loginSucceededCount: number;
  loginFailedCount: number;
  passwordChangeCount: number;
  registrationCount: number;
  logoutCount: number;
  tokenRefreshCount: number;
  emailOtpCount: number;
  adminActionCount: number;
  activeSessionsCount: number;
  uniqueActiveUsersWindow: number;
  uniqueSourceIpsWindow: number;
  totalUsers: number;
  activeUsers: number;
  deactivatedUsers: number;
  byEventType: Array<{
    eventType: string;
    category: string;
    total: number;
    successes: number;
    failures: number;
  }>;
  alerts: AnomalyAlert[];
}

interface ActiveSessionItem {
  sessionId: string;
  userId: string;
  email: string;
  username: string;
  fullName: string;
  roles: string[];
  createdAt: string;
  expiresAt: string;
}

interface UserDirectoryItem {
  userId: string;
  username: string;
  email: string;
  fullName: string;
  status: string;
  roles: string[];
  lastLoginAt?: string | null;
  activeSessionCount: number;
  recentEventCount: number;
  recentFailureCount: number;
  lastActivityAt?: string | null;
}

interface EventBusItem {
  id: string;
  eventType: string;
  topic: string;
  aggregateType: string;
  outcome?: string;
  occurredAt?: string;
  status?: string;
}

const ADMIN_PORTAL_URL = process.env.NEXT_PUBLIC_ADMIN_PORTAL_URL || 'http://localhost:3001';
const WEB_PORTAL_URL = process.env.NEXT_PUBLIC_WEB_PORTAL_URL || 'http://localhost:3000';

const EVENT_TYPE_OPTIONS = [
  'ALL',
  'LOGIN_SUCCEEDED',
  'LOGIN_FAILED',
  'EMAIL_LOGIN_SUCCEEDED',
  'EMAIL_CODE_REQUESTED',
  'EMAIL_CODE_VERIFIED',
  'EMAIL_CODE_REJECTED',
  'PASSWORD_CHANGED',
  'PASSWORD_CHANGE_FAILED',
  'PASSWORD_RESET_BY_ADMIN',
  'USER_REGISTERED',
  'LOGOUT',
  'TOKEN_REFRESHED',
  'TOKEN_REFRESH_FAILED',
  'SESSION_REVOKED',
  'ALL_SESSIONS_REVOKED',
  'USER_DEACTIVATED',
  'USER_ACTIVATED',
  'USER_ROLES_UPDATED',
  'ROLE_CREATED',
  'ADMIN_PORTAL_ACCESS_DENIED',
  'ACTIVITY_PORTAL_ACCESS_DENIED',
  'ADMIN_DIAGNOSTIC_AUDIT',
  'ACTIVITY_EXPORT_DOWNLOADED',
];

function categoryPillStyle(category: string): { bg: string; color: string } {
  switch (category) {
    case 'PASSWORD':
      return { bg: '#fef3c7', color: '#92400e' };
    case 'AUTH':
      return { bg: '#e0f2fe', color: '#0369a1' };
    case 'IDENTITY':
      return { bg: '#ede9fe', color: '#6d28d9' };
    default:
      return { bg: '#f1f5f9', color: '#334155' };
  }
}

export default function ActivityAuditPortalPage() {
  const [authState, setAuthState] = useState<'checking' | 'unauthenticated' | 'authenticated'>(
    'checking',
  );
  const [currentUser, setCurrentUser] = useState<ActivityUser | null>(null);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  const [windowHours, setWindowHours] = useState<string>('24');
  const [activeTab, setActiveTab] = useState<'ledger' | 'stream' | 'threats' | 'directory'>(
    'ledger',
  );
  const [summary, setSummary] = useState<ActivitySummary | null>(null);
  const [sessions, setSessions] = useState<ActiveSessionItem[]>([]);
  const [userDirectory, setUserDirectory] = useState<UserDirectoryItem[]>([]);
  const [eventAudit, setEventAudit] = useState<EventBusItem[]>([]);
  const [outboxEvents, setOutboxEvents] = useState<EventBusItem[]>([]);
  const [eventBusAccess, setEventBusAccess] = useState(false);
  const [overviewLoading, setOverviewLoading] = useState(true);

  // Ledger filters & results
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [eventTypeFilter, setEventTypeFilter] = useState<string>('ALL');
  const [outcomeFilter, setOutcomeFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [actorFilter, setActorFilter] = useState<string>('');
  const [page, setPage] = useState<number>(0);
  const [events, setEvents] = useState<ActivityEventRecord[]>([]);
  const [totalElements, setTotalElements] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<ActivityEventRecord | null>(null);

  // Real-Time Activity Stream state
  const [sseStatus, setSseStatus] = useState<'CONNECTED' | 'CONNECTING' | 'DISCONNECTED'>(
    'CONNECTING',
  );
  const [liveFeed, setLiveFeed] = useState<ActivityEventRecord[]>([]);
  const [lastHeartbeat, setLastHeartbeat] = useState<string | null>(null);

  // Session governance notice
  const [actionNotice, setActionNotice] = useState('');
  const [actionError, setActionError] = useState('');

  const canRevokeSessions = Boolean(currentUser?.permissions?.includes('USER_MANAGE'));

  const handleUnauthorized = useCallback((message?: string) => {
    setCurrentUser(null);
    setSummary(null);
    setEvents([]);
    setSessions([]);
    setUserDirectory([]);
    setLiveFeed([]);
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
          user?: ActivityUser;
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
        user?: ActivityUser;
        error?: string;
      } | null;
      if (!res.ok || !body?.authenticated || !body.user) {
        setAuthError(body?.error || 'Sign-in failed.');
        return;
      }
      setCurrentUser(body.user);
      setLoginPassword('');
      setAuthState('authenticated');
    } catch {
      setAuthError('Unable to reach authentication service.');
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

  const fetchOverview = useCallback(async () => {
    try {
      setOverviewLoading(true);
      const res = await fetch(
        `/api/activity/overview?windowHours=${encodeURIComponent(windowHours)}`,
        {
          cache: 'no-store',
        },
      );
      if (res.status === 401 || res.status === 403) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        handleUnauthorized(errBody?.error || 'Security monitor session ended.');
        return;
      }
      if (!res.ok) return;
      const json = await res.json();
      setSummary(json.summary || null);
      setSessions(json.sessions || []);
      setUserDirectory(json.users || []);
      setEventAudit(json.eventAudit || []);
      setOutboxEvents(json.outbox || []);
      setEventBusAccess(Boolean(json.eventBusAccess));
    } catch (err) {
      console.error('Failed to fetch activity overview:', err);
    } finally {
      setOverviewLoading(false);
    }
  }, [windowHours, handleUnauthorized]);

  const fetchLedgerEvents = useCallback(async () => {
    try {
      setEventsLoading(true);
      const params = new URLSearchParams({
        page: String(page),
        size: '25',
      });
      if (categoryFilter !== 'ALL') params.set('category', categoryFilter);
      if (eventTypeFilter !== 'ALL') params.set('eventType', eventTypeFilter);
      if (outcomeFilter !== 'ALL') params.set('outcome', outcomeFilter);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (actorFilter.trim()) params.set('actorUserId', actorFilter.trim());

      const res = await fetch(`/api/activity/events?${params.toString()}`, { cache: 'no-store' });
      if (res.status === 401 || res.status === 403) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        handleUnauthorized(errBody?.error || 'Security monitor session ended.');
        return;
      }
      if (!res.ok) return;
      const json = await res.json();
      setEvents(json.content || []);
      setTotalElements(
        json.page?.totalElements ?? json.totalElements ?? (json.content?.length || 0),
      );
      setTotalPages(json.page?.totalPages ?? json.totalPages ?? 1);
    } catch (err) {
      console.error('Failed to fetch ledger events:', err);
    } finally {
      setEventsLoading(false);
    }
  }, [
    page,
    categoryFilter,
    eventTypeFilter,
    outcomeFilter,
    searchQuery,
    actorFilter,
    handleUnauthorized,
  ]);

  useEffect(() => {
    if (authState !== 'authenticated') return;
    void fetchOverview();
    const interval = setInterval(() => {
      void fetchOverview();
    }, 15000);
    return () => clearInterval(interval);
  }, [authState, fetchOverview]);

  useEffect(() => {
    if (authState !== 'authenticated') return;
    void fetchLedgerEvents();
  }, [authState, fetchLedgerEvents]);

  useEffect(() => {
    if (authState !== 'authenticated') return;
    if (typeof window === 'undefined' || !('EventSource' in window)) {
      setSseStatus('DISCONNECTED');
      return;
    }

    let es: EventSource | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      setSseStatus('CONNECTING');
      es = new EventSource('/api/activity/stream');

      es.onopen = () => {
        setSseStatus('CONNECTED');
      };

      es.onerror = () => {
        setSseStatus('DISCONNECTED');
        es?.close();
        retry = setTimeout(connect, 6000);
      };

      es.addEventListener('activity.heartbeat', () => {
        setLastHeartbeat(new Date().toLocaleTimeString());
      });

      es.addEventListener('activity.recorded', (evt: MessageEvent) => {
        try {
          const record = JSON.parse(evt.data) as ActivityEventRecord;
          setLiveFeed((prev) => {
            if (prev.some((existing) => existing.id === record.id)) return prev;
            return [record, ...prev.slice(0, 49)];
          });
        } catch {}
      });
    };

    connect();
    return () => {
      es?.close();
      if (retry) clearTimeout(retry);
    };
  }, [authState]);

  const handleRevokeSession = async (sessionId: string, email: string) => {
    setActionError('');
    setActionNotice('');
    try {
      const res = await fetch(`/api/activity/sessions/${encodeURIComponent(sessionId)}/revoke`, {
        method: 'POST',
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setActionError(body?.error || 'Could not revoke session.');
        return;
      }
      setActionNotice(`Revoked active session for ${email}.`);
      await Promise.all([fetchOverview(), fetchLedgerEvents()]);
    } catch {
      setActionError('Session revocation request failed.');
    }
  };

  const handleRevokeAllForUser = async (userId: string, email: string) => {
    setActionError('');
    setActionNotice('');
    try {
      const res = await fetch(`/api/activity/users/${encodeURIComponent(userId)}/revoke-sessions`, {
        method: 'POST',
      });
      const body = (await res.json().catch(() => null)) as {
        data?: { revokedCount?: number };
        error?: string;
      } | null;
      if (!res.ok) {
        setActionError(body?.error || 'Could not revoke user sessions.');
        return;
      }
      setActionNotice(`Revoked ${body?.data?.revokedCount ?? 0} active session(s) for ${email}.`);
      await Promise.all([fetchOverview(), fetchLedgerEvents()]);
    } catch {
      setActionError('User session revocation request failed.');
    }
  };

  const exportUrl = (() => {
    const params = new URLSearchParams();
    if (categoryFilter !== 'ALL') params.set('category', categoryFilter);
    if (eventTypeFilter !== 'ALL') params.set('eventType', eventTypeFilter);
    if (outcomeFilter !== 'ALL') params.set('outcome', outcomeFilter);
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (actorFilter.trim()) params.set('actorUserId', actorFilter.trim());
    return `/api/activity/export?${params.toString()}`;
  })();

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
          }}
        >
          <div style={{ fontSize: 18, fontWeight: 800, color: '#166534' }}>GramDristi</div>
          <div style={{ fontSize: 13, color: '#64748b', marginTop: 6 }}>
            Verifying security auditor clearance...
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
          aria-label="Activity portal sign-in"
          style={{
            width: '100%',
            maxWidth: 450,
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 14,
            padding: 32,
            boxShadow: '0 10px 28px rgba(15, 23, 42, 0.08)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: 8,
                background: '#0f172a',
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
                    background: '#e0f2fe',
                    color: '#0369a1',
                    padding: '2px 7px',
                    borderRadius: 4,
                    border: '1px solid #bae6fd',
                  }}
                >
                  ACTIVITY &amp; AUDIT
                </span>
              </div>
              <div style={{ fontSize: 12, color: '#64748b' }}>Insight Beyond the Obvious.</div>
            </div>
          </div>

          <h1 style={{ fontSize: 20, fontWeight: 800, margin: '0 0 6px 0', color: '#0f172a' }}>
            Platform Security &amp; Activity Monitor
          </h1>
          <p style={{ fontSize: 13, color: '#475569', margin: '0 0 20px 0', lineHeight: 1.5 }}>
            Sign in with an <strong>AUDITOR</strong> or <strong>ADMINISTRATOR</strong> account to
            inspect user sign-ins, failed logins, password rotations, active sessions, and audit
            trails.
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
                htmlFor="activity-email"
                style={{
                  display: 'block',
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#334155',
                  marginBottom: 6,
                }}
              >
                Auditor or Administrator Email
              </label>
              <input
                id="activity-email"
                type="email"
                required
                autoComplete="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="auditor@platform.local"
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: '1px solid #cbd5e1',
                  fontSize: 14,
                }}
              />
            </div>

            <div>
              <label
                htmlFor="activity-password"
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
                id="activity-password"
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
                background: '#0f172a',
                color: '#ffffff',
                border: 'none',
                borderRadius: 8,
                padding: '11px 16px',
                fontSize: 14,
                fontWeight: 700,
                cursor: authBusy ? 'not-allowed' : 'pointer',
              }}
            >
              {authBusy ? 'Verifying Clearance...' : 'Sign In to Activity Monitor'}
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
            }}
          >
            <a
              href={WEB_PORTAL_URL}
              style={{ color: '#166534', textDecoration: 'none', fontWeight: 600 }}
            >
              Web Portal (:3000)
            </a>
            <a
              href={ADMIN_PORTAL_URL}
              style={{ color: '#166534', textDecoration: 'none', fontWeight: 600 }}
            >
              Operations Command (:3001)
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
      }}
    >
      {/* Top Bar */}
      <header
        style={{
          background: '#ffffff',
          borderBottom: '1px solid #e2e8f0',
          padding: '16px 32px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 8,
              background: '#0f172a',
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
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 18, fontWeight: 800 }}>GramDristi</span>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  background: '#e0f2fe',
                  color: '#0369a1',
                  padding: '2px 8px',
                  borderRadius: 4,
                  border: '1px solid #bae6fd',
                }}
              >
                SECURITY &amp; ACTIVITY AUDIT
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
              gap: 6,
              background: sseStatus === 'CONNECTED' ? '#f0fdf4' : '#fefce8',
              color: sseStatus === 'CONNECTED' ? '#166534' : '#854d0e',
              border: `1px solid ${sseStatus === 'CONNECTED' ? '#bbf7d0' : '#fef08a'}`,
              borderRadius: 20,
              padding: '5px 12px',
              fontSize: 12,
              fontWeight: 700,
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
            <span>
              {sseStatus === 'CONNECTED' ? `LIVE STREAM (${liveFeed.length})` : sseStatus}
            </span>
          </div>

          <select
            aria-label="Monitoring time window"
            value={windowHours}
            onChange={(e) => setWindowHours(e.target.value)}
            style={{
              background: '#ffffff',
              border: '1px solid #cbd5e1',
              borderRadius: 6,
              padding: '7px 10px',
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            <option value="1">Last 1 hour</option>
            <option value="24">Last 24 hours</option>
            <option value="72">Last 72 hours</option>
            <option value="168">Last 7 days</option>
            <option value="720">Last 30 days</option>
          </select>

          <button
            type="button"
            onClick={() => void Promise.all([fetchOverview(), fetchLedgerEvents()])}
            style={{
              background: '#ffffff',
              border: '1px solid #cbd5e1',
              borderRadius: 6,
              padding: '7px 12px',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Refresh
          </button>

          <a
            href={exportUrl}
            style={{
              background: '#166534',
              color: '#ffffff',
              textDecoration: 'none',
              borderRadius: 6,
              padding: '8px 12px',
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            Export CSV
          </a>

          <a
            href={ADMIN_PORTAL_URL}
            style={{
              background: '#f8fafc',
              color: '#334155',
              border: '1px solid #cbd5e1',
              textDecoration: 'none',
              borderRadius: 6,
              padding: '7px 12px',
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            Admin Command (:3001)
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
                <div style={{ fontSize: 12, fontWeight: 700 }}>{currentUser.fullName}</div>
                <div style={{ fontSize: 10, color: '#64748b' }}>
                  {currentUser.email} ({currentUser.roles[0] || 'AUDITOR'})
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

      <main
        style={{
          padding: '28px 32px',
          maxWidth: 1360,
          margin: '0 auto',
          width: '100%',
          boxSizing: 'border-box',
        }}
      >
        {actionNotice && (
          <div
            style={{
              background: '#f0fdf4',
              border: '1px solid #bbf7d0',
              color: '#166534',
              borderRadius: 8,
              padding: '10px 14px',
              fontSize: 13,
              fontWeight: 600,
              marginBottom: 16,
            }}
          >
            {actionNotice}
          </div>
        )}
        {actionError && (
          <div
            style={{
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#991b1b',
              borderRadius: 8,
              padding: '10px 14px',
              fontSize: 13,
              fontWeight: 600,
              marginBottom: 16,
            }}
          >
            {actionError}
          </div>
        )}

        {/* Security KPI Strip */}
        <section
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: 14,
            marginBottom: 24,
          }}
        >
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 10,
              padding: '18px 20px',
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
              Tracked Activities ({summary?.windowHours ?? windowHours}h)
            </div>
            <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4 }}>
              {overviewLoading && !summary ? '...' : (summary?.windowEvents ?? 0)}
            </div>
            <div style={{ fontSize: 12, color: '#475569', marginTop: 4 }}>
              All-time records: {summary?.totalEventsAllTime ?? 0}
            </div>
          </div>

          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 10,
              padding: '18px 20px',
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
              Successful Sign-Ins
            </div>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#166534', marginTop: 4 }}>
              {overviewLoading && !summary ? '...' : (summary?.loginSucceededCount ?? 0)}
            </div>
            <div style={{ fontSize: 12, color: '#16a34a', marginTop: 4 }}>
              Token refreshes: {summary?.tokenRefreshCount ?? 0} | Logouts:{' '}
              {summary?.logoutCount ?? 0}
            </div>
          </div>

          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 10,
              padding: '18px 20px',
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
              Failed Auth &amp; Blocked OTPs
            </div>
            <div
              style={{
                fontSize: 28,
                fontWeight: 800,
                color: (summary?.loginFailedCount ?? 0) > 0 ? '#dc2626' : '#0f172a',
                marginTop: 4,
              }}
            >
              {overviewLoading && !summary ? '...' : (summary?.loginFailedCount ?? 0)}
            </div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
              Window failures: {summary?.windowFailures ?? 0}
            </div>
          </div>

          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 10,
              padding: '18px 20px',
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
              Password &amp; Credential Events
            </div>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#b45309', marginTop: 4 }}>
              {overviewLoading && !summary ? '...' : (summary?.passwordChangeCount ?? 0)}
            </div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
              Registrations: {summary?.registrationCount ?? 0} | Email OTPs:{' '}
              {summary?.emailOtpCount ?? 0}
            </div>
          </div>

          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 10,
              padding: '18px 20px',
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
              Active Refresh Sessions
            </div>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#0369a1', marginTop: 4 }}>
              {overviewLoading && !summary ? '...' : (summary?.activeSessionsCount ?? 0)}
            </div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
              {summary?.uniqueActiveUsersWindow ?? 0} users | {summary?.uniqueSourceIpsWindow ?? 0}{' '}
              source IPs
            </div>
          </div>

          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 10,
              padding: '18px 20px',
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
              Identity &amp; RBAC Mutations
            </div>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#6d28d9', marginTop: 4 }}>
              {overviewLoading && !summary ? '...' : (summary?.adminActionCount ?? 0)}
            </div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
              Users: {summary?.activeUsers ?? 0} active / {summary?.deactivatedUsers ?? 0} disabled
            </div>
          </div>
        </section>

        {/* Tabs */}
        <div
          style={{
            display: 'flex',
            gap: 10,
            borderBottom: '1px solid #cbd5e1',
            marginBottom: 22,
            flexWrap: 'wrap',
          }}
        >
          <button
            onClick={() => setActiveTab('ledger')}
            style={{
              padding: '10px 16px',
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'ledger' ? '3px solid #0f172a' : '3px solid transparent',
              color: activeTab === 'ledger' ? '#0f172a' : '#64748b',
              fontWeight: 700,
              fontSize: 14,
              cursor: 'pointer',
            }}
          >
            Activity Ledger &amp; Forensics ({totalElements})
          </button>

          <button
            onClick={() => setActiveTab('stream')}
            style={{
              padding: '10px 16px',
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'stream' ? '3px solid #0f172a' : '3px solid transparent',
              color: activeTab === 'stream' ? '#0f172a' : '#64748b',
              fontWeight: 700,
              fontSize: 14,
              cursor: 'pointer',
            }}
          >
            Live Security Stream ({liveFeed.length})
          </button>

          <button
            onClick={() => setActiveTab('threats')}
            style={{
              padding: '10px 16px',
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'threats' ? '3px solid #0f172a' : '3px solid transparent',
              color: activeTab === 'threats' ? '#0f172a' : '#64748b',
              fontWeight: 700,
              fontSize: 14,
              cursor: 'pointer',
            }}
          >
            Anomalies ({summary?.alerts?.length ?? 0}) &amp; Active Sessions ({sessions.length})
          </button>

          <button
            onClick={() => setActiveTab('directory')}
            style={{
              padding: '10px 16px',
              background: 'none',
              border: 'none',
              borderBottom:
                activeTab === 'directory' ? '3px solid #0f172a' : '3px solid transparent',
              color: activeTab === 'directory' ? '#0f172a' : '#64748b',
              fontWeight: 700,
              fontSize: 14,
              cursor: 'pointer',
            }}
          >
            User Activity Directory &amp; Event Bus ({userDirectory.length})
          </button>
        </div>

        {/* Tab 1: Activity Ledger */}
        {activeTab === 'ledger' && (
          <div style={{ display: 'grid', gap: 18 }}>
            {/* Filter Toolbar */}
            <div
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 12,
                padding: 18,
                display: 'flex',
                flexWrap: 'wrap',
                gap: 12,
                alignItems: 'center',
              }}
            >
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {['ALL', 'AUTH', 'PASSWORD', 'IDENTITY', 'OPERATIONS'].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setCategoryFilter(cat);
                      setPage(0);
                    }}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 20,
                      border: categoryFilter === cat ? '1px solid #0f172a' : '1px solid #cbd5e1',
                      background: categoryFilter === cat ? '#0f172a' : '#ffffff',
                      color: categoryFilter === cat ? '#ffffff' : '#334155',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <select
                aria-label="Filter by exact event type"
                value={eventTypeFilter}
                onChange={(e) => {
                  setEventTypeFilter(e.target.value);
                  setPage(0);
                }}
                style={{
                  padding: '7px 10px',
                  borderRadius: 6,
                  border: '1px solid #cbd5e1',
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                {EVENT_TYPE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt === 'ALL' ? 'All Event Types' : opt}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by outcome"
                value={outcomeFilter}
                onChange={(e) => {
                  setOutcomeFilter(e.target.value);
                  setPage(0);
                }}
                style={{
                  padding: '7px 10px',
                  borderRadius: 6,
                  border: '1px solid #cbd5e1',
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                <option value="ALL">All Outcomes</option>
                <option value="SUCCESS">SUCCESS</option>
                <option value="FAILURE">FAILURE</option>
              </select>

              <input
                type="search"
                aria-label="Search email, IP, details, or user-agent"
                placeholder="Search email, IP, event, user-agent..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(0);
                }}
                style={{
                  flex: '1 1 240px',
                  padding: '7px 12px',
                  borderRadius: 6,
                  border: '1px solid #cbd5e1',
                  fontSize: 13,
                }}
              />

              {(categoryFilter !== 'ALL' ||
                eventTypeFilter !== 'ALL' ||
                outcomeFilter !== 'ALL' ||
                searchQuery ||
                actorFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setCategoryFilter('ALL');
                    setEventTypeFilter('ALL');
                    setOutcomeFilter('ALL');
                    setSearchQuery('');
                    setActorFilter('');
                    setPage(0);
                  }}
                  style={{
                    background: '#f1f5f9',
                    border: '1px solid #cbd5e1',
                    borderRadius: 6,
                    padding: '7px 12px',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Clear Filters
                </button>
              )}
            </div>

            {/* Event Table */}
            <div
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 12,
                padding: 20,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 12,
                }}
              >
                <div style={{ fontSize: 14, fontWeight: 700 }}>
                  {eventsLoading
                    ? 'Querying activity records...'
                    : `${totalElements} matching activity record(s)`}
                  {actorFilter ? ` (Scoped to Actor UUID ${actorFilter.slice(0, 8)}...)` : ''}
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12 }}>
                  <button
                    type="button"
                    disabled={page === 0}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                    style={{
                      padding: '5px 10px',
                      borderRadius: 6,
                      border: '1px solid #cbd5e1',
                      background: '#ffffff',
                      cursor: page === 0 ? 'not-allowed' : 'pointer',
                    }}
                  >
                    Previous
                  </button>
                  <span>
                    Page {page + 1} of {Math.max(1, totalPages)}
                  </span>
                  <button
                    type="button"
                    disabled={page + 1 >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    style={{
                      padding: '5px 10px',
                      borderRadius: 6,
                      border: '1px solid #cbd5e1',
                      background: '#ffffff',
                      cursor: page + 1 >= totalPages ? 'not-allowed' : 'pointer',
                    }}
                  >
                    Next
                  </button>
                </div>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: '#f1f5f9', borderBottom: '2px solid #cbd5e1' }}>
                      <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 700 }}>
                        Timestamp
                      </th>
                      <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 700 }}>
                        Category
                      </th>
                      <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 700 }}>
                        Activity Event
                      </th>
                      <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 700 }}>
                        Actor
                      </th>
                      <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 700 }}>
                        Outcome
                      </th>
                      <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 700 }}>
                        Source IP
                      </th>
                      <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 700 }}>
                        Details
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {events.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          style={{ padding: 28, textAlign: 'center', color: '#64748b' }}
                        >
                          No audit activity records matched the current filter criteria.
                        </td>
                      </tr>
                    ) : (
                      events.map((evt) => {
                        const catStyle = categoryPillStyle(evt.category);
                        const isFailure = evt.outcome === 'FAILURE';
                        return (
                          <tr
                            key={evt.id}
                            onClick={() => setSelectedEvent(evt)}
                            style={{
                              borderBottom: '1px solid #e2e8f0',
                              cursor: 'pointer',
                              background: selectedEvent?.id === evt.id ? '#f8fafc' : '#ffffff',
                            }}
                          >
                            <td
                              style={{
                                padding: '11px 12px',
                                whiteSpace: 'nowrap',
                                fontSize: 12,
                                color: '#475569',
                              }}
                            >
                              {new Date(evt.createdAt).toLocaleString()}
                            </td>
                            <td style={{ padding: '11px 12px' }}>
                              <span
                                style={{
                                  background: catStyle.bg,
                                  color: catStyle.color,
                                  padding: '3px 7px',
                                  borderRadius: 4,
                                  fontSize: 10,
                                  fontWeight: 800,
                                }}
                              >
                                {evt.category}
                              </span>
                            </td>
                            <td
                              style={{
                                padding: '11px 12px',
                                fontFamily: 'monospace',
                                fontWeight: 700,
                                fontSize: 12,
                              }}
                            >
                              {evt.eventType}
                            </td>
                            <td style={{ padding: '11px 12px' }}>
                              <div style={{ fontWeight: 600, color: '#0f172a' }}>
                                {evt.actorEmail ||
                                  (evt.actorUserId
                                    ? evt.actorUserId.slice(0, 8)
                                    : 'Unauthenticated / External')}
                              </div>
                              {evt.actorRoles.length > 0 && (
                                <div style={{ fontSize: 11, color: '#64748b' }}>
                                  {evt.actorRoles.join(', ')}
                                </div>
                              )}
                            </td>
                            <td style={{ padding: '11px 12px' }}>
                              <span
                                style={{
                                  padding: '3px 8px',
                                  borderRadius: 4,
                                  fontSize: 11,
                                  fontWeight: 700,
                                  background: isFailure ? '#fee2e2' : '#dcfce7',
                                  color: isFailure ? '#991b1b' : '#166534',
                                }}
                              >
                                {evt.outcome}
                              </span>
                            </td>
                            <td
                              style={{
                                padding: '11px 12px',
                                fontFamily: 'monospace',
                                fontSize: 12,
                                color: '#475569',
                              }}
                            >
                              {evt.ipAddress || '-'}
                            </td>
                            <td
                              style={{
                                padding: '11px 12px',
                                fontSize: 12,
                                color: '#334155',
                                maxWidth: 280,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {evt.details || '-'}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Selected Event Forensic Drawer */}
            {selectedEvent && (
              <div
                style={{
                  background: '#ffffff',
                  border: '1px solid #94a3b8',
                  borderRadius: 12,
                  padding: 20,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 12,
                  }}
                >
                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>
                    Forensic Event Details: {selectedEvent.eventType}
                  </h3>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {selectedEvent.actorUserId && (
                      <button
                        type="button"
                        onClick={() => {
                          setActorFilter(selectedEvent.actorUserId || '');
                          setPage(0);
                        }}
                        style={{
                          background: '#f8fafc',
                          border: '1px solid #cbd5e1',
                          borderRadius: 6,
                          padding: '5px 10px',
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        Filter by Actor
                      </button>
                    )}
                    {selectedEvent.ipAddress && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery(selectedEvent.ipAddress || '');
                          setPage(0);
                        }}
                        style={{
                          background: '#f8fafc',
                          border: '1px solid #cbd5e1',
                          borderRadius: 6,
                          padding: '5px 10px',
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        Filter by IP
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedEvent(null)}
                      style={{
                        background: '#0f172a',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: 6,
                        padding: '5px 10px',
                        fontSize: 12,
                        cursor: 'pointer',
                      }}
                    >
                      Close
                    </button>
                  </div>
                </div>
                <dl
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                    gap: 12,
                    margin: 0,
                    fontSize: 13,
                  }}
                >
                  <div>
                    <dt style={{ fontWeight: 700, color: '#64748b', fontSize: 11 }}>EVENT UUID</dt>
                    <dd style={{ margin: '4px 0 0', fontFamily: 'monospace' }}>
                      {selectedEvent.id}
                    </dd>
                  </div>
                  <div>
                    <dt style={{ fontWeight: 700, color: '#64748b', fontSize: 11 }}>
                      UTC TIMESTAMP
                    </dt>
                    <dd style={{ margin: '4px 0 0' }}>{selectedEvent.createdAt}</dd>
                  </div>
                  <div>
                    <dt style={{ fontWeight: 700, color: '#64748b', fontSize: 11 }}>ACTOR</dt>
                    <dd style={{ margin: '4px 0 0' }}>
                      {selectedEvent.actorFullName
                        ? `${selectedEvent.actorFullName} (${selectedEvent.actorEmail})`
                        : selectedEvent.actorEmail || 'N/A'}
                    </dd>
                  </div>
                  <div>
                    <dt style={{ fontWeight: 700, color: '#64748b', fontSize: 11 }}>CLIENT IP</dt>
                    <dd style={{ margin: '4px 0 0', fontFamily: 'monospace' }}>
                      {selectedEvent.ipAddress || 'Unavailable'}
                    </dd>
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <dt style={{ fontWeight: 700, color: '#64748b', fontSize: 11 }}>
                      DETAILS PAYLOAD
                    </dt>
                    <dd style={{ margin: '4px 0 0', wordBreak: 'break-word' }}>
                      {selectedEvent.details || 'None'}
                    </dd>
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <dt style={{ fontWeight: 700, color: '#64748b', fontSize: 11 }}>USER-AGENT</dt>
                    <dd
                      style={{
                        margin: '4px 0 0',
                        fontFamily: 'monospace',
                        fontSize: 12,
                        wordBreak: 'break-word',
                      }}
                    >
                      {selectedEvent.userAgent || 'Not captured'}
                    </dd>
                  </div>
                </dl>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Real-Time SSE Stream */}
        {activeTab === 'stream' && (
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
                <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>
                  Real-Time Authenticated Security Stream
                </h2>
                <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                  Status: {sseStatus} | Last Heartbeat: {lastHeartbeat || 'Awaiting pulse'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLiveFeed([])}
                style={{
                  background: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: 6,
                  padding: '6px 12px',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Clear Buffer
              </button>
            </div>

            {liveFeed.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: 40,
                  background: '#f8fafc',
                  borderRadius: 8,
                  border: '1px dashed #cbd5e1',
                  color: '#64748b',
                }}
              >
                Listening for real-time logins, password changes, OTP requests, and RBAC events.
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                {liveFeed.map((item) => {
                  const isFailure = item.outcome === 'FAILURE';
                  return (
                    <div
                      key={item.id}
                      style={{
                        padding: '12px 16px',
                        background: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderLeft: `4px solid ${isFailure ? '#dc2626' : '#166534'}`,
                        borderRadius: 8,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 12,
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: 13 }}>
                            {item.eventType}
                          </span>
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 700,
                              padding: '2px 6px',
                              borderRadius: 4,
                              background: isFailure ? '#fee2e2' : '#dcfce7',
                              color: isFailure ? '#991b1b' : '#166534',
                            }}
                          >
                            {item.outcome}
                          </span>
                        </div>
                        <div style={{ fontSize: 12, color: '#475569', marginTop: 3 }}>
                          Actor: {item.actorEmail || 'N/A'} | IP: {item.ipAddress || '-'} | Details:{' '}
                          {item.details || '-'}
                        </div>
                      </div>
                      <div style={{ fontSize: 11, color: '#64748b', whiteSpace: 'nowrap' }}>
                        {new Date(item.createdAt).toLocaleTimeString()}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Anomalies & Active Sessions */}
        {activeTab === 'threats' && (
          <div style={{ display: 'grid', gap: 20 }}>
            <section
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 12,
                padding: 24,
              }}
            >
              <h2 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 14px 0' }}>
                Detected Security Signals &amp; Anomalies ({summary?.windowHours ?? windowHours}h
                window)
              </h2>
              {!summary?.alerts?.length ? (
                <div
                  style={{
                    padding: 20,
                    background: '#f0fdf4',
                    border: '1px solid #bbf7d0',
                    color: '#166534',
                    borderRadius: 8,
                    fontSize: 13,
                    fontWeight: 600,
                  }}
                >
                  No repeated brute-force or unauthorized portal anomalies detected in the selected
                  window.
                </div>
              ) : (
                <div style={{ display: 'grid', gap: 10 }}>
                  {summary.alerts.map((alert, idx) => (
                    <div
                      key={`${alert.code}-${alert.target}-${idx}`}
                      style={{
                        padding: '14px 16px',
                        borderRadius: 8,
                        border: `1px solid ${alert.severity === 'HIGH' ? '#fecaca' : alert.severity === 'MEDIUM' ? '#fed7aa' : '#bfdbfe'}`,
                        background:
                          alert.severity === 'HIGH'
                            ? '#fef2f2'
                            : alert.severity === 'MEDIUM'
                              ? '#fff7ed'
                              : '#eff6ff',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 12,
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 800,
                              padding: '2px 7px',
                              borderRadius: 4,
                              background: '#ffffff',
                              color: '#0f172a',
                            }}
                          >
                            {alert.severity}
                          </span>
                          <strong style={{ fontSize: 14 }}>{alert.title}</strong>
                        </div>
                        <div style={{ fontSize: 12, color: '#334155', marginTop: 4 }}>
                          {alert.description}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right', fontSize: 12, color: '#475569' }}>
                        <div style={{ fontWeight: 700 }}>{alert.count} event(s)</div>
                        <div style={{ fontSize: 11 }}>
                          {new Date(alert.lastSeenAt).toLocaleString()}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section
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
                  marginBottom: 14,
                }}
              >
                <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>
                  Active Authenticated Refresh Sessions ({sessions.length})
                </h2>
                {!canRevokeSessions && (
                  <span style={{ fontSize: 12, color: '#64748b' }}>
                    Read-only Auditor mode (USER_MANAGE required to revoke sessions)
                  </span>
                )}
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: '#f1f5f9', borderBottom: '2px solid #cbd5e1' }}>
                      <th style={{ textAlign: 'left', padding: '10px 12px' }}>User</th>
                      <th style={{ textAlign: 'left', padding: '10px 12px' }}>Roles</th>
                      <th style={{ textAlign: 'left', padding: '10px 12px' }}>Session Issued</th>
                      <th style={{ textAlign: 'left', padding: '10px 12px' }}>Expires At</th>
                      <th style={{ textAlign: 'right', padding: '10px 12px' }}>Control</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessions.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          style={{ padding: 24, textAlign: 'center', color: '#64748b' }}
                        >
                          No active refresh sessions.
                        </td>
                      </tr>
                    ) : (
                      sessions.map((s) => (
                        <tr key={s.sessionId} style={{ borderBottom: '1px solid #e2e8f0' }}>
                          <td style={{ padding: '11px 12px' }}>
                            <div style={{ fontWeight: 700 }}>{s.fullName}</div>
                            <div style={{ fontSize: 12, color: '#475569' }}>{s.email}</div>
                          </td>
                          <td style={{ padding: '11px 12px', fontSize: 12 }}>
                            {s.roles.join(', ')}
                          </td>
                          <td style={{ padding: '11px 12px', fontSize: 12 }}>
                            {new Date(s.createdAt).toLocaleString()}
                          </td>
                          <td style={{ padding: '11px 12px', fontSize: 12 }}>
                            {new Date(s.expiresAt).toLocaleString()}
                          </td>
                          <td style={{ padding: '11px 12px', textAlign: 'right' }}>
                            {canRevokeSessions ? (
                              <button
                                type="button"
                                onClick={() => void handleRevokeSession(s.sessionId, s.email)}
                                style={{
                                  background: '#fef2f2',
                                  color: '#991b1b',
                                  border: '1px solid #fecaca',
                                  borderRadius: 6,
                                  padding: '5px 10px',
                                  fontSize: 11,
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                Force Revoke
                              </button>
                            ) : (
                              <span style={{ fontSize: 11, color: '#94a3b8' }}>Read Only</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* Tab 4: User Activity Directory & Event Bus */}
        {activeTab === 'directory' && (
          <div style={{ display: 'grid', gap: 20 }}>
            <section
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 12,
                padding: 24,
              }}
            >
              <h2 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 14px 0' }}>
                User Account Security Posture (7-Day Activity Window)
              </h2>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: '#f1f5f9', borderBottom: '2px solid #cbd5e1' }}>
                      <th style={{ textAlign: 'left', padding: '10px 12px' }}>Account</th>
                      <th style={{ textAlign: 'left', padding: '10px 12px' }}>Status</th>
                      <th style={{ textAlign: 'left', padding: '10px 12px' }}>Roles</th>
                      <th style={{ textAlign: 'left', padding: '10px 12px' }}>Last Login</th>
                      <th style={{ textAlign: 'right', padding: '10px 12px' }}>Sessions</th>
                      <th style={{ textAlign: 'right', padding: '10px 12px' }}>7d Events</th>
                      <th style={{ textAlign: 'right', padding: '10px 12px' }}>Failures</th>
                      <th style={{ textAlign: 'right', padding: '10px 12px' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {userDirectory.map((u) => (
                      <tr key={u.userId} style={{ borderBottom: '1px solid #e2e8f0' }}>
                        <td style={{ padding: '11px 12px' }}>
                          <div style={{ fontWeight: 700 }}>{u.fullName}</div>
                          <div style={{ fontSize: 12, color: '#475569' }}>{u.email}</div>
                        </td>
                        <td style={{ padding: '11px 12px' }}>
                          <span
                            style={{
                              padding: '3px 8px',
                              borderRadius: 4,
                              fontSize: 11,
                              fontWeight: 700,
                              background: u.status === 'ACTIVE' ? '#dcfce7' : '#fee2e2',
                              color: u.status === 'ACTIVE' ? '#166534' : '#991b1b',
                            }}
                          >
                            {u.status}
                          </span>
                        </td>
                        <td style={{ padding: '11px 12px', fontSize: 12 }}>{u.roles.join(', ')}</td>
                        <td style={{ padding: '11px 12px', fontSize: 12 }}>
                          {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}
                        </td>
                        <td style={{ padding: '11px 12px', textAlign: 'right', fontWeight: 700 }}>
                          {u.activeSessionCount}
                        </td>
                        <td style={{ padding: '11px 12px', textAlign: 'right' }}>
                          {u.recentEventCount}
                        </td>
                        <td
                          style={{
                            padding: '11px 12px',
                            textAlign: 'right',
                            color: u.recentFailureCount > 0 ? '#dc2626' : '#475569',
                            fontWeight: 700,
                          }}
                        >
                          {u.recentFailureCount}
                        </td>
                        <td style={{ padding: '11px 12px', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            <button
                              type="button"
                              onClick={() => {
                                setActorFilter(u.userId);
                                setActiveTab('ledger');
                                setPage(0);
                              }}
                              style={{
                                background: '#ffffff',
                                border: '1px solid #cbd5e1',
                                borderRadius: 6,
                                padding: '4px 9px',
                                fontSize: 11,
                                fontWeight: 600,
                                cursor: 'pointer',
                              }}
                            >
                              View Trail
                            </button>
                            {canRevokeSessions && u.activeSessionCount > 0 && (
                              <button
                                type="button"
                                onClick={() => void handleRevokeAllForUser(u.userId, u.email)}
                                style={{
                                  background: '#fef2f2',
                                  color: '#991b1b',
                                  border: '1px solid #fecaca',
                                  borderRadius: 6,
                                  padding: '4px 9px',
                                  fontSize: 11,
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                Revoke All
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 12,
                padding: 24,
              }}
            >
              <h2 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 8px 0' }}>
                Platform Outbox &amp; Event Bus Audit Feed
              </h2>
              <p style={{ fontSize: 12, color: '#64748b', margin: '0 0 14px 0' }}>
                Audit stream topic logs ({eventAudit.length} recent audit events
                {eventBusAccess
                  ? `, ${outboxEvents.length} outbox queue entries`
                  : '; full event outbox requires EVENT_VIEWER clearance'}
                ).
              </p>
              <div style={{ display: 'grid', gap: 8 }}>
                {eventAudit.slice(0, 12).map((ev) => (
                  <div
                    key={ev.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      padding: '10px 14px',
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: 6,
                      fontSize: 12,
                    }}
                  >
                    <div>
                      <strong>{ev.eventType}</strong>{' '}
                      <span style={{ color: '#64748b' }}>
                        ({ev.topic} / {ev.aggregateType})
                      </span>
                    </div>
                    <div style={{ color: '#475569' }}>
                      {ev.occurredAt ? new Date(ev.occurredAt).toLocaleString() : '-'}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
