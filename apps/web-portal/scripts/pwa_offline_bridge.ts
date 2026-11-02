/**
 * Purpose: Cross-Subsystem CLI Bridge between Python E2E Runner and Web Portal PWA Storage.
 * Executes genuine TypeScript storage and sync manager logic with persistent state.
 */

import fs from 'fs';
import path from 'path';
import {
  enqueueSurvey,
  getPendingSurveys,
  getAllSurveys,
  getAllEvidence,
  updateSurveyStatus,
  enqueueEvidence,
  getPendingEvidence,
  getQueueCounts,
  clearSyncedRecords,
  cacheSurveyDefinition,
  setIDBFactory,
  StorageQuotaError,
} from '../src/app/lib/offline-storage';
import {
  flushOfflineQueue,
  generateIdempotencyKey,
  syncMutex,
  SyncMutex,
} from '../src/app/lib/sync-manager';

const STATE_FILE = path.resolve(__dirname, '../.pwa_bridge_idb_state.json');

function loadState(): Record<string, Record<string, any>> {
  try {
    if (fs.existsSync(STATE_FILE)) {
      return JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8'));
    }
  } catch {
    // start fresh if corrupted
  }
  return {};
}

function saveState(state: Record<string, Record<string, any>>): void {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to save bridge state:', err);
  }
}

const memoryState = loadState();

class MemoryIDBObjectStore {
  constructor(
    public name: string,
    public keyPath: string,
    public db: MemoryIDBDatabase,
  ) {
    if (!memoryState[name]) {
      memoryState[name] = {};
    }
  }

  get data(): Map<string, any> {
    const raw = memoryState[this.name] || {};
    return new Map(Object.entries(raw));
  }

  put(val: any) {
    const key = val[this.keyPath];
    if (!memoryState[this.name]) memoryState[this.name] = {};
    memoryState[this.name][key] = val;
    saveState(memoryState);
    const req: any = { result: key, error: null };
    queueMicrotask(() => {
      if (req.onsuccess) req.onsuccess({ target: req });
    });
    return req;
  }

  get(key: string) {
    const item = memoryState[this.name]?.[key];
    if (item && this.name === 'evidence_queue' && !(item.blob instanceof Blob)) {
      const bytes = item.base64 ? Buffer.from(item.base64, 'base64') : Buffer.from([1, 2, 3]);
      item.blob = new Blob([bytes], { type: item.fileType || 'image/jpeg' });
    }
    const req: any = { result: item, error: null };
    queueMicrotask(() => {
      if (req.onsuccess) req.onsuccess({ target: req });
    });
    return req;
  }

  getAll() {
    const items = Object.values(memoryState[this.name] || {});
    if (this.name === 'evidence_queue') {
      for (const item of items) {
        if (!(item.blob instanceof Blob)) {
          const bytes = item.base64 ? Buffer.from(item.base64, 'base64') : Buffer.from([1, 2, 3]);
          item.blob = new Blob([bytes], { type: item.fileType || 'image/jpeg' });
        }
      }
    }
    const req: any = { result: items, error: null };
    queueMicrotask(() => {
      if (req.onsuccess) req.onsuccess({ target: req });
    });
    return req;
  }

  delete(key: string) {
    if (memoryState[this.name]) {
      delete memoryState[this.name][key];
      saveState(memoryState);
    }
    const req: any = { result: undefined, error: null };
    queueMicrotask(() => {
      if (req.onsuccess) req.onsuccess({ target: req });
    });
    return req;
  }

  createIndex() {
    return this;
  }
}

class MemoryIDBDatabase {
  public stores = new Map<string, MemoryIDBObjectStore>();
  constructor(public name: string, public version: number) {}
  objectStoreNames = {
    contains: (n: string) => this.stores.has(n) || Boolean(memoryState[n]),
  };
  createObjectStore(name: string, opts: { keyPath: string }) {
    const s = new MemoryIDBObjectStore(name, opts.keyPath, this);
    this.stores.set(name, s);
    return s;
  }
  transaction(names: any, mode: any) {
    const storeName = typeof names === 'string' ? names : names[0];
    let store = this.stores.get(storeName);
    if (!store) {
      const defaultKeyPath =
        storeName === 'survey_queue'
          ? 'clientSubmissionId'
          : storeName === 'evidence_queue'
          ? 'clientEvidenceId'
          : 'surveyId';
      store = new MemoryIDBObjectStore(storeName, defaultKeyPath, this);
      this.stores.set(storeName, store);
    }
    return {
      objectStore: (n: string) => this.stores.get(n) || store!,
      set oncomplete(cb: any) {
        queueMicrotask(cb);
      },
      set onerror(cb: any) {},
    };
  }
  close() {}
}

