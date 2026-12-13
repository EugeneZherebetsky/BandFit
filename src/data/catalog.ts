import { useEffect, useState } from 'react'
import { EXERCISES, exerciseImage, getExercise } from './exercises'
import type { Exercise, MuscleGroup } from './exercises'
import { localizeExercise } from '../lib/i18n'
import type { ExerciseId, Language } from '../lib/types'

export type CatalogEquipment = 'bands' | 'bodyweight' | 'mat'

export interface CatalogExercise {
  id: string
  name: string
  description: string
  group: MuscleGroup
  equipment: CatalogEquipment
  rawEquipment: string
  category: string
  level: string
  focus: string
  instructions: string[]
  tips: string[]
  unilateral: boolean
  met?: number
  images: string[]
}

const DATA_URL = `${import.meta.env.BASE_URL}repdb/exercises.json`
const IMG_BASE = `${import.meta.env.BASE_URL}repdb/images/`

let cached: CatalogExercise[] | null = null
let byId = new Map<string, CatalogExercise>()
let inflight: Promise<CatalogExercise[]> | null = null
const listeners = new Set<() => void>()

export function loadCatalog(): Promise<CatalogExercise[]> {
  if (cached) return Promise.resolve(cached)
  if (!inflight) {
    inflight = fetch(DATA_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json() as Promise<CatalogExercise[]>
      })
      .then((list) => {
        cached = list
        byId = new Map(list.map((e) => [e.id, e]))
        listeners.forEach((fn) => fn())
        return list
      })
      .catch(() => {
        inflight = null
        return []
      })
  }
  return inflight
}

/** Reactive hook that lazy-loads the bundled 251 RepDB exercises once. */
export function useCatalog(): { items: CatalogExercise[]; loading: boolean } {
  const [items, setItems] = useState<CatalogExercise[]>(() => cached ?? [])
  const [loading, setLoading] = useState(() => cached === null)

  useEffect(() => {
    if (cached) return
    let active = true
    void loadCatalog().then((list) => {
      if (!active) return
      setItems(list)
      setLoading(false)
    })
    const onUpdate = () => {
      if (active && cached) {
        setItems(cached)
        setLoading(false)
      }
    }
    listeners.add(onUpdate)
    return () => {
      active = false
      listeners.delete(onUpdate)
    }
  }, [])

  return { items, loading }
}

export interface UnifiedExercise {
  id: ExerciseId
  isCore: boolean
  name: string
  description?: string
  group: MuscleGroup
  equipment: 'core' | CatalogEquipment
  setup: string
  focus: string
  instructions: string[]
  tip?: string
  tips?: string[]
  usage?: string
  bandLabel: string
  band: Exercise['band']
  needsAnchor: boolean
  isNew: boolean
  unilateral?: boolean
  level?: string
  images: string[]
}

function catalogToUnified(c: CatalogExercise, lang: Language): UnifiedExercise {
  const eqLabel =
    c.rawEquipment === 'loop_band'
      ? lang === 'ru'
        ? 'Петлевая лента'
        : 'Loop band'
      : c.equipment === 'bands'
        ? lang === 'ru'
          ? 'Резиновая лента'
          : 'Resistance band'
        : c.equipment === 'mat'
          ? lang === 'ru'
            ? 'Коврик / растяжка'
            : 'Yoga mat / stretch'
          : lang === 'ru'
            ? 'Собственный вес'
            : 'Bodyweight'
  return {
    id: c.id,
    isCore: false,
    name: c.name,
    description: c.description || undefined,
    group: c.group,
    equipment: c.equipment,
    setup: eqLabel,
    focus: c.focus,
    instructions: c.instructions,
    tip: c.tips[0],
    tips: c.tips,
    bandLabel: eqLabel,
    band: c.equipment === 'bands' ? 2 : 0,
    needsAnchor: false,
    isNew: false,
    unilateral: c.unilateral,
    level: c.level,
    images: c.images.map((img) => `${IMG_BASE}${img}`),
  }
}

function coreToUnified(ex: Exercise, lang: Language): UnifiedExercise {
  const loc = localizeExercise(ex, lang)
  return {
    id: loc.id,
    isCore: true,
    name: loc.name,
    group: loc.group,
    equipment: 'core',
    setup: loc.setup,
    focus: loc.focus,
    instructions: loc.instructions.split(/(?<=\.)\s+(?=[A-ZА-ЯЁ])/).filter(Boolean),
    tip: loc.tip,
    usage: loc.usage,
    bandLabel: loc.bandLabel,
    band: loc.band,
    needsAnchor: loc.needsAnchor,
    isNew: loc.isNew,
    images: [exerciseImage(loc.id)],
  }
}

export function getAnyExercise(id: ExerciseId, lang: Language = 'en'): UnifiedExercise {
  if (typeof id === 'number') {
    return coreToUnified(getExercise(id), lang)
  }
  const found = byId.get(id)
  if (found) return catalogToUnified(found, lang)
  void loadCatalog()
  return {
    id,
    isCore: false,
    name: id.replace(/-/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase()),
    group: 'Core',
    equipment: 'bodyweight',
    setup: lang === 'ru' ? 'Собственный вес' : 'Bodyweight',
    focus: '',
    instructions: [],
    bandLabel: lang === 'ru' ? 'Собственный вес' : 'Bodyweight',
    band: 0,
    needsAnchor: false,
    isNew: false,
    images: [`${IMG_BASE}${id}-start.webp`],
  }
}

export function allCoreUnified(lang: Language): UnifiedExercise[] {
  return EXERCISES.map((ex) => coreToUnified(ex, lang))
}

export function allCatalogUnified(items: CatalogExercise[], lang: Language): UnifiedExercise[] {
  return items.map((c) => catalogToUnified(c, lang))
}

export function exerciseThumb(id: ExerciseId): string {
  if (typeof id === 'number') return exerciseImage(id)
  const found = byId.get(id)
  if (found?.images[0]) return `${IMG_BASE}${found.images[0]}`
  return `${IMG_BASE}${id}-start.webp`
}
