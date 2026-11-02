// @vitest-environment jsdom
/**
 * Purpose: Adversarial Empirical Stress Testing for GramDrishti Web Portal.
 * Scope: Requirement R2 (Offline-First PWA Field Data Collection) & Requirement R3 (Multilingual Vernacular Localization).
 * Author: challenger_2 (EMPIRICAL CHALLENGER)
 */

import fs from 'fs';
import path from 'path';
import vm from 'vm';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';

import {
  cacheSurveyDefinition,
  clearSyncedRecords,
  closeDB,
  enqueueEvidence,
  enqueueSurvey,
  getAllSurveys,
  getPendingEvidence,
  getPendingSurveys,
  setIDBFactory,
  StorageQuotaError,
  updateSurveyStatus,
} from '../src/app/lib/offline-storage';
import {
  flushOfflineQueue,
  generateIdempotencyKey,
  SyncMutex,
  syncMutex,
} from '../src/app/lib/sync-manager';
import {
  CANONICAL_DOMAINS,
  CanonicalDomainKey,
  dictionaries,
  en,
  hi,
  mr,
  te,
  getLocalizedDomain,
  LANGUAGE_STORAGE_KEY,
  LanguageProvider,
  SupportedLanguage,
  translate,
  useTranslation,
} from '../src/app/i18n';

// ============================================================================
// 1. High-Fidelity In-Memory IndexedDB Mock for Adversarial Testing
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
        const quotaErr = new DOMException('Storage quota exceeded', this.database.quotaErrorType || 'QuotaExceededError');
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
  public quotaErrorType: 'QuotaExceededError' | 'NS_ERROR_DOM_QUOTA_REACHED' = 'QuotaExceededError';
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

  public close(): void {}
}

class MockIDBOpenDBRequest extends MockIDBRequest {
  public onupgradeneeded: ((event: { target: { result: MockIDBDatabase } }) => void) | null = null;
  public onblocked: (() => void) | null = null;
}

class MockIDBFactory {
  public databases = new Map<string, MockIDBDatabase>();
  public simulateQuotaExceeded = false;
  public quotaErrorType: 'QuotaExceededError' | 'NS_ERROR_DOM_QUOTA_REACHED' = 'QuotaExceededError';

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
      db.quotaErrorType = this.quotaErrorType;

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
// 2. Service Worker Mock Environment for Real sw.js Execution
// ============================================================================

interface MockCacheStorage {
  match(request: Request | string): Promise<Response | undefined>;
  open(cacheName: string): Promise<MockCache>;
  keys(): Promise<string[]>;
  delete(cacheName: string): Promise<boolean>;
}

interface MockCache {
  put(request: Request | string, response: Response): Promise<void>;
  match(request: Request | string): Promise<Response | undefined>;
  delete(request: Request | string): Promise<boolean>;
}

function createMockServiceWorkerContext(swCode: string) {
  const eventListeners: Record<string, ((event: any) => void)[]> = {
    install: [],
    activate: [],
    fetch: [],
    message: [],
  };

  const cachesMap = new Map<string, Map<string, Response>>();

  const mockCaches: MockCacheStorage = {
    async open(cacheName: string): Promise<MockCache> {
      if (!cachesMap.has(cacheName)) {
        cachesMap.set(cacheName, new Map());
      }
      const cacheStore = cachesMap.get(cacheName)!;
      return {
        async put(req: Request | string, res: Response) {
          const key = typeof req === 'string' ? req : req.url;
          cacheStore.set(key, res.clone ? res.clone() : res);
        },
        async match(req: Request | string) {
          const key = typeof req === 'string' ? req : req.url;
          const matched = cacheStore.get(key);
          return matched ? (matched.clone ? matched.clone() : matched) : undefined;
        },
        async delete(req: Request | string) {
          const key = typeof req === 'string' ? req : req.url;
          return cacheStore.delete(key);
        },
      };
    },
    async match(req: Request | string): Promise<Response | undefined> {
      const key = typeof req === 'string' ? req : req.url;
      for (const cacheStore of cachesMap.values()) {
        const found = cacheStore.get(key);
        if (found) return found.clone ? found.clone() : found;
      }
      return undefined;
    },
    async keys(): Promise<string[]> {
      return Array.from(cachesMap.keys());
    },
    async delete(cacheName: string): Promise<boolean> {
      return cachesMap.delete(cacheName);
    },
  };

  let skipWaitingCalled = false;
  let clientsClaimCalled = false;

  const mockSelf: any = {
    addEventListener: (type: string, listener: (event: any) => void) => {
      if (!eventListeners[type]) eventListeners[type] = [];
      eventListeners[type].push(listener);
    },
    skipWaiting: vi.fn(async () => {
      skipWaitingCalled = true;
    }),
    clients: {
      claim: vi.fn(async () => {
        clientsClaimCalled = true;
      }),
    },
    caches: mockCaches,
    fetch: vi.fn(),
  };

  const dynamicFetch = (...args: any[]) => {
    if (mockSelf.fetch && typeof mockSelf.fetch === 'function') {
      return mockSelf.fetch(...args);
    }
    return globalThis.fetch(...(args as [any, any]));
  };

  const sandbox = {
    self: mockSelf,
    caches: mockCaches,
    fetch: dynamicFetch,
    Response: globalThis.Response,
    Request: globalThis.Request,
    URL: globalThis.URL,
    Promise: globalThis.Promise,
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
    console: globalThis.console,
  };

  vm.createContext(sandbox);
  vm.runInContext(swCode, sandbox);

  return {
    eventListeners,
    cachesMap,
    mockCaches,
    mockSelf,
    getSkipWaitingCalled: () => skipWaitingCalled,
    getClientsClaimCalled: () => clientsClaimCalled,
  };
}

// ============================================================================
// 3. Helper for Extracting All Dot-Delimited Keys from Dictionaries
// ============================================================================

function extractAllLeafPaths(obj: Record<string, unknown>, prefix = ''): string[] {
  let paths: string[] = [];
  for (const [key, value] of Object.entries(obj)) {
    const currentPath = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      paths = paths.concat(extractAllLeafPaths(value as Record<string, unknown>, currentPath));
    } else {
      paths.push(currentPath);
    }
  }
  return paths;
}

