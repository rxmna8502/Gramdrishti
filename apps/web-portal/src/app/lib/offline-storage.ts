// Purpose: Native IndexedDB persistence layer for GramDrishti offline field collection.
// Why it exists: Enables zero-connectivity field surveying and diagnostic evidence capture
// with deterministic idempotency keys, binary Blob storage, and quota safety.

export type SyncStatus = 'pending' | 'syncing' | 'synced' | 'failed';

export interface SurveyAnswer {
  questionId: string;
  value: string;
}

export interface SurveyQueueRecord {
  clientSubmissionId: string;
  surveyId: string;
  organizationId?: string;
  answers: SurveyAnswer[];
  status: SyncStatus;
  retryCount: number;
  errorMessage?: string;
  createdAt: number;
  updatedAt: number;
  syncedAt?: number;
}

export interface EvidenceQueueRecord {
  clientEvidenceId: string;
  surveyId?: string;
  questionId?: string;
  organizationId: string;
  title?: string;
  description?: string;
  tags?: string[];
  fileName: string;
  fileType: string;
  fileSize: number;
  blob: Blob;
  status: SyncStatus;
  retryCount: number;
  errorMessage?: string;
  createdAt: number;
  updatedAt: number;
  syncedAt?: number;
}

export interface CachedSurveyRecord {
  surveyId: string;
  name: string;
  description?: string;
  organizationId?: string;
  versionNumber?: number;
  schema: unknown;
  cachedAt: number;
}

export interface GrievanceQueueRecord {
  clientSubmissionId: string;
  ticketId: string;
  citizenName: string;
  citizenPhone: string;
  village: string;
  ward: string;
  district: string;
  category: string;
  assetTag: string;
  infraTitle: string;
  scheme: string;
  description: string;
  latitude: number;
  longitude: number;
  gpsAccuracy: number;
  priority: string;
  status: SyncStatus;
  retryCount: number;
  errorMessage?: string;
  createdAt: number;
  updatedAt: number;
  syncedAt?: number;
}

export interface QueueCounts {
  pendingSurveys: number;
  pendingEvidence: number;
  pendingGrievances?: number;
  totalPending: number;
}

export class StorageQuotaError extends Error {
  public override readonly name = 'StorageQuotaError';
  constructor(
    message = 'Device storage quota exceeded: Unable to save offline record. Please clear synced evidence or free up disk space.',
  ) {
    super(message);
    Object.setPrototypeOf(this, StorageQuotaError.prototype);
  }
}

export const DB_NAME = 'gramdrishti_offline_db';
export const DB_VERSION = 1;

export const STORE_SURVEY_QUEUE = 'survey_queue';
export const STORE_EVIDENCE_QUEUE = 'evidence_queue';
export const STORE_CACHED_SURVEYS = 'cached_surveys';
export const STORE_GRIEVANCE_QUEUE = 'grievance_queue';

// Pluggable factory for testing or non-browser environments
let activeIDBFactory: IDBFactory | null = null;
let activeDatabase: IDBDatabase | null = null;

export function setIDBFactory(factory: IDBFactory | null): void {
  activeIDBFactory = factory;
  activeDatabase = null;
}

function getIDBFactory(): IDBFactory {
  if (activeIDBFactory) {
    return activeIDBFactory;
  }
  if (typeof window !== 'undefined' && window.indexedDB) {
    return window.indexedDB;
  }
  if (typeof indexedDB !== 'undefined') {
    return indexedDB;
  }
  throw new Error('IndexedDB is not available in the current environment.');
}

export function generateUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function isQuotaError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const domErr = error as { name?: string; code?: number };
  return (
    domErr.name === 'QuotaExceededError' ||
    domErr.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    domErr.code === 22
  );
}

