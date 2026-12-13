import { useEffect, useState } from 'react'
import { EXERCISES, exerciseImage, getExercise } from './exercises'
import type { Exercise, MuscleGroup } from './exercises'
import { localizeExercise } from '../lib/i18n'
import type { CatalogLang, ExerciseId, ExerciseLog, Language } from '../lib/types'

export interface RepDbExercise {
  id: string
  name_en: string
  name_de?: string
  name_es?: string
  description_en?: string
  description_de?: string
  description_es?: string
  category: string
  force_type?: string
  mechanic?: string
  difficulty?: string
  equipment?: string
  body_part: string
  primary_muscles: string[]
  secondary_muscles?: string[]
  goals?: string[]
  tags?: string[]
  is_unilateral?: boolean
  is_bodyweight?: boolean
  instructions_en?: string[]
  instructions_de?: string[]
  instructions_es?: string[]
  tips_en?: string[]
  tips_de?: string[]
  tips_es?: string[]
  met?: number
  images?: {
    flat?: {
      start?: string
      peak?: string
      main?: string
    }
  }
}

const DATA_URL = `${import.meta.env.BASE_URL}repdb/exercises.json`
const REPDB_BASE = `${import.meta.env.BASE_URL}repdb/`

/** The 3 muscle slugs in exercises.json that do not have a dedicated .webp icon file. */
const MISSING_MUSCLE_ICONS = new Set(['forearms', 'quadratus_lumborum', 'supraspinatus'])

export function muscleIconUrl(slug: string): string | null {
  if (!slug || MISSING_MUSCLE_ICONS.has(slug)) return null
  return `${REPDB_BASE}images/muscles/${slug.replace(/_/g, '-')}.webp`
}

export function equipmentIconUrl(slug?: string | null): string | null {
  if (!slug) return null
  return `${REPDB_BASE}images/equipment/${slug.replace(/_/g, '-')}.webp`
}

export function formatSlug(slug: string): string {
  return slug
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
}

function mapBodyPartToGroup(e: RepDbExercise): MuscleGroup {
  const bp = e.body_part
  const prim = new Set(e.primary_muscles ?? [])
  if (bp === 'upper_legs' || bp === 'lower_legs') return 'Legs'
  if (bp === 'chest') return 'Chest'
  if (bp === 'back') return 'Back'
  if (bp === 'shoulders') return 'Shoulders'
  if (bp === 'core') return 'Core'
  if (bp === 'upper_arms' || bp === 'lower_arms') {
    if ([...prim].some((m) => m.includes('tricep'))) return 'Triceps'
    return 'Biceps'
  }
  if ([...prim].some((m) => ['quadriceps', 'glutes', 'hamstrings', 'calves', 'adductors', 'abductors', 'hip_flexors'].includes(m))) {
    return 'Legs'
  }
  if ([...prim].some((m) => m.includes('chest') || m.includes('pectoral'))) return 'Chest'
  if ([...prim].some((m) => ['lats', 'latissimus_dorsi', 'upper_back', 'lower_back', 'traps', 'rhomboids', 'erector_spinae'].includes(m))) {
    return 'Back'
  }
  if ([...prim].some((m) => m.includes('delt') || m.includes('shoulder'))) return 'Shoulders'
  if ([...prim].some((m) => m.includes('tricep'))) return 'Triceps'
  if ([...prim].some((m) => m.includes('bicep'))) return 'Biceps'
  return 'Core'
}

let cached: RepDbExercise[] | null = null
let byId = new Map<string, RepDbExercise>()
let inflight: Promise<RepDbExercise[]> | null = null
const listeners = new Set<() => void>()

