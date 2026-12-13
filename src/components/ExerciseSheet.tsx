import { exerciseImage, getExercise } from '../data/exercises'
import { WORKOUTS } from '../data/program'
import {
  anchorNoteL,
  fmtDateL,
  formatLoadL,
  localizeExercise,
  localizeGroup,
  pluralSessions,
  repsLabelL,
  useI18n,
} from '../lib/i18n'
import { historyFor, lastLogFor } from '../lib/progress'
import { useStore } from '../lib/store'
import { Icon } from './Icon'
import { LineChart, Sheet } from './ui'

function sentences(text: string): string[] {
  return text.split(/(?<=\.)\s+(?=[A-ZА-ЯЁ])/).filter(Boolean)
}

export function ExerciseSheet({ id, onClose }: { id: number; onClose: () => void }) {
  const { sessions, settings } = useStore()
  const { lang, t } = useI18n()
  const raw = getExercise(id)
  const ex = localizeExercise(raw, lang)
  const groupTitle = localizeGroup(raw.group, lang, raw.group, '').title
  const history = historyFor(sessions, id)
  const last = lastLogFor(sessions, id)
  const note = anchorNoteL(id, settings, lang)

  const usedIn = (['A', 'B'] as const).flatMap((w) =>
    WORKOUTS[w].slots
      .filter((s) => s.exerciseId === id || s.swaps?.includes(id))
      .map((s) => ({ w, s, swap: s.exerciseId !== id })),
  )

  return (
    <Sheet title={ex.name} eyebrow={`#${ex.id} · ${groupTitle}`} onClose={onClose} id="exercise-sheet">
      <div className="figure">
        <img src={exerciseImage(id)} alt={ex.name} width={1200} height={982} />
      </div>

      <div className="row wrap">
        <span className="tag tag-band">
          <Icon name="band" /> {ex.bandLabel}
        </span>
        {ex.needsAnchor && (
          <span className="tag tag-info">
            <Icon name="anchor" /> {t('Door anchor', 'Дверной якорь')}
          </span>
        )}
        {ex.isNew && <span className="tag tag-accent">{t('New', 'Новое')}</span>}
        <span className="tag">{ex.usage}</span>
      </div>

      <dl className="kv">
        <dt>{t('Setup', 'Исходное')}</dt>
        <dd>{ex.setup}</dd>
        <dt>{t('Focus', 'Мышцы')}</dt>
        <dd>{ex.focus}</dd>
      </dl>

      <section className="stack">
        <h3>{t('How to do it', 'Техника выполнения')}</h3>
        <ol className="steps-list">
          {sentences(ex.instructions).map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      </section>

      <div className="callout callout-accent">
        <Icon name="info" />
        <span>
          <b>{t('Tip.', 'Совет.')}</b> {ex.tip}
        </span>
      </div>

      {note && (
        <div className="callout callout-info">
          <Icon name="anchor" />
          <span>{note}</span>
        </div>
      )}

      {usedIn.length > 0 && (
        <section className="stack">
          <h3>{t('In your program', 'В программе')}</h3>
          <div className="card list">
            {usedIn.map(({ w, s, swap }) => (
              <div className="list-item" key={`${w}${s.label}`}>
                <span className="slot-label">{s.label}</span>
                <div className="grow">
                  <div style={{ fontWeight: 700 }}>
                    {t(`Workout ${w}`, `Тренировка ${w}`)}
                    {swap && (
                      <span className="muted">
                        {' '}
                        · {t(`swap-in for #${s.exerciseId}`, `замена для №${s.exerciseId}`)}
                      </span>
                    )}
                  </div>
                  <div className="small muted">
                    {s.minSets === s.maxSets ? s.maxSets : `${s.minSets}–${s.maxSets}`} × {repsLabelL(s, lang)} ·{' '}
                    {s.rest ? t(`rest ${s.rest} s`, `отдых ${s.rest} с`) : t('no rest (superset)', 'без отдыха (суперсет)')}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="stack">
        <div className="section-head">
          <h3>{t('Your progress', 'Ваш прогресс')}</h3>
          {history.length > 0 && <span className="small muted">{pluralSessions(history.length, lang)}</span>}
        </div>
        {history.length === 0 ? (
          <p className="small muted">
            {t('No sets logged yet. Your reps and loads will show up here after your first session.', 'Пока нет записей. Ваши повторы и нагрузки появятся здесь после первой тренировки.')}
          </p>
        ) : (
          <div className="card card-pad stack">
            {history.length > 1 && (
              <>
                <div className="tiny muted">{t('Total reps per session', 'Всего повторов за тренировку')}</div>
                <LineChart
                  values={history.map((h) => h.totalReps)}
                  labels={history.map((h) => `${fmtDateL(h.at, lang)}: ${h.totalReps} ${t('reps', 'повт.')}`)}
                />
              </>
            )}
            {last && (
              <>
                <div className="tiny muted">
                  {t('Last time', 'В прошлый раз')} · {fmtDateL(last.session.startedAt, lang)}
                </div>
                <table className="set-table">
                  <tbody>
                    {last.log.sets
                      .filter((s) => s.done)
                      .map((s, i) => (
                        <tr key={i}>
                          <td>
                            {t('Set', 'Подход')} {i + 1}
                          </td>
                          <td className="num">
                            <b>{s.reps}</b> {t('reps', 'повт.')} · {formatLoadL(s, lang)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </>
            )}
          </div>
        )}
      </section>
    </Sheet>
  )
}
