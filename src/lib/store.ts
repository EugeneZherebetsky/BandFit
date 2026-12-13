import { createContext, useContext } from 'react'
import type { ActiveSession } from './session'
import type { Session, Settings } from './types'

export interface Store {
  settings: Settings
  sessions: Session[]
  active: ActiveSession | null
  updateSettings: (patch: Partial<Settings>) => void
  setActive: (next: ActiveSession | null | ((prev: ActiveSession | null) => ActiveSession | null)) => void
  saveSession: (s: Session) => void
  deleteSession: (id: string) => void
  /** Replaces saved workouts with a validated backup. Throws a user-facing message if the file is unusable. */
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
  active: 'bandfit.active.v1',
} as const

export function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}
