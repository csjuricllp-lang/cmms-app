import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  OFFLINE_QUEUE_EVENT,
  getOfflineQueueState,
  replayOfflineQueue,
  type OfflineIssue,
} from '../lib/offlineQueue';

const CHECK_INTERVAL_MS = 10000;
const MAX_RETRY_DELAY_MS = 5 * 60 * 1000;

interface OfflineSyncContextType {
  isOnline: boolean;
  isSyncing: boolean;
  pendingChanges: number;
  mediaCount: number;
  dataCount: number;
  issues: OfflineIssue[];
  syncNow: () => Promise<void>;
}

const OfflineSyncContext = createContext<OfflineSyncContextType | undefined>(undefined);

export const OfflineSyncProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [isSyncing, setIsSyncing] = useState(false);
  const [queue, setQueue] = useState({ changes: 0, files: 0, issues: [] as OfflineIssue[] });
  const running = useRef(false);
  const failures = useRef(0);
  const nextAttemptAt = useRef(0);

  const syncNow = useCallback(async () => {
    if (running.current || !navigator.onLine) return;
    running.current = true;
    try {
      const before = await getOfflineQueueState();
      if (before.changes + before.files === 0) return;

      setIsSyncing(true);
      const { sent, retryLater } = await replayOfflineQueue();
      failures.current = retryLater ? failures.current + 1 : 0;

      const after = await getOfflineQueueState();
      if (sent > 0) {
        for (const key of ['work-orders', 'infinite-work-orders', 'requests', 'pm-schedules']) {
          queryClient.invalidateQueries({ queryKey: [key] });
        }
        toast.success(`${sent} offline change${sent === 1 ? '' : 's'} saved to the server`);
      }
      if (after.issues.length > before.issues.length) {
        toast.error('Some offline changes were not accepted. See the list on screen.');
      }
    } catch (error) {
      console.error('Offline sync failed:', error);
      failures.current += 1;
    } finally {
      nextAttemptAt.current = failures.current
        ? Date.now() + Math.min(2 ** failures.current * 5000, MAX_RETRY_DELAY_MS)
        : 0;
      running.current = false;
      setIsSyncing(false);
      setQueue(await getOfflineQueueState().catch(() => ({ changes: 0, files: 0, issues: [] })));
    }
  }, [queryClient]);

  useEffect(() => {
    const check = async () => {
      try {
        setQueue(await getOfflineQueueState());
        if (Date.now() >= nextAttemptAt.current) await syncNow();
      } catch (error) {
        console.error('Could not read offline changes:', error);
      }
    };
    const handleOnline = () => {
      setIsOnline(true);
      nextAttemptAt.current = 0;
      check();
    };
    const handleOffline = () => setIsOnline(false);

    check();
    const interval = setInterval(check, CHECK_INTERVAL_MS);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener(OFFLINE_QUEUE_EVENT, check);
    return () => {
      clearInterval(interval);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener(OFFLINE_QUEUE_EVENT, check);
    };
  }, [syncNow]);

  return (
    <OfflineSyncContext.Provider
      value={{
        isOnline,
        isSyncing,
        pendingChanges: queue.changes + queue.files,
        mediaCount: queue.files,
        dataCount: queue.changes,
        issues: queue.issues,
        syncNow,
      }}
    >
      {children}
    </OfflineSyncContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useOfflineSync = () => {
  const context = useContext(OfflineSyncContext);
  if (context === undefined) {
    throw new Error('useOfflineSync must be used within an OfflineSyncProvider');
  }
  return context;
};
