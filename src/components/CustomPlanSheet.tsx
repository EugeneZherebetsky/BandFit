import { useMemo, useState } from 'react'
import { EXERCISES, MUSCLE_GROUPS, exerciseImage, getExercise } from '../data/exercises'
import type { MuscleGroup } from '../data/exercises'
import { WORKOUTS } from '../data/program'
import { estimateCustomMinutes } from '../lib/progress'
import { useStore } from '../lib/store'
import { BAND_LEVELS } from '../lib/types'
import type { BandLevel, CustomPlan, CustomPlanItem, WeightUnit, WorkoutId } from '../lib/types'
import { Icon } from './Icon'
import { Sheet } from './ui'

function defaultItemFor(exerciseId: number): CustomPlanItem {
  const ex = getExercise(exerciseId)
  // Prefer the standard program's defaults when the exercise is in Workout A or B.
  for (const w of ['A', 'B'] as WorkoutId[]) {
    const slot = WORKOUTS[w].slots.find((s) => s.exerciseId === exerciseId)
    if (slot) {
      return {
        exerciseId,
        sets: slot.maxSets,
        repMin: slot.repMin,
        repMax: slot.repMax,
        per: slot.per,
        rest: slot.rest || 45,
        loadType: 'band',
        band: ex.band,
      }
    }
  }
  return { exerciseId, sets: 3, repMin: 12, repMax: 15, per: '', rest: 60, loadType: 'band', band: ex.band }
}

function itemsFromWorkout(w: WorkoutId): CustomPlanItem[] {
  return WORKOUTS[w].slots.map((s) => ({
    exerciseId: s.exerciseId,
    sets: s.maxSets,
    repMin: s.repMin,
    repMax: s.repMax,
    per: s.per,
    rest: s.rest,
    loadType: 'band',
    band: getExercise(s.exerciseId).band,
  }))
}

const REST_OPTIONS = [0, 30, 45, 60, 90]

