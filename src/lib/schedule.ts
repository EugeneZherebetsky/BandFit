import { WORKOUTS } from '../data/program'
import type { CustomPlan, Language, ScheduledWorkout } from './types'

export function dateToISO(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDaysISO(base: Date, days: number): string {
  return dateToISO(new Date(base.getFullYear(), base.getMonth(), base.getDate() + days))
}

export function formatScheduleDate(iso: string, today: Date, lang: Language): string {
  const todayStr = dateToISO(today)
  if (iso === todayStr) return lang === 'ru' ? 'Сегодня' : 'Today'
  if (iso === addDaysISO(today, 1)) return lang === 'ru' ? 'Завтра' : 'Tomorrow'
  if (iso === addDaysISO(today, -1)) return lang === 'ru' ? 'Вчера' : 'Yesterday'
  const d = parseISODate(iso)
  return d.toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
}

export function scheduledLabel(item: ScheduledWorkout, customPlans: CustomPlan[], lang: Language): string {
  if (item.kind === 'Custom') {
    const live = item.planId ? customPlans.find((p) => p.id === item.planId) : undefined
    return live?.name ?? item.planName ?? (lang === 'ru' ? 'Свой план' : 'Custom workout')
  }
  return lang === 'ru' ? `Тренировка ${item.kind}` : WORKOUTS[item.kind].name
}
