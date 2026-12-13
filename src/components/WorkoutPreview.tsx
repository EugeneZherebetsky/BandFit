import { exerciseImage, getExercise } from '../data/exercises'
import { COOL_DOWN, WARM_UP, WORKOUTS, repsLabel, slotKey, toBlocks } from '../data/program'
import { anchorNote, estimateMinutes, resolveExercise, setsFor, weekInfo } from '../lib/progress'
import { useStore } from '../lib/store'
import type { WorkoutId } from '../lib/types'
import { Icon } from './Icon'
import { Sheet } from './ui'

export function WorkoutPreview({
  workout,
  onClose,
  onStart,
  onOpenExercise,
}: {
  workout: WorkoutId
  onClose: () => void
  onStart: () => void
  onOpenExercise: (id: number) => void
}) {
  const { settings, updateSettings } = useStore()
  const info = weekInfo(settings.programStart)
  const w = WORKOUTS[workout]

  const setSwap = (key: string, id: number) => updateSettings({ swaps: { ...settings.swaps, [key]: id } })

  return (
    <Sheet
      title={w.name}
      eyebrow={`Week ${info.week} · ${info.phase.name} · ~${estimateMinutes(workout, info.phase.id)} min`}
      onClose={onClose}
      id="workout-preview"
    >
      <div className="callout callout-info">
        <Icon name="info" />
        <span>
          <b>{info.phase.name} phase.</b> {info.phase.what}
        </span>
      </div>

      <section className="stack">
        <div className="section-head">
          <h3>Warm-up · 5 min</h3>
          <span className="small muted">{WARM_UP.length} moves</span>
        </div>
        <p className="small muted">{WARM_UP.map((x) => x.name).join(' · ')}</p>
      </section>

      <section className="stack">
        <h3>Main workout</h3>
        <div className="stack" style={{ gap: 10 }}>
          {toBlocks(w.slots).map((block) => (
            <div className={`card list ${block.length > 1 ? 'superset-rail' : ''}`} key={block[0].label}>
              {block.length > 1 && (
                <div className="list-item" style={{ paddingBottom: 0 }}>
                  <span className="tag tag-accent">Superset</span>
                  <span className="tiny muted">One set of each back-to-back, then rest</span>
                </div>
              )}
              {block.map((slot) => {
                const key = slotKey(workout, slot)
                const id = resolveExercise(workout, slot, settings)
                const ex = getExercise(id)
                const note = anchorNote(id, settings)
                const options = slot.swaps ? [slot.exerciseId, ...slot.swaps] : null
                return (
                  <div className="list-item" key={slot.label} style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
                    <span className="slot-label">{slot.label}</span>
                    <button
                      type="button"
                      className="grow"
                      style={{ border: 0, background: 'none', padding: 0, textAlign: 'left' }}
                      onClick={() => onOpenExercise(id)}
                      id={`preview-ex-${workout}-${slot.label}`}
                    >
                      <div style={{ fontWeight: 700 }}>{ex.name}</div>
                      <div className="small muted">
                        {setsFor(slot, info.phase.id)} × {repsLabel(slot)} · {slot.rest ? `rest ${slot.rest + settings.restOffset} s` : 'no rest'} ·{' '}
                        {slot.target}
                      </div>
                      {note && <div className="tiny" style={{ color: 'var(--info)', marginTop: 4 }}>{note}</div>}
                      {!settings.hasDoorAnchor && slot.exerciseId === 9 && (
                        <div className="tiny" style={{ color: 'var(--info)', marginTop: 4 }}>No door anchor: swapped in Pull-Aparts (#5).</div>
                      )}
                    </button>
                    <img className="thumb" src={exerciseImage(id)} alt="" loading="lazy" />
                    {options && !(slot.exerciseId === 9 && !settings.hasDoorAnchor) && (
                      <div style={{ flexBasis: '100%', paddingLeft: 44, marginTop: 4 }}>
                        <div className="seg" role="group" aria-label="Choose variation">
                          {options.map((o) => (
                            <button
                              key={o}
                              type="button"
                              aria-pressed={id === o}
                              onClick={() => setSwap(key, o)}
                              id={`swap-${workout}-${slot.label}-${o}`}
                            >
                              #{o} {getExercise(o).name.replace(/^(Standing|Banded|Bent-Over) /, '')}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
        <p className="tiny muted">
          Pick a band that leaves 1–3 good reps in reserve at the end of each set. Swap variations every 4 weeks for a fresh stimulus.
        </p>
      </section>

      <section className="stack">
        <div className="section-head">
          <h3>Cool-down · 5 min</h3>
          <span className="small muted">{COOL_DOWN.length} stretches</span>
        </div>
        <p className="small muted">{COOL_DOWN.map((x) => x.name).join(' · ')}</p>
      </section>

      <button className="btn btn-primary btn-lg btn-block" onClick={onStart} id="preview-start">
        <Icon name="play" /> Start {w.name}
      </button>
    </Sheet>
  )
}
