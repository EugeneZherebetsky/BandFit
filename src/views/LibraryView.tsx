import { useMemo, useState } from 'react'
import { allCatalogUnified, allCoreUnified, useCatalog } from '../data/catalog'
import type { CatalogEquipment, UnifiedExercise } from '../data/catalog'
import { EXERCISES, MUSCLE_GROUPS } from '../data/exercises'
import type { MuscleGroup } from '../data/exercises'
import { ExerciseSheet } from '../components/ExerciseSheet'
import { Icon } from '../components/Icon'
import { localizeGroup, pluralExercises, useI18n } from '../lib/i18n'
import type { ExerciseId } from '../lib/types'

type GroupFilter = 'All' | MuscleGroup | 'NoAnchor'
type EquipFilter = 'all' | 'core' | CatalogEquipment

const PAGE_SIZE = 30

export function LibraryView() {
  const { lang, t } = useI18n()
  const { items: catalogItems, loading } = useCatalog()
  const [equip, setEquip] = useState<EquipFilter>('all')
  const [filter, setFilter] = useState<GroupFilter>('All')
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(PAGE_SIZE)
  const [detail, setDetail] = useState<ExerciseId | null>(null)

  const allExercises = useMemo<UnifiedExercise[]>(
    () => [...allCoreUnified(lang), ...allCatalogUnified(catalogItems, lang)],
    [catalogItems, lang],
  )

  const counts = useMemo(() => {
    let bodyweight = 0
    let bands = 0
    let mat = 0
    for (const c of catalogItems) {
      if (c.equipment === 'bodyweight') bodyweight += 1
      else if (c.equipment === 'bands') bands += 1
      else mat += 1
    }
    return { total: 24 + catalogItems.length, core: 24, bodyweight, bands, mat }
  }, [catalogItems])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const numQ = q.replace('#', '').replace('№', '')
    return allExercises.filter((e) => {
      if (equip !== 'all' && e.equipment !== equip) return false
      if (filter === 'NoAnchor' && e.needsAnchor) return false
      if (filter !== 'All' && filter !== 'NoAnchor' && e.group !== filter) return false
      if (!q) return true
      const rawCore = typeof e.id === 'number' ? EXERCISES.find((x) => x.id === e.id) : undefined
      return (
        e.name.toLowerCase().includes(q) ||
        e.focus.toLowerCase().includes(q) ||
        e.bandLabel.toLowerCase().includes(q) ||
        (rawCore && rawCore.name.toLowerCase().includes(q)) ||
        (typeof e.id === 'number' && String(e.id) === numQ)
      )
    })
  }, [allExercises, equip, filter, query])

  const visible = useMemo(() => filtered.slice(0, limit), [filtered, limit])

  const grouped = useMemo(() => {
    return MUSCLE_GROUPS.map((g) => ({
      ...g,
      ...localizeGroup(g.id, lang, g.title, g.subtitle),
      items: visible.filter((e) => e.group === g.id),
    })).filter((g) => g.items.length > 0)
  }, [visible, lang])

  const selectEquip = (next: EquipFilter) => {
    setEquip(next)
    setLimit(PAGE_SIZE)
  }

  const selectGroup = (next: GroupFilter) => {
    setFilter(next)
    setLimit(PAGE_SIZE)
  }

  return (
    <div className="page" id="page-library">
      <header className="page-head">
        <div>
          <span className="eyebrow">
            {loading ? t('Loading catalog…', 'Загрузка каталога…') : pluralExercises(counts.total, lang)}
          </span>
          <h1>{t('Exercise library', 'Каталог упражнений')}</h1>
        </div>
      </header>

      <div className="search">
        <Icon name="search" />
        <input
          type="search"
          id="library-search"
          className="input"
          placeholder={t('Search exercise, muscle or #number…', 'Поиск по названию, мышце или номеру…')}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setLimit(PAGE_SIZE)
          }}
        />
      </div>

      <div className="chips" role="group" aria-label={t('Filter by equipment', 'Фильтр по оборудованию')}>
        <button
          type="button"
          className="chip"
          id="equip-all"
          aria-pressed={equip === 'all'}
          onClick={() => selectEquip('all')}
        >
          {t(`All (${counts.total})`, `Все (${counts.total})`)}
        </button>
        <button
          type="button"
          className="chip"
          id="equip-core"
          aria-pressed={equip === 'core'}
          onClick={() => selectEquip('core')}
        >
          {t(`Core guide (${counts.core})`, `Базовые (${counts.core})`)}
        </button>
        <button
          type="button"
          className="chip"
          id="equip-bodyweight"
          aria-pressed={equip === 'bodyweight'}
          onClick={() => selectEquip('bodyweight')}
        >
          {t(`Bodyweight (${counts.bodyweight})`, `Свой вес (${counts.bodyweight})`)}
        </button>
        <button
          type="button"
          className="chip"
          id="equip-bands"
          aria-pressed={equip === 'bands'}
          onClick={() => selectEquip('bands')}
        >
          {t(`Bands (${counts.bands})`, `Ленты (${counts.bands})`)}
        </button>
        <button
          type="button"
          className="chip"
          id="equip-mat"
          aria-pressed={equip === 'mat'}
          onClick={() => selectEquip('mat')}
        >
          {t(`Mat / Stretch (${counts.mat})`, `Коврик / растяжка (${counts.mat})`)}
        </button>
      </div>

      <div className="chips" role="group" aria-label={t('Filter by muscle group', 'Фильтр по группе мышц')}>
        <button type="button" className="chip" aria-pressed={filter === 'All'} onClick={() => selectGroup('All')}>
          {t('All muscles', 'Все мышцы')}
        </button>
        {MUSCLE_GROUPS.map((g) => {
          const lg = localizeGroup(g.id, lang, g.title, g.subtitle)
          return (
            <button
              key={g.id}
              type="button"
              className="chip"
              id={`filter-${g.id.toLowerCase()}`}
              aria-pressed={filter === g.id}
              onClick={() => selectGroup(g.id)}
            >
              {lg.title}
            </button>
          )
        })}
        <button
          type="button"
          className="chip"
          id="filter-no-anchor"
          aria-pressed={filter === 'NoAnchor'}
          onClick={() => selectGroup('NoAnchor')}
        >
          {t('No door anchor', 'Без якоря')}
        </button>
      </div>

      {grouped.length === 0 ? (
        <div className="card empty">
          <Icon name="search" />
          <p>
            {query
              ? t(`No exercises match “${query}”.`, `По запросу «${query}» ничего не найдено.`)
              : t('No exercises match this filter.', 'Нет упражнений по выбранному фильтру.')}
          </p>
        </div>
      ) : (
        <>
          {grouped.map((g) => (
            <section className="section" key={g.id}>
              <div className="group-title">
                <h2>{g.title}</h2>
                <span className="small muted">{g.subtitle}</span>
              </div>
              <div className="ex-grid">
                {g.items.map((ex) => (
                  <button
                    type="button"
                    key={String(ex.id)}
                    className="card card-link ex-card"
                    id={`ex-card-${ex.id}`}
                    onClick={() => setDetail(ex.id)}
                  >
                    <div className="ex-card-img">
                      <img src={ex.images[0]} alt={ex.name} loading="lazy" width={512} height={512} />
                      <span className="ex-num">
                        {ex.isCore
                          ? `#${ex.id}`
                          : ex.equipment === 'bands'
                            ? t('Band', 'Лента')
                            : ex.equipment === 'mat'
                              ? t('Mat', 'Коврик')
                              : t('Body', 'Вес')}
                      </span>
                    </div>
                    <div className="ex-card-body">
                      <h3>{ex.name}</h3>
                      {ex.focus && <div className="tiny muted">{ex.focus}</div>}
                      <div className="row wrap" style={{ gap: 5, marginTop: 2 }}>
                        <span className="tag tag-band">{ex.bandLabel}</span>
                        {ex.needsAnchor && (
                          <span className="tag tag-info">
                            <Icon name="anchor" /> {t('Anchor', 'Якорь')}
                          </span>
                        )}
                        {ex.isNew && <span className="tag tag-accent">{t('New', 'Новое')}</span>}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          ))}

          {filtered.length > visible.length && (
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <button
                type="button"
                className="btn btn-ghost"
                id="library-load-more"
                onClick={() => setLimit((n) => n + PAGE_SIZE)}
              >
                {t(
                  `Show more (${visible.length} of ${filtered.length})`,
                  `Показать ещё (${visible.length} из ${filtered.length})`,
                )}
              </button>
            </div>
          )}
        </>
      )}

      <p className="tiny muted" style={{ textAlign: 'center', marginTop: 8 }} id="repdb-attribution">
        {t('Exercise data by ', 'База упражнений: ')}
        <a href="https://repdb.co" target="_blank" rel="noopener noreferrer" style={{ color: 'inherit', textDecoration: 'underline' }}>
          RepDB (repdb.co)
        </a>
      </p>

      {detail !== null && <ExerciseSheet id={detail} onClose={() => setDetail(null)} />}
    </div>
  )
}
