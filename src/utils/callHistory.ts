import { AppUser, CallLogRecord, WorkerProfile } from '../types';
import { getApiCandidateUrls, getApiUrl } from '../config';
import {
  saveCallLogToCloud,
  deleteCallLogFromCloud,
  fetchUserCallLogsFromCloud,
  subscribeUserCallLogsFromCloud,
  isMockOrTestProfile,
  isPurgedAccountProfile,
  normalizePhone10,
  isGenuinePhone10
} from '../firebase';

const CALL_HISTORY_STORAGE_KEY = 'quickkarya_call_history_v1';
export const CALL_HISTORY_UPDATED_EVENT = 'quickkarya_call_history_updated';

function isCleanCallRecord(r: CallLogRecord | null | undefined): r is CallLogRecord {
  if (!r || !r.id || !r.workerName) return false;
  if (isPurgedAccountProfile({ id: r.workerId, callerId: r.callerId })) return false;
  if (isMockOrTestProfile({ id: r.workerId, name: r.workerName, phone: r.workerPhone })) return false;
  return true;
}

type CallHistoryListener = () => void;
const listeners = new Set<CallHistoryListener>();
let inMemoryCallHistory: CallLogRecord[] = [];

function notifyListeners() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  });

  try {
    if (
      typeof window !== 'undefined' &&
      typeof window.dispatchEvent === 'function' &&
      typeof CustomEvent === 'function'
    ) {
      window.dispatchEvent(new CustomEvent(CALL_HISTORY_UPDATED_EVENT));
    }
  } catch {
    // Ignore on platforms without DOM CustomEvent
  }
}

export function subscribeCallHistoryUpdates(listener: CallHistoryListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Seed in-memory call history (used on native startup after reading AsyncStorage)
 */
export function hydrateCallHistory(records: CallLogRecord[]): CallLogRecord[] {
  if (!Array.isArray(records)) return inMemoryCallHistory;
  try {
    inMemoryCallHistory = [...records]
      .filter(isCleanCallRecord)
      .sort((a, b) => new Date(b.createdAt || b.timestamp).getTime() - new Date(a.createdAt || a.timestamp).getTime())
      .slice(0, 50);
    notifyListeners();
  } catch {
    // ignore
  }
  return inMemoryCallHistory;
}

/**
 * Retrieve all call history logs from persistent local storage or safe native memory cache
 */
export function getCallHistory(): CallLogRecord[] {
  try {
    if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
      const raw = localStorage.getItem(CALL_HISTORY_STORAGE_KEY);
      if (raw) {
        const list = JSON.parse(raw);
        if (Array.isArray(list)) {
          const clean = list
            .filter(isCleanCallRecord)
            .sort((a, b) => new Date(b.createdAt || b.timestamp).getTime() - new Date(a.createdAt || a.timestamp).getTime());
          if (clean.length !== list.length && typeof localStorage.setItem === 'function') {
            localStorage.setItem(CALL_HISTORY_STORAGE_KEY, JSON.stringify(clean));
          }
          inMemoryCallHistory = clean;
          return inMemoryCallHistory;
        }
      }
      return [];
    }
  } catch (err) {
    console.warn('Failed to parse call history:', err);
  }
  return inMemoryCallHistory.filter(isCleanCallRecord);
}

/**
 * Record a new call or WhatsApp contact attempt into persistent history (local + Cloud Firestore + API)
 */
