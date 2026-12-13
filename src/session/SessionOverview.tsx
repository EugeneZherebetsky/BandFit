import { getAnyExercise, useCatalog } from '../data/catalog'
import { toBlocks } from '../data/program'
import { Icon } from '../components/Icon'
import { Sheet } from '../components/ui'
import { formatLoadL, repsLabelL, useI18n } from '../lib/i18n'
import type { ActiveSession } from '../lib/session'

export function SessionOverview({
  session,
  onClose,
  onJump,
  onToggleSet,
  onAddSet,
  onEnd,
}: {
  session: ActiveSession
  onClose: () => void
  onJump: (exIndex: number) => void
  onToggleSet: (exIndex: number, setIndex: number) => void
  onAddSet: (exIndex: number) => void
  onEnd: () => void
}) {
  const { lang, t } = useI18n()
  useCatalog()
  const current = session.stage === 'main' ? session.queue[session.cursor] : undefined
  return (
    <Sheet
      title={t('Workout overview', 'План тренировки')}
      eyebrow={session.planName ?? t(`Workout ${session.workout}`, `Тренировка ${session.workout}`)}
      onClose={onClose}
      id="session-overview"
    >
      {toBlocks(session.slots).map((block) => (
        <div className={`card list ${block.length > 1 ? 'superset-rail' : ''}`} key={block[0].label}>
          {block.map((slot) => {
            const i = session.slots.indexOf(slot)
            const log = session.exercises[i]
            const ex = getAnyExercise(log.exerciseId, lang)
            const isCurrent = current?.ex === i
            const doneCount = log.sets.filter((s) => s.done).length
            return (
              <div className="list-item" key={slot.label} style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
                <div className="row">
                  <span className="slot-label" style={isCurrent ? { background: 'var(--accent)', color: '#fff' } : undefined}>
                    {slot.label}
                  </span>
                  <button
                    type="button"
                    className="grow"
                    style={{ border: 0, background: 'none', padding: 0, textAlign: 'left' }}
                    onClick={() => onJump(i)}
                    id={`overview-jump-${slot.label}`}
                  >
                    <div style={{ fontWeight: 700 }}>{ex.name}</div>
                    <div className="small muted">
                      {doneCount}/{log.sets.length} {t('sets', 'подх.')} · {repsLabelL(slot, lang)}
                      {slot.timed ? '' : ` ${t('reps', 'повт.')}`}
                    </div>
                  </button>
                  <button
                    type="button"
                    className="btn btn-quiet btn-icon"
                    onClick={() => onAddSet(i)}
                    aria-label={t('Add a set', 'Добавить подход')}
                    title={t('Add a set', 'Добавить подход')}
                    id={`overview-add-${slot.label}`}
                  >
                    <Icon name="plus" />
                  </button>
                </div>
                <div className="row wrap" style={{ paddingLeft: 44, gap: 6 }}>
                  {log.sets.map((s, j) => (
                    <button
                      type="button"
                      key={j}
                      className="tag"
                      style={{
                        border: 0,
                        padding: '5px 10px',
                        background: s.done ? 'var(--band-soft)' : 'var(--bg-deep)',
                        color: s.done ? 'hsl(88 60% 28%)' : 'var(--ink-3)',
                      }}
                      onClick={() => onToggleSet(i, j)}
                      title={s.done ? t('Mark as not done', 'Снять отметку') : t('Mark as done', 'Отметить выполненным')}
                    >
                      {s.done && <Icon name="check" />}
                      {s.reps}
                      {log.timed ? t(' s', ' с') : ''} · {formatLoadL(s, lang)}
                    </button>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      ))}
      <p className="tiny muted">
        {t(
          'Tap an exercise to jump to it. Tap a set to mark it done or not done. Use + for an extra set.',
          'Нажмите на упражнение, чтобы перейти к нему. Нажмите на подход, чтобы отметить или снять. Кнопка + добавит подход.',
        )}
      </p>
      <button type="button" className="btn btn-dark btn-block" onClick={onEnd} id="overview-end">
        {t('Go to cool-down and finish', 'Перейти к заминке и завершению')}
      </button>
    </Sheet>
  )
}