export async function openDB(): Promise<IDBDatabase> {
  if (activeDatabase) {
    return activeDatabase;
  }

  const factory = getIDBFactory();

  return new Promise((resolve, reject) => {
    const request = factory.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;

      // 1. survey_queue
      if (!db.objectStoreNames.contains(STORE_SURVEY_QUEUE)) {
        const surveyStore = db.createObjectStore(STORE_SURVEY_QUEUE, {
          keyPath: 'clientSubmissionId',
        });
        surveyStore.createIndex('status', 'status', { unique: false });
        surveyStore.createIndex('createdAt', 'createdAt', { unique: false });
        surveyStore.createIndex('surveyId', 'surveyId', { unique: false });
      }

      // 2. evidence_queue
      if (!db.objectStoreNames.contains(STORE_EVIDENCE_QUEUE)) {
        const evidenceStore = db.createObjectStore(STORE_EVIDENCE_QUEUE, {
          keyPath: 'clientEvidenceId',
        });
        evidenceStore.createIndex('status', 'status', { unique: false });
        evidenceStore.createIndex('createdAt', 'createdAt', { unique: false });
        evidenceStore.createIndex('surveyId', 'surveyId', { unique: false });
      }

      // 3. cached_surveys
      if (!db.objectStoreNames.contains(STORE_CACHED_SURVEYS)) {
        const cachedStore = db.createObjectStore(STORE_CACHED_SURVEYS, {
          keyPath: 'surveyId',
        });
        cachedStore.createIndex('cachedAt', 'cachedAt', { unique: false });
      }

      // 4. grievance_queue
      if (!db.objectStoreNames.contains(STORE_GRIEVANCE_QUEUE)) {
        const grievanceStore = db.createObjectStore(STORE_GRIEVANCE_QUEUE, {
          keyPath: 'clientSubmissionId',
        });
        grievanceStore.createIndex('status', 'status', { unique: false });
        grievanceStore.createIndex('createdAt', 'createdAt', { unique: false });
        grievanceStore.createIndex('ticketId', 'ticketId', { unique: false });
      }
    };

    request.onsuccess = () => {
      activeDatabase = request.result;
      activeDatabase.onversionchange = () => {
        activeDatabase?.close();
        activeDatabase = null;
      };
      resolve(request.result);
    };

    request.onerror = () => {
      if (isQuotaError(request.error)) {
        reject(new StorageQuotaError());
      } else {
        reject(request.error);
      }
    };

    request.onblocked = () => {
      reject(new Error('IndexedDB database open request blocked by another connection.'));
    };
  });
}

export function closeDB(): void {
  if (activeDatabase) {
    activeDatabase.close();
    activeDatabase = null;
  }
}

// -------------------------------------------------------------
// Survey Queue Operations
// -------------------------------------------------------------

export async function enqueueSurvey(
  input: {
    clientSubmissionId?: string;
    surveyId: string;
    organizationId?: string;
    answers: SurveyAnswer[];
    status?: SyncStatus;
    retryCount?: number;
    errorMessage?: string;
    createdAt?: number;
    updatedAt?: number;
  },
): Promise<SurveyQueueRecord> {
  const db = await openDB();
  const now = Date.now();
  const record: SurveyQueueRecord = {
    clientSubmissionId: input.clientSubmissionId || generateUUID(),
    surveyId: input.surveyId,
    organizationId: input.organizationId,
    answers: input.answers,
    status: input.status || 'pending',
    retryCount: input.retryCount ?? 0,
    errorMessage: input.errorMessage,
    createdAt: input.createdAt ?? now,
    updatedAt: input.updatedAt ?? now,
  };

  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_SURVEY_QUEUE, 'readwrite');
      const store = tx.objectStore(STORE_SURVEY_QUEUE);
      const req = store.put(record);

      req.onsuccess = () => resolve(record);
      req.onerror = () => {
        if (isQuotaError(req.error)) {
          reject(new StorageQuotaError());
        } else {
          reject(req.error);
        }
      };
      tx.onerror = () => {
        if (isQuotaError(tx.error)) {
          reject(new StorageQuotaError());
        } else {
          reject(tx.error);
        }
      };
    } catch (err) {
      if (isQuotaError(err)) {
        reject(new StorageQuotaError());
      } else {
        reject(err);
      }
    }
  });
}

