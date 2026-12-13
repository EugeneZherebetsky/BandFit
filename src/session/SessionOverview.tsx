import { getExercise } from '../data/exercises'
import { repsLabel, toBlocks } from '../data/program'
import { Icon } from '../components/Icon'
import { Sheet } from '../components/ui'
import type { ActiveSession } from '../lib/session'
import { bandLabel } from '../lib/types'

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
  const current = session.stage === 'main' ? session.queue[session.cursor] : undefined
  return (
    <Sheet title="Workout overview" eyebrow={session.planName ?? `Workout ${session.workout}`} onClose={onClose} id="session-overview">
      {toBlocks(session.slots).map((block) => (
        <div className={`card list ${block.length > 1 ? 'superset-rail' : ''}`} key={block[0].label}>
          {block.map((slot) => {
            const i = session.slots.indexOf(slot)
            const log = session.exercises[i]
            const ex = getExercise(log.exerciseId)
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
                      {doneCount}/{log.sets.length} sets · {repsLabel(slot)} reps
                    </div>
                  </button>
                  <button type="button" className="btn btn-quiet btn-icon" onClick={() => onAddSet(i)} aria-label="Add a set" title="Add a set" id={`overview-add-${slot.label}`}>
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
                      title={s.done ? 'Mark as not done' : 'Mark as done'}
                    >
                      {s.done && <Icon name="check" />}
                      {s.reps} · {bandLabel(s.band)}
                    </button>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      ))}
      <p className="tiny muted">Tap an exercise to jump to it. Tap a set to mark it done or not done. Use + for an extra set.</p>
      <button type="button" className="btn btn-dark btn-block" onClick={onEnd} id="overview-end">
        Go to cool-down and finish
      </button>
    </Sheet>
  )
}
