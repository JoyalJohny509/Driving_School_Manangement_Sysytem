import { useCallback, useEffect, useRef, useState } from 'react'
import { apiClient } from '@/lib/api/client'
import { getPendingNotes, updateNoteSyncStatus } from './db'

export interface OfflineSyncState {
  isOnline: boolean
  pendingCount: number
  isSyncing: boolean
  lastSyncedAt: string | null
  syncNow: () => Promise<void>
  refreshPendingCount: () => Promise<void>
}

export function useOfflineSync(): OfflineSyncState {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  )
  const [pendingCount, setPendingCount] = useState<number>(0)
  const [isSyncing, setIsSyncing] = useState<boolean>(false)
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null)
  const syncLockRef = useRef<boolean>(false)

  const refreshPendingCount = useCallback(async () => {
    try {
      const pending = await getPendingNotes()
      setPendingCount(pending.length)
    } catch {
      // IndexedDB may be unavailable in restricted contexts
    }
  }, [])

  const syncNow = useCallback(async () => {
    if (syncLockRef.current || !navigator.onLine) return
    syncLockRef.current = true
    setIsSyncing(true)

    try {
      const pending = await getPendingNotes()
      setPendingCount(pending.length)

      for (const note of pending) {
        await updateNoteSyncStatus(note.clientMutationId, 'syncing')
        try {
          const clientId = note.client_id || note.clientMutationId
          await apiClient.post(
            `/instructor/lessons/${note.lessonId}/notes`,
            {
              learner_id: note.learnerId,
              notes: note.notes,
              rating: note.rating,
              skill_ratings: note.skillRatings,
              client_id: clientId,
              client_mutation_id: clientId,
            },
            { idempotencyKey: clientId }
          )
          await updateNoteSyncStatus(note.clientMutationId, 'synced')
        } catch (err) {
          const message =
            err instanceof Error ? err.message : 'Failed to sync note'
          await updateNoteSyncStatus(note.clientMutationId, 'failed', message)
        }
      }

      const remaining = await getPendingNotes()
      setPendingCount(remaining.length)
      if (pending.length > 0 && remaining.length === 0) {
        setLastSyncedAt(new Date().toISOString())
      }
    } finally {
      syncLockRef.current = false
      setIsSyncing(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    void getPendingNotes()
      .then((pending) => {
        if (!cancelled) {
          setPendingCount(pending.length)
        }
      })
      .catch(() => {
        // IndexedDB may be unavailable in restricted contexts
      })

    const handleOnline = () => {
      setIsOnline(true)
      void syncNow()
    }
    const handleOffline = () => {
      setIsOnline(false)
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      cancelled = true
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [syncNow])

  return {
    isOnline,
    pendingCount,
    isSyncing,
    lastSyncedAt,
    syncNow,
    refreshPendingCount,
  }
}