export async function getPendingSurveys(): Promise<SurveyQueueRecord[]> {
  const db = await openDB();

  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_SURVEY_QUEUE, 'readonly');
      const store = tx.objectStore(STORE_SURVEY_QUEUE);
      const req = store.getAll();

      req.onsuccess = () => {
        const all = req.result as SurveyQueueRecord[];
        const pending = all.filter((s) => s.status === 'pending');
        pending.sort((a, b) => a.createdAt - b.createdAt);
        resolve(pending);
      };
      req.onerror = () => reject(req.error);
    } catch (err) {
      reject(err);
    }
  });
}

export async function getAllSurveys(): Promise<SurveyQueueRecord[]> {
  const db = await openDB();

  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_SURVEY_QUEUE, 'readonly');
      const store = tx.objectStore(STORE_SURVEY_QUEUE);
      const req = store.getAll();

      req.onsuccess = () => resolve(req.result as SurveyQueueRecord[]);
      req.onerror = () => reject(req.error);
    } catch (err) {
      reject(err);
    }
  });
}

export async function updateSurveyStatus(
  clientSubmissionId: string,
  status: SyncStatus,
  errorMessage?: string,
): Promise<SurveyQueueRecord | null> {
  const db = await openDB();

  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_SURVEY_QUEUE, 'readwrite');
      const store = tx.objectStore(STORE_SURVEY_QUEUE);
      const getReq = store.get(clientSubmissionId);

      getReq.onsuccess = () => {
        const record = getReq.result as SurveyQueueRecord | undefined;
        if (!record) {
          resolve(null);
          return;
        }

        record.status = status;
        record.updatedAt = Date.now();
        if (errorMessage !== undefined) {
          record.errorMessage = errorMessage;
        }
        if (status === 'synced') {
          record.syncedAt = Date.now();
        } else if (status === 'failed' || status === 'pending') {
          if (status === 'failed' || (status === 'pending' && record.retryCount > 0)) {
            // keep retry count
          }
        }

        const putReq = store.put(record);
        putReq.onsuccess = () => resolve(record);
        putReq.onerror = () => {
          if (isQuotaError(putReq.error)) {
            reject(new StorageQuotaError());
          } else {
            reject(putReq.error);
          }
        };
      };
      getReq.onerror = () => reject(getReq.error);
    } catch (err) {
      reject(err);
    }
  });
}

export async function deleteSurvey(clientSubmissionId: string): Promise<void> {
  const db = await openDB();

  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_SURVEY_QUEUE, 'readwrite');
      const store = tx.objectStore(STORE_SURVEY_QUEUE);
      const req = store.delete(clientSubmissionId);

      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    } catch (err) {
      reject(err);
    }
  });
}

// -------------------------------------------------------------
// Evidence Queue Operations
// -------------------------------------------------------------

export async function enqueueEvidence(
  input: {
    clientEvidenceId?: string;
    surveyId?: string;
    questionId?: string;
    organizationId: string;
    title?: string;
    description?: string;
    tags?: string[];
    fileName: string;
    fileType: string;
    fileSize: number;
    blob: Blob;
    status?: SyncStatus;
    retryCount?: number;
    errorMessage?: string;
    createdAt?: number;
    updatedAt?: number;
  },
): Promise<EvidenceQueueRecord> {
  const db = await openDB();
  const now = Date.now();
  const record: EvidenceQueueRecord = {
    clientEvidenceId: input.clientEvidenceId || generateUUID(),
    surveyId: input.surveyId,
    questionId: input.questionId,
    organizationId: input.organizationId,
    title: input.title,
    description: input.description,
    tags: input.tags,
    fileName: input.fileName,
    fileType: input.fileType,
    fileSize: input.fileSize,
    blob: input.blob,
    status: input.status || 'pending',
    retryCount: input.retryCount ?? 0,
    errorMessage: input.errorMessage,
    createdAt: input.createdAt ?? now,
    updatedAt: input.updatedAt ?? now,
  };

  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_EVIDENCE_QUEUE, 'readwrite');
      const store = tx.objectStore(STORE_EVIDENCE_QUEUE);
      const req = store.put(record);

      req.onsuccess = () => resolve(record);
      req.onerror = () => {
        if (isQuotaError(req.error)) {
          reject(new StorageQuotaError());
        } else {
          reject(req.error);
        }
      };
      tx.onerror = () => {
        if (isQuotaError(tx.error)) {
          reject(new StorageQuotaError());
        } else {
          reject(tx.error);
        }
      };
    } catch (err) {
      if (isQuotaError(err)) {
        reject(new StorageQuotaError());
      } else {
        reject(err);
      }
    }
  });
}

