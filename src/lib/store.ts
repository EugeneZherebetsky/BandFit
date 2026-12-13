import { createContext, useContext } from 'react'
import type { ActiveSession } from './session'
import type { CustomPlan, Session, Settings, SyncStatus } from './types'

export interface Store {
  settings: Settings
  sessions: Session[]
  customPlans: CustomPlan[]
  active: ActiveSession | null
  syncKey: string
  syncStatus: SyncStatus
  syncError: string | null
  lastSyncedAt: number | null
  updateSettings: (patch: Partial<Settings>) => void
  setActive: (next: ActiveSession | null | ((prev: ActiveSession | null) => ActiveSession | null)) => void
  saveSession: (s: Session) => void
  deleteSession: (id: string) => void
  savePlan: (p: CustomPlan) => void
  deletePlan: (id: string) => void
  setSyncKey: (key: string) => void
  syncNow: (overrideKey?: string) => Promise<{ ok: boolean; message: string }>
  importData: (data: unknown) => { imported: number; dropped: number }
  resetAll: () => void
}

export const StoreContext = createContext<Store | null>(null)

export function useStore(): Store {
  const s = useContext(StoreContext)
  if (!s) throw new Error('useStore must be used inside <StoreProvider>')
  return s
}

export const STORAGE_KEYS = {
  settings: 'bandfit.settings.v1',
  sessions: 'bandfit.sessions.v1',
  plans: 'bandfit.plans.v1',
  deletions: 'bandfit.deletions.v1',
  active: 'bandfit.active.v1',
  syncKey: 'bandfit.syncKey.v1',
} as const

export function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}
