import { useCallback, useEffect, useState } from 'react'
import { COOL_DOWN, WARM_UP } from './data/program'
import { Icon } from './components/Icon'
import type { IconName } from './components/Icon'
import { StoreProvider } from './lib/StoreProvider'
import { createCustomSession, createSession } from './lib/session'
import { useStore } from './lib/store'
import { unlockAudio } from './lib/timer'
import type { CustomPlan, WorkoutId } from './lib/types'
import { SessionView } from './session/SessionView'
import { GuideView } from './views/GuideView'
import { HistoryView } from './views/HistoryView'
import { HomeView } from './views/HomeView'
import { LibraryView } from './views/LibraryView'
import { SettingsView } from './views/SettingsView'

type Tab = 'home' | 'library' | 'history' | 'guide' | 'settings'

const NAV: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'home', label: 'Train', icon: 'home' },
  { id: 'library', label: 'Exercises', icon: 'library' },
  { id: 'history', label: 'History', icon: 'calendar' },
  { id: 'guide', label: 'Guide', icon: 'book' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
]

function AppShell() {
  const { authLoading, settings, sessions, active, setActive } = useStore()
  const [tab, setTab] = useState<Tab>('home')
  const [sessionOpen, setSessionOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const showToast = useCallback((msg: string) => {
    setToast(msg)
  }, [])

  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(() => setToast(null), 2600)
    return () => window.clearTimeout(id)
  }, [toast])

  const startWorkout = (w: WorkoutId) => {
    unlockAudio()
    if (active && active.workout !== w) {
      const label = active.planName ?? `Workout ${active.workout}`
      if (!window.confirm(`You already have ${label} in progress. Replace it with Workout ${w}?`)) return
    }
    if (!active || active.workout !== w) {
      setActive(createSession(w, sessions, settings, WARM_UP.length, COOL_DOWN.length))
    }
    setSessionOpen(true)
  }

  const startCustomPlan = (plan: CustomPlan) => {
    unlockAudio()
    if (active && active.planId !== plan.id) {
      const label = active.planName ?? `Workout ${active.workout}`
      if (!window.confirm(`You already have ${label} in progress. Replace it with ${plan.name}?`)) return
    }
    if (!active || active.planId !== plan.id) {
      setActive(createCustomSession(plan, sessions, settings, WARM_UP.length, COOL_DOWN.length))
    }
    setSessionOpen(true)
  }

  return (
    <div className="app">
      <nav className="nav" aria-label="Main navigation">
        <div className="nav-brand">
          <span className="logo">
            <Icon name="band" />
          </span>
          <span>BandFit</span>
        </div>
        {NAV.map((item) => (
          <button
            key={item.id}
            type="button"
            className="nav-btn"
            id={`nav-${item.id}`}
            aria-current={tab === item.id ? 'page' : undefined}
            onClick={() => setTab(item.id)}
          >
            <Icon name={item.icon} />
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <main className="main">
        {authLoading ? (
          <div className="page" style={{ paddingTop: 40, textAlign: 'center' }} id="auth-loading">
            <p className="muted">Loading your account…</p>
          </div>
        ) : (
          <>
            {tab === 'home' && (
              <HomeView
                onStart={startWorkout}
                onStartCustom={startCustomPlan}
                onResume={() => setSessionOpen(true)}
                onToast={showToast}
              />
            )}
            {tab === 'library' && <LibraryView />}
            {tab === 'history' && <HistoryView />}
            {tab === 'guide' && <GuideView />}
            {tab === 'settings' && <SettingsView onToast={showToast} />}
          </>
        )}
      </main>

      {!authLoading && active && sessionOpen && <SessionView onMinimize={() => setSessionOpen(false)} />}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  )
}

export default function App() {
  return (
    <StoreProvider>
      <AppShell />
    </StoreProvider>
  )
}