export function CustomPlanSheet({
  initial,
  onClose,
  onSave,
  onSaveAndStart,
}: {
  initial?: CustomPlan | null
  onClose: () => void
  onSave: (plan: CustomPlan) => void
  onSaveAndStart: (plan: CustomPlan) => void
}) {
  const { settings } = useStore()
  const [name, setName] = useState(initial?.name ?? '')
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [items, setItems] = useState<CustomPlanItem[]>(() => initial?.items.map((x) => ({ ...x })) ?? [])
  const [group, setGroup] = useState<'All' | MuscleGroup>('All')
  const [query, setQuery] = useState('')

  const catalog = useMemo(() => {
    const q = query.trim().toLowerCase()
    return EXERCISES.filter((e) => {
      if (group !== 'All' && e.group !== group) return false
      if (!q) return true
      return e.name.toLowerCase().includes(q) || e.focus.toLowerCase().includes(q) || String(e.id) === q.replace('#', '')
    })
  }, [group, query])

  const addExercise = (exerciseId: number) => setItems((list) => [...list, defaultItemFor(exerciseId)])

  const updateItem = (index: number, patch: Partial<CustomPlanItem>) =>
    setItems((list) =>
      list.map((item, i) => {
        if (i !== index) return item
        const next = { ...item, ...patch }
        if (next.repMax < next.repMin) next.repMax = next.repMin
        return next
      }),
    )

  const moveItem = (index: number, dir: -1 | 1) =>
    setItems((list) => {
      const target = index + dir
      if (target < 0 || target >= list.length) return list
      const next = [...list]
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })

  const removeItem = (index: number) => setItems((list) => list.filter((_, i) => i !== index))

  const buildPlan = (): CustomPlan => {
    const now = Date.now()
    return {
      id: initial?.id ?? crypto.randomUUID(),
      name: name.trim() || 'Custom Workout',
      notes: notes.trim() || undefined,
      items,
      createdAt: initial?.createdAt ?? now,
      updatedAt: now,
    }
  }

  const canSave = items.length > 0

  return (
    <Sheet
      title={initial ? 'Edit custom plan' : 'Build custom plan'}
      eyebrow={items.length > 0 ? `${items.length} exercises · ~${estimateCustomMinutes(items)} min` : 'Custom daily workout'}
      onClose={onClose}
      id="custom-plan-sheet"
    >
      <div className="field">
        <label htmlFor="plan-name">Plan name</label>
        <input
          id="plan-name"
          type="text"
          className="input"
          placeholder="e.g. Upper Body Pump, Quick Travel 20m, Legs & Core"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>

      <div className="field">
        <label htmlFor="plan-notes">Notes (optional)</label>
        <input
          id="plan-notes"
          type="text"
          className="input"
          placeholder="Focus, travel gear, or target tempo…"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>

      {!initial && (
        <div className="row wrap" style={{ gap: 8 }}>
          <span className="tiny muted" style={{ width: '100%' }}>
            Quick start from a standard workout:
          </span>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ minHeight: 36, fontSize: '0.84rem', padding: '0 13px' }}
            id="plan-copy-a"
            onClick={() => {
              setItems(itemsFromWorkout('A'))
              if (!name.trim()) setName('Custom Workout A')
            }}
          >
            Copy Workout A
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ minHeight: 36, fontSize: '0.84rem', padding: '0 13px' }}
            id="plan-copy-b"
            onClick={() => {
              setItems(itemsFromWorkout('B'))
              if (!name.trim()) setName('Custom Workout B')
            }}
          >
            Copy Workout B
          </button>
          {items.length > 0 && (
            <button
              type="button"
              className="btn btn-quiet"
              style={{ minHeight: 36, fontSize: '0.84rem' }}
              onClick={() => setItems([])}
            >
              Clear
            </button>
          )}
        </div>
      )}

      <section className="stack">
        <div className="section-head">
          <h3>Selected exercises ({items.length})</h3>
          {items.length > 0 && <span className="tiny muted">Rest 0 s = superset with next</span>}
        </div>
        {items.length === 0 ? (
          <div className="callout">
            <Icon name="info" />
            <span>Pick exercises below to build your day, or start from Workout A / B above.</span>
          </div>
        ) : (
          <div className="card list">
            {items.map((item, i) => {
              const ex = getExercise(item.exerciseId)
              const loadType = item.loadType ?? (item.weight ? 'weight' : 'band')
              const unit = item.weightUnit ?? settings.weightUnit
              return (
                <div className="list-item plan-item" key={`${item.exerciseId}-${i}`}>
                  <div className="row" style={{ width: '100%' }}>
                    <span className="slot-label">{i + 1}</span>
                    <img className="thumb" src={exerciseImage(ex.id)} alt="" loading="lazy" />
                    <div className="grow">
                      <div style={{ fontWeight: 700, lineHeight: 1.25 }}>{ex.name}</div>
                      <div className="tiny muted">{ex.group}</div>
                    </div>
                    <div className="row" style={{ gap: 2 }}>
                      <button
                        type="button"
                        className="btn btn-quiet btn-icon"
                        style={{ ['--h' as string]: '34px' }}
                        disabled={i === 0}
                        onClick={() => moveItem(i, -1)}
                        aria-label="Move up"
                      >
                        <Icon name="up" />
                      </button>
                      <button
                        type="button"
                        className="btn btn-quiet btn-icon"
                        style={{ ['--h' as string]: '34px' }}
                        disabled={i === items.length - 1}
                        onClick={() => moveItem(i, 1)}
                        aria-label="Move down"
                      >
                        <Icon name="down" />
                      </button>
                      <button
                        type="button"
                        className="btn btn-quiet btn-icon"
                        style={{ ['--h' as string]: '34px', color: 'var(--danger)' }}
                        onClick={() => removeItem(i)}
                        aria-label="Remove exercise"
                      >
                        <Icon name="trash" />
                      </button>
                    </div>
                  </div>

                  <div className="plan-controls">
                    <label className="plan-ctrl">
                      <span>Sets</span>
                      <select
                        className="input"
                        value={item.sets}
                        onChange={(e) => updateItem(i, { sets: Number(e.target.value) })}
                      >
                        {[1, 2, 3, 4, 5, 6].map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="plan-ctrl">
                      <span>Reps</span>
                      <div className="row" style={{ gap: 4 }}>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          className="input num"
                          aria-label="Minimum reps"
                          value={item.repMin}
                          onChange={(e) => updateItem(i, { repMin: Math.max(1, Number(e.target.value) || 1) })}
                        />
                        <span className="muted">–</span>
                        <input
                          type="number"
                          min={item.repMin}
                          max={100}
                          className="input num"
                          aria-label="Maximum reps"
                          value={item.repMax}
                          onChange={(e) => updateItem(i, { repMax: Math.max(item.repMin, Number(e.target.value) || item.repMin) })}
                        />
                      </div>
                    </label>
                    <label className="plan-ctrl">
                      <span>Per</span>
                      <select
                        className="input"
                        value={item.per}
                        onChange={(e) => updateItem(i, { per: e.target.value as CustomPlanItem['per'] })}
                      >
                        <option value="">Total</option>
                        <option value="side">/ side</option>
                        <option value="leg">/ leg</option>
                      </select>
                    </label>
                    <label className="plan-ctrl">
                      <span>Rest</span>
                      <select
                        className="input"
                        value={item.rest}
                        onChange={(e) => updateItem(i, { rest: Number(e.target.value) })}
                      >
                        {REST_OPTIONS.map((r) => (
                          <option key={r} value={r}>
                            {r === 0 ? '0 s (Superset)' : `${r} s`}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="row wrap" style={{ gap: 8 }}>
                    <div className="seg" role="group" aria-label="Load type">
                      <button
                        type="button"
                        style={{ padding: '5px 12px', fontSize: '0.8rem' }}
                        aria-pressed={loadType === 'band'}
                        onClick={() => updateItem(i, { loadType: 'band', weight: undefined })}
                      >
                        Band
                      </button>
                      <button
                        type="button"
                        style={{ padding: '5px 12px', fontSize: '0.8rem' }}
                        aria-pressed={loadType === 'weight'}
                        onClick={() => updateItem(i, { loadType: 'weight', weight: item.weight ?? 10, weightUnit: unit })}
                      >
                        Weight
                      </button>
                    </div>
                    {loadType === 'band' ? (
                      <select
                        className="input grow"
                        style={{ padding: '6px 10px', fontSize: '0.85rem', borderRadius: 10 }}
                        aria-label="Band resistance"
                        value={item.band ?? ex.band}
                        onChange={(e) => updateItem(i, { band: Number(e.target.value) as BandLevel })}
                      >
                        {BAND_LEVELS.map((b) => (
                          <option key={b.level} value={b.level}>
                            {b.label} band
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="row grow" style={{ gap: 6 }}>
                        <input
                          type="number"
                          min={0.5}
                          max={1000}
                          step={0.5}
                          className="input num grow"
                          style={{ padding: '6px 10px', fontSize: '0.85rem', borderRadius: 10 }}
                          aria-label="Target weight"
                          value={item.weight ?? 10}
                          onChange={(e) => updateItem(i, { weight: Math.max(0.5, Number(e.target.value) || 0.5) })}
                        />
                        <select
                          className="input"
                          style={{ width: 72, padding: '6px 8px', fontSize: '0.85rem', borderRadius: 10 }}
                          aria-label="Weight unit"
                          value={unit}
                          onChange={(e) => updateItem(i, { weightUnit: e.target.value as WeightUnit })}
                        >
                          <option value="kg">kg</option>
                          <option value="lb">lb</option>
                        </select>
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      <section className="stack">
        <h3>Add exercises</h3>
        <div className="search">
          <Icon name="search" />
          <input
            type="search"
            id="plan-ex-search"
            className="input"
            placeholder="Search 24 exercises…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="chips" role="group" aria-label="Filter exercises">
          <button type="button" className="chip" aria-pressed={group === 'All'} onClick={() => setGroup('All')}>
            All
          </button>
          {MUSCLE_GROUPS.map((g) => (
            <button key={g.id} type="button" className="chip" aria-pressed={group === g.id} onClick={() => setGroup(g.id)}>
              {g.title}
            </button>
          ))}
        </div>
        <div className="card list" style={{ maxHeight: 260, overflowY: 'auto' }}>
          {catalog.map((ex) => {
            const count = items.filter((x) => x.exerciseId === ex.id).length
            return (
              <button
                type="button"
                className="list-item"
                key={ex.id}
                id={`plan-add-${ex.id}`}
                onClick={() => addExercise(ex.id)}
              >
                <img className="thumb" src={exerciseImage(ex.id)} alt="" loading="lazy" />
                <div className="grow">
                  <div style={{ fontWeight: 700 }}>
                    #{ex.id} {ex.name}
                  </div>
                  <div className="tiny muted">
                    {ex.group} · {ex.bandLabel}
                  </div>
                </div>
                {count > 0 && <span className="tag tag-band">Added ×{count}</span>}
                <Icon name="plus" style={{ color: 'var(--accent)' }} />
              </button>
            )
          })}
        </div>
      </section>

      <div className="row wrap" style={{ gap: 10 }}>
        <button
          type="button"
          className="btn btn-ghost btn-lg grow"
          id="plan-save"
          disabled={!canSave}
          onClick={() => onSave(buildPlan())}
        >
          Save plan
        </button>
        <button
          type="button"
          className="btn btn-primary btn-lg grow"
          id="plan-save-start"
          disabled={!canSave}
          onClick={() => onSaveAndStart(buildPlan())}
        >
          <Icon name="play" /> Save &amp; start
        </button>
      </div>
    </Sheet>
  )
}
