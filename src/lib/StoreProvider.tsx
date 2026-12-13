import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { cleanPlans, cleanSessions, cleanSettings, parseBackup } from './backup'
import { todayISO } from './progress'
import { STORAGE_KEYS, StoreContext, readJSON } from './store'
import type { Store } from './store'
import type { ActiveSession } from './session'
import { ApiError, syncApi } from './sync'
import { DEFAULT_SETTINGS } from './types'
import type { CustomPlan, Session, Settings, SyncStatus } from './types'

function readString(key: string): string {
  try {
    return localStorage.getItem(key) ?? ''
  } catch {
    return ''
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(() => cleanSettings(readJSON<unknown>(STORAGE_KEYS.settings, {})))
  const [sessions, setSessions] = useState<Session[]>(() => cleanSessions(readJSON<unknown>(STORAGE_KEYS.sessions, [])).sessions)
  const [customPlans, setCustomPlans] = useState<CustomPlan[]>(() => cleanPlans(readJSON<unknown>(STORAGE_KEYS.plans, [])))
  const [active, setActiveState] = useState<ActiveSession | null>(() =>
    readJSON<ActiveSession | null>(STORAGE_KEYS.active, null),
  )
  const [syncKey, setSyncKeyState] = useState<string>(() => readString(STORAGE_KEYS.syncKey))
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle')
  const [syncError, setSyncError] = useState<string | null>(null)
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null)

  const stateRef = useRef({ settings, sessions, customPlans, syncKey })
  useEffect(() => {
    stateRef.current = { settings, sessions, customPlans, syncKey }
  }, [settings, sessions, customPlans, syncKey])

  useEffect(() => localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings)), [settings])
  useEffect(() => localStorage.setItem(STORAGE_KEYS.sessions, JSON.stringify(sessions)), [sessions])
  useEffect(() => localStorage.setItem(STORAGE_KEYS.plans, JSON.stringify(customPlans)), [customPlans])
  useEffect(() => {
    if (active) localStorage.setItem(STORAGE_KEYS.active, JSON.stringify(active))
    else localStorage.removeItem(STORAGE_KEYS.active)
  }, [active])

  const handleSyncError = useCallback((err: unknown) => {
    if (err instanceof ApiError) {
      if (err.status === 401) {
        setSyncStatus('unauthorized')
        setSyncError('Wrong sync passphrase.')
        return
      }
      if (err.status === 503) {
        setSyncStatus('unconfigured')
        setSyncError('Server DB not configured.')
        return
      }
      setSyncStatus('error')
      setSyncError(err.message)
      return
    }
    setSyncStatus('error')
    setSyncError(err instanceof Error ? err.message : 'Sync failed.')
  }, [])

  const syncNow = useCallback(
    async (overrideKey?: string): Promise<{ ok: boolean; message: string }> => {
      const key = (overrideKey ?? stateRef.current.syncKey).trim()
      setSyncStatus('syncing')
      setSyncError(null)
      try {
        const health = await syncApi.health()
        if (!health.dbConfigured) {
          setSyncStatus('unconfigured')
          setSyncError('Server D1 database is not bound on this host.')
          return { ok: false, message: 'Server database not configured.' }
        }
        if (health.authRequired && !key) {
          setSyncStatus('unauthorized')
          setSyncError('Enter your sync passphrase to connect.')
          return { ok: false, message: 'Passphrase required.' }
        }

        const remote = await syncApi.pull(key)
        const remoteSessions = cleanSessions(remote.sessions).sessions
        const remotePlans = cleanPlans(remote.customPlans)
        const remoteSettings = remote.settings ? cleanSettings(remote.settings) : null

        const local = stateRef.current
        // Merge sessions (union by id)
        const mergedSessionsMap = new Map<string, Session>()
        for (const s of remoteSessions) mergedSessionsMap.set(s.id, s)
        const localOnlySessions: Session[] = []
        for (const s of local.sessions) {
          if (!mergedSessionsMap.has(s.id)) {
            mergedSessionsMap.set(s.id, s)
            localOnlySessions.push(s)
          }
        }
        const mergedSessions = [...mergedSessionsMap.values()].sort((a, b) => a.startedAt - b.startedAt)

        // Merge custom plans (latest updatedAt wins)
        const mergedPlansMap = new Map<string, CustomPlan>()
        for (const p of remotePlans) mergedPlansMap.set(p.id, p)
        const plansToPush: CustomPlan[] = []
        for (const p of local.customPlans) {
          const existing = mergedPlansMap.get(p.id)
          if (!existing || p.updatedAt > existing.updatedAt) {
            mergedPlansMap.set(p.id, p)
            plansToPush.push(p)
          }
        }
        const mergedPlans = [...mergedPlansMap.values()].sort((a, b) => b.updatedAt - a.updatedAt)

        // Settings: prefer remote if present, else push local
        const mergedSettings = remoteSettings ?? local.settings

        setSessions(mergedSessions)
        setCustomPlans(mergedPlans)
        if (remoteSettings) setSettings(remoteSettings)

        if (localOnlySessions.length > 0 || plansToPush.length > 0 || !remoteSettings) {
          await syncApi.pushAll(key, {
            sessions: localOnlySessions,
            customPlans: plansToPush,
            settings: mergedSettings,
          })
        }

        setSyncStatus('synced')
        setLastSyncedAt(Date.now())
        return { ok: true, message: `Synced ${mergedSessions.length} sessions & ${mergedPlans.length} custom plans.` }
      } catch (err) {
        handleSyncError(err)
        return { ok: false, message: err instanceof Error ? err.message : 'Sync failed.' }
      }
    },
    [handleSyncError],
  )

  // Auto-sync once on startup if a syncKey is saved (or if local dev server requires no auth).
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const health = await syncApi.health()
        if (cancelled || !health.dbConfigured) return
        if (!health.authRequired || stateRef.current.syncKey.trim()) {
          await syncNow()
        }
      } catch {
        // Offline or Vite-only static dev server without Worker API: stay quiet in local mode.
      }
    })()
    return () => {
      cancelled = true
    }
  }, [syncNow])

  const setSyncKey = useCallback((key: string) => {
    const trimmed = key.trim()
    setSyncKeyState(trimmed)
    if (trimmed) localStorage.setItem(STORAGE_KEYS.syncKey, trimmed)
    else {
      localStorage.removeItem(STORAGE_KEYS.syncKey)
      setSyncStatus('idle')
      setSyncError(null)
    }
  }, [])

  const runRemote = useCallback(
    (fn: (key: string) => Promise<unknown>) => {
      const key = stateRef.current.syncKey.trim()
      if (syncStatus === 'unconfigured' || syncStatus === 'unauthorized') return
      if (!key && syncStatus !== 'synced') return
      void fn(key)
        .then(() => {
          setSyncStatus('synced')
          setLastSyncedAt(Date.now())
          setSyncError(null)
        })
        .catch(handleSyncError)
    },
    [handleSyncError, syncStatus],
  )

  const updateSettings = useCallback(
    (patch: Partial<Settings>) => {
      setSettings((s) => {
        const next = { ...s, ...patch }
        runRemote((key) => syncApi.saveSettings(key, next))
        return next
      })
    },
    [runRemote],
  )

  const saveSession = useCallback(
    (s: Session) => {
      setSessions((list) => [...list.filter((x) => x.id !== s.id), s].sort((a, b) => a.startedAt - b.startedAt))
      setSettings((cur) => {
        if (cur.programStart) return cur
        const next = { ...cur, programStart: todayISO(new Date(s.startedAt)) }
        runRemote((key) => syncApi.saveSettings(key, next))
        return next
      })
      runRemote((key) => syncApi.saveSession(key, s))
    },
    [runRemote],
  )

  const deleteSession = useCallback(
    (id: string) => {
      setSessions((list) => list.filter((x) => x.id !== id))
      runRemote((key) => syncApi.deleteSession(key, id))
    },
    [runRemote],
  )

  const savePlan = useCallback(
    (p: CustomPlan) => {
      setCustomPlans((list) => [...list.filter((x) => x.id !== p.id), p].sort((a, b) => b.updatedAt - a.updatedAt))
      runRemote((key) => syncApi.savePlan(key, p))
    },
    [runRemote],
  )

  const deletePlan = useCallback(
    (id: string) => {
      setCustomPlans((list) => list.filter((x) => x.id !== id))
      runRemote((key) => syncApi.deletePlan(key, id))
    },
    [runRemote],
  )

  const importData = useCallback(
    (data: unknown) => {
      const backup = parseBackup(data)
      setSessions(backup.sessions)
      if (backup.customPlans.length > 0) setCustomPlans(backup.customPlans)
      if (backup.settings) setSettings(backup.settings)
      runRemote((key) =>
        syncApi.pushAll(key, {
          sessions: backup.sessions,
          customPlans: backup.customPlans.length > 0 ? backup.customPlans : stateRef.current.customPlans,
          settings: backup.settings ?? stateRef.current.settings,
        }),
      )
      return { imported: backup.sessions.length, dropped: backup.dropped }
    },
    [runRemote],
  )

  const resetAll = useCallback(() => {
    setSessions([])
    setCustomPlans([])
    setSettings(DEFAULT_SETTINGS)
    setActiveState(null)
  }, [])

  const value = useMemo<Store>(
    () => ({
      settings,
      sessions,
      customPlans,
      active,
      syncKey,
      syncStatus,
      syncError,
      lastSyncedAt,
      updateSettings,
      setActive: setActiveState,
      saveSession,
      deleteSession,
      savePlan,
      deletePlan,
      setSyncKey,
      syncNow,
      importData,
      resetAll,
    }),
    [
      settings,
      sessions,
      customPlans,
      active,
      syncKey,
      syncStatus,
      syncError,
      lastSyncedAt,
      updateSettings,
      saveSession,
      deleteSession,
      savePlan,
      deletePlan,
      setSyncKey,
      syncNow,
      importData,
      resetAll,
    ],
  )

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}
