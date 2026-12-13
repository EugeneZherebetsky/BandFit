import { estimateExerciseKcal, formatSlug, getAnyExercise, muscleIconUrl, useCatalog } from '../data/catalog'
import { WORKOUTS } from '../data/program'
import {
  anchorNoteL,
  fmtDateL,
  formatLoadL,
  localizeGroup,
  pluralSessions,
  repsLabelL,
  useI18n,
} from '../lib/i18n'
import { historyFor, lastLogFor } from '../lib/progress'
import { useStore } from '../lib/store'
import type { CatalogLang, ExerciseId, Language } from '../lib/types'
import { Icon } from './Icon'
import { LineChart, Sheet } from './ui'

function levelLabel(level: string, lang: Language): string {
  if (lang === 'ru') {
    if (level === 'beginner') return 'Начинающий'
    if (level === 'intermediate') return 'Средний'
    if (level === 'advanced' || level === 'expert') return 'Продвинутый'
  }
  return level.charAt(0).toUpperCase() + level.slice(1)
}

export function ExerciseSheet({ id, onClose }: { id: ExerciseId; onClose: () => void }) {
  const { sessions, settings, updateSettings } = useStore()
  const { lang, t } = useI18n()
  useCatalog()
  const ex = getAnyExercise(id, lang, settings.catalogLang)
  const groupTitle = localizeGroup(ex.group, lang, ex.group, '').title
  const history = historyFor(sessions, id)
  const last = lastLogFor(sessions, id)
  const note = anchorNoteL(id, settings, lang)

  const usedIn =
    typeof id === 'number'
      ? (['A', 'B'] as const).flatMap((w) =>
          WORKOUTS[w].slots
            .filter((s) => s.exerciseId === id || s.swaps?.includes(id))
            .map((s) => ({ w, s, swap: s.exerciseId !== id })),
        )
      : []

  const eyebrow = ex.isCore ? `#${ex.id} · ${groupTitle}` : `${ex.bandLabel} · ${groupTitle}`
  const kcal10 = estimateExerciseKcal(ex.met, 10)

  return (
    <Sheet title={ex.name} eyebrow={eyebrow} onClose={onClose} id="exercise-sheet">
      {!ex.isCore && (
        <div className="row between wrap" style={{ gap: 8 }}>
          <span className="tiny muted">{t('Description language', 'Язык описания')}</span>
          <div className="seg" role="group" aria-label={t('Catalog language', 'Язык каталога')}>
            {(['en', 'de', 'es'] as CatalogLang[]).map((cl) => (
              <button
                key={cl}
                type="button"
                id={`sheet-lang-${cl}`}
                style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                aria-pressed={settings.catalogLang === cl}
                onClick={() => updateSettings({ catalogLang: cl })}
              >
                {cl.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      )}

      {ex.images.length > 1 ? (
        <div className="figure-pair">
          {ex.images.slice(0, 2).map((src, idx) => (
            <div className="figure" key={src}>
              <img src={src} alt={`${ex.name} (${idx === 0 ? t('Start', 'Старт') : t('Peak', 'Пик')})`} loading="lazy" />
              <span className="figure-cap">{idx === 0 ? t('Start', 'Старт') : t('Peak', 'Пик')}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="figure">
          <img src={ex.images[0]} alt={ex.name} width={512} height={512} />
        </div>
      )}

      <div className="row wrap">
        <span className="tag tag-band">
          {ex.equipmentIcon ? <img src={ex.equipmentIcon} alt="" className="meta-icon" /> : <Icon name="band" />}
          {ex.bandLabel}
        </span>
        {ex.needsAnchor && (
          <span className="tag tag-info">
            <Icon name="anchor" /> {t('Door anchor', 'Дверной якорь')}
          </span>
        )}
        {ex.isNew && <span className="tag tag-accent">{t('New', 'Новое')}</span>}
        {ex.usage && <span className="tag">{ex.usage}</span>}
        {ex.category && <span className="tag">{formatSlug(ex.category)}</span>}
        {ex.difficulty && <span className="tag">{levelLabel(ex.difficulty, lang)}</span>}
        {ex.mechanic && <span className="tag">{formatSlug(ex.mechanic)}</span>}
        {ex.forceType && <span className="tag">{formatSlug(ex.forceType)}</span>}
        {ex.unilateral && <span className="tag">{t('Unilateral', 'Поочерёдно')}</span>}
        <span className="tag num" id="exercise-met">
          MET {ex.met.toFixed(1)} · ~{kcal10} {t('kcal / 10m', 'ккал / 10м')}
        </span>
      </div>

      {ex.description && <p className="small muted">{ex.description}</p>}

      <dl className="kv">
        <dt>{t('Setup', 'Исходное')}</dt>
        <dd>{ex.setup}</dd>
        {ex.bodyPart && (
          <>
            <dt>{t('Body part', 'Зона')}</dt>
            <dd>{formatSlug(ex.bodyPart)}</dd>
          </>
        )}
        {ex.focus && (
          <>
            <dt>{t('Focus', 'Мышцы')}</dt>
            <dd>{ex.focus}</dd>
          </>
        )}
      </dl>

      {ex.primaryMuscles.length > 0 && (
        <section className="stack" style={{ gap: 8 }}>
          <h3>{t('Target & secondary muscles', 'Целевые и вспомогательные мышцы')}</h3>
          <div className="row wrap" style={{ gap: 6 }}>
            {ex.primaryMuscles.map((m) => {
              const icon = muscleIconUrl(m)
              return (
                <span className="muscle-chip muscle-primary" key={`p-${m}`}>
                  {icon && <img src={icon} alt="" className="meta-icon" loading="lazy" />}
                  {formatSlug(m)}
                </span>
              )
            })}
            {ex.secondaryMuscles.map((m) => {
              const icon = muscleIconUrl(m)
              return (
                <span className="muscle-chip" key={`s-${m}`}>
                  {icon && <img src={icon} alt="" className="meta-icon" loading="lazy" />}
                  {formatSlug(m)}
                </span>
              )
            })}
          </div>
        </section>
      )}

      {ex.instructions.length > 0 && (
        <section className="stack">
          <h3>{t('How to do it', 'Техника выполнения')}</h3>
          <ol className="steps-list">
            {ex.instructions.map((s, idx) => (
              <li key={idx}>{s}</li>
            ))}
          </ol>
        </section>
      )}

      {ex.tips && ex.tips.length > 1 ? (
        <div className="callout callout-accent" style={{ alignItems: 'flex-start' }}>
          <Icon name="info" style={{ marginTop: 2 }} />
          <div>
            <b>{t('Form tips', 'Советы по технике')}</b>
            <ul style={{ margin: '4px 0 0 16px', padding: 0 }}>
              {ex.tips.map((tip, idx) => (
                <li key={idx} style={{ marginBottom: 4 }}>
                  {tip}
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        ex.tip && (
          <div className="callout callout-accent">
            <Icon name="info" />
            <span>
              <b>{t('Tip.', 'Совет.')}</b> {ex.tip}
            </span>
          </div>
        )
      )}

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
