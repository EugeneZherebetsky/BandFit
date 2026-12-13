import { useEffect, useRef } from 'react'
import { exerciseThumb, getAnyExercise, useCatalog } from '../data/catalog'
import { Icon } from '../components/Icon'
import { repsLabelL, useI18n } from '../lib/i18n'
import type { ActiveSession } from '../lib/session'
import { buzz, sounds } from '../lib/timer'
import { useStore } from '../lib/store'

export function RestScreen({
  session,
  now,
  onAdjust,
  onTogglePause,
  onSkip,
}: {
  session: ActiveSession
  now: number
  onAdjust: (deltaSec: number) => void
  onTogglePause: () => void
  onSkip: () => void
}) {
  const { settings } = useStore()
  const { lang, t } = useI18n()
  useCatalog()
  const rest = session.rest!
  const remainingMs = rest.pausedRemaining ?? Math.max(0, rest.endsAt - now)
  const remaining = Math.ceil(remainingMs / 1000)
  const lastSec = useRef<number | null>(null)

  useEffect(() => {
    if (rest.pausedRemaining !== null) return
    if (remaining === lastSec.current) return
    lastSec.current = remaining
    if (remaining > 0 && remaining <= 3) {
      if (settings.sound) sounds.tick()
      if (settings.vibration) buzz(60)
    }
    if (remaining === 0) {
      if (settings.sound) sounds.done()
      if (settings.vibration) buzz([250, 100, 250])
      onSkip()
    }
  }, [remaining, rest.pausedRemaining, settings.sound, settings.vibration, onSkip])

  const r = 140
  const c = 2 * Math.PI * r
  const frac = rest.total > 0 ? remainingMs / (rest.total * 1000) : 0

  const step = session.queue[session.cursor]
  const nextLog = step ? session.exercises[step.ex] : null
  const nextSlot = step ? session.slots[step.ex] : null
  const nextEx = nextLog ? getAnyExercise(nextLog.exerciseId, lang) : null

  return (
    <div className="rest" role="timer" aria-live="off">
      <div className="rest-top">
        <span className="eyebrow" style={{ color: 'hsl(220 18% 70%)' }}>
          {t('Rest', 'Отдых')}
        </span>
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          onClick={onTogglePause}
          id="rest-pause"
          aria-label={rest.pausedRemaining !== null ? t('Resume rest', 'Продолжить отдых') : t('Pause rest', 'Пауза')}
        >
          <Icon name={rest.pausedRemaining !== null ? 'play' : 'pause'} />
        </button>
      </div>

      <div className="rest-center">
        <div className="ring" data-ending={remaining <= 3}>
          <svg viewBox="0 0 300 300">
            <circle className="track" cx="150" cy="150" r={r} />
            <circle className="bar" cx="150" cy="150" r={r} strokeDasharray={c} strokeDashoffset={c * (1 - frac)} />
          </svg>
          <div className="ring-label">
            <b id="rest-remaining">
              {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}
            </b>
            <span>{rest.pausedRemaining !== null ? t('Paused', 'Пауза') : t('Breathe', 'Дышите')}</span>
          </div>
        </div>

        <div className="rest-adjust">
          <button type="button" className="btn btn-ghost" onClick={() => onAdjust(-15)} id="rest-minus">
            −15 {t('s', 'с')}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => onAdjust(15)} id="rest-plus">
            +15 {t('s', 'с')}
          </button>
        </div>

        {nextEx && nextLog && nextSlot && step && (
          <div className="rest-next">
            <img src={exerciseThumb(nextEx.id)} alt="" />
            <div className="grow">
              <div className="eyebrow" style={{ color: 'hsl(220 18% 70%)' }}>
                {t(`Up next · set ${step.set + 1} of ${nextLog.sets.length}`, `Далее · подход ${step.set + 1} из ${nextLog.sets.length}`)}
              </div>
              <div style={{ fontWeight: 750, lineHeight: 1.25 }}>{nextEx.name}</div>
              <div className="small" style={{ color: 'hsl(220 18% 72%)' }}>
                {repsLabelL(nextSlot, lang)}
                {nextSlot.timed ? '' : ` ${t('reps', 'повт.')}`}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="rest-foot">
        <button type="button" className="btn btn-primary btn-lg" onClick={onSkip} id="rest-skip">
          {t('Skip rest', 'Пропустить отдых')} <Icon name="right" />
        </button>
      </div>
    </div>
  )
}
