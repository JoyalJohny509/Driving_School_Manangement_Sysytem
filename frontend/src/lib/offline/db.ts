import { openDB, type DBSchema, type IDBPDatabase } from 'idb'

export type SyncStatus = 'pending' | 'syncing' | 'synced' | 'failed'

export interface CachedScheduleLesson {
  id: string
  timeSlot: string
  learnerId: string
  learnerName: string
  pickupAddress: string
  vehiclePlate: string
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled'
}

export interface QueuedInstructorNote {
  /** Deterministic idempotency key to prevent duplicate submissions on sync */
  clientMutationId: string
  lessonId: string
  learnerId: string
  notes: string
  skillRatings: Record<string, number>
  createdAt: string
  syncStatus: SyncStatus
  attempts: number
  lastError?: string
}

interface DriveFlowDB extends DBSchema {
  scheduleCache: {
    key: string
    value: {
      date: string
      instructorId: string
      lessons: CachedScheduleLesson[]
      cachedAt: string
    }
  }
  notesQueue: {
    key: string
    value: QueuedInstructorNote
    indexes: {
      'by-status': SyncStatus
      'by-lesson': string
    }
  }
}

const DB_NAME = 'driveflow-offline'
const DB_VERSION = 1

let dbPromise: Promise<IDBPDatabase<DriveFlowDB>> | null = null

export function getOfflineDb(): Promise<IDBPDatabase<DriveFlowDB>> {
  if (!dbPromise) {
    dbPromise = openDB<DriveFlowDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('scheduleCache')) {
          db.createObjectStore('scheduleCache', { keyPath: 'date' })
        }
        if (!db.objectStoreNames.contains('notesQueue')) {
          const store = db.createObjectStore('notesQueue', {
            keyPath: 'clientMutationId',
          })
          store.createIndex('by-status', 'syncStatus')
          store.createIndex('by-lesson', 'lessonId')
        }
      },
    })
  }
  return dbPromise
}

export async function cacheTodaySchedule(
  date: string,
  instructorId: string,
  lessons: CachedScheduleLesson[]
): Promise<void> {
  const db = await getOfflineDb()
  await db.put('scheduleCache', {
    date,
    instructorId,
    lessons,
    cachedAt: new Date().toISOString(),
  })
}

export async function getCachedTodaySchedule(date: string) {
  const db = await getOfflineDb()
  return db.get('scheduleCache', date)
}

export async function queueOfflineNote(
  note: Omit<QueuedInstructorNote, 'syncStatus' | 'attempts' | 'createdAt'>
): Promise<QueuedInstructorNote> {
  const db = await getOfflineDb()
  const existing = await db.get('notesQueue', note.clientMutationId)
  if (existing) {
    return existing
  }
  const record: QueuedInstructorNote = {
    ...note,
    createdAt: new Date().toISOString(),
    syncStatus: 'pending',
    attempts: 0,
  }
  await db.put('notesQueue', record)
  return record
}

export async function getPendingNotes(): Promise<QueuedInstructorNote[]> {
  const db = await getOfflineDb()
  const pending = await db.getAllFromIndex('notesQueue', 'by-status', 'pending')
  const failed = await db.getAllFromIndex('notesQueue', 'by-status', 'failed')
  return [...pending, ...failed].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt)
  )
}

export async function updateNoteSyncStatus(
  clientMutationId: string,
  syncStatus: SyncStatus,
  lastError?: string
): Promise<void> {
  const db = await getOfflineDb()
  const record = await db.get('notesQueue', clientMutationId)
  if (!record) return
  await db.put('notesQueue', {
    ...record,
    syncStatus,
    attempts: syncStatus === 'syncing' ? record.attempts + 1 : record.attempts,
    lastError,
  })
}

