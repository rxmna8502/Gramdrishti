// Purpose: Offline Sync Manager and React hook for GramDrishti.
// Why it exists: Orchestrates online/offline detection, background synchronization with
// mutex locking, deterministic idempotency keys, and atomic queue transitions.

import { useEffect, useRef, useState, useCallback } from 'react';
import {
  clearSyncedRecords,
  generateUUID,
  getPendingEvidence,
  getPendingSurveys,
  getPendingGrievances,
  getQueueCounts,
  QueueCounts,
  SyncStatus,
  updateEvidenceStatus,
  updateSurveyStatus,
  updateGrievanceStatus,
} from './offline-storage';

export class SyncMutex {
  private locked = false;

  public tryLock(): boolean {
    if (this.locked) {
      return false;
    }
    this.locked = true;
    return true;
  }

  public unlock(): void {
    this.locked = false;
  }

  public isLocked(): boolean {
    return this.locked;
  }

  public async runExclusive<T>(action: () => Promise<T>): Promise<T | null> {
    if (!this.tryLock()) {
      return null;
    }
    try {
      return await action();
    } finally {
      this.unlock();
    }
  }
}

export const syncMutex = new SyncMutex();

export function generateIdempotencyKey(
  type: 'submission' | 'evidence' = 'submission',
  seed?: string,
): string {
  if (seed && seed.trim()) {
    // Generate deterministic UUID format from seed
    let hash = 0;
    for (let i = 0; i < seed.length; i++) {
      const char = seed.charCodeAt(i);
      hash = (hash << 5) - hash + char;
      hash |= 0;
    }
    const hex = Math.abs(hash).toString(16).padStart(8, '0');
    return `${type === 'submission' ? 'sub' : 'evi'}-${hex}-4000-8000-${hex.padEnd(12, '0').slice(0, 12)}`;
  }
  return generateUUID();
}

export async function checkNetworkReachability(
  pingUrl = '/api/health',
  timeoutMs = 3000,
): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    const response = await fetch(pingUrl, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    return response.ok;
  } catch {
    return false;
  }
}

export interface FlushSyncOptions {
  authToken?: string;
  apiBaseUrl?: string;
  maxRetries?: number;
  customFetch?: typeof fetch;
  onProgress?: (progress: {
    type: 'survey' | 'evidence';
    id: string;
    status: SyncStatus;
  }) => void;
}

export interface SyncErrorDetail {
  id: string;
  type: 'survey' | 'evidence' | 'grievance';
  message: string;
  statusCode?: number;
}

export interface SyncResult {
  success: boolean;
  skipped?: boolean;
  skipReason?: string;
  surveysSynced: number;
  surveysFailed: number;
  evidenceSynced: number;
  evidenceFailed: number;
  grievancesSynced?: number;
  grievancesFailed?: number;
  errors: SyncErrorDetail[];
}

