/** 0 Light · 1 Light–Medium · 2 Medium · 3 Medium–Heavy · 4 Heavy · 5 Doubled / extra heavy */
export type BandLevel = 0 | 1 | 2 | 3 | 4 | 5

export const BAND_LEVELS: { level: BandLevel; label: string; short: string }[] = [
  { level: 0, label: 'Light', short: 'L' },
  { level: 1, label: 'Light–Medium', short: 'L–M' },
  { level: 2, label: 'Medium', short: 'M' },
  { level: 3, label: 'Medium–Heavy', short: 'M–H' },
  { level: 4, label: 'Heavy', short: 'H' },
  { level: 5, label: 'Doubled', short: '2×' },
]

export function bandLabel(b: number): string {
  return BAND_LEVELS[b]?.label ?? '—'
}

export type WorkoutId = 'A' | 'B'
export type SessionKind = WorkoutId | 'Custom'

export interface SetLog {
  reps: number
  band: BandLevel
  done: boolean
}

export interface ExerciseLog {
  slotId: string
  exerciseId: number
  sets: SetLog[]
}

export interface CustomPlanItem {
  exerciseId: number
  sets: number
  repMin: number
  repMax: number
  per: '' | 'side' | 'leg'
  /** Rest in seconds (0 = superset straight into next exercise). */
  rest: number
}

export interface CustomPlan {
  id: string
  name: string
  notes?: string
  items: CustomPlanItem[]
  createdAt: number
  updatedAt: number
}

export interface Session {
  id: string
  workout: SessionKind
  planId?: string
  planName?: string
  startedAt: number
  endedAt: number
  /** Active training time in seconds, excluding pauses. */
  durationSec: number
  /** Program week the session was done in (1-based, absolute). */
  week: number
  warmupDone: boolean
  cooldownDone: boolean
  exercises: ExerciseLog[]
  /** Perceived effort 1–10. */
  effort?: number
  notes?: string
}

export interface Settings {
  /** ISO date (yyyy-mm-dd) of week 1, day 1. */
  programStart: string | null
  hasDoorAnchor: boolean
  sound: boolean
  vibration: boolean
  keepAwake: boolean
  /** Seconds added to (or removed from) every prescribed rest. */
  restOffset: number
  /** slotKey (e.g. "A-2") → exercise id chosen from the swap-ins. */
  swaps: Record<string, number>
  showSafetyCheck: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  programStart: null,
  hasDoorAnchor: true,
  sound: true,
  vibration: true,
  keepAwake: true,
  restOffset: 0,
  swaps: {},
  showSafetyCheck: true,
}

export interface AuthUser {
  id: string
  username: string
  displayName: string
}

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'unauthorized' | 'unconfigured' | 'error'
