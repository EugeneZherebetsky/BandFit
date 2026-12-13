import { useMemo, useState } from 'react'
import { getExercise } from '../data/exercises'
import { ExerciseSheet } from '../components/ExerciseSheet'
import { Icon } from '../components/Icon'
import { Sheet } from '../components/ui'
import { doneSets, totalReps } from '../lib/progress'
import { useStore } from '../lib/store'
import { fmtDate, fmtDuration } from '../lib/timer'
import { bandLabel } from '../lib/types'
import type { Session } from '../lib/types'

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

export function HistoryView() {
  const { sessions, deleteSession } = useStore()
  const [today] = useState(() => new Date())
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1))
  const [open, setOpen] = useState<Session | null>(null)
  const [detailEx, setDetailEx] = useState<number | null>(null)

  const byDay = useMemo(() => {
    const map = new Map<string, Session[]>()
    for (const s of sessions) {
      const k = dayKey(new Date(s.startedAt))
      const list = map.get(k) ?? []
      list.push(s)
      map.set(k, list)
    }
    return map
  }, [sessions])

  const cells = useMemo(() => {
    const y = month.getFullYear()
    const m = month.getMonth()
    const first = new Date(y, m, 1)
    const offset = (first.getDay() + 6) % 7 // Mon=0
    const start = new Date(y, m, 1 - offset)
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
      return { date: d, out: d.getMonth() !== m }
    })
  }, [month])

  const todayK = dayKey(today)
  const recent = useMemo(() => [...sessions].reverse(), [sessions])

  const shiftMonth = (delta: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + delta, 1))

  return (
    <div className="page" id="page-history">
      <header className="page-head">
        <div>
          <span className="eyebrow">Training log</span>
          <h1>History</h1>
        </div>
      </header>

      <section className="card card-pad stack">
        <div className="row between">
          <button type="button" className="btn btn-quiet btn-icon" onClick={() => shiftMonth(-1)} aria-label="Previous month" id="cal-prev">
            <Icon name="left" />
          </button>
          <h3>{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h3>
          <button type="button" className="btn btn-quiet btn-icon" onClick={() => shiftMonth(1)} aria-label="Next month" id="cal-next">
            <Icon name="right" />
          </button>
        </div>

        <div className="cal" role="grid" aria-label="Workout calendar">
          {DOW.map((d) => (
            <div className="cal-dow" key={d}>
              {d}
            </div>
          ))}
          {cells.map(({ date, out }) => {
            const k = dayKey(date)
            const list = byDay.get(k)
            const last = list?.[list.length - 1]
            return (
              <button
                key={k}
                type="button"
                className="cal-day"
                data-out={out}
                data-today={k === todayK}
                data-w={last?.workout}
                disabled={!last}
                onClick={() => last && setOpen(last)}
                title={last ? `${last.planName ?? `Workout ${last.workout}`} · ${fmtDuration(last.durationSec)}` : undefined}
              >
                {date.getDate()}
              </button>
            )
          })}
        </div>

        <div className="legend">
          <span>
            <i style={{ background: 'var(--accent)' }} />
            Workout A
          </span>
          <span>
            <i style={{ background: 'var(--info)' }} />
            Workout B
          </span>
          <span>
            <i style={{ background: 'var(--band)' }} />
            Custom
          </span>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Completed sessions</h2>
          <span className="small muted num">{sessions.length} total</span>
        </div>

        {recent.length === 0 ? (
          <div className="card empty">
            <Icon name="calendar" />
            <p>No workouts logged yet. Finish a session and it will appear here.</p>
          </div>
        ) : (
          <div className="card list">
            {recent.map((s) => (
              <button type="button" className="list-item" key={s.id} onClick={() => setOpen(s)} id={`history-${s.id}`}>
                <span className="w-badge" data-w={s.workout}>
                  {s.workout === 'Custom' ? (s.planName?.slice(0, 1).toUpperCase() ?? 'C') : s.workout}
                </span>
                <div className="grow">
                  <div style={{ fontWeight: 750 }}>
                    {s.planName ?? `Workout ${s.workout}`} <span className="small muted">· Week {s.week}</span>
                  </div>
                  <div className="small muted">
                    {fmtDate(s.startedAt)} · {fmtDuration(s.durationSec)} · {doneSets(s)} {doneSets(s) === 1 ? 'set' : 'sets'} · {totalReps(s)}{' '}
                    {totalReps(s) === 1 ? 'rep' : 'reps'}
                  </div>
                </div>
                {s.effort !== undefined && <span className="tag">RPE {s.effort}</span>}
                <Icon name="right" style={{ color: 'var(--ink-3)' }} />
              </button>
            ))}
          </div>
        )}
      </section>

      {open && (
        <Sheet
          title={open.planName ?? `Workout ${open.workout}`}
          eyebrow={`Week ${open.week} · ${fmtDate(open.startedAt, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}`}
          onClose={() => setOpen(null)}
          id="session-detail"
        >
          <div className="stats">
            <div className="card stat">
              <b className="num">{fmtDuration(open.durationSec)}</b>
              <span>Time</span>
            </div>
            <div className="card stat">
              <b className="num">{doneSets(open)}</b>
              <span>Sets</span>
            </div>
            <div className="card stat">
              <b className="num">{totalReps(open)}</b>
              <span>Reps</span>
            </div>
          </div>

          <div className="row wrap">
            {open.warmupDone && <span className="tag tag-band">Warm-up done</span>}
            {open.cooldownDone && <span className="tag tag-band">Cool-down done</span>}
            {open.effort !== undefined && <span className="tag">Effort {open.effort}/10</span>}
          </div>

          {open.notes && (
            <div className="callout">
              <Icon name="edit" />
              <span>{open.notes}</span>
            </div>
          )}

          <div className="card list">
            {open.exercises.map((e) => {
              const ex = getExercise(e.exerciseId)
              const done = e.sets.filter((x) => x.done)
              return (
                <button
                  type="button"
                  className="list-item"
                  key={`${e.slotId}-${e.exerciseId}`}
                  onClick={() => setDetailEx(e.exerciseId)}
                  style={{ alignItems: 'flex-start' }}
                >
                  <span className="slot-label">{e.slotId}</span>
                  <div className="grow">
                    <div style={{ fontWeight: 700 }}>{ex.name}</div>
                    {done.length === 0 ? (
                      <div className="tiny muted">Skipped</div>
                    ) : (
                      <div className="small muted num">
                        {done.map((x) => `${x.reps} (${bandLabel(x.band)})`).join(' · ')}
                      </div>
                    )}
                  </div>
                </button>
              )
            })}
          </div>

          <button
            type="button"
            className="btn btn-danger btn-block"
            id="delete-session"
            onClick={() => {
              if (window.confirm('Delete this session from your history?')) {
                deleteSession(open.id)
                setOpen(null)
              }
            }}
          >
            <Icon name="trash" /> Delete session
          </button>
        </Sheet>
      )}
      {detailEx !== null && <ExerciseSheet id={detailEx} onClose={() => setDetailEx(null)} />}
    </div>
  )
}