export async function flushOfflineQueue(
  options: FlushSyncOptions = {},
): Promise<SyncResult> {
  const maxRetries = options.maxRetries ?? 3;
  const fetcher = options.customFetch ?? (typeof fetch !== 'undefined' ? fetch : undefined);

  if (!fetcher) {
    return {
      success: false,
      skipped: true,
      skipReason: 'Fetch API is unavailable in this environment',
      surveysSynced: 0,
      surveysFailed: 0,
      evidenceSynced: 0,
      evidenceFailed: 0,
      errors: [],
    };
  }

  // Check mutex lock
  if (!syncMutex.tryLock()) {
    return {
      success: false,
      skipped: true,
      skipReason: 'Sync already in progress (mutex locked)',
      surveysSynced: 0,
      surveysFailed: 0,
      evidenceSynced: 0,
      evidenceFailed: 0,
      errors: [],
    };
  }

  const result: SyncResult = {
    success: true,
    surveysSynced: 0,
    surveysFailed: 0,
    evidenceSynced: 0,
    evidenceFailed: 0,
    errors: [],
  };

  try {
    // 1. Check network connectivity
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      result.success = false;
      result.skipped = true;
      result.skipReason = 'Device is currently offline';
      return result;
    }

    const baseUrl = options.apiBaseUrl ? options.apiBaseUrl.replace(/\/$/, '') : '';

    // 2. Flush Surveys Queue
    const pendingSurveys = await getPendingSurveys();

    for (const survey of pendingSurveys) {
      if (survey.retryCount >= maxRetries) {
        await updateSurveyStatus(
          survey.clientSubmissionId,
          'failed',
          `Maximum retry limit (${maxRetries}) exceeded`,
        );
        result.surveysFailed++;
        result.errors.push({
          id: survey.clientSubmissionId,
          type: 'survey',
          message: `Maximum retry limit (${maxRetries}) exceeded`,
        });
        continue;
      }

      // Transition pending -> syncing
      await updateSurveyStatus(survey.clientSubmissionId, 'syncing');
      options.onProgress?.({
        type: 'survey',
        id: survey.clientSubmissionId,
        status: 'syncing',
      });

      try {
        const url = `${baseUrl}/api/v1/surveys/${survey.surveyId}/submissions`;
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Idempotency-Key': survey.clientSubmissionId,
        };
        if (options.authToken) {
          headers['Authorization'] = `Bearer ${options.authToken}`;
        }

        const response = await fetcher(url, {
          method: 'POST',
          headers,
          body: JSON.stringify({ answers: survey.answers }),
        });

        if (response.ok) {
          // Transition syncing -> synced
          await updateSurveyStatus(survey.clientSubmissionId, 'synced');
          result.surveysSynced++;
          options.onProgress?.({
            type: 'survey',
            id: survey.clientSubmissionId,
            status: 'synced',
          });
        } else if (
          response.status >= 400 &&
          response.status < 500 &&
          response.status !== 408 &&
          response.status !== 429
        ) {
          // Non-retriable client error (4xx)
          let errorMsg = `Server rejected submission with HTTP ${response.status}`;
          try {
            const body = await response.json();
            if (body && typeof body === 'object') {
              errorMsg = (body as { message?: string; error?: string }).message ||
                (body as { message?: string; error?: string }).error ||
                errorMsg;
            }
          } catch {
            // ignore JSON parse failure
          }

          await updateSurveyStatus(survey.clientSubmissionId, 'failed', errorMsg);
          result.surveysFailed++;
          result.errors.push({
            id: survey.clientSubmissionId,
            type: 'survey',
            message: errorMsg,
            statusCode: response.status,
          });
          options.onProgress?.({
            type: 'survey',
            id: survey.clientSubmissionId,
            status: 'failed',
          });
        } else {
          // Retriable server error (5xx, 408, 429)
          const newRetryCount = survey.retryCount + 1;
          const errorMsg = `Transient server response HTTP ${response.status} (attempt ${newRetryCount}/${maxRetries})`;

          if (newRetryCount >= maxRetries) {
            await updateSurveyStatus(survey.clientSubmissionId, 'failed', errorMsg);
            result.surveysFailed++;
            result.errors.push({
              id: survey.clientSubmissionId,
              type: 'survey',
              message: errorMsg,
              statusCode: response.status,
            });
          } else {
            // Revert back to pending for next cycle
            await updateSurveyStatus(survey.clientSubmissionId, 'pending', errorMsg);
          }
        }
      } catch (networkError) {
        // Network drop during request
        const newRetryCount = survey.retryCount + 1;
        const errorMsg =
          networkError instanceof Error
            ? networkError.message
            : 'Network connection dropped during submission';

        if (newRetryCount >= maxRetries) {
          await updateSurveyStatus(survey.clientSubmissionId, 'failed', errorMsg);
          result.surveysFailed++;
          result.errors.push({
            id: survey.clientSubmissionId,
            type: 'survey',
            message: errorMsg,
          });
        } else {
          await updateSurveyStatus(survey.clientSubmissionId, 'pending', errorMsg);
        }
      }
    }

    // 3. Flush Evidence Queue
    const pendingEvidence = await getPendingEvidence();

    for (const evidence of pendingEvidence) {
      if (evidence.retryCount >= maxRetries) {
        await updateEvidenceStatus(
          evidence.clientEvidenceId,
          'failed',
          `Maximum retry limit (${maxRetries}) exceeded`,
        );
        result.evidenceFailed++;
        result.errors.push({
          id: evidence.clientEvidenceId,
          type: 'evidence',
          message: `Maximum retry limit (${maxRetries}) exceeded`,
        });
        continue;
      }

      // Transition pending -> syncing
      await updateEvidenceStatus(evidence.clientEvidenceId, 'syncing');
      options.onProgress?.({
        type: 'evidence',
        id: evidence.clientEvidenceId,
        status: 'syncing',
      });

      try {
        const url = `${baseUrl}/api/v1/evidence`;
        const headers: Record<string, string> = {
          'X-Idempotency-Key': evidence.clientEvidenceId,
        };
        if (options.authToken) {
          headers['Authorization'] = `Bearer ${options.authToken}`;
        }

        const formData = new FormData();
        formData.append('file', evidence.blob, evidence.fileName);
        formData.append('organizationId', evidence.organizationId);
        formData.append('clientEvidenceId', evidence.clientEvidenceId);

        if (evidence.surveyId) formData.append('surveyId', evidence.surveyId);
        if (evidence.questionId) formData.append('questionId', evidence.questionId);
        if (evidence.title) formData.append('title', evidence.title);
        if (evidence.description) formData.append('description', evidence.description);
        if (evidence.tags && evidence.tags.length > 0) {
          formData.append('tags', evidence.tags.join(','));
        }

        const response = await fetcher(url, {
          method: 'POST',
          headers,
          body: formData,
        });

        if (response.ok) {
          // Transition syncing -> synced
          await updateEvidenceStatus(evidence.clientEvidenceId, 'synced');
          result.evidenceSynced++;
          options.onProgress?.({
            type: 'evidence',
            id: evidence.clientEvidenceId,
            status: 'synced',
          });
        } else if (
          response.status >= 400 &&
          response.status < 500 &&
          response.status !== 408 &&
          response.status !== 429
        ) {
          let errorMsg = `Server rejected evidence upload with HTTP ${response.status}`;
          try {
            const body = await response.json();
            if (body && typeof body === 'object') {
              errorMsg = (body as { message?: string; error?: string }).message ||
                (body as { message?: string; error?: string }).error ||
                errorMsg;
            }
          } catch {
            // ignore JSON parse failure
          }

          await updateEvidenceStatus(evidence.clientEvidenceId, 'failed', errorMsg);
          result.evidenceFailed++;
          result.errors.push({
            id: evidence.clientEvidenceId,
            type: 'evidence',
            message: errorMsg,
            statusCode: response.status,
          });
          options.onProgress?.({
            type: 'evidence',
            id: evidence.clientEvidenceId,
            status: 'failed',
          });
        } else {
          const newRetryCount = evidence.retryCount + 1;
          const errorMsg = `Transient server response HTTP ${response.status} (attempt ${newRetryCount}/${maxRetries})`;

          if (newRetryCount >= maxRetries) {
            await updateEvidenceStatus(evidence.clientEvidenceId, 'failed', errorMsg);
            result.evidenceFailed++;
            result.errors.push({
              id: evidence.clientEvidenceId,
              type: 'evidence',
              message: errorMsg,
              statusCode: response.status,
            });
          } else {
            await updateEvidenceStatus(evidence.clientEvidenceId, 'pending', errorMsg);
          }
        }
      } catch (networkError) {
        const newRetryCount = evidence.retryCount + 1;
        const errorMsg =
          networkError instanceof Error
            ? networkError.message
            : 'Network connection dropped during evidence upload';

        if (newRetryCount >= maxRetries) {
          await updateEvidenceStatus(evidence.clientEvidenceId, 'failed', errorMsg);
          result.evidenceFailed++;
          result.errors.push({
            id: evidence.clientEvidenceId,
            type: 'evidence',
            message: errorMsg,
          });
        } else {
          await updateEvidenceStatus(evidence.clientEvidenceId, 'pending', errorMsg);
        }
      }
    }

    // 4. Flush Grievances Queue
    try {
      const pendingGrievances = await getPendingGrievances();
      for (const grievance of pendingGrievances) {
        if (grievance.retryCount >= maxRetries) {
          await updateGrievanceStatus(
            grievance.clientSubmissionId,
            'failed',
            `Maximum retry limit (${maxRetries}) exceeded`,
          );
          result.grievancesFailed = (result.grievancesFailed || 0) + 1;
          result.errors.push({
            id: grievance.clientSubmissionId,
            type: 'grievance',
            message: `Maximum retry limit (${maxRetries}) exceeded`,
          });
          continue;
        }

        await updateGrievanceStatus(grievance.clientSubmissionId, 'syncing');

        try {
          const grievanceUrl = `${baseUrl}/api/grievances`;
          const response = await fetcher(grievanceUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              citizenName: grievance.citizenName,
              citizenPhone: grievance.citizenPhone,
              village: grievance.village,
              ward: grievance.ward,
              district: grievance.district,
              category: grievance.category,
              assetTag: grievance.assetTag,
              infraTitle: grievance.infraTitle,
              scheme: grievance.scheme,
              description: grievance.description,
              latitude: grievance.latitude,
              longitude: grievance.longitude,
              gpsAccuracy: grievance.gpsAccuracy,
              priority: grievance.priority,
            }),
          });

          if (response.ok) {
            await updateGrievanceStatus(grievance.clientSubmissionId, 'synced');
            result.grievancesSynced = (result.grievancesSynced || 0) + 1;
          } else {
            const errMsg = `HTTP ${response.status}: Failed to synchronize grievance`;
            grievance.retryCount++;
            await updateGrievanceStatus(grievance.clientSubmissionId, 'pending', errMsg);
            result.grievancesFailed = (result.grievancesFailed || 0) + 1;
            result.errors.push({
              id: grievance.clientSubmissionId,
              type: 'grievance',
              message: errMsg,
              statusCode: response.status,
            });
          }
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : 'Network drop during grievance sync';
          grievance.retryCount++;
          await updateGrievanceStatus(grievance.clientSubmissionId, 'pending', errMsg);
          result.grievancesFailed = (result.grievancesFailed || 0) + 1;
          result.errors.push({
            id: grievance.clientSubmissionId,
            type: 'grievance',
            message: errMsg,
          });
        }
      }
    } catch {
      // ignore if store not yet accessed
    }

    result.success = result.surveysFailed === 0 && result.evidenceFailed === 0 && (result.grievancesFailed || 0) === 0;
    return result;
  } finally {
    syncMutex.unlock();
  }
}