export async function getPendingEvidence(): Promise<EvidenceQueueRecord[]> {
  const db = await openDB();

  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_EVIDENCE_QUEUE, 'readonly');
      const store = tx.objectStore(STORE_EVIDENCE_QUEUE);
      const req = store.getAll();

      req.onsuccess = () => {
        const all = req.result as EvidenceQueueRecord[];
        const pending = all.filter((e) => e.status === 'pending');
        pending.sort((a, b) => a.createdAt - b.createdAt);
        resolve(pending);
      };
      req.onerror = () => reject(req.error);
    } catch (err) {
      reject(err);
    }
  });
}

export async function getAllEvidence(): Promise<EvidenceQueueRecord[]> {
  const db = await openDB();

  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_EVIDENCE_QUEUE, 'readonly');
      const store = tx.objectStore(STORE_EVIDENCE_QUEUE);
      const req = store.getAll();

      req.onsuccess = () => resolve(req.result as EvidenceQueueRecord[]);
      req.onerror = () => reject(req.error);
    } catch (err) {
      reject(err);
    }
  });
}

export async function updateEvidenceStatus(
  clientEvidenceId: string,
  status: SyncStatus,
  errorMessage?: string,
): Promise<EvidenceQueueRecord | null> {
  const db = await openDB();

  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_EVIDENCE_QUEUE, 'readwrite');
      const store = tx.objectStore(STORE_EVIDENCE_QUEUE);
      const getReq = store.get(clientEvidenceId);

      getReq.onsuccess = () => {
        const record = getReq.result as EvidenceQueueRecord | undefined;
        if (!record) {
          resolve(null);
          return;
        }

        record.status = status;
        record.updatedAt = Date.now();
        if (errorMessage !== undefined) {
          record.errorMessage = errorMessage;
        }
        if (status === 'synced') {
          record.syncedAt = Date.now();
        }

        const putReq = store.put(record);
        putReq.onsuccess = () => resolve(record);
        putReq.onerror = () => {
          if (isQuotaError(putReq.error)) {
            reject(new StorageQuotaError());
          } else {
            reject(putReq.error);
          }
        };
      };
      getReq.onerror = () => reject(getReq.error);
    } catch (err) {
      reject(err);
    }
  });
}

export async function deleteEvidence(clientEvidenceId: string): Promise<void> {
  const db = await openDB();

  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_EVIDENCE_QUEUE, 'readwrite');
      const store = tx.objectStore(STORE_EVIDENCE_QUEUE);
      const req = store.delete(clientEvidenceId);

      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    } catch (err) {
      reject(err);
    }
  });
}

// -------------------------------------------------------------
// Survey Template / Definition Cache Operations
// -------------------------------------------------------------

export async function cacheSurveyDefinition(
  survey: {
    surveyId: string;
    name: string;
    description?: string;
    organizationId?: string;
    versionNumber?: number;
    schema: unknown;
    cachedAt?: number;
  },
): Promise<CachedSurveyRecord> {
  const db = await openDB();
  const record: CachedSurveyRecord = {
    surveyId: survey.surveyId,
    name: survey.name,
    description: survey.description,
    organizationId: survey.organizationId,
    versionNumber: survey.versionNumber,
    schema: survey.schema,
    cachedAt: survey.cachedAt ?? Date.now(),
  };

  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_CACHED_SURVEYS, 'readwrite');
      const store = tx.objectStore(STORE_CACHED_SURVEYS);
      const req = store.put(record);

      req.onsuccess = () => resolve(record);
      req.onerror = () => {
        if (isQuotaError(req.error)) {
          reject(new StorageQuotaError());
        } else {
          reject(req.error);
        }
      };
    } catch (err) {
      if (isQuotaError(err)) {
        reject(new StorageQuotaError());
      } else {
        reject(err);
      }
    }
  });
}

