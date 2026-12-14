import { useState } from 'react'
import { getAnyExercise, useCatalog } from '../data/catalog'
import { WEEK_DAYS_RU } from '../data/exercises.ru'
import { WEEK_PLAN, WORKOUTS } from '../data/program'
import { AuthSheet } from '../components/AuthSheet'
import { CustomPlanSheet } from '../components/CustomPlanSheet'
import { ExerciseSheet } from '../components/ExerciseSheet'
import { GoogleButton } from '../components/GoogleButton'
import { Icon } from '../components/Icon'
import { WorkoutPreview } from '../components/WorkoutPreview'
import {
  fmtDurationL,
  localizePhase,
  pluralExercises,
  useI18n,
} from '../lib/i18n'
import {
  estimateCustomMinutes,
  estimateMinutes,
  nextWorkout,
  phaseForPlanWeek,
  progressHints,
  sessionsInWeek,
  startOfWeek,
  todayISO,
  weekInfo,
  weekStreak,
} from '../lib/progress'
import { elapsedMs } from '../lib/session'
import { useStore } from '../lib/store'
import { fmtClock, useNow } from '../lib/timer'
import type { CustomPlan, ExerciseId, SessionKind, WorkoutId } from '../lib/types'

export function HomeView({
  onStart,
  onStartCustom,
  onResume,
  onToast,
}: {
  onStart: (w: WorkoutId) => void
  onStartCustom: (plan: CustomPlan) => void
  onResume: () => void
  onToast: (msg: string) => void
}) {
  const { user, authLoading, googleAuthEnabled, settings, sessions, customPlans, active, savePlan, deletePlan } = useStore()
  const { lang, t } = useI18n()
  useCatalog()
  const [preview, setPreview] = useState<WorkoutId | null>(null)
  const [detail, setDetail] = useState<ExerciseId | null>(null)
  const [editingPlan, setEditingPlan] = useState<CustomPlan | 'new' | null>(null)
  const [authModal, setAuthModal] = useState<'login' | 'register' | null>(null)
  const [today] = useState(() => new Date())
  const now = useNow(1000, !!active && active.pausedAt === null)

  const suggested = nextWorkout(sessions)
  const info = weekInfo(settings.programStart, today)
  const phase = localizePhase(info.phase, lang)

  const wkStart = startOfWeek(today)
  const thisWeek = sessionsInWeek(sessions, wkStart)
  const streak = weekStreak(sessions, 3, today)
  const hints = progressHints(sessions, settings)
  const todayDow = (today.getDay() + 6) % 7 // Mon=0 .. Sun=6

  const doneByDow = new Map<number, SessionKind>()
  for (const s of thisWeek) {
    const d = new Date(s.startedAt)
    doneByDow.set((d.getDay() + 6) % 7, s.workout)
  }

  const oddWeek = info.week % 2 === 1
  const weekLabels = WEEK_PLAN.map((d, i) => {
    if (d.kind !== 'train') return d.label
    if (i === 0) return oddWeek ? 'A' : 'B'
    if (i === 2) return oddWeek ? 'B' : 'A'
    return oddWeek ? 'A' : 'B'
  })

  return (
    <div className="page" id="page-home">
      <header className="page-head">
        <div>
          <span className="eyebrow">
            {user ? `${user.displayName} · ` : ''}
            {t(`Week ${info.week} · ${phase.name} phase`, `Неделя ${info.week} · фаза «${phase.name}»`)}
          </span>
          <h1>FormArc</h1>
        </div>
      </header>

      {!authLoading && !user && (
        <div className="card card-pad row between wrap" style={{ gap: 12 }} id="guest-banner">
          <div className="row">
            <Icon name="user" style={{ color: 'var(--accent)', flex: 'none' }} />
            <div>
              <div style={{ fontWeight: 700 }}>{t('Sign in to keep your plans & history private', 'Войдите, чтобы сохранять планы и историю приватно')}</div>
              <div className="tiny muted">
                {t(
                  'Each account has its own workout log and custom plans synced to the server.',
                  'У каждого аккаунта свой журнал тренировок и личные планы в облаке.',
                )}
              </div>
            </div>
          </div>
          <div className="row wrap" style={{ gap: 8 }}>
            {googleAuthEnabled && (
              <GoogleButton
                id="home-google-sign-in"
                compact
                label={t('Google', 'Google')}
              />
            )}
            <button
              type="button"
              className="btn btn-primary"
              style={{ minHeight: 36, padding: '0 14px', fontSize: '0.86rem' }}
              id="home-sign-in"
              onClick={() => setAuthModal('login')}
            >
              {t('Sign in', 'Войти')}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ minHeight: 36, padding: '0 14px', fontSize: '0.86rem' }}
              id="home-register"
              onClick={() => setAuthModal('register')}
            >
              {t('Create account', 'Создать аккаунт')}
            </button>
          </div>
        </div>
      )}

      {active && (
        <button
          type="button"
          className="card card-pad card-link row between"
          style={{ width: '100%', textAlign: 'left', borderColor: 'var(--accent)' }}
          onClick={onResume}
          id="resume-session"
        >
          <div className="row">
            <span className="w-badge" data-w={active.workout}>
              {active.workout === 'Custom' ? 'C' : active.workout}
            </span>
            <div>
              <div style={{ fontWeight: 800 }}>
                {active.planName ?? t(`Workout ${active.workout}`, `Тренировка ${active.workout}`)} · {t('in progress', 'в процессе')}
              </div>
              <div className="small muted num">
                {fmtClock(elapsedMs(active, now) / 1000)} · {active.pausedAt ? t('Paused', 'На паузе') : t('Tap to resume', 'Нажмите, чтобы продолжить')}
              </div>
            </div>
          </div>
          <span className="btn btn-primary">
            <Icon name="play" /> {t('Resume', 'Продолжить')}
          </span>
        </button>
      )}

      <section className="section">
        <div className="section-head">
          <div className="row" style={{ gap: 8 }}>
            <h2>{t('Custom day plans', 'Свои планы на день')}</h2>
            <span className="tag num" id="custom-plans-count">
              {customPlans.length} / 10
            </span>
          </div>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ minHeight: 36, fontSize: '0.86rem', padding: '0 14px' }}
            id="new-custom-plan"
            disabled={customPlans.length >= 10}
            title={
              customPlans.length >= 10
                ? t('Maximum of 10 custom plans reached', 'Достигнут лимит в 10 планов')
                : t('Build a new custom plan', 'Создать новый план')
            }
            onClick={() => setEditingPlan('new')}
          >
            <Icon name="plus" /> {t('Build plan', 'Создать план')}
          </button>
        </div>

        {customPlans.length >= 10 && (
          <p className="tiny muted" id="plan-limit-note">
            {t('You’ve reached the 10-plan limit. Edit or delete a plan to create a new one.', 'Достигнут лимит в 10 планов. Отредактируйте или удалите один, чтобы добавить новый.')}
          </p>
        )}

        {customPlans.length === 0 ? (
          <div className="card card-pad row between wrap" style={{ gap: 12 }}>
            <div>
              <div style={{ fontWeight: 700 }}>{t('Build your own workout day', 'Соберите свою тренировку дня')}</div>
              <p className="small muted">
                {t(
                  'Build a routine from 724 exercises (bodyweight, bands, weights & mobility) or start from a preset template.',
                  'Соберите тренировку из 724 упражнений (свой вес, ленты, веса и мобильность) или начните с готового шаблона.',
                )}
              </p>
            </div>
            <button type="button" className="btn btn-dark" onClick={() => setEditingPlan('new')} id="empty-new-plan">
              <Icon name="plus" /> {t('Create plan', 'Создать план')}
            </button>
          </div>
        ) : (
          <div className="card list">
            {customPlans.map((plan) => (
              <div className="list-item wrap" key={plan.id} style={{ gap: 12 }}>
                <span className="w-badge" data-w="Custom">
                  {plan.name.slice(0, 1).toUpperCase()}
                </span>
                <div className="grow">
                  <div style={{ fontWeight: 750 }}>{plan.name}</div>
                  <div className="small muted">
                    {pluralExercises(plan.items.length, lang)} · ~{estimateCustomMinutes(plan.items)} {t('min', 'мин')}
                    {plan.notes ? ` · ${plan.notes}` : ''}
                  </div>
                </div>
                <div className="row" style={{ gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ minHeight: 36, padding: '0 14px', fontSize: '0.86rem' }}
                    id={`start-plan-${plan.id}`}
                    onClick={() => onStartCustom(plan)}
                  >
                    <Icon name="play" /> {t('Start', 'Начать')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-quiet btn-icon"
                    style={{ ['--h' as string]: '36px' }}
                    aria-label={t(`Edit ${plan.name}`, `Редактировать «${plan.name}»`)}
                    onClick={() => setEditingPlan(plan)}
                  >
                    <Icon name="edit" />
                  </button>
                  <button
                    type="button"
                    className="btn btn-quiet btn-icon"
                    style={{ ['--h' as string]: '36px', color: 'var(--danger)' }}
                    aria-label={t(`Delete ${plan.name}`, `Удалить «${plan.name}»`)}
                    onClick={() => {
                      if (window.confirm(t(`Delete custom plan "${plan.name}"?`, `Удалить план «${plan.name}»?`))) {
                        deletePlan(plan.id)
                        onToast(t('Plan deleted', 'План удалён'))
                      }
                    }}
                  >
                    <Icon name="trash" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="section">
        <div className="section-head">
          <h2>{t('This week', 'Эта неделя')}</h2>
          <span className="small muted num">
            {thisWeek.length} / 3 {t('sessions', 'трен.')}
          </span>
        </div>
        <div className="card card-pad">
          <div className="week-strip">
            {WEEK_PLAN.map((d, i) => {
              const done = doneByDow.get(i)
              return (
                <div
                  key={d.day}
                  className="day"
                  data-kind={d.kind}
                  data-done={!!done}
                  data-today={i === todayDow}
                >
                  <span>{lang === 'ru' ? WEEK_DAYS_RU[i] : d.day}</span>
                  <span
                    className="day-dot"
                    title={
                      done
                        ? done === 'Custom'
                          ? t('Completed custom workout', 'Выполнена своя тренировка')
                          : t(`Completed Workout ${done}`, `Выполнена тренировка ${done}`)
                        : weekLabels[i]
                    }
                  >
                    {done ? (
                      <Icon name="check" strokeWidth={3} />
                    ) : d.kind === 'train' ? (
                      weekLabels[i]
                    ) : d.kind === 'walk' ? (
                      <Icon name="walk" />
                    ) : d.kind === 'active' ? (
                      <Icon name="sun" />
                    ) : (
                      <Icon name="moon" />
                    )}
                  </span>
                </div>
              )
            })}
          </div>
          <p className="tiny muted" style={{ marginTop: 10 }}>
            {t(
              'Three non-consecutive days a week, alternating A–B–A then B–A–B.',
              'Три несмежных дня в неделю с чередованием: A–B–A, затем B–A–B.',
            )}
          </p>
        </div>
      </section>

      <section className="stats" aria-label={t('Training summary', 'Сводка тренировок')}>
        <div className="card stat">
          <b className="num">{sessions.length}</b>
          <span>{t('Sessions', 'Тренировок')}</span>
        </div>
        <div className="card stat">
          <b className="num">
            {streak} {t('wk', 'нед.')}
          </b>
          <span>{t('3×/wk streak', 'Серия 3×/нед.')}</span>
        </div>
        <div className="card stat">
          <b className="num">
            {sessions.length ? fmtDurationL(sessions.reduce((a, s) => a + s.durationSec, 0), lang) : fmtDurationL(0, lang)}
          </b>
          <span>{t('Total time', 'Всего времени')}</span>
        </div>
      </section>

      <section className="card card-pad">
        <div className="row between">
          <div>
            <div className="eyebrow">{t('8-week progression', '8-недельная прогрессия')}</div>
            <h3 style={{ marginTop: 2 }}>
              {t(`Week ${info.planWeek} of 8 · ${phase.name}`, `Неделя ${info.planWeek} из 8 · ${phase.name}`)}
              {info.cycle > 1 ? t(` (Cycle ${info.cycle})`, ` (Цикл ${info.cycle})`) : ''}
            </h3>
          </div>
          <span className="tag tag-accent">
            {t('Wk', 'Нед.')} {info.phase.weeks}
          </span>
        </div>
        <p className="small muted" style={{ marginTop: 6 }}>
          {phase.what}
        </p>
        <div className="phase-bar" aria-label={t(`Week ${info.planWeek} of 8`, `Неделя ${info.planWeek} из 8`)}>
          {Array.from({ length: 8 }, (_, i) => {
            const wk = i + 1
            return (
              <i
                key={wk}
                data-phase={phaseForPlanWeek(wk)}
                data-current={wk === info.planWeek}
                data-past={wk < info.planWeek}
                title={t(`Week ${wk}`, `Неделя ${wk}`)}
              />
            )
          })}
        </div>
        {!settings.programStart && (
          <p className="tiny muted" style={{ marginTop: 10 }}>
            {t(`Starts automatically on your first saved workout (${todayISO()}).`, `Стартует автоматически после первой сохранённой тренировки (${todayISO()}).`)}
          </p>
        )}
        <div className="list" style={{ marginTop: 12, borderTop: '1px solid var(--line-soft)', paddingTop: 6 }}>
          {(['A', 'B'] as WorkoutId[]).map((wId) => {
            const w = WORKOUTS[wId]
            const isNext = wId === suggested
            return (
              <div className="list-item wrap" key={wId} style={{ padding: '10px 0', gap: 10 }}>
                <span className="w-badge" data-w={wId}>
                  {wId}
                </span>
                <div className="grow">
                  <div className="row" style={{ gap: 6 }}>
                    <span style={{ fontWeight: 750 }}>{t(w.name, `Тренировка ${wId}`)}</span>
                    {isNext && <span className="tag tag-accent">{t('Up next', 'Следующая')}</span>}
                  </div>
                  <div className="small muted">
                    {pluralExercises(w.slots.length, lang)} · ~{estimateMinutes(wId, info.phase.id)} {t('min', 'мин')}
                  </div>
                </div>
                <div className="row" style={{ gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ minHeight: 34, padding: '0 12px', fontSize: '0.82rem' }}
                    id={`open-preview-${wId}`}
                    onClick={() => setPreview(wId)}
                  >
                    {t('Preview', 'Состав')}
                  </button>
                  <button
                    type="button"
                    className={isNext ? 'btn btn-primary' : 'btn btn-ghost'}
                    style={{ minHeight: 34, padding: '0 14px', fontSize: '0.84rem' }}
                    id={`start-workout-${wId}`}
                    onClick={() => onStart(wId)}
                  >
                    <Icon name="play" /> {t('Start', 'Начать')}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {hints.length > 0 && (
        <section className="callout callout-band">
          <Icon name="up" />
          <div>
            <div style={{ fontWeight: 750 }}>{t('Ready to make harder', 'Пора усложнять нагрузку')}</div>
            <p className="small" style={{ marginTop: 2 }}>
              {t('You hit the top of the rep range on every set for ', 'Вы дошли до верха диапазона во всех подходах: ')}
              {hints.slice(0, 3).map((h, i) => (
                <span key={`${h.workout}-${h.slot.label}`}>
                  {i > 0 && ', '}
                  <button
                    type="button"
                    className="btn btn-quiet"
                    style={{ minHeight: 0, padding: 0, textDecoration: 'underline', fontSize: 'inherit' }}
                    onClick={() => setDetail(h.exerciseId)}
                  >
                    {getAnyExercise(h.exerciseId, lang).name}
                  </button>
                </span>
              ))}
              {hints.length > 3 ? ` +${hints.length - 3}` : ''}.{' '}
              {t('Shorten the band, slow the return, or move up a band/weight.', 'Укоротите ленту, замедлите возврат или возьмите ленту/вес тяжелее.')}
            </p>
          </div>
        </section>
      )}

      {preview && (
        <WorkoutPreview
          workout={preview}
          onClose={() => setPreview(null)}
          onStart={() => {
            const id = preview
            setPreview(null)
            onStart(id)
          }}
          onOpenExercise={setDetail}
        />
      )}
      {editingPlan && (
        <CustomPlanSheet
          initial={editingPlan === 'new' ? null : editingPlan}
          onClose={() => setEditingPlan(null)}
          onSave={(plan) => {
            savePlan(plan)
            setEditingPlan(null)
            onToast(t(`Saved "${plan.name}"`, `План «${plan.name}» сохранён`))
          }}
          onSaveAndStart={(plan) => {
            savePlan(plan)
            setEditingPlan(null)
            onStartCustom(plan)
          }}
        />
      )}
      {authModal && <AuthSheet initialMode={authModal} onClose={() => setAuthModal(null)} onSuccess={onToast} />}
      {detail !== null && <ExerciseSheet id={detail} onClose={() => setDetail(null)} />}
    </div>
  )
}
