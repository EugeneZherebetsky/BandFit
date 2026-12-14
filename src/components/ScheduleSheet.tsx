import { useState } from 'react'
import { WORKOUTS } from '../data/program'
import { pluralExercises, useI18n } from '../lib/i18n'
import { estimateCustomMinutes } from '../lib/progress'
import { addDaysISO, formatScheduleDate } from '../lib/schedule'
import type { CustomPlan, ScheduledWorkout, SessionKind } from '../lib/types'
import { Icon } from './Icon'
import { Sheet } from './ui'

type ChoiceKey = `plan:${string}` | 'A' | 'B'

function choiceFromItem(existing: ScheduledWorkout | null | undefined, customPlans: CustomPlan[]): ChoiceKey {
  if (existing) {
    if (existing.kind === 'Custom' && existing.planId && customPlans.some((p) => p.id === existing.planId)) {
      return `plan:${existing.planId}`
    }
    if (existing.kind === 'A' || existing.kind === 'B') return existing.kind
  }
  if (customPlans.length > 0) return `plan:${customPlans[0].id}`
  return 'A'
}

export function ScheduleSheet({
  initialDate,
  existing,
  customPlans,
  onSave,
  onRemove,
  onStart,
  onClose,
}: {
  initialDate: string
  existing?: ScheduledWorkout | null
  customPlans: CustomPlan[]
  onSave: (item: ScheduledWorkout, previousDate?: string) => void
  onRemove?: (date: string) => void
  onStart?: (item: ScheduledWorkout) => void
  onClose: () => void
}) {
  const { lang, t } = useI18n()
  const [today] = useState(() => new Date())
  const [date, setDate] = useState(initialDate)
  const [choice, setChoice] = useState<ChoiceKey>(() => choiceFromItem(existing, customPlans))
  const [note, setNote] = useState(existing?.note ?? '')

  const nextMonOffset = ((8 - today.getDay()) % 7) || 7
  const quickDates = [
    { iso: addDaysISO(today, 0), label: t('Today', 'Сегодня') },
    { iso: addDaysISO(today, 1), label: t('Tomorrow', 'Завтра') },
    { iso: addDaysISO(today, 2), label: t('In 2 days', 'Через 2 дня') },
    { iso: addDaysISO(today, 3), label: t('In 3 days', 'Через 3 дня') },
    { iso: addDaysISO(today, nextMonOffset), label: t('Next Mon', 'След. пн') },
  ]

  const buildItem = (): ScheduledWorkout | null => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
    const cleanNote = note.trim() ? note.trim().slice(0, 120) : undefined
    if (choice.startsWith('plan:')) {
      const planId = choice.slice(5)
      const plan = customPlans.find((p) => p.id === planId)
      if (!plan) return null
      return {
        date,
        kind: 'Custom',
        planId: plan.id,
        planName: plan.name,
        ...(cleanNote ? { note: cleanNote } : {}),
      }
    }
    const kind: SessionKind = choice === 'B' ? 'B' : 'A'
    return {
      date,
      kind,
      ...(cleanNote ? { note: cleanNote } : {}),
    }
  }

  const handleSave = () => {
    const item = buildItem()
    if (!item) return
    onSave(item, existing && existing.date !== item.date ? existing.date : undefined)
  }

  const canStart =
    existing &&
    onStart &&
    (existing.kind !== 'Custom' || (existing.planId && customPlans.some((p) => p.id === existing.planId)))

  return (
    <Sheet
      title={existing ? t('Edit scheduled workout', 'Изменить тренировку') : t('Schedule workout', 'Запланировать тренировку')}
      eyebrow={formatScheduleDate(date, today, lang)}
      onClose={onClose}
      id="schedule-sheet"
    >
      <div className="stack" style={{ gap: 8 }}>
        <label className="label" htmlFor="schedule-date-input">
          {t('Date', 'Дата')}
        </label>
        <input
          id="schedule-date-input"
          type="date"
          className="input"
          value={date}
          onChange={(e) => {
            if (e.target.value) setDate(e.target.value)
          }}
        />
        <div className="chips" role="group" aria-label={t('Quick dates', 'Быстрый выбор даты')}>
          {quickDates.map((q) => (
            <button
              key={q.iso}
              type="button"
              className="chip"
              aria-pressed={date === q.iso}
              onClick={() => setDate(q.iso)}
            >
              {q.label}
            </button>
          ))}
        </div>
      </div>

      <div className="stack" style={{ gap: 8 }}>
        <span className="label">{t('Workout or plan', 'Тренировка или план')}</span>
        <div className="card list">
          {customPlans.map((plan) => {
            const key: ChoiceKey = `plan:${plan.id}`
            const selected = choice === key
            return (
              <button
                key={plan.id}
                type="button"
                className="list-item"
                id={`schedule-choice-plan-${plan.id}`}
                aria-pressed={selected}
                onClick={() => setChoice(key)}
                style={selected ? { background: 'var(--accent-soft)' } : undefined}
              >
                <span className="w-badge" data-w="Custom">
                  {plan.name.slice(0, 1).toUpperCase()}
                </span>
                <div className="grow">
                  <div style={{ fontWeight: 750 }}>{plan.name}</div>
                  <div className="small muted">
                    {pluralExercises(plan.items.length, lang)} · ~{estimateCustomMinutes(plan.items)} {t('min', 'мин')}
                  </div>
                </div>
                {selected && <Icon name="check" style={{ color: 'var(--accent)' }} />}
              </button>
            )
          })}
          {(['A', 'B'] as const).map((wId) => {
            const selected = choice === wId
            return (
              <button
                key={wId}
                type="button"
                className="list-item"
                id={`schedule-choice-${wId}`}
                aria-pressed={selected}
                onClick={() => setChoice(wId)}
                style={selected ? { background: 'var(--accent-soft)' } : undefined}
              >
                <span className="w-badge" data-w={wId}>
                  {wId}
                </span>
                <div className="grow">
                  <div style={{ fontWeight: 750 }}>{t(WORKOUTS[wId].name, `Тренировка ${wId}`)}</div>
                  <div className="small muted">
                    {pluralExercises(WORKOUTS[wId].slots.length, lang)} · {t('Built-in guide', 'Базовая программа')}
                  </div>
                </div>
                {selected && <Icon name="check" style={{ color: 'var(--accent)' }} />}
              </button>
            )
          })}
        </div>
      </div>

      <div className="stack" style={{ gap: 6 }}>
        <label className="label" htmlFor="schedule-note-input">
          {t('Note (optional)', 'Заметка (необязательно)')}
        </label>
        <input
          id="schedule-note-input"
          type="text"
          className="input"
          maxLength={120}
          placeholder={t('e.g. Morning before work, light recovery…', 'Например: утром до работы, лёгкая тренировка…')}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      <div className="row wrap" style={{ gap: 8, paddingTop: 4 }}>
        {existing && onRemove && (
          <button
            type="button"
            className="btn btn-danger"
            id="schedule-remove"
            onClick={() => onRemove(existing.date)}
          >
            <Icon name="trash" /> {t('Remove', 'Удалить')}
          </button>
        )}
        {canStart && (
          <button
            type="button"
            className="btn btn-ghost"
            id="schedule-start-now"
            onClick={() => onStart(existing)}
          >
            <Icon name="play" /> {t('Start', 'Начать')}
          </button>
        )}
        <button
          type="button"
          className="btn btn-primary grow"
          id="schedule-save"
          onClick={handleSave}
        >
          <Icon name="check" /> {t('Save schedule', 'Сохранить')}
        </button>
      </div>
    </Sheet>
  )
}