export async function getCachedSurveys(): Promise<CachedSurveyRecord[]> {
  const db = await openDB();

  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_CACHED_SURVEYS, 'readonly');
      const store = tx.objectStore(STORE_CACHED_SURVEYS);
      const req = store.getAll();

      req.onsuccess = () => resolve(req.result as CachedSurveyRecord[]);
      req.onerror = () => reject(req.error);
    } catch (err) {
      reject(err);
    }
  });
}

export async function getCachedSurveyById(surveyId: string): Promise<CachedSurveyRecord | null> {
  const db = await openDB();

  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_CACHED_SURVEYS, 'readonly');
      const store = tx.objectStore(STORE_CACHED_SURVEYS);
      const req = store.get(surveyId);

      req.onsuccess = () => resolve((req.result as CachedSurveyRecord) || null);
      req.onerror = () => reject(req.error);
    } catch (err) {
      reject(err);
    }
  });
}

// -------------------------------------------------------------
// Grievance Queue Operations
// -------------------------------------------------------------

export async function enqueueGrievance(input: {
  clientSubmissionId?: string;
  ticketId: string;
  citizenName: string;
  citizenPhone: string;
  village: string;
  ward?: string;
  district?: string;
  category: string;
  assetTag?: string;
  infraTitle?: string;
  scheme?: string;
  description: string;
  latitude?: number;
  longitude?: number;
  gpsAccuracy?: number;
  priority?: string;
}): Promise<GrievanceQueueRecord> {
  const db = await openDB();
  const now = Date.now();
  const record: GrievanceQueueRecord = {
    clientSubmissionId: input.clientSubmissionId || generateUUID(),
    ticketId: input.ticketId,
    citizenName: input.citizenName,
    citizenPhone: input.citizenPhone,
    village: input.village,
    ward: input.ward || 'Ward 01',
    district: input.district || 'Rajanna Sircilla',
    category: input.category,
    assetTag: input.assetTag || 'ZONE-GEN',
    infraTitle: input.infraTitle || 'Rural Infrastructure Defect',
    scheme: input.scheme || 'Jal Jeevan Mission (JJM)',
    description: input.description,
    latitude: input.latitude || 18.52043,
    longitude: input.longitude || 73.85674,
    gpsAccuracy: input.gpsAccuracy || 10,
    priority: input.priority || 'High',
    status: 'pending',
    retryCount: 0,
    createdAt: now,
    updatedAt: now,
  };

  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_GRIEVANCE_QUEUE, 'readwrite');
      const store = tx.objectStore(STORE_GRIEVANCE_QUEUE);
      const req = store.put(record);

      req.onsuccess = () => resolve(record);
      req.onerror = () => {
        if (isQuotaError(req.error)) {
          reject(new StorageQuotaError());
        } else {
          reject(req.error);
        }
      };
    } catch (err) {
      reject(err);
    }
  });
}

export async function getPendingGrievances(): Promise<GrievanceQueueRecord[]> {
  const db = await openDB();

  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_GRIEVANCE_QUEUE, 'readonly');
      const store = tx.objectStore(STORE_GRIEVANCE_QUEUE);
      const req = store.getAll();

      req.onsuccess = () => {
        const records = (req.result as GrievanceQueueRecord[]) || [];
        const pending = records.filter((r) => r.status === 'pending' || r.status === 'syncing');
        pending.sort((a, b) => a.createdAt - b.createdAt);
        resolve(pending);
      };
      req.onerror = () => reject(req.error);
    } catch (err) {
      reject(err);
    }
  });
}

export async function getAllGrievances(): Promise<GrievanceQueueRecord[]> {
  const db = await openDB();

  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_GRIEVANCE_QUEUE, 'readonly');
      const store = tx.objectStore(STORE_GRIEVANCE_QUEUE);
      const req = store.getAll();

      req.onsuccess = () => resolve((req.result as GrievanceQueueRecord[]) || []);
      req.onerror = () => reject(req.error);
    } catch (err) {
      reject(err);
    }
  });
}