// -------------------------------------------------------------
// React Hook: useOfflineSync
// -------------------------------------------------------------

export interface UseOfflineSyncOptions {
  autoSyncOnReconnect?: boolean;
  pingIntervalMs?: number;
  authToken?: string;
  apiBaseUrl?: string;
  onSyncComplete?: (result: SyncResult) => void;
}

export interface UseOfflineSyncReturn {
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: QueueCounts;
  lastSyncedAt: Date | null;
  syncError: string | null;
  syncNow: () => Promise<SyncResult | null>;
  clearSynced: () => Promise<{ surveysCleared: number; evidenceCleared: number }>;
  refreshQueueCount: () => Promise<QueueCounts>;
}

export function useOfflineSync(options: UseOfflineSyncOptions = {}): UseOfflineSyncReturn {
  const {
    autoSyncOnReconnect = true,
    pingIntervalMs = 30000,
    authToken,
    apiBaseUrl,
    onSyncComplete,
  } = options;

  const [isOnline, setIsOnline] = useState<boolean>(() => {
    if (typeof navigator !== 'undefined') {
      return navigator.onLine;
    }
    return true;
  });

  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [pendingCount, setPendingCount] = useState<QueueCounts>({
    pendingSurveys: 0,
    pendingEvidence: 0,
    totalPending: 0,
  });
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const mountedRef = useRef(true);

  const refreshQueueCount = useCallback(async (): Promise<QueueCounts> => {
    try {
      const counts = await getQueueCounts();
      if (mountedRef.current) {
        setPendingCount(counts);
      }
      return counts;
    } catch {
      return { pendingSurveys: 0, pendingEvidence: 0, totalPending: 0 };
    }
  }, []);

  const syncNow = useCallback(async (): Promise<SyncResult | null> => {
    if (isSyncing || syncMutex.isLocked()) {
      return null;
    }

    setIsSyncing(true);
    setSyncError(null);

    try {
      const result = await flushOfflineQueue({
        authToken,
        apiBaseUrl,
      });

      if (mountedRef.current) {
        if (result.success && !result.skipped) {
          setLastSyncedAt(new Date());
        }
        if (result.errors.length > 0) {
          setSyncError(result.errors.map((e) => e.message).join('; '));
        }
        await refreshQueueCount();
      }

      onSyncComplete?.(result);
      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown sync failure';
      if (mountedRef.current) {
        setSyncError(msg);
      }
      return null;
    } finally {
      if (mountedRef.current) {
        setIsSyncing(false);
      }
    }
  }, [authToken, apiBaseUrl, isSyncing, onSyncComplete, refreshQueueCount]);

  const clearSynced = useCallback(async () => {
    const counts = await clearSyncedRecords();
    await refreshQueueCount();
    return counts;
  }, [refreshQueueCount]);

  // Handle online/offline browser events
  useEffect(() => {
    mountedRef.current = true;

    function handleOnline() {
      setIsOnline(true);
      if (autoSyncOnReconnect) {
        void checkNetworkReachability().then((reachable) => {
          if (reachable && mountedRef.current) {
            void syncNow();
          }
        });
      }
    }

    function handleOffline() {
      setIsOnline(false);
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
    }

    void refreshQueueCount();

    // Heartbeat / ping interval
    const intervalId = setInterval(() => {
      if (typeof window !== 'undefined') {
        void checkNetworkReachability().then((reachable) => {
          if (mountedRef.current && reachable !== isOnline) {
            setIsOnline(reachable);
            if (reachable && autoSyncOnReconnect) {
              void syncNow();
            }
          }
        });
        void refreshQueueCount();
      }
    }, pingIntervalMs);

    return () => {
      mountedRef.current = false;
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      }
      clearInterval(intervalId);
    };
  }, [autoSyncOnReconnect, isOnline, pingIntervalMs, refreshQueueCount, syncNow]);

  return {
    isOnline,
    isSyncing,
    pendingCount,
    lastSyncedAt,
    syncError,
    syncNow,
    clearSynced,
    refreshQueueCount,
  };
}
