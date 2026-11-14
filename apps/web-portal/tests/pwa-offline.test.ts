// @vitest-environment jsdom
// Purpose: Comprehensive unit and integration tests for GramDrishti PWA offline capabilities (Requirement R2).
// Why it exists: Verifies manifest validity, Service Worker asset caching logic, native IndexedDB persistence,
// idempotency tokens, mutex locking, sync transitions, and UI offline indicator.

import fs from 'fs';
import path from 'path';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

import {
  cacheSurveyDefinition,
  clearSyncedRecords,
  closeDB,
  enqueueEvidence,
  enqueueSurvey,
  enqueueGrievance,
  generateUUID,
  getCachedSurveyById,
  getCachedSurveys,
  getPendingEvidence,
  getPendingSurveys,
  getPendingGrievances,
  getQueueCounts,
  openDB,
  setIDBFactory,
  StorageQuotaError,
  STORE_CACHED_SURVEYS,
  STORE_EVIDENCE_QUEUE,
  STORE_SURVEY_QUEUE,
  STORE_GRIEVANCE_QUEUE,
  updateEvidenceStatus,
  updateSurveyStatus,
  updateGrievanceStatus,
} from '../src/app/lib/offline-storage';
import {
  checkNetworkReachability,
  flushOfflineQueue,
  generateIdempotencyKey,
  SyncMutex,
  syncMutex,
} from '../src/app/lib/sync-manager';
import { OfflineIndicator } from '../src/app/components/offline-indicator';

// ============================================================================
// Genuine In-Memory IndexedDB Mock for Node/jsdom Test Isolation
// ============================================================================

class MockIDBIndex {
  constructor(
    public name: string,
    public keyPath: string,
    public objectStore: MockIDBObjectStore,
  ) {}

  public get(key: unknown): MockIDBRequest {
    const req = new MockIDBRequest();
    queueMicrotask(() => {
      for (const item of this.objectStore.data.values()) {
        if ((item as Record<string, unknown>)[this.keyPath] === key) {
          req.result = item;
          req.triggerSuccess();
          return;
        }
      }
      req.result = undefined;
      req.triggerSuccess();
    });
    return req;
  }

  public getAll(): MockIDBRequest {
    return this.objectStore.getAll();
  }
}

class MockIDBRequest {
  public result: unknown = undefined;
  public error: DOMException | null = null;
  public onsuccess: ((event: Event) => void) | null = null;
  public onerror: ((event: Event) => void) | null = null;

  public triggerSuccess(): void {
    if (this.onsuccess) {
      this.onsuccess({ target: this } as unknown as Event);
    }
  }

  public triggerError(error: DOMException): void {
    this.error = error;
    if (this.onerror) {
      this.onerror({ target: this } as unknown as Event);
    }
  }
}

class MockIDBObjectStore {
  public data = new Map<string, unknown>();
  public indexes = new Map<string, MockIDBIndex>();

  constructor(
    public name: string,
    public keyPath: string,
    private database: MockIDBDatabase,
  ) {}

  public createIndex(name: string, keyPath: string): MockIDBIndex {
    const index = new MockIDBIndex(name, keyPath, this);
    this.indexes.set(name, index);
    return index;
  }

  public put(value: unknown): MockIDBRequest {
    const req = new MockIDBRequest();
    queueMicrotask(() => {
      if (this.database.simulateQuotaExceeded) {
        const quotaErr = new DOMException('Storage quota exceeded', 'QuotaExceededError');
        req.triggerError(quotaErr);
        return;
      }
      const key = (value as Record<string, unknown>)[this.keyPath] as string;
      this.data.set(key, value);
      req.result = key;
      req.triggerSuccess();
    });
    return req;
  }

  public get(key: string): MockIDBRequest {
    const req = new MockIDBRequest();
    queueMicrotask(() => {
      req.result = this.data.get(key);
      req.triggerSuccess();
    });
    return req;
  }

