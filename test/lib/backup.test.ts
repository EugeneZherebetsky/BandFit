import { describe, expect, it } from 'vitest'
import { cleanPlans, cleanSettings, parseBackup } from '../../src/lib/backup'

const validSession = (id: string, startedAt = 1_000) => ({
  id,
  workout: 'Custom',
  startedAt,
  endedAt: startedAt + 60_000,
  durationSec: 60,
  week: 1,
  exercises: [{ slotId: 'a1', exerciseId: 1, sets: [{ reps: 10, band: 2, done: true }] }],
})

const validPlan = (id: string, updatedAt: number) => ({
  id,
  name: `Plan ${id}`,
  items: [{ exerciseId: 1, sets: 3, repMin: 8, repMax: 12, rest: 60 }],
  createdAt: 1,
  updatedAt,
})

describe('backup import', () => {
  it('rejects files that are not backups', () => {
    expect(() => parseBackup(null)).toThrow()
    expect(() => parseBackup({ foo: 1 })).toThrow()
  })

  it('rejects a backup where no workout is readable', () => {
    expect(() => parseBackup({ sessions: [{ id: 'x' }] })).toThrow(/could be read/)
  })

  it('keeps valid workouts, drops broken ones, and sorts oldest first', () => {
    const result = parseBackup({ sessions: [validSession('b', 2_000), { id: 'broken' }, validSession('a', 1_000)] })
    expect(result.sessions.map((s) => s.id)).toEqual(['a', 'b'])
    expect(result.dropped).toBe(1)
    expect(result.settings).toBeNull()
  })

  it('deduplicates sessions by id', () => {
    const result = parseBackup({ sessions: [validSession('a'), validSession('a')] })
    expect(result.sessions).toHaveLength(1)
  })

  it('keeps only the 10 most recently updated plans', () => {
    const plans = Array.from({ length: 12 }, (_, i) => validPlan(`p${i}`, i))
    const kept = cleanPlans(plans)
    expect(kept).toHaveLength(10)
    expect(kept[0].id).toBe('p11')
    expect(kept.some((p) => p.id === 'p0' || p.id === 'p1')).toBe(false)
  })

  it('ignores unknown or mistyped settings and falls back to defaults', () => {
    const s = cleanSettings({ weightUnit: 'stone', lang: 'ru', theme: 'dark', restOffset: 99_999, evil: true })
    expect(s.lang).toBe('ru')
    expect(s.theme).toBe('dark')
    expect(s.weightUnit).not.toBe('stone')
    expect(s.restOffset).not.toBe(99_999)
    expect('evil' in s).toBe(false)
  })

  it('drops scheduled custom workouts that name no plan', () => {
    const s = cleanSettings({
      schedule: {
        '2026-12-20': { kind: 'Custom' },
        '2026-12-21': { kind: 'Custom', planId: 'p1' },
        'not-a-date': { kind: 'A' },
      },
    })
    expect(Object.keys(s.schedule)).toEqual(['2026-12-21'])
  })
})