export async function updateGrievanceStatus(
  clientSubmissionId: string,
  status: SyncStatus,
  errorMessage?: string,
): Promise<GrievanceQueueRecord | null> {
  const db = await openDB();

  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_GRIEVANCE_QUEUE, 'readwrite');
      const store = tx.objectStore(STORE_GRIEVANCE_QUEUE);
      const getReq = store.get(clientSubmissionId);

      getReq.onsuccess = () => {
        const record = getReq.result as GrievanceQueueRecord | undefined;
        if (!record) {
          resolve(null);
          return;
        }

        record.status = status;
        record.updatedAt = Date.now();
        if (errorMessage !== undefined) {
          record.errorMessage = errorMessage;
        }
        if (status === 'synced') {
          record.syncedAt = Date.now();
        }

        const putReq = store.put(record);
        putReq.onsuccess = () => resolve(record);
        putReq.onerror = () => {
          if (isQuotaError(putReq.error)) {
            reject(new StorageQuotaError());
          } else {
            reject(putReq.error);
          }
        };
      };
      getReq.onerror = () => reject(getReq.error);
    } catch (err) {
      reject(err);
    }
  });
}

// -------------------------------------------------------------
// Housekeeping & Summary Operations
// -------------------------------------------------------------

export async function clearSyncedRecords(): Promise<{
  surveysCleared: number;
  evidenceCleared: number;
  grievancesCleared: number;
}> {
  const db = await openDB();

  const clearSurveys = new Promise<number>((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_SURVEY_QUEUE, 'readwrite');
      const store = tx.objectStore(STORE_SURVEY_QUEUE);
      const req = store.getAll();

      req.onsuccess = () => {
        const records = req.result as SurveyQueueRecord[];
        const synced = records.filter((r) => r.status === 'synced');
        for (const item of synced) {
          store.delete(item.clientSubmissionId);
        }
        resolve(synced.length);
      };
      req.onerror = () => reject(req.error);
    } catch (err) {
      reject(err);
    }
  });

  const clearEvidence = new Promise<number>((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_EVIDENCE_QUEUE, 'readwrite');
      const store = tx.objectStore(STORE_EVIDENCE_QUEUE);
      const req = store.getAll();

      req.onsuccess = () => {
        const records = req.result as EvidenceQueueRecord[];
        const synced = records.filter((r) => r.status === 'synced');
        for (const item of synced) {
          store.delete(item.clientEvidenceId);
        }
        resolve(synced.length);
      };
      req.onerror = () => reject(req.error);
    } catch (err) {
      reject(err);
    }
  });

  const clearGrievances = new Promise<number>((resolve, reject) => {
    try {
      if (!db.objectStoreNames.contains(STORE_GRIEVANCE_QUEUE)) {
        resolve(0);
        return;
      }
      const tx = db.transaction(STORE_GRIEVANCE_QUEUE, 'readwrite');
      const store = tx.objectStore(STORE_GRIEVANCE_QUEUE);
      const req = store.getAll();

      req.onsuccess = () => {
        const records = (req.result as GrievanceQueueRecord[]) || [];
        const synced = records.filter((r) => r.status === 'synced');
        for (const item of synced) {
          store.delete(item.clientSubmissionId);
        }
        resolve(synced.length);
      };
      req.onerror = () => reject(req.error);
    } catch (err) {
      reject(err);
    }
  });

  const [surveysCleared, evidenceCleared, grievancesCleared] = await Promise.all([
    clearSurveys,
    clearEvidence,
    clearGrievances,
  ]);
  return { surveysCleared, evidenceCleared, grievancesCleared };
}

export async function getQueueCounts(): Promise<QueueCounts> {
  const [pendingSurveys, pendingEvidence, pendingGrievances] = await Promise.all([
    getPendingSurveys(),
    getPendingEvidence(),
    getPendingGrievances().catch(() => []),
  ]);

  return {
    pendingSurveys: pendingSurveys.length,
    pendingEvidence: pendingEvidence.length,
    pendingGrievances: pendingGrievances.length,
    totalPending: pendingSurveys.length + pendingEvidence.length + pendingGrievances.length,
  };
}

export async function resetOfflineStorage(): Promise<void> {
  closeDB();
  const factory = getIDBFactory();
  return new Promise((resolve, reject) => {
    const req = factory.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });
}