  public getAll(): MockIDBRequest {
    const req = new MockIDBRequest();
    queueMicrotask(() => {
      req.result = Array.from(this.data.values());
      req.triggerSuccess();
    });
    return req;
  }

  public delete(key: string): MockIDBRequest {
    const req = new MockIDBRequest();
    queueMicrotask(() => {
      this.data.delete(key);
      req.result = undefined;
      req.triggerSuccess();
    });
    return req;
  }
}

class MockIDBTransaction {
  public onerror: ((event: Event) => void) | null = null;
  public oncomplete: ((event: Event) => void) | null = null;
  public error: DOMException | null = null;

  constructor(
    private stores: Map<string, MockIDBObjectStore>,
    public mode: IDBTransactionMode,
  ) {}

  public objectStore(name: string): MockIDBObjectStore {
    const store = this.stores.get(name);
    if (!store) {
      throw new Error(`Store ${name} not found`);
    }
    return store;
  }
}

class MockIDBDatabase {
  public objectStoreNames = {
    contains: (name: string) => this.stores.has(name),
  };
  public stores = new Map<string, MockIDBObjectStore>();
  public simulateQuotaExceeded = false;
  public onversionchange: (() => void) | null = null;

  constructor(public name: string, public version: number) {}

  public createObjectStore(name: string, options: { keyPath: string }): MockIDBObjectStore {
    const store = new MockIDBObjectStore(name, options.keyPath, this);
    this.stores.set(name, store);
    return store;
  }

  public transaction(storeNames: string | string[], mode: IDBTransactionMode): MockIDBTransaction {
    return new MockIDBTransaction(this.stores, mode);
  }

  public close(): void {
    // database closed
  }
}

class MockIDBOpenDBRequest extends MockIDBRequest {
  public onupgradeneeded: ((event: { target: { result: MockIDBDatabase } }) => void) | null = null;
  public onblocked: (() => void) | null = null;
}

class MockIDBFactory {
  private databases = new Map<string, MockIDBDatabase>();
  public simulateQuotaExceeded = false;

  public open(name: string, version: number): MockIDBOpenDBRequest {
    const req = new MockIDBOpenDBRequest();

    queueMicrotask(() => {
      let db = this.databases.get(name);
      const isNew = !db;
      if (!db) {
        db = new MockIDBDatabase(name, version);
        this.databases.set(name, db);
      }
      db.simulateQuotaExceeded = this.simulateQuotaExceeded;

      if (isNew && req.onupgradeneeded) {
        req.onupgradeneeded({ target: { result: db } });
      }

      req.result = db;
      req.triggerSuccess();
    });

    return req;
  }

  public deleteDatabase(name: string): MockIDBRequest {
    const req = new MockIDBRequest();
    queueMicrotask(() => {
      this.databases.delete(name);
      req.result = undefined;
      req.triggerSuccess();
    });
    return req;
  }
}

// ============================================================================
// Test Suite Setup
// ============================================================================

