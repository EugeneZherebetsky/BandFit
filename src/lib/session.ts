import { getAnyExercise } from '../data/catalog'
import { WORKOUTS, toBlocks } from '../data/program'
import type { Slot } from '../data/program'
import { isRecoverWeek, lastLogFor, resolveExercise, setsFor, weekInfo } from './progress'
import type { CustomPlan, ExerciseLog, Session, SessionKind, Settings, WorkoutId } from './types'

export type Stage = 'safety' | 'warmup' | 'main' | 'cooldown' | 'finish'

export interface Step {
  /** Index into ActiveSession.exercises */
  ex: number
  set: number
}

export interface RestState {
  endsAt: number
  total: number
  /** Remaining ms when paused, else null. */
  pausedRemaining: number | null
}

export interface ActiveSession {
  id: string
  workout: SessionKind
  planId?: string
  planName?: string
  week: number
  startedAt: number
  pausedAt: number | null
  pausedMs: number
  stage: Stage
  warmup: boolean[]
  cooldown: boolean[]
  slots: Slot[]
  exercises: ExerciseLog[]
  queue: Step[]
  cursor: number
  rest: RestState | null
  effort?: number
  notes?: string
}

export function buildQueue(slots: Slot[], exercises: ExerciseLog[]): Step[] {
  const queue: Step[] = []
  let i = 0
  for (const block of toBlocks(slots)) {
    const idx = block.map(() => i++)
    const rounds = Math.max(...idx.map((k) => exercises[k].sets.length))
    for (let r = 0; r < rounds; r++) {
      for (const k of idx) if (r < exercises[k].sets.length) queue.push({ ex: k, set: r })
    }
  }
  return queue
}

export function createSession(
  workout: WorkoutId,
  sessions: Session[],
  settings: Settings,
  warmupLen: number,
  cooldownLen: number,
): ActiveSession {
  const info = weekInfo(settings.programStart)
  const slots = WORKOUTS[workout].slots
  const exercises: ExerciseLog[] = slots.map((slot) => {
    const exerciseId = resolveExercise(workout, slot, settings)
    const n = setsFor(slot, info.phase.id)
    // Base suggestions on the last normal (non-Recover) session, so Recover-week bands
    // don't compound session after session or carry over into the next cycle.
    const last = lastLogFor(sessions, exerciseId, { skipRecover: true }) ?? lastLogFor(sessions, exerciseId)
    const lastWasRecover = !!last && isRecoverWeek(last.session.week)
    const ex = getAnyExercise(exerciseId)
    // Recover week: suggest one band lighter than in normal training (once, not per session).
    const lighter = info.phase.id === 'recover' && !lastWasRecover
    return {
      slotId: slot.label,
      exerciseId,
      sets: Array.from({ length: n }, (_, k) => {
        const prev = last?.log.sets[Math.min(k, last.log.sets.length - 1)]
        let band = prev?.band ?? ex.band
        if (lighter && prev) band = Math.max(0, band - 1) as typeof band
        return {
          reps: prev?.reps ?? slot.repMin,
          band,
          ...(prev?.weight ? { weight: prev.weight, weightUnit: prev.weightUnit ?? settings.weightUnit } : {}),
          done: false,
        }
      }),
    }
  })
  return {
    id: crypto.randomUUID(),
    workout,
    week: info.week,
    startedAt: Date.now(),
    pausedAt: null,
    pausedMs: 0,
    stage: settings.showSafetyCheck ? 'safety' : 'warmup',
    warmup: Array(warmupLen).fill(false),
    cooldown: Array(cooldownLen).fill(false),
    slots,
    exercises,
    queue: buildQueue(slots, exercises),
    cursor: 0,
    rest: null,
  }
}

export function createCustomSession(
  plan: CustomPlan,
  sessions: Session[],
  settings: Settings,
  warmupLen: number,
  cooldownLen: number,
): ActiveSession {
  const info = weekInfo(settings.programStart)
  const slots: Slot[] = plan.items.map((item, i) => {
    const ex = getAnyExercise(item.exerciseId)
    return {
      label: String(i + 1),
      exerciseId: item.exerciseId,
      target: ex.group,
      minSets: item.sets,
      maxSets: item.sets,
      repMin: item.repMin,
      repMax: item.repMax,
      ...(item.timed ? { timed: true } : {}),
      per: item.per,
      rest: item.rest,
    }
  })
  const exercises: ExerciseLog[] = slots.map((slot, idx) => {
    const item = plan.items[idx]
    const last = lastLogFor(sessions, slot.exerciseId, { skipRecover: true }) ?? lastLogFor(sessions, slot.exerciseId)
    const ex = getAnyExercise(slot.exerciseId)
    return {
      slotId: slot.label,
      exerciseId: slot.exerciseId,
      ...(slot.timed ? { timed: true } : {}),
      sets: Array.from({ length: slot.maxSets }, (_, k) => {
        const prev = last?.log.sets[Math.min(k, last.log.sets.length - 1)]
        const inferredLoadType =
          item.loadType ??
          prev?.loadType ??
          (prev?.weight ? 'weight' : !ex.isCore && ex.equipmentSlug === 'bodyweight' ? 'bodyweight' : 'band')
        const useWeight = inferredLoadType === 'weight'
        const weight = useWeight ? (item.weight ?? prev?.weight) : undefined
        const weightUnit = item.weightUnit ?? prev?.weightUnit ?? settings.weightUnit
        const band = item.band ?? prev?.band ?? ex.band
        return {
          reps: prev?.reps ?? slot.repMin,
          ...(inferredLoadType === 'bodyweight' ? { loadType: 'bodyweight' as const } : {}),
          band,
          ...(weight ? { weight, weightUnit } : {}),
          done: false,
        }
      }),
    }
  })
  return {
    id: crypto.randomUUID(),
    workout: 'Custom',
    planId: plan.id,
    planName: plan.name,
    week: info.week,
    startedAt: Date.now(),
    pausedAt: null,
    pausedMs: 0,
    stage: settings.showSafetyCheck ? 'safety' : 'warmup',
    warmup: Array(warmupLen).fill(false),
    cooldown: Array(cooldownLen).fill(false),
    slots,
    exercises,
    queue: buildQueue(slots, exercises),
    cursor: 0,
    rest: null,
  }
}

export function elapsedMs(s: ActiveSession, now: number): number {
  const end = s.pausedAt ?? now
  return Math.max(0, end - s.startedAt - s.pausedMs)
}

export function toSession(s: ActiveSession, now: number, effort = s.effort, notes = s.notes): Session {
  return {
    id: s.id,
    workout: s.workout,
    ...(s.planId ? { planId: s.planId } : {}),
    ...(s.planName ? { planName: s.planName } : {}),
    startedAt: s.startedAt,
    endedAt: now,
    durationSec: Math.round(elapsedMs(s, now) / 1000),
    week: s.week,
    warmupDone: s.warmup.some(Boolean),
    cooldownDone: s.cooldown.some(Boolean),
    exercises: s.exercises,
    effort,
    notes: notes?.trim() || undefined,
  }
}

/** First step at or after `from` that is not done yet; -1 when everything is done. */
export function nextOpenStep(s: Pick<ActiveSession, 'queue' | 'exercises'>, from: number): number {
  for (let i = from; i < s.queue.length; i++) {
    const st = s.queue[i]
    if (!s.exercises[st.ex].sets[st.set].done) return i
  }
  for (let i = 0; i < from && i < s.queue.length; i++) {
    const st = s.queue[i]
    if (!s.exercises[st.ex].sets[st.set].done) return i
  }
  return -1
}
