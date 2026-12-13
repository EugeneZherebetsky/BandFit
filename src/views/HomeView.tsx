import { useState } from 'react'
import { exerciseImage, getExercise } from '../data/exercises'
import { WEEK_PLAN, WORKOUTS } from '../data/program'
import { AuthSheet } from '../components/AuthSheet'
import { CustomPlanSheet } from '../components/CustomPlanSheet'
import { ExerciseSheet } from '../components/ExerciseSheet'
import { Icon } from '../components/Icon'
import { WorkoutPreview } from '../components/WorkoutPreview'
import {
  estimateCustomMinutes,
  estimateMinutes,
  nextWorkout,
  phaseForPlanWeek,
  progressHints,
  resolveExercise,
  sessionsInWeek,
  startOfWeek,
  todayISO,
  weekInfo,
  weekStreak,
} from '../lib/progress'
import { elapsedMs } from '../lib/session'
import { useStore } from '../lib/store'
import { fmtClock, fmtDuration, useNow } from '../lib/timer'
import type { CustomPlan, SessionKind, WorkoutId } from '../lib/types'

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
  const { user, authLoading, settings, sessions, customPlans, active, savePlan, deletePlan } = useStore()
  const [selected, setSelected] = useState<WorkoutId | null>(null)
  const [preview, setPreview] = useState<WorkoutId | null>(null)
  const [detail, setDetail] = useState<number | null>(null)
  const [editingPlan, setEditingPlan] = useState<CustomPlan | 'new' | null>(null)
  const [authModal, setAuthModal] = useState<'login' | 'register' | null>(null)
  const [today] = useState(() => new Date())
  const now = useNow(1000, !!active && active.pausedAt === null)

  const suggested = nextWorkout(sessions)
  const current = selected ?? suggested
  const info = weekInfo(settings.programStart, today)
  const w = WORKOUTS[current]
  const est = estimateMinutes(current, info.phase.id)

  const wkStart = startOfWeek(today)
  const thisWeek = sessionsInWeek(sessions, wkStart)
  const streak = weekStreak(sessions, 3, today)
  const hints = progressHints(sessions, settings)
  const todayDow = (today.getDay() + 6) % 7 // Mon=0 .. Sun=6

  // Which days of this week have a logged session
  const doneByDow = new Map<number, SessionKind>()
  for (const s of thisWeek) {
    const d = new Date(s.startedAt)
    doneByDow.set((d.getDay() + 6) % 7, s.workout)
  }

  // Alternate A-B-A on odd weeks, B-A-B on even weeks
  const oddWeek = info.week % 2 === 1
  const weekLabels = WEEK_PLAN.map((d, i) => {
    if (d.kind !== 'train') return d.label
    if (i === 0) return oddWeek ? 'A' : 'B'
    if (i === 2) return oddWeek ? 'B' : 'A'
    return oddWeek ? 'A' : 'B'
  })

  const previewIds = w.slots.slice(0, 6).map((slot) => resolveExercise(current, slot, settings))

  return (
    <div className="page" id="page-home">
      <header className="page-head">
        <div>
          <span className="eyebrow">
            {user ? `${user.displayName} · ` : ''}Week {info.week} · {info.phase.name} phase
          </span>
          <h1>Full-Body Band</h1>
        </div>
        <div className="seg" role="group" aria-label="Choose workout">
          {(['A', 'B'] as WorkoutId[]).map((id) => (
            <button
              key={id}
              type="button"
              id={`select-workout-${id}`}
              aria-pressed={current === id}
              onClick={() => setSelected(id)}
            >
              Workout {id}
            </button>
          ))}
        </div>
      </header>

      {!authLoading && !user && (
        <div className="card card-pad row between wrap" style={{ gap: 12 }} id="guest-banner">
          <div className="row">
            <Icon name="user" style={{ color: 'var(--accent)', flex: 'none' }} />
            <div>
              <div style={{ fontWeight: 700 }}>Sign in to keep your plans &amp; history private</div>
              <div className="tiny muted">Each account has its own workout log and custom plans synced to the server.</div>
            </div>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ minHeight: 36, padding: '0 14px', fontSize: '0.86rem' }}
              id="home-sign-in"
              onClick={() => setAuthModal('login')}
            >
              Sign in
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ minHeight: 36, padding: '0 14px', fontSize: '0.86rem' }}
              id="home-register"
              onClick={() => setAuthModal('register')}
            >
              Create account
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
                {active.planName ?? `Workout ${active.workout}`} in progress
              </div>
              <div className="small muted num">
                {fmtClock(elapsedMs(active, now) / 1000)} · {active.pausedAt ? 'Paused' : 'Tap to resume'}
              </div>
            </div>
          </div>
          <span className="btn btn-primary">
            <Icon name="play" /> Resume
          </span>
        </button>
      )}

      <section className="hero">
        <span className="eyebrow">
          {current === suggested ? 'Up next' : 'Selected'} · {w.slots.length} exercises
        </span>
        <h2>{w.name}</h2>
        <div className="hero-meta">
          <span>
            <Icon name="clock" /> ~{est} min
          </span>
          <span>
            <Icon name="band" /> {info.phase.cue}
          </span>
        </div>

        <div className="hero-strip" aria-hidden="true">
          {previewIds.map((id) => (
            <img key={id} src={exerciseImage(id)} alt="" loading="lazy" />
          ))}
        </div>

        <div className="hero-actions">
          <button type="button" className="btn btn-primary btn-lg" onClick={() => onStart(current)} id="start-workout">
            <Icon name="play" /> Start {w.name}
          </button>
          <button type="button" className="btn btn-ghost btn-lg" onClick={() => setPreview(current)} id="open-preview">
            Preview &amp; swaps
          </button>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <div className="row" style={{ gap: 8 }}>
            <h2>Custom day plans</h2>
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
            title={customPlans.length >= 10 ? 'Maximum of 10 custom plans reached' : 'Build a new custom plan'}
            onClick={() => setEditingPlan('new')}
          >
            <Icon name="plus" /> Build plan
          </button>
        </div>

        {customPlans.length >= 10 && (
          <p className="tiny muted" id="plan-limit-note">
            You’ve reached the 10-plan limit. Edit or delete a plan to create a new one.
          </p>
        )}

        {customPlans.length === 0 ? (
          <div className="card card-pad row between wrap" style={{ gap: 12 }}>
            <div>
              <div style={{ fontWeight: 700 }}>Build your own workout day</div>
              <p className="small muted">Pick any exercises, sets, reps, and rest times alongside Workout A &amp; B.</p>
            </div>
            <button type="button" className="btn btn-dark" onClick={() => setEditingPlan('new')} id="empty-new-plan">
              <Icon name="plus" /> Create plan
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
                    {plan.items.length} {plan.items.length === 1 ? 'exercise' : 'exercises'} · ~{estimateCustomMinutes(plan.items)} min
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
                    <Icon name="play" /> Start
                  </button>
                  <button
                    type="button"
                    className="btn btn-quiet btn-icon"
                    style={{ ['--h' as string]: '36px' }}
                    aria-label={`Edit ${plan.name}`}
                    onClick={() => setEditingPlan(plan)}
                  >
                    <Icon name="edit" />
                  </button>
                  <button
                    type="button"
                    className="btn btn-quiet btn-icon"
                    style={{ ['--h' as string]: '36px', color: 'var(--danger)' }}
                    aria-label={`Delete ${plan.name}`}
                    onClick={() => {
                      if (window.confirm(`Delete custom plan "${plan.name}"?`)) {
                        deletePlan(plan.id)
                        onToast('Plan deleted')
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
          <h2>This week</h2>
          <span className="small muted num">{thisWeek.length} / 3 sessions</span>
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
                  <span>{d.day}</span>
                  <span className="day-dot" title={done ? `Completed ${done === 'Custom' ? 'custom workout' : `Workout ${done}`}` : weekLabels[i]}>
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
            Three non-consecutive days a week, alternating A–B–A then B–A–B.
          </p>
        </div>
      </section>

      <section className="stats" aria-label="Training summary">
        <div className="card stat">
          <b className="num">{sessions.length}</b>
          <span>Sessions</span>
        </div>
        <div className="card stat">
          <b className="num">{streak} wk</b>
          <span>3×/wk streak</span>
        </div>
        <div className="card stat">
          <b className="num">
            {sessions.length ? fmtDuration(sessions.reduce((a, s) => a + s.durationSec, 0)) : '0 min'}
          </b>
          <span>Total time</span>
        </div>
      </section>

      <section className="card card-pad">
        <div className="row between">
          <div>
            <div className="eyebrow">8-week progression</div>
            <h3 style={{ marginTop: 2 }}>
              Week {info.planWeek} of 8 · {info.phase.name}
              {info.cycle > 1 ? ` (Cycle ${info.cycle})` : ''}
            </h3>
          </div>
          <span className="tag tag-accent">Wk {info.phase.weeks}</span>
        </div>
        <p className="small muted" style={{ marginTop: 6 }}>
          {info.phase.what}
        </p>
        <div className="phase-bar" aria-label={`Week ${info.planWeek} of 8`}>
          {Array.from({ length: 8 }, (_, i) => {
            const wk = i + 1
            return (
              <i
                key={wk}
                data-phase={phaseForPlanWeek(wk)}
                data-current={wk === info.planWeek}
                data-past={wk < info.planWeek}
                title={`Week ${wk}`}
              />
            )
          })}
        </div>
        {!settings.programStart && (
          <p className="tiny muted" style={{ marginTop: 10 }}>
            Starts automatically on your first saved workout ({todayISO()}).
          </p>
        )}
      </section>

      {hints.length > 0 && (
        <section className="callout callout-band">
          <Icon name="up" />
          <div>
            <div style={{ fontWeight: 750 }}>Ready to make harder</div>
            <p className="small" style={{ marginTop: 2 }}>
              You hit the top of the rep range on every set for{' '}
              {hints.slice(0, 3).map((h, i) => (
                <span key={`${h.workout}-${h.slot.label}`}>
                  {i > 0 && ', '}
                  <button
                    type="button"
                    className="btn btn-quiet"
                    style={{ minHeight: 0, padding: 0, textDecoration: 'underline', fontSize: 'inherit' }}
                    onClick={() => setDetail(h.exerciseId)}
                  >
                    {getExercise(h.exerciseId).name}
                  </button>
                </span>
              ))}
              {hints.length > 3 ? ` +${hints.length - 3} more` : ''}. Shorten the band, slow the return, or move up a band.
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
            onToast(`Saved "${plan.name}"`)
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