export function loadCatalog(): Promise<RepDbExercise[]> {
  if (cached) return Promise.resolve(cached)
  if (!inflight) {
    inflight = fetch(DATA_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json() as Promise<RepDbExercise[]>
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

/** Reactive hook that lazy-loads all 708 bundled RepDB exercises once. */
export function useCatalog(): { items: RepDbExercise[]; loading: boolean } {
  const [items, setItems] = useState<RepDbExercise[]>(() => cached ?? [])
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
  searchText: string
  description?: string
  group: MuscleGroup
  bodyPart?: string
  category: string
  difficulty?: string
  mechanic?: string
  forceType?: string
  equipmentSlug: string // 'core' | 'bodyweight' | any of the 64 RepDB equipment slugs
  equipmentIcon: string | null
  primaryMuscles: string[]
  secondaryMuscles: string[]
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
  met: number
  images: string[]
}

function flatImagesFor(c: RepDbExercise): string[] {
  const flat = c.images?.flat
  if (!flat) return []
  const list: string[] = []
  if (flat.start) list.push(`${REPDB_BASE}${flat.start}`)
  if (flat.peak) list.push(`${REPDB_BASE}${flat.peak}`)
  if (list.length === 0 && flat.main) list.push(`${REPDB_BASE}${flat.main}`)
  return list
}

function repdbToUnified(c: RepDbExercise, lang: Language, catalogLang: CatalogLang = 'en'): UnifiedExercise {
  const name =
    (catalogLang === 'de' ? c.name_de : catalogLang === 'es' ? c.name_es : c.name_en) || c.name_en
  const description =
    (catalogLang === 'de' ? c.description_de : catalogLang === 'es' ? c.description_es : c.description_en) ||
    c.description_en
  const instructions =
    (catalogLang === 'de' ? c.instructions_de : catalogLang === 'es' ? c.instructions_es : c.instructions_en) ||
    c.instructions_en ||
    []
  const tips =
    (catalogLang === 'de' ? c.tips_de : catalogLang === 'es' ? c.tips_es : c.tips_en) || c.tips_en || []

  const eqSlug = c.equipment ?? 'bodyweight'
  const eqLabel =
    eqSlug === 'bodyweight'
      ? lang === 'ru'
        ? 'Собственный вес'
        : 'Bodyweight'
      : eqSlug === 'resistance_band'
        ? lang === 'ru'
          ? 'Резиновая лента'
          : 'Resistance Band'
        : eqSlug === 'loop_band'
          ? lang === 'ru'
            ? 'Петлевая лента'
            : 'Loop Band'
          : formatSlug(eqSlug)

  const prim = c.primary_muscles ?? []
  const sec = c.secondary_muscles ?? []
  const focus = prim.map(formatSlug).join(', ')
  const searchText = [
    c.name_en,
    c.name_de ?? '',
    c.name_es ?? '',
    eqSlug,
    eqLabel,
    c.body_part,
    c.category,
    ...prim,
    ...sec,
  ]
    .join(' ')
    .toLowerCase()

  return {
    id: c.id,
    isCore: false,
    name,
    searchText,
    description: description || undefined,
    group: mapBodyPartToGroup(c),
    bodyPart: c.body_part,
    category: c.category || 'strength',
    difficulty: c.difficulty,
    mechanic: c.mechanic,
    forceType: c.force_type,
    equipmentSlug: eqSlug,
    equipmentIcon: equipmentIconUrl(c.equipment),
    primaryMuscles: prim,
    secondaryMuscles: sec,
    setup: eqLabel,
    focus,
    instructions,
    tip: tips[0],
    tips,
    bandLabel: eqLabel,
    band: eqSlug === 'resistance_band' || eqSlug === 'loop_band' ? 2 : 0,
    needsAnchor: false,
    isNew: false,
    unilateral: c.is_unilateral,
    met: typeof c.met === 'number' && Number.isFinite(c.met) ? c.met : 4.0,
    images: flatImagesFor(c),
  }
}

function coreToUnified(ex: Exercise, lang: Language): UnifiedExercise {
  const loc = localizeExercise(ex, lang)
  return {
    id: loc.id,
    isCore: true,
    name: loc.name,
    searchText: `${ex.name} ${loc.name} ${loc.focus} ${ex.group} ${loc.bandLabel}`.toLowerCase(),
    group: loc.group,
    category: 'strength',
    equipmentSlug: 'core',
    equipmentIcon: equipmentIconUrl('resistance_band'),
    primaryMuscles: [],
    secondaryMuscles: [],
    setup: loc.setup,
    focus: loc.focus,
    instructions: loc.instructions.split(/(?<=\.)\s+(?=[A-ZА-ЯЁ])/).filter(Boolean),
    tip: loc.tip,
    usage: loc.usage,
    bandLabel: loc.bandLabel,
    band: loc.band,
    needsAnchor: loc.needsAnchor,
    isNew: loc.isNew,
    met: 4.5,
    images: [exerciseImage(loc.id)],
  }
}

export function getAnyExercise(
  id: ExerciseId,
  lang: Language = 'en',
  catalogLang: CatalogLang = 'en',
): UnifiedExercise {
  if (typeof id === 'number') {
    return coreToUnified(getExercise(id), lang)
  }
  const found = byId.get(id)
  if (found) return repdbToUnified(found, lang, catalogLang)
  void loadCatalog()
  return {
    id,
    isCore: false,
    name: id.replace(/-/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase()),
    searchText: id.toLowerCase(),
    group: 'Core',
    category: 'strength',
    equipmentSlug: 'bodyweight',
    equipmentIcon: null,
    primaryMuscles: [],
    secondaryMuscles: [],
    setup: lang === 'ru' ? 'Собственный вес' : 'Bodyweight',
    focus: '',
    instructions: [],
    bandLabel: lang === 'ru' ? 'Собственный вес' : 'Bodyweight',
    band: 0,
    needsAnchor: false,
    isNew: false,
    met: 4.0,
    images: [`${REPDB_BASE}images/flat/${id}-start.webp`],
  }
}

export function allCoreUnified(lang: Language): UnifiedExercise[] {
  return EXERCISES.map((ex) => coreToUnified(ex, lang))
}

export function allCatalogUnified(
  items: RepDbExercise[],
  lang: Language,
  catalogLang: CatalogLang = 'en',
): UnifiedExercise[] {
  return items.map((c) => repdbToUnified(c, lang, catalogLang))
}

export function exerciseThumb(id: ExerciseId): string {
  if (typeof id === 'number') return exerciseImage(id)
  const found = byId.get(id)
  if (found) {
    const imgs = flatImagesFor(found)
    if (imgs[0]) return imgs[0]
  }
  return `${REPDB_BASE}images/flat/${id}-start.webp`
}

/** Standard MET calorie estimate: kcal = MET × bodyWeightKg × hours (default 70 kg). */
export function estimateExerciseKcal(met: number, minutes: number, weightKg = 70): number {
  return Math.round(met * weightKg * (minutes / 60))
}

/** Weighted calorie estimate for a completed or active session using each exercise's MET value. */
export function estimateSessionCalories(
  exercises: ExerciseLog[],
  durationSec: number,
  weightKg = 70,
): number {
  if (durationSec <= 0) return 0
  let totalWeight = 0
  let metSum = 0
  for (const log of exercises) {
    const doneCount = log.sets.filter((s) => s.done).length
    if (doneCount === 0) continue
    const ex = getAnyExercise(log.exerciseId)
    metSum += ex.met * doneCount
    totalWeight += doneCount
  }
  const avgMet = totalWeight > 0 ? metSum / totalWeight : 4.0
  return Math.round(avgMet * weightKg * (durationSec / 3600))
}