const memoryFactory = {
  db: null as MemoryIDBDatabase | null,
  open(name: string, ver: number) {
    if (!this.db) {
      this.db = new MemoryIDBDatabase(name, ver);
    }
    const req: any = {};
    queueMicrotask(() => {
      if (req.onupgradeneeded) req.onupgradeneeded({ target: { result: this.db } });
      if (req.onsuccess) {
        req.result = this.db;
        req.onsuccess({ target: { result: this.db } });
      }
    });
    return req;
  },
};

setIDBFactory(memoryFactory as any);

async function main() {
  const [, , command, ...rest] = process.argv;
  const payloadStr = rest.join(' ').trim();
  let payload: any = {};

  if (payloadStr) {
    try {
      payload = JSON.parse(payloadStr);
    } catch {
      try {
        const cleaned = payloadStr.replace(/([a-zA-Z0-9_]+):/g, '"$1":').replace(/'/g, '"');
        payload = JSON.parse(cleaned);
      } catch {
        payload = {};
      }
    }
  }

  switch (command) {
    case 'reset': {
      try {
        if (fs.existsSync(STATE_FILE)) {
          fs.unlinkSync(STATE_FILE);
        }
      } catch {}
      for (const k of Object.keys(memoryState)) {
        delete memoryState[k];
      }
      console.log(JSON.stringify({ success: true, reset: true }));
      break;
    }
    case 'enqueue_survey': {
      const record = await enqueueSurvey(payload);
      console.log(JSON.stringify({ success: true, record }));
      break;
    }
    case 'enqueue_evidence': {
      const b64 = payload.base64 || Buffer.from([1, 2, 3]).toString('base64');
      const bytes = Buffer.from(b64, 'base64');
      const blob = new Blob([bytes], { type: payload.fileType || 'image/jpeg' });
      const record = await enqueueEvidence({
        ...payload,
        blob,
        fileSize: bytes.length,
      });
      if (memoryState['evidence_queue']?.[record.clientEvidenceId]) {
        memoryState['evidence_queue'][record.clientEvidenceId].base64 = b64;
        saveState(memoryState);
      }
      console.log(JSON.stringify({ success: true, record: { ...record, blob: undefined } }));
      break;
    }
    case 'flush_queue': {
      const mockStatus = payload.mockStatus ?? 200;
      const simulateDrop = payload.simulateDrop ?? false;

      const customFetcher = (async (url: string, init?: any) => {
        if (simulateDrop) {
          throw new TypeError('Network connection reset (simulated drop)');
        }
        if (payload.useLiveBackend) {
          return fetch(url, init);
        }
        return new Response(JSON.stringify({ status: 'ACK', id: 'remote-ack' }), {
          status: mockStatus,
          headers: { 'Content-Type': 'application/json' },
        });
      }) as any;

      const summary = await flushOfflineQueue({
        apiBaseUrl: payload.apiBaseUrl || 'http://localhost:8080',
        authToken: payload.authToken,
        customFetch: customFetcher,
      });
      const pendingSurveys = await getPendingSurveys();
      const pendingEvidence = await getPendingEvidence();
      console.log(
        JSON.stringify({
          success: true,
          summary,
          pendingSurveysCount: pendingSurveys.length,
          pendingEvidenceCount: pendingEvidence.length,
        }),
      );
      break;
    }
    case 'get_all_surveys': {
      const surveys = await getAllSurveys();
      console.log(JSON.stringify({ success: true, surveys }));
      break;
    }
    case 'get_all_evidence': {
      const evidence = await getAllEvidence();
      // Omit heavy blob data from JSON output
      const clean = evidence.map((e) => ({ ...e, blob: undefined }));
      console.log(JSON.stringify({ success: true, evidence: clean }));
      break;
    }
    case 'get_counts': {
      const counts = await getQueueCounts();
      console.log(JSON.stringify({ success: true, counts }));
      break;
    }
    case 'clear_synced': {
      const cleared = await clearSyncedRecords();
      console.log(JSON.stringify({ success: true, cleared }));
      break;
    }
    case 'test_mutex': {
      const attempts = payload.concurrency || 10;
      let acquired = 0;
      let rejected = 0;
      const promises = Array.from({ length: attempts }).map(async () => {
        const locked = syncMutex.tryLock();
        if (locked) {
          acquired++;
          await new Promise((r) => setTimeout(r, 20));
          syncMutex.unlock();
        } else {
          rejected++;
        }
      });
      await Promise.all(promises);
      console.log(JSON.stringify({ success: true, acquired, rejected }));
      break;
    }
    default:
      console.error(`Unknown command: ${command}`);
      process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
