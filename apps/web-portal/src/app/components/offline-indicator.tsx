'use client';

// Purpose: UI Offline & Background Sync Indicator for GramDrishti field collection.
// Why it exists: Provides clear real-time visibility to rural field surveyors on network
// reachability, queued offline submissions, and synchronization progress.

import React, { useState } from 'react';
import { QueueCounts } from '../lib/offline-storage';
import { useOfflineSync } from '../lib/sync-manager';

export interface OfflineIndicatorProps {
  isOnline?: boolean;
  isSyncing?: boolean;
  pendingCount?: QueueCounts;
  syncError?: string | null;
  lastSyncedAt?: Date | null;
  onSyncNow?: () => void;
  onClearSynced?: () => void;
  className?: string;
  compact?: boolean;
}

export function OfflineIndicator({
  isOnline: propIsOnline,
  isSyncing: propIsSyncing,
  pendingCount: propPendingCount,
  syncError: propSyncError,
  lastSyncedAt: propLastSyncedAt,
  onSyncNow: propOnSyncNow,
  onClearSynced: propOnClearSynced,
  className = '',
  compact = false,
}: Readonly<OfflineIndicatorProps>) {
  // Use hook defaults if props not explicitly provided
  const hookSync = useOfflineSync();

  const isOnline = propIsOnline !== undefined ? propIsOnline : hookSync.isOnline;
  const isSyncing = propIsSyncing !== undefined ? propIsSyncing : hookSync.isSyncing;
  const pendingCount = propPendingCount ?? hookSync.pendingCount;
  const syncError = propSyncError !== undefined ? propSyncError : hookSync.syncError;
  const lastSyncedAt = propLastSyncedAt !== undefined ? propLastSyncedAt : hookSync.lastSyncedAt;

  const handleSyncNow = propOnSyncNow ?? (() => { void hookSync.syncNow(); });
  const handleClearSynced = propOnClearSynced ?? (() => { void hookSync.clearSynced(); });

  const [drawerOpen, setDrawerOpen] = useState(false);

  const totalPending = pendingCount.totalPending;
  const hasPending = totalPending > 0;

  if (compact) {
    return (
      <div
        className={`offlineIndicatorCompact ${className}`.trim()}
        role="status"
        aria-live="polite"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          fontSize: '0.85rem',
          padding: '4px 10px',
          borderRadius: '20px',
          background: isOnline ? (hasPending ? 'var(--amber-soft, #f7ead2)' : 'var(--teal-soft, #e3eee8)') : 'var(--coral-soft, #f8e7e3)',
          color: isOnline ? (hasPending ? 'var(--amber, #8c560b)' : 'var(--teal, #205f49)') : 'var(--coral, #a84b3e)',
          border: '1px solid currentColor',
        }}
      >
        <span
          style={{
            width: '8px',
            height: '8px',
            borderRadius: '50%',
            backgroundColor: isOnline ? (hasPending ? '#e28800' : '#205f49') : '#c0392b',
            display: 'inline-block',
          }}
        />
        <span>
          {isOnline
            ? hasPending
              ? `${totalPending} queued`
              : 'Online'
            : 'Offline'}
        </span>
        {hasPending && isOnline && (
          <button
            type="button"
            onClick={handleSyncNow}
            disabled={isSyncing}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: isSyncing ? 'not-allowed' : 'pointer',
              textDecoration: 'underline',
              color: 'inherit',
              fontWeight: 600,
              padding: 0,
            }}
          >
            {isSyncing ? 'Syncing...' : 'Sync'}
          </button>
        )}
      </div>
    );
  }

  return (
    <aside
      className={`offlineIndicatorBanner ${className}`.trim()}
      role="status"
      aria-live="polite"
      style={{
        width: '100%',
        backgroundColor: !isOnline
          ? 'var(--coral-soft, #f8e7e3)'
          : hasPending
          ? 'var(--amber-soft, #f7ead2)'
          : 'var(--teal-soft, #e3eee8)',
        color: !isOnline
          ? 'var(--coral, #a84b3e)'
          : hasPending
          ? 'var(--amber, #8c560b)'
          : 'var(--teal-dark, #174635)',
        borderBottom: '1px solid var(--line, #d7d9d2)',
        padding: '0.65rem 1.25rem',
        fontSize: '0.875rem',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.75rem',
        transition: 'background-color 0.2s ease, color 0.2s ease',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
        <span
          style={{
            display: 'inline-block',
            width: '10px',
            height: '10px',
            borderRadius: '50%',
            backgroundColor: !isOnline ? '#c0392b' : hasPending ? '#d35400' : '#205f49',
          }}
        />
        <div>
          <strong>
            {!isOnline
              ? 'Offline Mode Active'
              : hasPending
              ? 'Online — Pending Local Records'
              : 'Online — Fully Synchronized'}
          </strong>
          <span style={{ marginLeft: '0.5rem', opacity: 0.9 }}>
            {!isOnline
              ? `Working from local device storage (${pendingCount.pendingSurveys} survey(s), ${pendingCount.pendingEvidence} evidence file(s) queued for sync).`
              : hasPending
              ? `${totalPending} item(s) pending background sync to GramDrishti servers.`
              : 'All field surveys and diagnostic evidence are up to date.'}
          </span>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        {hasPending && isOnline && (
          <button
            type="button"
            onClick={handleSyncNow}
            disabled={isSyncing}
            style={{
              backgroundColor: 'var(--teal, #205f49)',
              color: '#ffffff',
              border: 'none',
              borderRadius: '6px',
              padding: '0.35rem 0.85rem',
              fontWeight: 600,
              fontSize: '0.825rem',
              cursor: isSyncing ? 'not-allowed' : 'pointer',
              opacity: isSyncing ? 0.7 : 1,
            }}
          >
            {isSyncing ? 'Syncing Now...' : 'Sync Now'}
          </button>
        )}

        <button
          type="button"
          onClick={() => setDrawerOpen(!drawerOpen)}
          aria-expanded={drawerOpen}
          style={{
            background: 'transparent',
            border: '1px solid currentColor',
            borderRadius: '6px',
            padding: '0.35rem 0.65rem',
            color: 'inherit',
            fontSize: '0.825rem',
            cursor: 'pointer',
          }}
        >
          {drawerOpen ? 'Hide Details' : 'Queue Details'}
        </button>
      </div>

      {drawerOpen && (
        <div
          style={{
            width: '100%',
            marginTop: '0.5rem',
            paddingTop: '0.5rem',
            borderTop: '1px solid rgba(0, 0, 0, 0.1)',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '0.8rem',
            gap: '1rem',
          }}
        >
          <div>
            <span>Surveys Queued: <strong>{pendingCount.pendingSurveys}</strong></span>
            <span style={{ marginLeft: '1rem' }}>Evidence Queued: <strong>{pendingCount.pendingEvidence}</strong></span>
            {lastSyncedAt && (
              <span style={{ marginLeft: '1rem' }}>
                Last Synced: <strong>{lastSyncedAt.toLocaleTimeString()}</strong>
              </span>
            )}
          </div>

          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              type="button"
              onClick={handleClearSynced}
              style={{
                background: 'transparent',
                border: 'none',
                textDecoration: 'underline',
                color: 'inherit',
                cursor: 'pointer',
                fontSize: '0.75rem',
              }}
            >
              Clear Synced Storage
            </button>
          </div>
        </div>
      )}

      {syncError && (
        <div
          style={{
            width: '100%',
            marginTop: '0.35rem',
            color: 'var(--coral, #a84b3e)',
            fontSize: '0.8rem',
            fontWeight: 500,
          }}
        >
          Sync notice: {syncError}
        </div>
      )}
    </aside>
  );
}
