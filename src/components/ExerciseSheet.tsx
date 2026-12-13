import { exerciseImage, getExercise } from '../data/exercises'
import { WORKOUTS, repsLabel } from '../data/program'
import { anchorNote, historyFor, lastLogFor } from '../lib/progress'
import { useStore } from '../lib/store'
import { fmtDate } from '../lib/timer'
import { bandLabel } from '../lib/types'
import { Icon } from './Icon'
import { LineChart, Sheet } from './ui'

function sentences(text: string): string[] {
  return text.split(/(?<=\.)\s+(?=[A-Z])/).filter(Boolean)
}

export function ExerciseSheet({ id, onClose }: { id: number; onClose: () => void }) {
  const { sessions, settings } = useStore()
  const ex = getExercise(id)
  const history = historyFor(sessions, id)
  const last = lastLogFor(sessions, id)
  const note = anchorNote(id, settings)

  const usedIn = (['A', 'B'] as const).flatMap((w) =>
    WORKOUTS[w].slots
      .filter((s) => s.exerciseId === id || s.swaps?.includes(id))
      .map((s) => ({ w, s, swap: s.exerciseId !== id })),
  )

  return (
    <Sheet title={ex.name} eyebrow={`#${ex.id} · ${ex.group}`} onClose={onClose} id="exercise-sheet">
      <div className="figure">
        <img src={exerciseImage(id)} alt={`${ex.name}: start and finish positions with worked muscles highlighted`} width={1200} height={982} />
      </div>

      <div className="row wrap">
        <span className="tag tag-band">
          <Icon name="band" /> {ex.bandLabel}
        </span>
        {ex.needsAnchor && (
          <span className="tag tag-info">
            <Icon name="anchor" /> Door anchor
          </span>
        )}
        {ex.isNew && <span className="tag tag-accent">New</span>}
        <span className="tag">{ex.usage}</span>
      </div>

      <dl className="kv">
        <dt>Setup</dt>
        <dd>{ex.setup}</dd>
        <dt>Focus</dt>
        <dd>{ex.focus}</dd>
      </dl>

      <section className="stack">
        <h3>How to do it</h3>
        <ol className="steps-list">
          {sentences(ex.instructions).map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      </section>

      <div className="callout callout-accent">
        <Icon name="info" />
        <span>
          <b>Tip.</b> {ex.tip}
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
          <h3>In your program</h3>
          <div className="card list">
            {usedIn.map(({ w, s, swap }) => (
              <div className="list-item" key={`${w}${s.label}`}>
                <span className="slot-label">{s.label}</span>
                <div className="grow">
                  <div style={{ fontWeight: 700 }}>
                    Workout {w}
                    {swap && <span className="muted"> · swap-in for #{s.exerciseId}</span>}
                  </div>
                  <div className="small muted">
                    {s.minSets === s.maxSets ? s.maxSets : `${s.minSets}–${s.maxSets}`} × {repsLabel(s)} · rest{' '}
                    {s.rest ? `${s.rest} s` : 'none (superset)'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="stack">
        <div className="section-head">
          <h3>Your progress</h3>
          {history.length > 0 && <span className="small muted">{history.length} sessions</span>}
        </div>
        {history.length === 0 ? (
          <p className="small muted">No sets logged yet. Your reps and bands will show up here after your first session.</p>
        ) : (
          <div className="card card-pad stack">
            {history.length > 1 && (
              <>
                <div className="tiny muted">Total reps per session</div>
                <LineChart
                  values={history.map((h) => h.totalReps)}
                  labels={history.map((h) => `${fmtDate(h.at)}: ${h.totalReps} reps`)}
                />
              </>
            )}
            {last && (
              <>
                <div className="tiny muted">Last time · {fmtDate(last.session.startedAt)}</div>
                <table className="set-table">
                  <tbody>
                    {last.log.sets
                      .filter((s) => s.done)
                      .map((s, i) => (
                        <tr key={i}>
                          <td>Set {i + 1}</td>
                          <td className="num">
                            <b>{s.reps}</b> reps · {bandLabel(s.band)}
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