export function addCallRecord(
  entry: Omit<CallLogRecord, 'id' | 'timestamp'> & { id?: string; timestamp?: string }
): CallLogRecord {
  const timestamp = entry.timestamp || entry.createdAt || new Date().toISOString();
  const id = entry.id || `call-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const workerPhone10 = normalizePhone10(entry.workerPhoneNormalized || entry.workerPhone);
  const callerPhone10 = normalizePhone10(entry.callerPhoneNormalized || entry.callerPhone);
  const cleanLocation = (entry.locationText || entry.location || '').trim();
  const cleanCallerEmail = (entry.callerEmail || '').trim().toLowerCase();
  const cleanWorkerEmail = (entry.workerEmail || '').trim().toLowerCase();

  const newRecord: CallLogRecord = {
    id,
    workerId: entry.workerId,
    workerUserId: entry.workerUserId,
    workerCode: entry.workerCode,
    workerEmail: cleanWorkerEmail || undefined,
    workerName: entry.workerName,
    workerCategory: entry.workerCategory,
    workerPhone: entry.workerPhone,
    workerPhoneNormalized: workerPhone10 || undefined,
    workerPhoto: entry.workerPhoto,
    workerCity: entry.workerCity,
    workerRating: entry.workerRating,
    timestamp,
    createdAt: timestamp,
    type: entry.type || entry.callType || 'phone',
    callType: entry.callType || entry.type || 'phone',
    status: entry.status || (entry.type === 'whatsapp' ? 'whatsapp_inquiry' : 'outgoing_call'),
    callerId: entry.callerId,
    callerName: entry.callerName,
    callerEmail: cleanCallerEmail || undefined,
    callerPhone: entry.callerPhone,
    callerPhoneNormalized: callerPhone10 || undefined,
    location: cleanLocation || undefined,
    locationText: cleanLocation || undefined,
    notes: entry.notes
  };

  if (!isCleanCallRecord(newRecord)) {
    return newRecord;
  }

  try {
    const existing = getCallHistory();
    // Filter out same worker call within the last 5 seconds to prevent rapid double-clicks
    const nowTime = new Date(timestamp).getTime();
    const filtered = existing.filter((item) => {
      const itemTime = new Date(item.timestamp).getTime();
      return !(item.workerPhone === newRecord.workerPhone && Math.abs(nowTime - itemTime) < 5000);
    });

    const updated = [newRecord, ...filtered].slice(0, 50); // Keep 50 most recent calls
    inMemoryCallHistory = updated;

    if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
      localStorage.setItem(CALL_HISTORY_STORAGE_KEY, JSON.stringify(updated));
    }

    notifyListeners();

    // Sync directly to Cloud Firestore (works natively in APK without needing local server)
    try {
      const cloudRecord: CallLogRecord = { ...newRecord };
      Object.keys(cloudRecord).forEach((k) => {
        if ((cloudRecord as any)[k] === undefined) {
          delete (cloudRecord as any)[k];
        }
      });
      saveCallLogToCloud(cloudRecord).catch(() => {});
    } catch {
      // ignore cloud sync error
    }

    // Asynchronously sync to candidate backend API URLs if available
    const candidateUrls = getApiCandidateUrls('/api/call-logs');
    (async () => {
      for (const url of candidateUrls) {
        try {
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(newRecord)
          });
          if (res.ok) break;
        } catch {
          // try next candidate url
        }
      }
    })().catch(() => {});
  } catch (err) {
    console.warn('Failed to save call history record:', err);
  }

  return newRecord;
}

export interface CallLogViewItem extends CallLogRecord {
  direction: 'incoming_call' | 'outgoing_call';
}

export function doesLogMatchWorkerUser(
  log: CallLogRecord,
  user: Partial<AppUser> | null | undefined,
  activeWorker?: WorkerProfile | null
): boolean {
  const userId = (user?.id || '').trim();
  const userEmail = (user?.email || '').trim().toLowerCase();
  const userPhone10 = normalizePhone10(user?.phone);
  const workerPhone10 = normalizePhone10(activeWorker?.phone || user?.phone);
  const workerDocId = (activeWorker?.id || '').trim();
  const workerCode = (activeWorker?.workerId || user?.workerId || '').trim();
  const workerEmail = (activeWorker?.email || user?.email || '').trim().toLowerCase();

  const logWorkerPhone10 = normalizePhone10(log.workerPhoneNormalized || log.workerPhone);
  const logWorkerEmail = (log.workerEmail || '').trim().toLowerCase();

  if (workerDocId && log.workerId === workerDocId) return true;
  if (workerCode && (log.workerCode === workerCode || log.workerId === workerCode)) return true;
  if (userId && (log.workerUserId === userId || log.workerId === userId)) return true;
  if (workerEmail && logWorkerEmail && logWorkerEmail === workerEmail) return true;
  if (userEmail && logWorkerEmail && logWorkerEmail === userEmail) return true;
  if (isGenuinePhone10(workerPhone10) && logWorkerPhone10 === workerPhone10) return true;
  if (isGenuinePhone10(userPhone10) && logWorkerPhone10 === userPhone10) return true;
  return false;
}

export function doesLogMatchCallerUser(
  log: CallLogRecord,
  user: Partial<AppUser> | null | undefined,
  localIds?: Set<string>
): boolean {
  if (localIds && localIds.has(log.id)) return true;
  const userId = (user?.id || '').trim();
  const userEmail = (user?.email || '').trim().toLowerCase();
  const userPhone10 = normalizePhone10(user?.phone);
  const logCallerEmail = (log.callerEmail || '').trim().toLowerCase();
  const logCallerPhone10 = normalizePhone10(log.callerPhoneNormalized || log.callerPhone);

  if (userId && log.callerId === userId) return true;
  if (userEmail && logCallerEmail && logCallerEmail === userEmail) return true;
  if (isGenuinePhone10(userPhone10) && logCallerPhone10 === userPhone10) return true;
  return false;
}

export function buildUnifiedCallHistoryForUser(
  localOutgoingLogs: CallLogRecord[],
  cloudLogs: CallLogRecord[],
  user: Partial<AppUser> | null | undefined,
  activeWorker?: WorkerProfile | null
): {
  allLogs: CallLogViewItem[];
  incomingLogs: CallLogViewItem[];
  outgoingLogs: CallLogViewItem[];
} {
  const byId = new Map<string, CallLogRecord>();
  const localIds = new Set<string>();

  for (const log of localOutgoingLogs) {
    if (!isCleanCallRecord(log)) continue;
    localIds.add(log.id);
    byId.set(log.id, log);
  }
  for (const log of cloudLogs) {
    if (!isCleanCallRecord(log)) continue;
    if (!byId.has(log.id)) {
      byId.set(log.id, log);
    } else {
      byId.set(log.id, { ...byId.get(log.id)!, ...log });
    }
  }

  const incomingLogs: CallLogViewItem[] = [];
  const outgoingLogs: CallLogViewItem[] = [];

  Array.from(byId.values())
    .sort((a, b) => new Date(b.createdAt || b.timestamp).getTime() - new Date(a.createdAt || a.timestamp).getTime())
    .forEach((log) => {
      const isWorkerMatch = doesLogMatchWorkerUser(log, user, activeWorker);
      const isCallerMatch = doesLogMatchCallerUser(log, user, localIds);

      if (isWorkerMatch) {
        incomingLogs.push({
          ...log,
          status: 'incoming_call',
          direction: 'incoming_call'
        });
      }
      if (isCallerMatch || !isWorkerMatch) {
        if (isCallerMatch) {
          outgoingLogs.push({
            ...log,
            status: 'outgoing_call',
            direction: 'outgoing_call'
          });
        }
      }
    });

  // For "All", show incoming worker calls first or interleaved chronologically without hiding incoming calls on self-tests
  const allMap = new Map<string, CallLogViewItem>();
  incomingLogs.forEach((item) => {
    allMap.set(`in_${item.id}`, item);
  });
  outgoingLogs.forEach((item) => {
    // Avoid showing duplicate row in "All" only if it's the exact same self-call? Keep distinct key if both roles apply only in dedicated tabs,
    // or prefer incoming_call in All when only worker matched, outgoing_call when only caller matched.
    if (!allMap.has(`in_${item.id}`)) {
      allMap.set(`out_${item.id}`, item);
    }
  });

  const allLogs = Array.from(allMap.values()).sort(
    (a, b) => new Date(b.createdAt || b.timestamp).getTime() - new Date(a.createdAt || a.timestamp).getTime()
  );

  return { allLogs, incomingLogs, outgoingLogs };
}

export async function refreshSharedCallLogsForUser(
  user: Partial<AppUser> | null | undefined,
  activeWorker?: WorkerProfile | null
): Promise<CallLogRecord[]> {
  if (!user && !activeWorker) return [];
  const queryParams = {
    userId: user?.id,
    email: user?.email,
    phone: user?.phone,
    workerDocId: activeWorker?.id,
    workerCode: activeWorker?.workerId || user?.workerId,
    workerPhone: activeWorker?.phone || user?.phone
  };

  const [cloudLogs, apiLogs] = await Promise.all([
    fetchUserCallLogsFromCloud(queryParams).catch(() => []),
    (async () => {
      const qs = new URLSearchParams();
      if (queryParams.userId) qs.set('userId', queryParams.userId);
      if (queryParams.email) qs.set('email', queryParams.email);
      if (queryParams.phone) qs.set('phone', queryParams.phone);
      if (queryParams.workerDocId) qs.set('workerId', queryParams.workerDocId);
      if (queryParams.workerCode) qs.set('workerCode', queryParams.workerCode);
      if (queryParams.workerPhone) qs.set('workerPhone', queryParams.workerPhone);
      for (const url of getApiCandidateUrls(`/api/call-logs?${qs.toString()}`)) {
        try {
          const res = await fetch(url);
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data)) return data as CallLogRecord[];
          }
        } catch {
          // try next candidate
        }
      }
      return [] as CallLogRecord[];
    })()
  ]);

  const merged = new Map<string, CallLogRecord>();
  [...cloudLogs, ...apiLogs].forEach((item) => {
    if (isCleanCallRecord(item)) merged.set(item.id, item);
  });

  return Array.from(merged.values()).sort(
    (a, b) => new Date(b.createdAt || b.timestamp).getTime() - new Date(a.createdAt || a.timestamp).getTime()
  );
}

export function subscribeSharedCallLogsForUser(
  user: Partial<AppUser> | null | undefined,
  activeWorker: WorkerProfile | null | undefined,
  onUpdate: (logs: CallLogRecord[]) => void
): () => void {
  if (!user && !activeWorker) {
    onUpdate([]);
    return () => {};
  }
  return subscribeUserCallLogsFromCloud(
    {
      userId: user?.id,
      email: user?.email,
      phone: user?.phone,
      workerDocId: activeWorker?.id,
      workerCode: activeWorker?.workerId || user?.workerId,
      workerPhone: activeWorker?.phone || user?.phone
    },
    onUpdate
  );
}

/**
 * Remove a specific call record by ID
 */
export function deleteCallRecord(id: string): void {
  try {
    const existing = getCallHistory();
    const updated = existing.filter((item) => item.id !== id);
    inMemoryCallHistory = updated;
    if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
      localStorage.setItem(CALL_HISTORY_STORAGE_KEY, JSON.stringify(updated));
    }
    notifyListeners();

    try {
      deleteCallLogFromCloud(id).catch(() => {});
    } catch {
      // ignore
    }

    fetch(getApiUrl(`/api/call-logs/${id}`), {
      method: 'DELETE'
    }).catch(() => {});
  } catch (err) {
    console.warn('Failed to delete call record:', err);
  }
}

/**
 * Clear all call history records
 */
export function clearCallHistory(): void {
  try {
    const existing = getCallHistory();
    inMemoryCallHistory = [];
    if (typeof localStorage !== 'undefined' && typeof localStorage.removeItem === 'function') {
      localStorage.removeItem(CALL_HISTORY_STORAGE_KEY);
    }
    notifyListeners();

    existing.forEach((item) => {
      try {
        deleteCallLogFromCloud(item.id).catch(() => {});
      } catch {
        // ignore
      }
    });

    fetch(getApiUrl('/api/call-logs'), {
      method: 'DELETE'
    }).catch(() => {});
  } catch (err) {
    console.warn('Failed to clear call history:', err);
  }
}