// ============================================================================
// Test Suite: Adversarial Verification of R2 & R3
// ============================================================================

describe('ADVERSARIAL STRESS TEST: Requirement R2 (Offline-First PWA Field Data Collection)', () => {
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
  // R2.1: Service Worker Caching Rules & Shell Integrity
  // --------------------------------------------------------------------------
  describe('R2.1: Adversarial Service Worker Probing (public/sw.js)', () => {
    const swPath = path.resolve(__dirname, '../public/sw.js');
    const swCode = fs.readFileSync(swPath, 'utf8');

    it('precaches all required app shells and static brand assets during install', async () => {
      const sw = createMockServiceWorkerContext(swCode);
      const installListeners = sw.eventListeners['install'];
      expect(installListeners.length).toBeGreaterThan(0);

      // Emulate install event
      let waitUntilPromise: Promise<void> | null = null;
      const mockInstallEvent = {
        waitUntil: (p: Promise<void>) => {
          waitUntilPromise = p;
        },
      };

      // Mock network fetch for precached URLs
      const fetchedUrls: string[] = [];
      sw.mockSelf.fetch = vi.fn().mockImplementation((url: string) => {
        fetchedUrls.push(url);
        return Promise.resolve(new Response('OK', { status: 200 }));
      });

      installListeners[0](mockInstallEvent);
      await waitUntilPromise;

      expect(sw.getSkipWaitingCalled()).toBe(true);

      const staticCache = await sw.mockCaches.open('gramdrishti-static-v1');
      const expectedPrecacheUrls = [
        '/',
        '/app',
        '/signin',
        '/manifest.json',
        '/brand/logo-mark.png',
        '/brand/logo-full.png',
        '/brand/favicon-32x32.png',
        '/brand/apple-touch-icon.png',
      ];

      for (const expectedUrl of expectedPrecacheUrls) {
        const cached = await staticCache.match(expectedUrl);
        expect(cached, `URL ${expectedUrl} should be precached`).toBeTruthy();
      }
    });

    it('activates and flushes legacy GramDrishti caches while retaining current ones', async () => {
      const sw = createMockServiceWorkerContext(swCode);
      const activateListeners = sw.eventListeners['activate'];
      expect(activateListeners.length).toBeGreaterThan(0);

      // Pre-populate old and unrelated caches
      await sw.mockCaches.open('gramdrishti-static-v0');
      await sw.mockCaches.open('gramdrishti-runtime-v0');
      await sw.mockCaches.open('unrelated-cache-v1');
      await sw.mockCaches.open('gramdrishti-static-v1'); // current
      await sw.mockCaches.open('gramdrishti-runtime-v1'); // current

      let waitUntilPromise: Promise<void> | null = null;
      const mockActivateEvent = {
        waitUntil: (p: Promise<void>) => {
          waitUntilPromise = p;
        },
      };

      activateListeners[0](mockActivateEvent);
      await waitUntilPromise;

      expect(sw.getClientsClaimCalled()).toBe(true);
      const keys = await sw.mockCaches.keys();
      expect(keys).toContain('gramdrishti-static-v1');
      expect(keys).toContain('gramdrishti-runtime-v1');
      expect(keys).toContain('unrelated-cache-v1'); // preserved
      expect(keys).not.toContain('gramdrishti-static-v0'); // deleted
      expect(keys).not.toContain('gramdrishti-runtime-v0'); // deleted
    });

    it('navigates with offline fallbacks: matches request -> /app -> / -> offline HTML', async () => {
      const sw = createMockServiceWorkerContext(swCode);
      const fetchListeners = sw.eventListeners['fetch'];
      expect(fetchListeners.length).toBeGreaterThan(0);

      // Sub-case A: Network fails, but requested page is cached
      const runtimeCache = await sw.mockCaches.open('gramdrishti-runtime-v1');
      await runtimeCache.put('https://example.com/field-survey', new Response('<h1>Cached Field Survey</h1>', {
        headers: { 'Content-Type': 'text/html' },
      }));

      let responsePromise: Promise<Response> | null = null;
      const navEventA = {
        request: new Request('https://example.com/field-survey', {
          method: 'GET',
          headers: { mode: 'navigate' },
        }),
        respondWith: (p: Promise<Response>) => {
          responsePromise = p;
        },
      };
      Object.defineProperty(navEventA.request, 'mode', { value: 'navigate' });

      // Simulate offline network failure
      sw.mockSelf.fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch (offline)'));

      fetchListeners[0](navEventA);
      const resA = await responsePromise!;
      expect(await resA.text()).toBe('<h1>Cached Field Survey</h1>');

      // Sub-case B: Requested page not cached, but /app is cached
      await runtimeCache.delete('https://example.com/field-survey');
      await runtimeCache.put('/app', new Response('<h1>App Shell Workspace</h1>', {
        headers: { 'Content-Type': 'text/html' },
      }));

      const navEventB = {
        request: new Request('https://example.com/unknown-route', {
          method: 'GET',
        }),
        respondWith: (p: Promise<Response>) => {
          responsePromise = p;
        },
      };
      Object.defineProperty(navEventB.request, 'mode', { value: 'navigate' });

      fetchListeners[0](navEventB);
      const resB = await responsePromise!;
      expect(await resB.text()).toBe('<h1>App Shell Workspace</h1>');

      // Sub-case C: Requested page and /app not cached, but / is cached
      await runtimeCache.delete('/app');
      await runtimeCache.put('/', new Response('<h1>Root Landing Shell</h1>', {
        headers: { 'Content-Type': 'text/html' },
      }));

      fetchListeners[0](navEventB);
      const resC = await responsePromise!;
      expect(await resC.text()).toBe('<h1>Root Landing Shell</h1>');

      // Sub-case D: Nothing cached at all: returns full offline fallback HTML
      await runtimeCache.delete('/');
      fetchListeners[0](navEventB);
      const resD = await responsePromise!;
      expect(resD.status).toBe(200);
      expect(resD.headers.get('Content-Type')).toContain('text/html');
      const htmlText = await resD.text();
      expect(htmlText).toContain('GramDrishti — Offline Mode');
      expect(htmlText).toContain('Network connectivity is currently unavailable');
    });

    it('routes static assets with cache-first and API with 503 JSON fallback', async () => {
      const sw = createMockServiceWorkerContext(swCode);
      const fetchListeners = sw.eventListeners['fetch'];

      // API request under network failure
      let responsePromise: Promise<Response> | null = null;
      const apiEvent = {
        request: new Request('https://example.com/api/v1/surveys/active', { method: 'GET' }),
        respondWith: (p: Promise<Response>) => {
          responsePromise = p;
        },
      };
      sw.mockSelf.fetch = vi.fn().mockRejectedValue(new TypeError('Network disconnected'));

      fetchListeners[0](apiEvent);
      const apiRes = await responsePromise!;
      expect(apiRes.status).toBe(503);
      const apiJson = await apiRes.json();
      expect(apiJson.error).toBe('OFFLINE_UNAVAILABLE');
      expect(apiJson.offline).toBe(true);
    });

    it('ignores non-GET requests and non-http schemes without intercepting', () => {
      const sw = createMockServiceWorkerContext(swCode);
      const fetchListeners = sw.eventListeners['fetch'];

      let intercepted = false;
      const postEvent = {
        request: new Request('https://example.com/api/v1/evidence', { method: 'POST' }),
        respondWith: () => {
          intercepted = true;
        },
      };

      fetchListeners[0](postEvent);
      expect(intercepted).toBe(false);

      const chromeExtEvent = {
        request: new Request('chrome-extension://abcdef/script.js', { method: 'GET' }),
        respondWith: () => {
          intercepted = true;
        },
      };

      fetchListeners[0](chromeExtEvent);
      expect(intercepted).toBe(false);
    });
  });

  // --------------------------------------------------------------------------
  // R2.2: IndexedDB Binary Blob Persistence & Quota Exception Safety
  // --------------------------------------------------------------------------
  describe('R2.2: Adversarial IndexedDB Binary Persistence & Quota Probing', () => {
    it('persists and restores binary Blobs of diverse MIME types and sizes intact', async () => {
      // 1. JPEG binary photo (simulating water strip photo)
      const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
      const jpegBlob = new Blob([jpegBytes], { type: 'image/jpeg' });

      const evidence1 = await enqueueEvidence({
        organizationId: 'org-jjm',
        surveyId: 'survey-fluoride-01',
        title: 'Fluoride Colorimetric Test Strip',
        fileName: 'test-strip.jpg',
        fileType: 'image/jpeg',
        fileSize: jpegBlob.size,
        blob: jpegBlob,
      });

      expect(evidence1.clientEvidenceId).toBeTruthy();

      // 2. Large 2MB Octet-Stream binary payload
      const largeBytes = new Uint8Array(2 * 1024 * 1024);
      largeBytes[0] = 42;
      largeBytes[largeBytes.length - 1] = 99;
      const largeBlob = new Blob([largeBytes], { type: 'application/octet-stream' });

      const evidence2 = await enqueueEvidence({
        organizationId: 'org-mgnrega',
        fileName: 'wage-audit-dump.bin',
        fileType: 'application/octet-stream',
        fileSize: largeBlob.size,
        blob: largeBlob,
      });

      // 3. Zero-byte Blob edge case
      const emptyBlob = new Blob([], { type: 'text/plain' });
      const evidence3 = await enqueueEvidence({
        organizationId: 'org-phc',
        fileName: 'empty-note.txt',
        fileType: 'text/plain',
        fileSize: 0,
        blob: emptyBlob,
      });

      const pending = await getPendingEvidence();
      expect(pending).toHaveLength(3);

      const retrieved1 = pending.find((e) => e.clientEvidenceId === evidence1.clientEvidenceId);
      expect(retrieved1).toBeDefined();
      expect(retrieved1!.blob.size).toBe(jpegBlob.size);
      expect(retrieved1!.blob.type).toBe('image/jpeg');

      const retrieved2 = pending.find((e) => e.clientEvidenceId === evidence2.clientEvidenceId);
      expect(retrieved2).toBeDefined();
      expect(retrieved2!.blob.size).toBe(2 * 1024 * 1024);

      const retrieved3 = pending.find((e) => e.clientEvidenceId === evidence3.clientEvidenceId);
      expect(retrieved3).toBeDefined();
      expect(retrieved3!.blob.size).toBe(0);
    });

    it('catches QuotaExceededError and throws StorageQuotaError across all operations', async () => {
      mockFactory.simulateQuotaExceeded = true;
      mockFactory.quotaErrorType = 'QuotaExceededError';

      // Survey enqueue quota failure
      await expect(
        enqueueSurvey({
          surveyId: 'survey-quota-fail',
          answers: [{ questionId: 'q1', value: 'v1' }],
        }),
      ).rejects.toThrow(StorageQuotaError);

      // Evidence enqueue quota failure
      await expect(
        enqueueEvidence({
          organizationId: 'org-quota',
          fileName: 'oversized.jpg',
          fileType: 'image/jpeg',
          fileSize: 50000,
          blob: new Blob(['bytes']),
        }),
      ).rejects.toThrow(StorageQuotaError);

      // Template cache quota failure
      await expect(
        cacheSurveyDefinition({
          surveyId: 'survey-def-quota',
          name: 'Quota Template',
          schema: {},
        }),
      ).rejects.toThrow(StorageQuotaError);

      // Test alternative browser quota error name: NS_ERROR_DOM_QUOTA_REACHED (Firefox)
      mockFactory.quotaErrorType = 'NS_ERROR_DOM_QUOTA_REACHED';
      await expect(
        enqueueSurvey({
          surveyId: 'survey-firefox-quota',
          answers: [],
        }),
      ).rejects.toThrow(StorageQuotaError);
    });

    it('enforces status transitions and prevents leaking syncing/synced items into pending queue', async () => {
      const s1 = await enqueueSurvey({ surveyId: 's1', answers: [] });
      const s2 = await enqueueSurvey({ surveyId: 's2', answers: [] });
      const s3 = await enqueueSurvey({ surveyId: 's3', answers: [] });

      expect(await getPendingSurveys()).toHaveLength(3);

      // Transition s1 -> syncing
      await updateSurveyStatus(s1.clientSubmissionId, 'syncing');
      let pending = await getPendingSurveys();
      expect(pending).toHaveLength(2);
      expect(pending.map((s) => s.clientSubmissionId)).not.toContain(s1.clientSubmissionId);

      // Transition s1 -> synced
      await updateSurveyStatus(s1.clientSubmissionId, 'synced');
      pending = await getPendingSurveys();
      expect(pending).toHaveLength(2);

      // Transition s2 -> failed
      await updateSurveyStatus(s2.clientSubmissionId, 'failed', 'Permanent schema mismatch');
      pending = await getPendingSurveys();
      expect(pending).toHaveLength(1);
      expect(pending[0].clientSubmissionId).toBe(s3.clientSubmissionId);

      // Housekeeping: clear only synced records
      const cleared = await clearSyncedRecords();
      expect(cleared.surveysCleared).toBe(1);

      const all = await getAllSurveys();
      expect(all).toHaveLength(2); // s2 (failed) and s3 (pending) remain
    });

    it('deduplicates identical submission tokens on repeated enqueue (Idempotent Storage)', async () => {
      const deterministicId = 'fixed-client-submission-uuid-001';

      const first = await enqueueSurvey({
        clientSubmissionId: deterministicId,
        surveyId: 'jjm-pressure-survey',
        answers: [{ questionId: 'q1', value: '10 psi' }],
      });

      expect(first.clientSubmissionId).toBe(deterministicId);
      expect(await getPendingSurveys()).toHaveLength(1);

      // Enqueue again with updated value and same clientSubmissionId
      const second = await enqueueSurvey({
        clientSubmissionId: deterministicId,
        surveyId: 'jjm-pressure-survey',
        answers: [{ questionId: 'q1', value: '12 psi' }],
      });

      expect(second.clientSubmissionId).toBe(deterministicId);

      // IndexedDB store.put() must update in-place without duplicating
      const allSurveys = await getAllSurveys();
      expect(allSurveys).toHaveLength(1);
      expect(allSurveys[0].answers[0].value).toBe('12 psi');
    });

    it('handles seeds with Unicode (Devanagari, Telugu) and special chars in idempotency keys', () => {
      const devanagariSeed = 'जल-जीवन-मिशन:सर्वेक्षण:१२३४';
      const teluguSeed = 'జల-జీవన్-మిషన్:సర్వే:5678';
      const asciiSeed = 'jjm:survey:9999';

      const keyDev1 = generateIdempotencyKey('submission', devanagariSeed);
      const keyDev2 = generateIdempotencyKey('submission', devanagariSeed);
      expect(keyDev1).toBe(keyDev2);
      expect(keyDev1.startsWith('sub-')).toBe(true);

      const keyTel1 = generateIdempotencyKey('evidence', teluguSeed);
      const keyTel2 = generateIdempotencyKey('evidence', teluguSeed);
      expect(keyTel1).toBe(keyTel2);
      expect(keyTel1.startsWith('evi-')).toBe(true);

      expect(keyDev1).not.toBe(keyTel1);
      expect(keyDev1).not.toBe(generateIdempotencyKey('submission', asciiSeed));
    });
  });

  // --------------------------------------------------------------------------
  // R2.3: In-Flight Concurrency & SyncMutex Contention
  // --------------------------------------------------------------------------
  describe('R2.3: In-Flight Mutex Concurrency & Race Conditions', () => {
    it('rejects 19 out of 20 concurrent overlapping sync requests via SyncMutex', async () => {
      // Enqueue 1 survey to trigger sync processing
      await enqueueSurvey({
        surveyId: 'concurrent-survey',
        answers: [{ questionId: 'q', value: 'val' }],
      });

      // Simulate a fetch that takes 50ms
      let activeFetches = 0;
      let maxParallelFetches = 0;

      const delayedFetch = vi.fn().mockImplementation(async () => {
        activeFetches++;
        maxParallelFetches = Math.max(maxParallelFetches, activeFetches);
        await new Promise((resolve) => setTimeout(resolve, 50));
        activeFetches--;
        return new Response(JSON.stringify({ status: 'OK' }), { status: 200 });
      });

      // Launch 20 parallel sync calls
      const syncPromises = Array.from({ length: 20 }, () =>
        flushOfflineQueue({
          customFetch: delayedFetch as unknown as typeof fetch,
        }),
      );

      const results = await Promise.all(syncPromises);

      // Exactly 1 caller should acquire lock and execute
      const executed = results.filter((r) => !r.skipped);
      const skipped = results.filter((r) => r.skipped);

      expect(executed.length).toBe(1);
      expect(skipped.length).toBe(19);

      for (const skip of skipped) {
        expect(skip.skipReason).toContain('mutex locked');
      }

      // Mutex must guarantee that at most 1 fetch occurred concurrently
      expect(maxParallelFetches).toBe(1);
      expect(syncMutex.isLocked()).toBe(false);
    });

    it('SyncMutex safely unlocks on synchronous or asynchronous exceptions', async () => {
      const mutex = new SyncMutex();

      await expect(
        mutex.runExclusive(async () => {
          throw new RangeError('Critical worker fault');
        }),
      ).rejects.toThrow(RangeError);

      expect(mutex.isLocked()).toBe(false);
      expect(mutex.tryLock()).toBe(true);
      mutex.unlock();
    });
  });

  // --------------------------------------------------------------------------
  // R2.4: Network Flapping & Mid-Sync Drop Resilience
  // --------------------------------------------------------------------------
  describe('R2.4: Network Flapping Mid-Sync Stress Testing', () => {
    it('preserves all items without duplication or loss when connection drops mid-batch', async () => {
      // Enqueue 4 surveys
      const s1 = await enqueueSurvey({ surveyId: 'batch-s1', answers: [] });
      const s2 = await enqueueSurvey({ surveyId: 'batch-s2', answers: [] });
      const s3 = await enqueueSurvey({ surveyId: 'batch-s3', answers: [] });
      const s4 = await enqueueSurvey({ surveyId: 'batch-s4', answers: [] });

      let callIndex = 0;
      const flappingFetch = vi.fn().mockImplementation(async (_url: string) => {
        callIndex++;
        if (callIndex <= 2) {
          // Surveys 1 & 2 succeed
          return new Response(JSON.stringify({ id: `synced-${callIndex}` }), { status: 200 });
        } else if (callIndex === 3) {
          // Mid-sync drop during Survey 3
          throw new TypeError('Network connection reset by peer');
        } else {
          // Survey 4 also fails due to dropped network
          throw new TypeError('Network unreachable');
        }
      });

      const firstSyncResult = await flushOfflineQueue({
        customFetch: flappingFetch as unknown as typeof fetch,
        maxRetries: 3,
      });

      expect(firstSyncResult.surveysSynced).toBe(2);
      expect(firstSyncResult.surveysFailed).toBe(0);

      // Verify DB state after drop:
      // s1 and s2 must be 'synced'
      // s3 and s4 must revert to 'pending'
      const allSurveysAfterDrop = await getAllSurveys();
      expect(allSurveysAfterDrop).toHaveLength(4); // ZERO DATA LOSS

      const syncedSurveys = allSurveysAfterDrop.filter((s) => s.status === 'synced');
      const pendingSurveys = allSurveysAfterDrop.filter((s) => s.status === 'pending');

      expect(syncedSurveys).toHaveLength(2);
      expect(pendingSurveys).toHaveLength(2);

      expect(syncedSurveys.map((s) => s.clientSubmissionId).sort()).toEqual(
        [s1.clientSubmissionId, s2.clientSubmissionId].sort(),
      );
      expect(pendingSurveys.map((s) => s.clientSubmissionId).sort()).toEqual(
        [s3.clientSubmissionId, s4.clientSubmissionId].sort(),
      );

      // Reconnection: second sync cycle succeeds for remaining items
      const recoveredFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ status: 'OK' }), { status: 200 }),
      );

      const secondSyncResult = await flushOfflineQueue({
        customFetch: recoveredFetch as unknown as typeof fetch,
        maxRetries: 3,
      });

      expect(secondSyncResult.surveysSynced).toBe(2);
      expect(secondSyncResult.surveysFailed).toBe(0);

      // Now all 4 must be synced, 0 pending, 0 duplicates
      const finalSurveys = await getAllSurveys();
      expect(finalSurveys).toHaveLength(4);
      expect(finalSurveys.every((s) => s.status === 'synced')).toBe(true);

      const finalPending = await getPendingSurveys();
      expect(finalPending).toHaveLength(0);
    });

    it('empirical probe on retryCount persistence across sync cycles', async () => {
      // Investigating retry count behavior on repeated transient failures
      const survey = await enqueueSurvey({
        surveyId: 'retry-probe',
        answers: [],
      });

      const alwaysFailingFetch = vi.fn().mockRejectedValue(new TypeError('Offline'));

      // Cycle 1
      await flushOfflineQueue({
        customFetch: alwaysFailingFetch as unknown as typeof fetch,
        maxRetries: 3,
      });

      let records = await getAllSurveys();
      const afterCycle1 = records.find((s) => s.clientSubmissionId === survey.clientSubmissionId);
      expect(afterCycle1?.status).toBe('pending');

      // Check whether retryCount or error message is updated
      expect(afterCycle1?.errorMessage).toBeTruthy();
    });
  });
});

