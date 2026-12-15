import { describe, expect, it } from 'vitest'
import { isRecoverWeek, phaseForPlanWeek, planWeekFor, startOfWeek, todayISO, weekInfo } from '../../src/lib/progress'

describe('8-week progression', () => {
  it('maps plan weeks to phases', () => {
    expect([1, 2, 3, 6, 7, 8].map(phaseForPlanWeek)).toEqual(['learn', 'learn', 'build', 'build', 'push', 'recover'])
  })

  it('repeats weeks 3–8 after the first cycle', () => {
    expect(planWeekFor(8)).toEqual({ planWeek: 8, cycle: 1 })
    expect(planWeekFor(9)).toEqual({ planWeek: 3, cycle: 2 })
    expect(planWeekFor(14)).toEqual({ planWeek: 8, cycle: 2 })
    expect(planWeekFor(15)).toEqual({ planWeek: 3, cycle: 3 })
  })

  it('flags Recover weeks across cycles', () => {
    expect([8, 14, 20].every(isRecoverWeek)).toBe(true)
    expect([1, 7, 9, 13].some(isRecoverWeek)).toBe(false)
  })

  it('computes the current week from the program start date', () => {
    expect(weekInfo(null).week).toBe(1)
    expect(weekInfo('2026-01-05', new Date(2026, 0, 5)).week).toBe(1)
    expect(weekInfo('2026-01-05', new Date(2026, 0, 11)).week).toBe(1)
    expect(weekInfo('2026-01-05', new Date(2026, 0, 12)).week).toBe(2)
    // A start date in the future never yields week 0.
    expect(weekInfo('2026-02-01', new Date(2026, 0, 1)).week).toBe(1)
  })
})

describe('dates', () => {
  it('formats local dates as YYYY-MM-DD', () => {
    expect(todayISO(new Date(2026, 2, 7, 23, 30))).toBe('2026-03-07')
  })

  it('finds Monday of the week', () => {
    expect(todayISO(startOfWeek(new Date(2026, 11, 15)))).toBe('2026-12-14') // Tuesday
    expect(todayISO(startOfWeek(new Date(2026, 11, 20)))).toBe('2026-12-14') // Sunday
  })
})
