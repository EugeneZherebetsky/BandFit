import { useMemo, useState } from 'react'
import { EXERCISES, MUSCLE_GROUPS, exerciseImage } from '../data/exercises'
import type { MuscleGroup } from '../data/exercises'
import { ExerciseSheet } from '../components/ExerciseSheet'
import { Icon } from '../components/Icon'
import { localizeExercise, localizeGroup, useI18n } from '../lib/i18n'

type Filter = 'All' | MuscleGroup | 'NoAnchor'

export function LibraryView() {
  const { lang, t } = useI18n()
  const [filter, setFilter] = useState<Filter>('All')
  const [query, setQuery] = useState('')
  const [detail, setDetail] = useState<number | null>(null)

  const localized = useMemo(() => EXERCISES.map((e) => localizeExercise(e, lang)), [lang])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return localized.filter((e) => {
      if (filter === 'NoAnchor' && e.needsAnchor) return false
      if (filter !== 'All' && filter !== 'NoAnchor' && e.group !== filter) return false
      if (!q) return true
      const raw = EXERCISES.find((x) => x.id === e.id)
      return (
        e.name.toLowerCase().includes(q) ||
        e.focus.toLowerCase().includes(q) ||
        (raw && raw.name.toLowerCase().includes(q)) ||
        String(e.id) === q.replace('#', '').replace('№', '')
      )
    })
  }, [localized, filter, query])

  const grouped = useMemo(() => {
    return MUSCLE_GROUPS.map((g) => ({
      ...g,
      ...localizeGroup(g.id, lang, g.title, g.subtitle),
      items: filtered.filter((e) => e.group === g.id),
    })).filter((g) => g.items.length > 0)
  }, [filtered, lang])

  return (
    <div className="page" id="page-library">
      <header className="page-head">
        <div>
          <span className="eyebrow">{t('24 exercises', '24 упражнения')}</span>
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
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="chips" role="group" aria-label={t('Filter by muscle group', 'Фильтр по группе мышц')}>
        <button type="button" className="chip" aria-pressed={filter === 'All'} onClick={() => setFilter('All')}>
          {t('All (24)', 'Все (24)')}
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
              onClick={() => setFilter(g.id)}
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
          onClick={() => setFilter('NoAnchor')}
        >
          {t('No door anchor', 'Без якоря')}
        </button>
      </div>

      {grouped.length === 0 ? (
        <div className="card empty">
          <Icon name="search" />
          <p>{t(`No exercises match “${query}”.`, `По запросу «${query}» ничего не найдено.`)}</p>
        </div>
      ) : (
        grouped.map((g) => (
          <section className="section" key={g.id}>
            <div className="group-title">
              <h2>{g.title}</h2>
              <span className="small muted">{g.subtitle}</span>
            </div>
            <div className="ex-grid">
              {g.items.map((ex) => (
                <button
                  type="button"
                  key={ex.id}
                  className="card card-link ex-card"
                  id={`ex-card-${ex.id}`}
                  onClick={() => setDetail(ex.id)}
                >
                  <div className="ex-card-img">
                    <img src={exerciseImage(ex.id)} alt={ex.name} loading="lazy" width={1200} height={982} />
                    <span className="ex-num">#{ex.id}</span>
                  </div>
                  <div className="ex-card-body">
                    <h3>{ex.name}</h3>
                    <div className="tiny muted">{ex.focus}</div>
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
        ))
      )}

      {detail !== null && <ExerciseSheet id={detail} onClose={() => setDetail(null)} />}
    </div>
  )
}