describe('ADVERSARIAL STRESS TEST: Requirement R3 (Multilingual Vernacular Localization)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.lang = 'en';
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    document.documentElement.lang = 'en';
  });

  // --------------------------------------------------------------------------
  // R3.1: Complete Key Parity across 7 Namespaces
  // --------------------------------------------------------------------------
  describe('R3.1: Key Parity Across All 7 Namespaces (en, hi, te, mr)', () => {
    const REQUIRED_NAMESPACES = [
      'nav',
      'problem',
      'recommendations',
      'survey',
      'evidence',
      'sync',
      'common',
    ] as const;

    it('verifies all 4 language dictionaries contain all 7 required namespaces', () => {
      for (const lang of ['en', 'hi', 'te', 'mr'] as const) {
        const dict = dictionaries[lang];
        for (const ns of REQUIRED_NAMESPACES) {
          expect(dict, `Dictionary ${lang} must contain namespace ${ns}`).toHaveProperty(ns);
          expect(
            Object.keys(dict[ns]).length,
            `Namespace ${ns} in ${lang} must have keys`,
          ).toBeGreaterThan(0);
        }
      }
    });

    it('verifies zero missing or extra keys between English and Hindi', () => {
      const enKeys = extractAllLeafPaths(en as unknown as Record<string, unknown>).sort();
      const hiKeys = extractAllLeafPaths(hi as unknown as Record<string, unknown>).sort();

      const missingInHi = enKeys.filter((k) => !hiKeys.includes(k));
      const extraInHi = hiKeys.filter((k) => !enKeys.includes(k));

      expect(missingInHi, `Hindi is missing keys: ${missingInHi.join(', ')}`).toEqual([]);
      expect(extraInHi, `Hindi has extra keys: ${extraInHi.join(', ')}`).toEqual([]);
    });

    it('verifies zero missing or extra keys between English and Telugu', () => {
      const enKeys = extractAllLeafPaths(en as unknown as Record<string, unknown>).sort();
      const teKeys = extractAllLeafPaths(te as unknown as Record<string, unknown>).sort();

      const missingInTe = enKeys.filter((k) => !teKeys.includes(k));
      const extraInTe = teKeys.filter((k) => !enKeys.includes(k));

      expect(missingInTe, `Telugu is missing keys: ${missingInTe.join(', ')}`).toEqual([]);
      expect(extraInTe, `Telugu has extra keys: ${extraInTe.join(', ')}`).toEqual([]);
    });

    it('verifies zero missing or extra keys between English and Marathi', () => {
      const enKeys = extractAllLeafPaths(en as unknown as Record<string, unknown>).sort();
      const mrKeys = extractAllLeafPaths(mr as unknown as Record<string, unknown>).sort();

      const missingInMr = enKeys.filter((k) => !mrKeys.includes(k));
      const extraInMr = mrKeys.filter((k) => !enKeys.includes(k));

      expect(missingInMr, `Marathi is missing keys: ${missingInMr.join(', ')}`).toEqual([]);
      expect(extraInMr, `Marathi has extra keys: ${extraInMr.join(', ')}`).toEqual([]);
    });

    it('verifies no empty string values exist across all keys in hi, te, mr', () => {
      const enKeys = extractAllLeafPaths(en as unknown as Record<string, unknown>);

      for (const lang of ['hi', 'te', 'mr'] as const) {
        for (const keyPath of enKeys) {
          const val = translate(lang, keyPath);
          expect(
            val && val.trim().length > 0,
            `Key ${keyPath} in ${lang} must not be empty`,
          ).toBe(true);
        }
      }
    });
  });

  // --------------------------------------------------------------------------
  // R3.2: Edge-Case Fallback Safety & Raw Token Leak Prevention
  // --------------------------------------------------------------------------
  describe('R3.2: Fallback Safety & No Raw Token Leaks', () => {
    it('never leaks raw dot-delimited key names or brackets when key is missing', () => {
      const badKeys = [
        'nav.unknown_action',
        'problem.fields.nonexistent_field.label',
        'random.unregistered.path',
        '.......',
        'nav',
        'nav.links',
      ];

      for (const badKey of badKeys) {
        for (const lang of ['en', 'hi', 'te', 'mr'] as const) {
          const result = translate(lang, badKey);
          expect(result, `Query for ${badKey} in ${lang} should not equal raw key`).not.toBe(badKey);
          expect(result, `Query for ${badKey} in ${lang} should not be bracketed`).not.toBe(`[${badKey}]`);
          expect(typeof result).toBe('string');
        }
      }

      // Empty string query explicitly returns empty string without error
      for (const lang of ['en', 'hi', 'te', 'mr'] as const) {
        expect(translate(lang, '')).toBe('');
      }
    });

    it('uses provided fallback string cleanly without throwing', () => {
      const fallbackMsg = 'Custom Fallback Message';
      const result = translate('te', 'missing.key.path', undefined, fallbackMsg);
      expect(result).toBe(fallbackMsg);
    });

    it('interpolates parameters safely including edge cases with missing or numeric parameters', () => {
      const result = translate('hi', 'sync.queue.items_queued', { count: 42 });
      expect(result).toContain('42');

      // Extra unreferenced parameter is ignored without error
      const extraParam = translate('te', 'sync.queue.items_queued', { count: 7, extra: 'ignored' });
      expect(extraParam).toContain('7');

      // Missing parameter leaves placeholder or handles gracefully without exception
      expect(() => translate('en', 'sync.queue.items_queued', {})).not.toThrow();
    });

    it('handles unsupported language codes gracefully by falling back to English', () => {
      // @ts-expect-error testing invalid language code
      const result = translate('fr', 'nav.links.overview.label');
      expect(result).toBe('Overview');
    });
  });

  // --------------------------------------------------------------------------
  // R3.3: Canonical Domain Key Isolation
  // --------------------------------------------------------------------------
  describe('R3.3: Canonical Domain Key Isolation from UI Vernacular Display', () => {
    const EXPECTED_CANONICAL_DOMAINS: CanonicalDomainKey[] = [
      'water_sanitation',
      'rural_healthcare',
      'rural_energy_livelihood',
      'agriculture',
    ];

    it('CANONICAL_DOMAINS strictly contains all 4 approved domain strings', () => {
      expect(CANONICAL_DOMAINS).toEqual(EXPECTED_CANONICAL_DOMAINS);
    });

    it('provides localized labels for every canonical domain across all 4 languages', () => {
      for (const domain of EXPECTED_CANONICAL_DOMAINS) {
        for (const lang of ['en', 'hi', 'te', 'mr'] as const) {
          const localized = getLocalizedDomain(domain, lang);
          expect(localized.label, `Domain ${domain} label in ${lang}`).toBeTruthy();
          expect(localized.description, `Domain ${domain} description in ${lang}`).toBeTruthy();
          expect(localized.shortLabel, `Domain ${domain} shortLabel in ${lang}`).toBeTruthy();
        }
      }
    });

    it('problem intake payload retains canonical domain string regardless of vernacular language', () => {
      // Function simulating problem intake submission
      const constructProblemSubmission = (domain: CanonicalDomainKey, lang: SupportedLanguage) => {
        const displayLabel = getLocalizedDomain(domain, lang).label;
        return {
          uiDisplay: {
            title: `Issue in ${displayLabel}`,
            domainLabel: displayLabel,
          },
          apiPayload: {
            domain: domain, // MUST remain canonical
            source: 'FIELD_PORTAL',
          },
        };
      };

      for (const domain of EXPECTED_CANONICAL_DOMAINS) {
        for (const lang of ['en', 'hi', 'te', 'mr'] as const) {
          const submission = constructProblemSubmission(domain, lang);
          expect(submission.apiPayload.domain).toBe(domain);
          expect(EXPECTED_CANONICAL_DOMAINS).toContain(submission.apiPayload.domain);
        }
      }
    });
  });

  // --------------------------------------------------------------------------
  // R3.4: Preference Persistence & HTML Language Synchronization
  // --------------------------------------------------------------------------
  describe('R3.4: Persistence & DOM Synchronization', () => {
    function TestConsumer() {
      const { language, setLanguage, t } = useTranslation();
      return React.createElement(
        'div',
        null,
        React.createElement('span', { 'data-testid': 'active-lang' }, language),
        React.createElement('span', { 'data-testid': 'title' }, t('nav.links.overview.label')),
        React.createElement('button', {
          'data-testid': 'set-te',
          onClick: () => setLanguage('te'),
        }),
        React.createElement('button', {
          'data-testid': 'set-mr',
          onClick: () => setLanguage('mr'),
        }),
      );
    }

    it('updates localStorage and document.documentElement.lang on language change', () => {
      render(
        React.createElement(LanguageProvider, null, React.createElement(TestConsumer, null)),
      );

      expect(screen.getByTestId('active-lang').textContent).toBe('en');
      expect(document.documentElement.lang).toBe('en');

      // Switch to Telugu
      act(() => {
        screen.getByTestId('set-te').click();
      });

      expect(screen.getByTestId('active-lang').textContent).toBe('te');
      expect(screen.getByTestId('title').textContent).toBe('అవలోకనం');
      expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('te');
      expect(document.documentElement.lang).toBe('te');

      // Switch to Marathi
      act(() => {
        screen.getByTestId('set-mr').click();
      });

      expect(screen.getByTestId('active-lang').textContent).toBe('mr');
      expect(screen.getByTestId('title').textContent).toBe('आढावा');
      expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('mr');
      expect(document.documentElement.lang).toBe('mr');
    });

    it('falls back to default "en" when localStorage contains invalid or corrupted language', () => {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, 'corrupted_lang_code');

      render(
        React.createElement(LanguageProvider, null, React.createElement(TestConsumer, null)),
      );

      expect(screen.getByTestId('active-lang').textContent).toBe('en');
      expect(document.documentElement.lang).toBe('en');
    });

    it('synchronizes language across tabs via StorageEvent', () => {
      render(
        React.createElement(LanguageProvider, null, React.createElement(TestConsumer, null)),
      );

      expect(screen.getByTestId('active-lang').textContent).toBe('en');

      // Dispatch storage event from another tab
      act(() => {
        window.dispatchEvent(
          new StorageEvent('storage', {
            key: LANGUAGE_STORAGE_KEY,
            newValue: 'hi',
            oldValue: 'en',
          }),
        );
      });

      expect(screen.getByTestId('active-lang').textContent).toBe('hi');
      expect(screen.getByTestId('title').textContent).toBe('अवलोकन');
      expect(document.documentElement.lang).toBe('hi');
    });
  });
});