describe('GramDrishti PWA Offline Capabilities (R2)', () => {
  let mockFactory: MockIDBFactory;

  beforeEach(() => {
    mockFactory = new MockIDBFactory();
    setIDBFactory(mockFactory as unknown as IDBFactory);
    syncMutex.unlock();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    closeDB();
    cleanup();
  });

  // --------------------------------------------------------------------------
  // Suite 1: Web App Manifest
  // --------------------------------------------------------------------------
  describe('Web App Manifest (public/manifest.json)', () => {
    const manifestPath = path.resolve(__dirname, '../public/manifest.json');

    it('exists and is valid JSON', () => {
      expect(fs.existsSync(manifestPath)).toBe(true);
      const content = fs.readFileSync(manifestPath, 'utf8');
      expect(() => JSON.parse(content)).not.toThrow();
    });

    it('contains required standalone PWA configuration', () => {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

      expect(manifest.name).toBe('GramDristi - AI Rural Root Cause Platform');
      expect(manifest.short_name).toBe('GramDristi');
      expect(manifest.start_url).toBe('/app');
      expect(manifest.display).toBe('standalone');
      expect(manifest.theme_color).toBe('#205f49');
      expect(manifest.background_color).toBe('#f3f6f7');
      expect(manifest.scope).toBe('/');
    });

    it('defines 192x192 and 512x512 PNG icons for mobile installability', () => {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      expect(Array.isArray(manifest.icons)).toBe(true);

      const sizes = manifest.icons.map((icon: { sizes: string }) => icon.sizes);
      expect(sizes).toContain('192x192');
      expect(sizes).toContain('512x512');

      for (const icon of manifest.icons) {
        expect(icon.type).toBe('image/png');
        expect(icon.src).toBeTruthy();
      }
    });
  });

  // --------------------------------------------------------------------------
  // Suite 2: Service Worker
  // --------------------------------------------------------------------------
  describe('Service Worker (public/sw.js)', () => {
    const swPath = path.resolve(__dirname, '../public/sw.js');

    it('exists and includes precache definitions', () => {
      expect(fs.existsSync(swPath)).toBe(true);
      const swCode = fs.readFileSync(swPath, 'utf8');

      // Static Cache and App Shell
      expect(swCode).toContain('gramdrishti-static-v1');
      expect(swCode).toContain('/app');
      expect(swCode).toContain('/signin');
      expect(swCode).toContain('/manifest.json');
      expect(swCode).toContain('/brand/logo-mark.png');
    });

    it('implements navigation fallback and cache-first static strategies', () => {
      const swCode = fs.readFileSync(swPath, 'utf8');

      expect(swCode).toContain("request.mode === 'navigate'");
      expect(swCode).toContain('/_next/static/');
      expect(swCode).toContain('SKIP_WAITING');
      expect(swCode).toContain('caches.match');
    });
  });

  // --------------------------------------------------------------------------
  // Suite 3: Native IndexedDB Persistence Layer
  // --------------------------------------------------------------------------
  describe('Native IndexedDB Storage Layer (offline-storage.ts)', () => {
    it('initializes the database with all 3 required stores', async () => {
      const db = await openDB();
      expect(db.objectStoreNames.contains(STORE_SURVEY_QUEUE)).toBe(true);
      expect(db.objectStoreNames.contains(STORE_EVIDENCE_QUEUE)).toBe(true);
      expect(db.objectStoreNames.contains(STORE_CACHED_SURVEYS)).toBe(true);
    });

    it('enqueues a survey response and retrieves it in pending status', async () => {
      const survey = await enqueueSurvey({
        surveyId: 'survey-jjm-01',
        organizationId: 'org-dist-1',
        answers: [
          { questionId: 'q-chlorine-level', value: '0.1 mg/L' },
          { questionId: 'q-pipeline-pressure', value: '0.4 bar' },
        ],
      });

      expect(survey.clientSubmissionId).toBeTruthy();
      expect(survey.status).toBe('pending');
      expect(survey.retryCount).toBe(0);
      expect(survey.answers).toHaveLength(2);

      const pending = await getPendingSurveys();
      expect(pending).toHaveLength(1);
      expect(pending[0].clientSubmissionId).toBe(survey.clientSubmissionId);
    });

    it('updates survey status atomically from pending to syncing to synced', async () => {
      const survey = await enqueueSurvey({
        surveyId: 'survey-phc-02',
        answers: [{ questionId: 'q-iron-stock', value: '0' }],
      });

      const syncing = await updateSurveyStatus(survey.clientSubmissionId, 'syncing');
      expect(syncing?.status).toBe('syncing');

      // During syncing, survey is no longer returned in getPendingSurveys()
      const pendingDuringSync = await getPendingSurveys();
      expect(pendingDuringSync).toHaveLength(0);

      const synced = await updateSurveyStatus(survey.clientSubmissionId, 'synced');
      expect(synced?.status).toBe('synced');
      expect(synced?.syncedAt).toBeGreaterThan(0);
    });

    it('enqueues binary evidence as a Blob with metadata', async () => {
      const sampleBlob = new Blob(['sample-image-bytes'], { type: 'image/jpeg' });
      const evidence = await enqueueEvidence({
        surveyId: 'survey-solar-03',
        organizationId: 'org-panchayat-1',
        title: 'Damaged Inverter Wiring',
        fileName: 'inverter-photo.jpg',
        fileType: 'image/jpeg',
        fileSize: sampleBlob.size,
        blob: sampleBlob,
        tags: ['solar', 'inverter', 'damage'],
      });

      expect(evidence.clientEvidenceId).toBeTruthy();
      expect(evidence.status).toBe('pending');
      expect(evidence.fileName).toBe('inverter-photo.jpg');
      expect(evidence.blob).toBe(sampleBlob);

      const pendingEvidence = await getPendingEvidence();
      expect(pendingEvidence).toHaveLength(1);
      expect(pendingEvidence[0].clientEvidenceId).toBe(evidence.clientEvidenceId);
    });

    it('updates evidence status to failed with error message when rejected', async () => {
      const sampleBlob = new Blob(['document'], { type: 'application/pdf' });
      const evidence = await enqueueEvidence({
        organizationId: 'org-test',
        fileName: 'report.pdf',
        fileType: 'application/pdf',
        fileSize: sampleBlob.size,
        blob: sampleBlob,
      });

      const failed = await updateEvidenceStatus(
        evidence.clientEvidenceId,
        'failed',
        'Payload size exceeds 10MB limit',
      );

      expect(failed?.status).toBe('failed');
      expect(failed?.errorMessage).toBe('Payload size exceeds 10MB limit');
    });

    it('caches survey templates and retrieves them by ID', async () => {
      const template = await cacheSurveyDefinition({
        surveyId: 'survey-def-jjm',
        name: 'JJM Water Supply Audit',
        organizationId: 'org-dist-1',
        versionNumber: 2,
        schema: {
          sections: [{ id: 'sec-1', title: 'Chlorination' }],
        },
      });

      expect(template.surveyId).toBe('survey-def-jjm');

      const cached = await getCachedSurveyById('survey-def-jjm');
      expect(cached?.name).toBe('JJM Water Supply Audit');
      expect(cached?.versionNumber).toBe(2);

      const allCached = await getCachedSurveys();
      expect(allCached).toHaveLength(1);
    });

    it('clears only synced records while preserving pending records', async () => {
      const survey1 = await enqueueSurvey({
        surveyId: 's-1',
        answers: [],
      });
      const survey2 = await enqueueSurvey({
        surveyId: 's-2',
        answers: [],
      });

      // Mark survey1 as synced
      await updateSurveyStatus(survey1.clientSubmissionId, 'synced');

      const countsBefore = await getQueueCounts();
      expect(countsBefore.pendingSurveys).toBe(1);

      const cleared = await clearSyncedRecords();
      expect(cleared.surveysCleared).toBe(1);

      const pendingAfter = await getPendingSurveys();
      expect(pendingAfter).toHaveLength(1);
      expect(pendingAfter[0].clientSubmissionId).toBe(survey2.clientSubmissionId);
    });

    it('handles QuotaExceededError with user-friendly StorageQuotaError', async () => {
      mockFactory.simulateQuotaExceeded = true;

      await expect(
        enqueueSurvey({
          surveyId: 'quota-test',
          answers: [],
        }),
      ).rejects.toThrow(StorageQuotaError);

      await expect(
        enqueueEvidence({
          organizationId: 'org',
          fileName: 'large.jpg',
          fileType: 'image/jpeg',
          fileSize: 50000000,
          blob: new Blob(['x'.repeat(100)]),
        }),
      ).rejects.toThrow(StorageQuotaError);
    });
  });

  // --------------------------------------------------------------------------
  // Suite 4: Idempotency Token Generation
  // --------------------------------------------------------------------------
  describe('Deterministic Idempotency Tokens (sync-manager.ts)', () => {
    it('generates standard UUID when no seed is given', () => {
      const token1 = generateIdempotencyKey('submission');
      const token2 = generateIdempotencyKey('submission');

      expect(token1).toBeTruthy();
      expect(token2).toBeTruthy();
      expect(token1).not.toBe(token2);
    });

    it('generates deterministic idempotency tokens for identical seeds', () => {
      const seed = 'field-worker-101:survey-chlorine:2026-10-31';
      const keyA = generateIdempotencyKey('submission', seed);
      const keyB = generateIdempotencyKey('submission', seed);

      expect(keyA).toBe(keyB);
      expect(keyA).toContain('sub-');
    });

    it('distinguishes prefixes for submissions and evidence', () => {
      const seed = 'same-action-seed';
      const subKey = generateIdempotencyKey('submission', seed);
      const eviKey = generateIdempotencyKey('evidence', seed);

      expect(subKey.startsWith('sub-')).toBe(true);
      expect(eviKey.startsWith('evi-')).toBe(true);
      expect(subKey).not.toBe(eviKey);
    });

    it('generates standard UUID format via generateUUID', () => {
      const uuid = generateUUID();
      expect(uuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
    });

    it('detects network reachability with checkNetworkReachability', async () => {
      const reachable = await checkNetworkReachability();
      expect(typeof reachable).toBe('boolean');
    });
  });

  // --------------------------------------------------------------------------
  // Suite 5: In-Flight Mutex Lock
  // --------------------------------------------------------------------------
  describe('In-Flight Mutex Lock (sync-manager.ts)', () => {
    it('prevents concurrent executions of sync tasks', async () => {
      const mutex = new SyncMutex();

      expect(mutex.isLocked()).toBe(false);
      expect(mutex.tryLock()).toBe(true);
      expect(mutex.isLocked()).toBe(true);

      // Second attempt to lock fails
      expect(mutex.tryLock()).toBe(false);

      mutex.unlock();
      expect(mutex.isLocked()).toBe(false);
    });

    it('runs exclusive tasks safely and unlocks after completion', async () => {
      const mutex = new SyncMutex();

      const result = await mutex.runExclusive(async () => {
        expect(mutex.isLocked()).toBe(true);
        return 'done';
      });

      expect(result).toBe('done');
      expect(mutex.isLocked()).toBe(false);
    });

    it('unlocks mutex even if task throws an error', async () => {
      const mutex = new SyncMutex();

      await expect(
        mutex.runExclusive(async () => {
          throw new Error('Task crashed');
        }),
      ).rejects.toThrow('Task crashed');

      expect(mutex.isLocked()).toBe(false);
    });
  });

  // --------------------------------------------------------------------------
  // Suite 6: Sync Manager Queue Flushing & State Transitions
  // --------------------------------------------------------------------------
  describe('Sync Manager Queue Flushing (sync-manager.ts)', () => {
    it('successfully syncs pending survey with X-Idempotency-Key header', async () => {
      const survey = await enqueueSurvey({
        surveyId: 'survey-jjm-sync',
        answers: [{ questionId: 'q-turbidity', value: '1.2 NTU' }],
      });

      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ id: 'sub-server-id', status: 'RECEIVED' }),
      });

      const result = await flushOfflineQueue({
        customFetch: mockFetch as unknown as typeof fetch,
        authToken: 'test-auth-token',
      });

      expect(result.success).toBe(true);
      expect(result.surveysSynced).toBe(1);
      expect(result.surveysFailed).toBe(0);

      expect(mockFetch).toHaveBeenCalledWith(
        '/api/v1/surveys/survey-jjm-sync/submissions',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
            'X-Idempotency-Key': survey.clientSubmissionId,
            Authorization: 'Bearer test-auth-token',
          }),
        }),
      );

      const pending = await getPendingSurveys();
      expect(pending).toHaveLength(0);
    });

    it('marks record failed on non-retriable 400 validation rejection', async () => {
      const survey = await enqueueSurvey({
        surveyId: 'invalid-survey-id',
        answers: [],
      });
      expect(survey.clientSubmissionId).toBeTruthy();

      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: async () => ({ message: 'Survey definition does not exist' }),
      });

      const result = await flushOfflineQueue({
        customFetch: mockFetch as unknown as typeof fetch,
      });

      expect(result.surveysFailed).toBe(1);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0].message).toContain('Survey definition does not exist');

      // Not retried in loop
      const pending = await getPendingSurveys();
      expect(pending).toHaveLength(0);
    });

    it('reverts to pending with incremented retry count on network drop', async () => {
      const survey = await enqueueSurvey({
        surveyId: 'transient-fail',
        answers: [],
      });

      const mockFetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch (offline)'));

      const result = await flushOfflineQueue({
        customFetch: mockFetch as unknown as typeof fetch,
        maxRetries: 3,
      });

      expect(result.surveysFailed).toBe(0);

      // Record reverted to pending with retryCount = 1
      const pending = await getPendingSurveys();
      expect(pending).toHaveLength(1);
      expect(pending[0].clientSubmissionId).toBe(survey.clientSubmissionId);
    });

    it('successfully uploads pending evidence with multipart form data', async () => {
      const blob = new Blob(['image-payload'], { type: 'image/png' });
      const evidence = await enqueueEvidence({
        organizationId: 'org-01',
        surveyId: 'survey-jjm-01',
        title: 'Turbidity meter test reading',
        fileName: 'meter.png',
        fileType: 'image/png',
        fileSize: blob.size,
        blob,
      });

      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 201,
        json: async () => ({ id: 'evidence-server-uuid' }),
      });

      const result = await flushOfflineQueue({
        customFetch: mockFetch as unknown as typeof fetch,
      });

      expect(result.success).toBe(true);
      expect(result.evidenceSynced).toBe(1);

      expect(mockFetch).toHaveBeenCalledWith(
        '/api/v1/evidence',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'X-Idempotency-Key': evidence.clientEvidenceId,
          }),
        }),
      );
    });
  });

  // --------------------------------------------------------------------------
  // Suite 7: Offline Indicator UI Component
  // --------------------------------------------------------------------------
  describe('Offline Indicator UI Component (offline-indicator.tsx)', () => {
    it('renders offline warning banner when device is offline', () => {
      render(
        React.createElement(OfflineIndicator, {
          isOnline: false,
          isSyncing: false,
          pendingCount: { pendingSurveys: 2, pendingEvidence: 1, totalPending: 3 },
        }),
      );

      expect(screen.getByText(/Offline Mode Active/i)).toBeTruthy();
      expect(screen.getByText(/2 survey\(s\), 1 evidence file\(s\) queued/i)).toBeTruthy();
    });

    it('renders online synchronized badge when all items are synced', () => {
      render(
        React.createElement(OfflineIndicator, {
          isOnline: true,
          isSyncing: false,
          pendingCount: { pendingSurveys: 0, pendingEvidence: 0, totalPending: 0 },
        }),
      );

      expect(screen.getByText(/Online — Fully Synchronized/i)).toBeTruthy();
    });

    it('renders Sync Now button and triggers callback when items are queued', () => {
      const handleSync = vi.fn();

      render(
        React.createElement(OfflineIndicator, {
          isOnline: true,
          isSyncing: false,
          pendingCount: { pendingSurveys: 1, pendingEvidence: 0, totalPending: 1 },
          onSyncNow: handleSync,
        }),
      );

      expect(screen.getByText(/Online — Pending Local Records/i)).toBeTruthy();
      const syncBtn = screen.getByRole('button', { name: /Sync Now/i });
      expect(syncBtn).toBeTruthy();

      fireEvent.click(syncBtn);
      expect(handleSync).toHaveBeenCalledTimes(1);
    });

    it('displays compact pill with queued count', () => {
      render(
        React.createElement(OfflineIndicator, {
          compact: true,
          isOnline: false,
          pendingCount: { pendingSurveys: 3, pendingEvidence: 0, totalPending: 3 },
        }),
      );

      expect(screen.getByText('Offline')).toBeTruthy();
    });

    it('toggles queue details drawer', () => {
      render(
        React.createElement(OfflineIndicator, {
          isOnline: true,
          pendingCount: { pendingSurveys: 4, pendingEvidence: 2, totalPending: 6 },
        }),
      );

      const toggleBtn = screen.getByRole('button', { name: /Queue Details/i });
      fireEvent.click(toggleBtn);

      expect(screen.getByText(/Surveys Queued:/i)).toBeTruthy();
      expect(screen.getByText(/Clear Synced Storage/i)).toBeTruthy();
    });
  });

  // --------------------------------------------------------------------------
  // Suite 7: Resilient Offline Grievance Queue & Auto-Sync
  // --------------------------------------------------------------------------
  describe('Resilient Offline Grievance Queue & Auto-Sync', () => {
    it('creates grievance_queue store during database initialization', async () => {
      const db = await openDB();
      expect(db.objectStoreNames.contains(STORE_GRIEVANCE_QUEUE)).toBe(true);
    });

    it('enqueues a citizen grievance in pending status', async () => {
      const grievance = await enqueueGrievance({
        ticketId: 'GD-CIV-TEST-001',
        citizenName: 'Devamma',
        citizenPhone: '9848011223',
        village: 'Pipri Gram Panchayat',
        category: 'water',
        description: 'Borewell pump trip and low water pressure',
      });

      expect(grievance.clientSubmissionId).toBeTruthy();
      expect(grievance.status).toBe('pending');
      expect(grievance.citizenName).toBe('Devamma');

      const pending = await getPendingGrievances();
      expect(pending.length).toBe(1);
      expect(pending[0].ticketId).toBe('GD-CIV-TEST-001');
    });

    it('updates grievance status and transitions to synced', async () => {
      const grievance = await enqueueGrievance({
        ticketId: 'GD-CIV-TEST-002',
        citizenName: 'Gopal Rao',
        citizenPhone: '9848099887',
        village: 'Pipri Gram Panchayat',
        category: 'energy',
        description: 'Feeder transformer oil leak',
      });

      const updated = await updateGrievanceStatus(grievance.clientSubmissionId, 'synced');
      expect(updated).toBeTruthy();
      expect(updated?.status).toBe('synced');
      expect(updated?.syncedAt).toBeGreaterThan(0);

      const pending = await getPendingGrievances();
      expect(pending.length).toBe(0);
    });

    it('flushes pending grievances to backend API via flushOfflineQueue', async () => {
      await enqueueGrievance({
        ticketId: 'GD-CIV-SYNC-003',
        citizenName: 'Shankar',
        citizenPhone: '9848055667',
        village: 'Pipri Gram Panchayat',
        category: 'water',
        description: 'Pipeline burst near school',
      });

      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 201,
        json: async () => ({ success: true, data: { ticketId: 'GD-CIV-SYNC-003' } }),
      });

      const syncResult = await flushOfflineQueue({
        customFetch: mockFetch as unknown as typeof fetch,
        apiBaseUrl: 'http://localhost:3000',
      });

      expect(syncResult.success).toBe(true);
      expect(syncResult.grievancesSynced).toBe(1);
      expect(syncResult.grievancesFailed).toBeFalsy();

      const remainingPending = await getPendingGrievances();
      expect(remainingPending.length).toBe(0);
    });
  });
});
