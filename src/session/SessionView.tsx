import { useCallback, useState } from 'react'
import { exerciseImage, getExercise } from '../data/exercises'
import { COOL_DOWN, SAFETY, WARM_UP, repsLabel, toBlocks } from '../data/program'
import { ExerciseSheet } from '../components/ExerciseSheet'
import { Icon } from '../components/Icon'
import { BandPicker, Stepper, Switch } from '../components/ui'
import { anchorNote, hitTopOfRange, lastLogFor, weekInfo } from '../lib/progress'
import { elapsedMs, nextOpenStep, toSession } from '../lib/session'
import type { ActiveSession, Stage } from '../lib/session'
import { useStore } from '../lib/store'
import { fmtClock, fmtDuration, sounds, useNow, useWakeLock } from '../lib/timer'
import { bandLabel, formatLoad } from '../lib/types'
import type { BandLevel, Session, Settings, WeightUnit } from '../lib/types'
import { RestScreen } from './RestScreen'
import { Routine } from './Routine'
import { SessionOverview } from './SessionOverview'

const STAGE_TITLES: Record<Stage, string> = {
  safety: 'Before you start',
  warmup: 'Warm-up',
  main: '',
  cooldown: 'Cool-down',
  finish: 'Done',
}

export function SessionView({ onMinimize }: { onMinimize: () => void }) {
  const { active, setActive, settings, sessions, saveSession, updateSettings } = useStore()
  const [overview, setOverview] = useState(false)
  const [detail, setDetail] = useState<number | null>(null)
  const now = useNow(250, !!active && active.pausedAt === null && active.stage !== 'finish')
  useWakeLock(settings.keepAwake && !!active)

  const update = useCallback(
    (fn: (s: ActiveSession) => void) =>
      setActive((prev) => {
        if (!prev) return prev
        const next = structuredClone(prev)
        fn(next)
        return next
      }),
    [setActive],
  )

  const skipRest = useCallback(() => update((s) => void (s.rest = null)), [update])

  if (!active) return null
  const s = active
  const paused = s.pausedAt !== null
  const totalSets = s.queue.length
  const doneSetsCount = s.exercises.reduce((a, e) => a + e.sets.filter((x) => x.done).length, 0)
  const progress =
    s.stage === 'finish' ? 1 : s.stage === 'cooldown' ? 0.95 : s.stage === 'main' ? 0.08 + 0.85 * (doneSetsCount / Math.max(1, totalSets)) : s.stage === 'warmup' ? 0.04 : 0
  const info = weekInfo(settings.programStart, new Date(s.startedAt))

  const togglePause = () =>
    update((x) => {
      const t = Date.now()
      if (x.pausedAt === null) {
        x.pausedAt = t
        if (x.rest && x.rest.pausedRemaining === null) x.rest.pausedRemaining = Math.max(0, x.rest.endsAt - t)
      } else {
        x.pausedMs += t - x.pausedAt
        x.pausedAt = null
        if (x.rest && x.rest.pausedRemaining !== null) {
          x.rest.endsAt = t + x.rest.pausedRemaining
          x.rest.pausedRemaining = null
        }
      }
    })

  const goStage = (stage: Stage) =>
    update((x) => {
      if (stage === 'finish' && x.pausedAt === null) x.pausedAt = Date.now()
      x.stage = stage
      x.rest = null
      if (stage === 'main') {
        const n = nextOpenStep(x, 0)
        x.cursor = n === -1 ? 0 : n
      }
    })

  const finishAndSave = () => {
    const t = Date.now()
    saveSession(toSession(s, t))
    setActive(null)
  }

  const discard = () => {
    if (window.confirm('Discard this workout? Nothing will be saved.')) setActive(null)
  }

  /* ---------- Main stage helpers ---------- */
  const step = s.queue[s.cursor]
  const completeSet = () =>
    update((x) => {
      const st = x.queue[x.cursor]
      const log = x.exercises[st.ex]
      const set = log.sets[st.set]
      set.done = true
      // Carry the band or weight choice forward to the remaining sets of this exercise.
      for (let j = st.set + 1; j < log.sets.length; j++) {
        if (!log.sets[j].done) {
          log.sets[j].band = set.band
          log.sets[j].weight = set.weight
          log.sets[j].weightUnit = set.weightUnit
        }
      }
      const next = nextOpenStep(x, x.cursor + 1)
      if (next === -1) {
        x.stage = 'cooldown'
        x.rest = null
        if (settings.sound) sounds.finish()
        return
      }
      const restSec = x.slots[st.ex].rest > 0 ? Math.max(10, x.slots[st.ex].rest + settings.restOffset) : 0
      x.cursor = next
      x.rest = restSec ? { endsAt: Date.now() + restSec * 1000, total: restSec, pausedRemaining: null } : null
      if (settings.sound && !restSec) sounds.tick()
    })

  const skipSet = () =>
    update((x) => {
      const next = nextOpenStep(x, x.cursor + 1)
      if (next === -1 || next === x.cursor) x.stage = 'cooldown'
      else x.cursor = next
    })

  const setField = (patch: { reps?: number; band?: BandLevel; weight?: number | undefined; weightUnit?: WeightUnit }) =>
    update((x) => {
      const st = x.queue[x.cursor]
      Object.assign(x.exercises[st.ex].sets[st.set], patch)
    })

  const jumpTo = (exIndex: number) => {
    update((x) => {
      const firstOpen = x.queue.findIndex((q) => q.ex === exIndex && !x.exercises[q.ex].sets[q.set].done)
      const first = firstOpen === -1 ? x.queue.findIndex((q) => q.ex === exIndex) : firstOpen
      if (firstOpen === -1) {
        // Everything done here: reopen a new set so it can be repeated.
        const log = x.exercises[exIndex]
        log.sets.push({ ...log.sets[log.sets.length - 1], done: false })
        const lastIdx = x.queue.reduce((acc, q, i) => (q.ex === exIndex ? i : acc), -1)
        x.queue.splice(lastIdx + 1, 0, { ex: exIndex, set: log.sets.length - 1 })
        x.cursor = lastIdx + 1
      } else x.cursor = first
      x.stage = 'main'
      x.rest = null
    })
    setOverview(false)
  }

  const addSet = (exIndex: number) =>
    update((x) => {
      const log = x.exercises[exIndex]
      log.sets.push({ ...log.sets[log.sets.length - 1], done: false })
      const lastIdx = x.queue.reduce((acc, q, i) => (q.ex === exIndex ? i : acc), -1)
      x.queue.splice(lastIdx + 1, 0, { ex: exIndex, set: log.sets.length - 1 })
      if (x.cursor > lastIdx) x.cursor++
    })

  const toggleSet = (exIndex: number, setIndex: number) =>
    update((x) => {
      const set = x.exercises[exIndex].sets[setIndex]
      set.done = !set.done
    })

  /* ---------- Render ---------- */
  const elapsed = elapsedMs(s, now) / 1000

  return (
    <div className="session" id="session">
      <header className="session-top">
        <button type="button" className="btn btn-quiet btn-icon" onClick={onMinimize} aria-label="Minimize workout" id="session-minimize" title="Back to app (workout keeps running)">
          <Icon name="left" />
        </button>
        <div className="session-clock">
          <span className="eyebrow">
            {s.planName ?? `Workout ${s.workout}`}
            {STAGE_TITLES[s.stage] ? ` · ${STAGE_TITLES[s.stage]}` : ''}
          </span>
          <b className="num" id="session-elapsed">
            {fmtClock(elapsed)}
          </b>
        </div>
        {s.stage !== 'finish' && (
          <button type="button" className="btn btn-quiet btn-icon" onClick={togglePause} aria-label={paused ? 'Resume' : 'Pause'} id="session-pause">
            <Icon name={paused ? 'play' : 'pause'} />
          </button>
        )}
        <button type="button" className="btn btn-quiet btn-icon" onClick={() => setOverview(true)} aria-label="Workout overview" id="session-overview-btn">
          <Icon name="list" />
        </button>
      </header>
      <div className="session-progress">
        <i style={{ width: `${progress * 100}%` }} />
      </div>

      {paused && s.stage !== 'finish' && (
        <div className="callout callout-warn" style={{ borderRadius: 0, border: 0, justifyContent: 'center' }}>
          <Icon name="pause" />
          <span>
            Paused. <button type="button" className="btn btn-quiet" style={{ minHeight: 0, padding: '0 6px', textDecoration: 'underline' }} onClick={togglePause}>Resume</button>
          </span>
        </div>
      )}

      <div className="session-body">
        <div className="session-inner">
          {s.stage === 'safety' && (
            <>
              <div className="set-title">
                <span className="eyebrow">Quick safety check</span>
                <h1>Ready your band</h1>
              </div>
              <div className="card list">
                {SAFETY.map((rule) => (
                  <div className="list-item" key={rule.title} style={{ alignItems: 'flex-start' }}>
                    <Icon name="shield" style={{ color: 'var(--band)', flex: 'none', marginTop: 2 }} />
                    <div>
                      <div style={{ fontWeight: 700 }}>{rule.title}</div>
                      <div className="small muted">{rule.text}</div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="callout callout-warn">
                <Icon name="alert" />
                <span>A burning feeling in the muscle is normal. Sharp or joint pain is not: stop that exercise and use a swap-in.</span>
              </div>
              <label className="row between card card-pad" htmlFor="safety-toggle">
                <span className="small">Show this check before every workout</span>
                <Switch id="safety-toggle" checked={settings.showSafetyCheck} onChange={(v) => updateSettings({ showSafetyCheck: v })} label="Show safety check" />
              </label>
            </>
          )}

          {s.stage === 'warmup' && (
            <>
              <div className="set-title">
                <span className="eyebrow">5 minutes</span>
                <h1>Warm-up</h1>
                <p className="muted small">Tick off each move. Timed moves have a built-in timer.</p>
              </div>
              <Routine
                items={WARM_UP}
                checked={s.warmup}
                idPrefix="warmup"
                onToggle={(i, v) => update((x) => void (x.warmup[i] = v))}
                onOpenExercise={setDetail}
              />
              {s.exercises[0] && (
                <p className="small muted">
                  Last move: one light set of <b>{getExercise(s.exercises[0].exerciseId).name}</b>, your first exercise.
                </p>
              )}
            </>
          )}

          {s.stage === 'main' && step && (
            <MainStep
              s={s}
              sessions={sessions}
              settings={settings}
              onOpen={setDetail}
              onField={setField}
              phaseCue={info.phase.id === 'push' ? info.phase.cue : info.phase.id === 'recover' ? info.phase.cue : null}
            />
          )}

          {s.stage === 'cooldown' && (
            <>
              <div className="set-title">
                <span className="eyebrow">5 minutes</span>
                <h1>Cool-down</h1>
                <p className="muted small">Ease into each stretch until you feel mild tension. It should never feel painful.</p>
              </div>
              <Routine
                items={COOL_DOWN}
                checked={s.cooldown}
                idPrefix="cooldown"
                onToggle={(i, v) => update((x) => void (x.cooldown[i] = v))}
                onOpenExercise={setDetail}
              />
            </>
          )}

          {s.stage === 'finish' && (
            <FinishSummary
              s={s}
              now={now}
              doneSetsCount={doneSetsCount}
              totalSets={totalSets}
              effort={s.effort}
              setEffort={(n) => update((x) => void (x.effort = n))}
              notes={s.notes ?? ''}
              setNotes={(v) => update((x) => void (x.notes = v))}
            />
          )}
        </div>
      </div>

      <footer className="session-foot">
        <div className="session-foot-inner">
          {s.stage === 'safety' && (
            <button type="button" className="btn btn-primary btn-lg btn-block" onClick={() => goStage('warmup')} id="safety-continue">
              I’m ready <Icon name="right" />
            </button>
          )}
          {s.stage === 'warmup' && (
            <>
              <button type="button" className="btn btn-ghost btn-lg" onClick={() => goStage('main')} id="warmup-skip">
                Skip
              </button>
              <button type="button" className="btn btn-primary btn-lg grow" onClick={() => goStage('main')} id="warmup-done">
                Start workout <Icon name="right" />
              </button>
            </>
          )}
          {s.stage === 'main' && step && (
            <>
              <button type="button" className="btn btn-ghost btn-lg" onClick={skipSet} id="set-skip">
                Skip
              </button>
              <button type="button" className="btn btn-primary btn-lg grow" onClick={completeSet} id="set-complete">
                <Icon name="check" strokeWidth={3} /> Set done
              </button>
            </>
          )}
          {s.stage === 'cooldown' && (
            <>
              <button type="button" className="btn btn-ghost btn-lg" onClick={() => goStage('main')} id="cooldown-back">
                Back
              </button>
              <button type="button" className="btn btn-primary btn-lg grow" onClick={() => goStage('finish')} id="cooldown-done">
                Finish workout <Icon name="right" />
              </button>
            </>
          )}
          {s.stage === 'finish' && (
            <>
              <button type="button" className="btn btn-danger btn-lg" onClick={discard} id="finish-discard">
                Discard
              </button>
              <button type="button" className="btn btn-primary btn-lg grow" onClick={finishAndSave} id="finish-save">
                Save workout
              </button>
            </>
          )}
        </div>
      </footer>

      {s.stage === 'main' && s.rest && (
        <RestScreen
          session={s}
          now={now}
          onSkip={skipRest}
          onTogglePause={() =>
            update((x) => {
              if (!x.rest) return
              if (x.rest.pausedRemaining === null) x.rest.pausedRemaining = Math.max(0, x.rest.endsAt - Date.now())
              else {
                x.rest.endsAt = Date.now() + x.rest.pausedRemaining
                x.rest.pausedRemaining = null
              }
            })
          }
          onAdjust={(d) =>
            update((x) => {
              if (!x.rest) return
              if (x.rest.pausedRemaining !== null) x.rest.pausedRemaining = Math.max(0, x.rest.pausedRemaining + d * 1000)
              else x.rest.endsAt = Math.max(Date.now(), x.rest.endsAt + d * 1000)
              x.rest.total = Math.max(1, x.rest.total + d)
            })
          }
        />
      )}

      {overview && (
        <SessionOverview
          session={s}
          onClose={() => setOverview(false)}
          onJump={jumpTo}
          onToggleSet={toggleSet}
          onAddSet={addSet}
          onEnd={() => {
            goStage('cooldown')
            setOverview(false)
          }}
        />
      )}
      {detail !== null && <ExerciseSheet id={detail} onClose={() => setDetail(null)} />}
    </div>
  )
}

function MainStep({
  s,
  sessions,
  settings,
  onOpen,
  onField,
  phaseCue,
}: {
  s: ActiveSession
  sessions: Session[]
  settings: Settings
  onOpen: (id: number) => void
  onField: (p: { reps?: number; band?: BandLevel; weight?: number | undefined; weightUnit?: WeightUnit }) => void
  phaseCue: string | null
}) {
  const st = s.queue[s.cursor]
  const slot = s.slots[st.ex]
  const log = s.exercises[st.ex]
  const set = log.sets[st.set]
  const ex = getExercise(log.exerciseId)
  const block = toBlocks(s.slots).find((b) => b.some((x) => x.label === slot.label)) ?? [slot]
  const last = lastLogFor(sessions, ex.id)
  const maxed = last ? hitTopOfRange(last.log, slot.repMax) : false
  const note = anchorNote(ex.id, settings)
  const restLabel = slot.rest ? `${Math.max(10, slot.rest + settings.restOffset)} s` : 'Straight on'
  const unit = slot.per ? `reps / ${slot.per}` : 'reps'
  const usingWeight = typeof set.weight === 'number' && set.weight > 0
  const weightUnit = set.weightUnit ?? settings.weightUnit
  const weightStep = weightUnit === 'kg' ? 2.5 : 5

  return (
    <>
      <button type="button" className="figure set-figure" style={{ padding: 0, cursor: 'zoom-in' }} onClick={() => onOpen(ex.id)} id="set-figure" aria-label={`How to do ${ex.name}`}>
        <img src={exerciseImage(ex.id)} alt="" width={1200} height={982} />
        {block.length > 1 && <span className="tag tag-accent">Superset {block.map((b) => b.label).join(' + ')}</span>}
      </button>

      <div className="set-title">
        <div className="row between">
          <span className="eyebrow">
            {slot.label} · {slot.target}
          </span>
          <div className="set-dots" aria-label={`Set ${st.set + 1} of ${log.sets.length}`}>
            {log.sets.map((x, j) => (
              <i key={j} data-state={j === st.set ? 'current' : x.done ? 'done' : 'todo'} />
            ))}
          </div>
        </div>
        <h1>{ex.name}</h1>
        <p className="muted small">
          Set {st.set + 1} of {log.sets.length} · {ex.setup}
        </p>
      </div>

      <div className="target">
        <div>
          <span className="tiny muted">Target</span>
          <b className="num">{repsLabel(slot)}</b>
        </div>
        <div>
          <span className="tiny muted">Rest after</span>
          <b className="num">{restLabel}</b>
        </div>
      </div>

      {maxed && (
        <div className="callout callout-band">
          <Icon name="up" />
          <span>
            <b>Level up.</b> You hit {slot.repMax} on every set last time. Make it harder: stand wider, slow the return, or go up a band/weight.
          </span>
        </div>
      )}
      {phaseCue && (
        <div className="callout callout-info">
          <Icon name="info" />
          <span>{phaseCue}</span>
        </div>
      )}
      {note && (
        <div className="callout callout-info">
          <Icon name="anchor" />
          <span>{note}</span>
        </div>
      )}

      <div className="stack">
        <div className="row between">
          <span className="label">Reps done</span>
          {last && (
            <span className="tiny muted">
              Last: {last.log.sets.filter((x) => x.done).map((x) => x.reps).join(', ')} · {formatLoad(last.log.sets[0])}
            </span>
          )}
        </div>
        <Stepper value={set.reps} onChange={(v) => onField({ reps: v })} unit={unit} />
      </div>

      <div className="stack">
        <div className="row between wrap" style={{ gap: 8 }}>
          <div className="seg" role="group" aria-label="Resistance or weight">
            <button
              type="button"
              id="load-mode-band"
              style={{ padding: '5px 12px', fontSize: '0.82rem' }}
              aria-pressed={!usingWeight}
              onClick={() => onField({ weight: undefined })}
            >
              Band
            </button>
            <button
              type="button"
              id="load-mode-weight"
              style={{ padding: '5px 12px', fontSize: '0.82rem' }}
              aria-pressed={usingWeight}
              onClick={() => onField({ weight: set.weight && set.weight > 0 ? set.weight : 10, weightUnit })}
            >
              Weight
            </button>
          </div>
          <span className="tiny muted">
            {usingWeight ? formatLoad(set) : `${bandLabel(set.band)} · suggested ${ex.bandLabel}`}
          </span>
        </div>

        {usingWeight ? (
          <div className="stepper">
            <button
              type="button"
              id="weight-minus"
              aria-label="Less weight"
              onClick={() => onField({ weight: Math.max(0.5, Math.round(((set.weight ?? 10) - weightStep) * 10) / 10), weightUnit })}
            >
              <Icon name="minus" />
            </button>
            <div className="row" style={{ gap: 6 }}>
              <input
                type="number"
                id="weight-input"
                min={0.5}
                max={1000}
                step={0.5}
                className="input num"
                style={{ width: 92, textAlign: 'center', fontSize: '1.35rem', fontWeight: 800, padding: '6px 8px' }}
                aria-label="Weight value"
                value={set.weight ?? 10}
                onChange={(e) => onField({ weight: Math.max(0.5, Number(e.target.value) || 0.5), weightUnit })}
              />
              <button
                type="button"
                className="btn btn-ghost"
                id="weight-unit-toggle"
                style={{ minHeight: 40, padding: '0 12px', fontSize: '0.85rem' }}
                onClick={() => onField({ weightUnit: weightUnit === 'kg' ? 'lb' : 'kg' })}
              >
                {weightUnit}
              </button>
            </div>
            <button
              type="button"
              id="weight-plus"
              aria-label="More weight"
              onClick={() => onField({ weight: Math.min(1000, Math.round(((set.weight ?? 10) + weightStep) * 10) / 10), weightUnit })}
            >
              <Icon name="plus" />
            </button>
          </div>
        ) : (
          <BandPicker value={set.band} onChange={(b) => onField({ band: b, weight: undefined })} />
        )}
      </div>

      <div className="callout">
        <Icon name="info" />
        <span>{ex.tip}</span>
      </div>
    </>
  )
}

function FinishSummary({
  s,
  now,
  doneSetsCount,
  totalSets,
  effort,
  setEffort,
  notes,
  setNotes,
}: {
  s: ActiveSession
  now: number
  doneSetsCount: number
  totalSets: number
  effort?: number
  setEffort: (n: number) => void
  notes: string
  setNotes: (v: string) => void
}) {
  const reps = s.exercises.reduce((a, e) => a + e.sets.filter((x) => x.done).reduce((b, x) => b + x.reps, 0), 0)
  const levelUps = s.exercises
    .map((e, i) => ({ e, slot: s.slots[i] }))
    .filter(({ e, slot }) => hitTopOfRange(e, slot.repMax))
  return (
    <>
      <div className="finish-hero">
        <div className="finish-badge">
          <Icon name="trophy" />
        </div>
        <h1>{s.planName ?? `Workout ${s.workout}`} complete</h1>
        <p className="muted" style={{ marginTop: 6 }}>
          Week {s.week} · {new Date(s.startedAt).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
        </p>
      </div>
      <div className="stats">
        <div className="card stat">
          <b className="num">{fmtDuration(elapsedMs(s, now) / 1000)}</b>
          <span>Time</span>
        </div>
        <div className="card stat">
          <b className="num">
            {doneSetsCount}/{totalSets}
          </b>
          <span>Sets</span>
        </div>
        <div className="card stat">
          <b className="num">{reps}</b>
          <span>Reps</span>
        </div>
      </div>
      {levelUps.length > 0 && (
        <div className="callout callout-band">
          <Icon name="up" />
          <span>
            <b>Ready to progress:</b> {levelUps.map(({ e }) => getExercise(e.exerciseId).name).join(', ')}. You hit the top of the range on every set. Make
            these harder next time.
          </span>
        </div>
      )}
      <div className="stack">
        <span className="label">How hard was it? (1 easy · 10 max)</span>
        <div className="effort" role="group" aria-label="Effort">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <button type="button" key={n} aria-pressed={effort === n} onClick={() => setEffort(n)} id={`effort-${n}`}>
              {n}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <label htmlFor="finish-notes">Notes</label>
        <textarea id="finish-notes" className="input" placeholder="How did it feel? Anything to change next time?" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
    </>
  )
}
