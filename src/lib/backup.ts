import { EXERCISES } from '../data/exercises'
import { DEFAULT_SETTINGS } from './types'
import type { BandLevel, ExerciseLog, Session, SetLog, Settings } from './types'

const EXERCISE_IDS = new Set(EXERCISES.map((e) => e.id))

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max

/** A real yyyy-mm-dd date: rejects values like 2026-13-01 that Date would silently roll over. */
function isCalendarDate(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const [y, m, d] = v.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d
}

function toSet(v: unknown): SetLog | null {
  if (!isObj(v) || !isInt(v.reps, 0, 1000) || !isInt(v.band, 0, 5) || typeof v.done !== 'boolean') return null
  return { reps: v.reps, band: v.band as BandLevel, done: v.done }
}

function toExerciseLog(v: unknown): ExerciseLog | null {
  if (!isObj(v) || typeof v.slotId !== 'string' || !EXERCISE_IDS.has(v.exerciseId as number) || !Array.isArray(v.sets)) return null
  const sets = v.sets.map(toSet)
  if (!sets.length || sets.some((s) => s === null)) return null
  return { slotId: v.slotId, exerciseId: v.exerciseId as number, sets: sets as SetLog[] }
}

/** Returns a clean Session, or null when the value is not a valid saved workout. */
export function toSession(v: unknown): Session | null {
  if (!isObj(v)) return null
  const { id, workout, startedAt, endedAt, durationSec, week, effort, notes } = v
  if (typeof id !== 'string' || !id || (workout !== 'A' && workout !== 'B')) return null
  if (!isNum(startedAt) || !isNum(endedAt) || !isNum(durationSec) || durationSec < 0 || !isInt(week, 1, 10_000)) return null
  if (!Array.isArray(v.exercises) || v.exercises.length === 0) return null
  const exercises = v.exercises.map(toExerciseLog)
  if (exercises.some((e) => e === null)) return null
  return {
    id,
    workout,
    startedAt,
    endedAt,
    durationSec,
    week,
    warmupDone: v.warmupDone === true,
    cooldownDone: v.cooldownDone === true,
    exercises: exercises as ExerciseLog[],
    effort: isInt(effort, 1, 10) ? effort : undefined,
    notes: typeof notes === 'string' && notes.trim() ? notes : undefined,
  }
}

/** Keeps only valid sessions (deduplicated by id), sorted oldest first. */
export function cleanSessions(list: unknown): { sessions: Session[]; dropped: number } {
  if (!Array.isArray(list)) return { sessions: [], dropped: 0 }
  const byId = new Map<string, Session>()
  let dropped = 0
  for (const item of list) {
    const s = toSession(item)
    if (s) byId.set(s.id, s)
    else dropped++
  }
  return { sessions: [...byId.values()].sort((a, b) => a.startedAt - b.startedAt), dropped }
}

/** Merges known, well-typed fields over the defaults; anything else is ignored. */
export function cleanSettings(v: unknown): Settings {
  const out: Settings = { ...DEFAULT_SETTINGS, swaps: {} }
  if (!isObj(v)) return out
  if (v.programStart === null || isCalendarDate(v.programStart)) out.programStart = v.programStart
  for (const k of ['hasDoorAnchor', 'sound', 'vibration', 'keepAwake', 'showSafetyCheck'] as const) {
    if (typeof v[k] === 'boolean') out[k] = v[k]
  }
  if (isInt(v.restOffset, -600, 600)) out.restOffset = v.restOffset
  if (isObj(v.swaps)) {
    for (const [key, id] of Object.entries(v.swaps)) if (EXERCISE_IDS.has(id as number)) out.swaps[key] = id as number
  }
  return out
}

/** Validates a parsed backup file. Throws a user-facing message when it is not usable. */
export function parseBackup(data: unknown): { settings: Settings | null; sessions: Session[]; dropped: number } {
  if (!isObj(data) || !Array.isArray(data.sessions)) throw new Error('This file does not look like a BandFit backup.')
  const { sessions, dropped } = cleanSessions(data.sessions)
  if (data.sessions.length > 0 && sessions.length === 0) throw new Error('None of the workouts in this backup could be read.')
  return { settings: data.settings === undefined ? null : cleanSettings(data.settings), sessions, dropped }
}
