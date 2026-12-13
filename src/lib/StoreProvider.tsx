import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { todayISO } from './progress'
import { STORAGE_KEYS, StoreContext, readJSON } from './store'
import type { Store } from './store'
import type { ActiveSession } from './session'
import { DEFAULT_SETTINGS } from './types'
import type { Session, Settings } from './types'

export function StoreProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(() => ({
    ...DEFAULT_SETTINGS,
    ...readJSON<Partial<Settings>>(STORAGE_KEYS.settings, {}),
  }))
  const [sessions, setSessions] = useState<Session[]>(() => readJSON<Session[]>(STORAGE_KEYS.sessions, []))
  const [active, setActiveState] = useState<ActiveSession | null>(() =>
    readJSON<ActiveSession | null>(STORAGE_KEYS.active, null),
  )

  useEffect(() => localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings)), [settings])
  useEffect(() => localStorage.setItem(STORAGE_KEYS.sessions, JSON.stringify(sessions)), [sessions])
  useEffect(() => {
    if (active) localStorage.setItem(STORAGE_KEYS.active, JSON.stringify(active))
    else localStorage.removeItem(STORAGE_KEYS.active)
  }, [active])

  const updateSettings = useCallback((patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch })), [])

  const saveSession = useCallback((s: Session) => {
    setSessions((list) => [...list.filter((x) => x.id !== s.id), s].sort((a, b) => a.startedAt - b.startedAt))
    setSettings((cur) => (cur.programStart ? cur : { ...cur, programStart: todayISO(new Date(s.startedAt)) }))
  }, [])

  const deleteSession = useCallback((id: string) => setSessions((list) => list.filter((x) => x.id !== id)), [])

  const importData = useCallback((data: unknown) => {
    const d = data as { settings?: Partial<Settings>; sessions?: Session[] }
    if (!d || !Array.isArray(d.sessions)) throw new Error('This file does not look like a BandFit backup.')
    setSessions([...d.sessions].sort((a, b) => a.startedAt - b.startedAt))
    if (d.settings) setSettings({ ...DEFAULT_SETTINGS, ...d.settings })
  }, [])

  const resetAll = useCallback(() => {
    setSessions([])
    setSettings(DEFAULT_SETTINGS)
    setActiveState(null)
  }, [])

  const value = useMemo<Store>(
    () => ({
      settings,
      sessions,
      active,
      updateSettings,
      setActive: setActiveState,
      saveSession,
      deleteSession,
      importData,
      resetAll,
    }),
    [settings, sessions, active, updateSettings, saveSession, deleteSession, importData, resetAll],
  )

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}
