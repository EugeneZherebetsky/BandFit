import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { AuthSheet } from '../components/AuthSheet'
import { Icon } from '../components/Icon'
import { Switch } from '../components/ui'
import { todayISO, weekInfo } from '../lib/progress'
import { useStore } from '../lib/store'
import { syncApi } from '../lib/sync'
import { sounds, unlockAudio } from '../lib/timer'
import type { SyncStatus } from '../lib/types'

const SYNC_LABELS: Record<SyncStatus, { label: string; cls: string }> = {
  idle: { label: 'Local only', cls: '' },
  syncing: { label: 'Syncing…', cls: 'tag-info' },
  synced: { label: 'Synced', cls: 'tag-band' },
  unauthorized: { label: 'Sign in needed', cls: 'tag-warn' },
  unconfigured: { label: 'DB not bound', cls: 'tag-warn' },
  error: { label: 'Sync error', cls: 'tag-accent' },
}

export function SettingsView({ onToast }: { onToast: (msg: string) => void }) {
  const {
    user,
    settings,
    sessions,
    customPlans,
    syncStatus,
    syncError,
    lastSyncedAt,
    updateSettings,
    logout,
    syncNow,
    importData,
    resetAll,
  } = useStore()
  const [authModal, setAuthModal] = useState<'login' | 'register' | null>(null)
  const [legacy, setLegacy] = useState<{
    available: boolean
    sessions: number
    customPlans: number
    hasSettings: boolean
    requiresPassphrase: boolean
  } | null>(null)
  const [legacyPass, setLegacyPass] = useState('')
  const [claiming, setClaiming] = useState(false)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const info = weekInfo(settings.programStart)
  const badge = SYNC_LABELS[syncStatus]

  useEffect(() => {
    if (!user) return
    let cancelled = false
    void syncApi
      .legacyStatus()
      .then((res) => {
        if (!cancelled) setLegacy(res.available ? res : null)
      })
      .catch(() => {
        if (!cancelled) setLegacy(null)
      })
    return () => {
      cancelled = true
    }
  }, [user])

  const claimLegacy = async () => {
    setClaiming(true)
    try {
      const res = await syncApi.claimLegacy(legacyPass)
      setLegacy(null)
      setLegacyPass('')
      await syncNow()
      onToast(`Claimed ${res.claimedSessions} sessions & ${res.claimedPlans} plans into your account`)
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not claim legacy data')
    } finally {
      setClaiming(false)
    }
  }

  const exportJSON = () => {
    const payload = { version: 2, exportedAt: new Date().toISOString(), settings, sessions, customPlans }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `bandfit-backup-${todayISO()}.json`
    a.click()
    URL.revokeObjectURL(url)
    onToast('Backup downloaded')
  }

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const parsed = JSON.parse(await file.text())
      const { imported, dropped } = importData(parsed)
      onToast(dropped ? `Imported ${imported} workouts, skipped ${dropped} unreadable` : `Imported ${imported} workouts`)
    } catch (err) {
      onToast(err instanceof SyntaxError ? 'This file is not valid JSON.' : err instanceof Error ? err.message : 'Could not read backup file')
    }
  }

  return (
    <div className="page" id="page-settings">
      <header className="page-head">
        <div>
          <span className="eyebrow">Preferences</span>
          <h1>Settings</h1>
        </div>
      </header>

      <section className="section">
        <div className="section-head">
          <h2>Account &amp; cloud sync</h2>
          <span className={`tag ${badge.cls}`} id="sync-status-badge">
            <Icon name="cloud" /> {badge.label}
          </span>
        </div>

        <div className="card card-pad stack">
          {user ? (
            <>
              <div className="row between wrap" style={{ gap: 12 }}>
                <div className="row">
                  <span className="w-badge" data-w="Custom">
                    {user.displayName.slice(0, 1).toUpperCase()}
                  </span>
                  <div>
                    <div style={{ fontWeight: 750 }} id="account-display-name">
                      {user.displayName}
                    </div>
                    <div className="small muted" id="account-username">
                      @{user.username}
                    </div>
                  </div>
                </div>
                <div className="row" style={{ gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    id="sync-now"
                    disabled={syncStatus === 'syncing'}
                    onClick={() => void syncNow().then((r) => onToast(r.message))}
                  >
                    Sync now
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    id="auth-logout"
                    onClick={() =>
                      void logout().then(() => {
                        onToast('Signed out')
                      })
                    }
                  >
                    Sign out
                  </button>
                </div>
              </div>
              {syncError && (
                <div className="tiny" style={{ color: 'var(--danger)', fontWeight: 600 }} id="sync-error">
                  {syncError}
                </div>
              )}
              {lastSyncedAt && (
                <div className="tiny muted">Last synced at {new Date(lastSyncedAt).toLocaleTimeString()}</div>
              )}
              {legacy && (
                <div className="callout callout-info" style={{ flexDirection: 'column', gap: 10 }} id="legacy-claim-box">
                  <div className="row">
                    <Icon name="download" />
                    <span>
                      <b>Previous cloud data found:</b> {legacy.sessions} sessions, {legacy.customPlans} custom plans
                      {legacy.hasSettings ? ', and saved settings' : ''} from before multi-user accounts.
                    </span>
                  </div>
                  <div className="row wrap" style={{ gap: 8 }}>
                    {legacy.requiresPassphrase && (
                      <input
                        type="password"
                        id="legacy-passphrase"
                        className="input grow"
                        placeholder="Enter previous SYNC_SECRET passphrase…"
                        value={legacyPass}
                        onChange={(e) => setLegacyPass(e.target.value)}
                      />
                    )}
                    <button
                      type="button"
                      className="btn btn-primary"
                      id="claim-legacy"
                      disabled={claiming || (legacy.requiresPassphrase && !legacyPass.trim())}
                      onClick={() => void claimLegacy()}
                    >
                      {claiming ? 'Claiming…' : 'Claim into my account'}
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <p className="small muted">
                Sign in or create a free personal account to save your workout history and custom plans privately in the cloud, separate from other users.
              </p>
              <div className="row wrap">
                <button
                  type="button"
                  className="btn btn-primary"
                  id="settings-sign-in"
                  onClick={() => setAuthModal('login')}
                >
                  <Icon name="user" /> Sign in
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  id="settings-register"
                  onClick={() => setAuthModal('register')}
                >
                  Create account
                </button>
              </div>
            </>
          )}
        </div>
      </section>

      <section className="section">
        <h2>Program &amp; gear</h2>
        <div className="card list">
          <div className="list-item between">
            <div>
              <div style={{ fontWeight: 700 }}>Door anchor</div>
              <div className="small muted">Turn off to auto-swap Face Pull (#9 → #5) and show no-anchor tips</div>
            </div>
            <Switch
              id="setting-anchor"
              checked={settings.hasDoorAnchor}
              onChange={(v) => updateSettings({ hasDoorAnchor: v })}
              label="I have a door anchor"
            />
          </div>

          <div className="list-item between wrap">
            <div>
              <div style={{ fontWeight: 700 }}>Program start date</div>
              <div className="small muted">
                Currently Week {info.week} ({info.phase.name} phase)
              </div>
            </div>
            <input
              type="date"
              id="setting-start"
              className="input"
              style={{ width: 'auto' }}
              value={settings.programStart ?? ''}
              onChange={(e) => updateSettings({ programStart: e.target.value || null })}
            />
          </div>

          <div className="list-item between wrap">
            <div>
              <div style={{ fontWeight: 700 }}>Default rest adjustment</div>
              <div className="small muted">Added to every rest timer ({settings.restOffset >= 0 ? `+${settings.restOffset}` : settings.restOffset} s)</div>
            </div>
            <div className="seg" role="group" aria-label="Rest adjustment">
              {[-15, 0, 15, 30].map((v) => (
                <button
                  key={v}
                  type="button"
                  id={`rest-offset-${v}`}
                  aria-pressed={settings.restOffset === v}
                  onClick={() => updateSettings({ restOffset: v })}
                >
                  {v === 0 ? 'Std' : v > 0 ? `+${v}s` : `${v}s`}
                </button>
              ))}
            </div>
          </div>

          <div className="list-item between wrap">
            <div>
              <div style={{ fontWeight: 700 }}>Weight unit</div>
              <div className="small muted">Default unit when logging weights instead of band resistance</div>
            </div>
            <div className="seg" role="group" aria-label="Weight unit">
              {(['kg', 'lb'] as const).map((u) => (
                <button
                  key={u}
                  type="button"
                  id={`weight-unit-${u}`}
                  aria-pressed={settings.weightUnit === u}
                  onClick={() => updateSettings({ weightUnit: u })}
                >
                  {u}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <h2>Timers &amp; workout</h2>
        <div className="card list">
          <div className="list-item between">
            <div>
              <div style={{ fontWeight: 700 }}>Sound cues</div>
              <div className="small muted">3-2-1 countdown beeps and finish chime</div>
            </div>
            <div className="row">
              <button
                type="button"
                className="btn btn-quiet"
                onClick={() => {
                  unlockAudio()
                  sounds.done()
                }}
                id="test-sound"
              >
                <Icon name="sound" /> Test
              </button>
              <Switch id="setting-sound" checked={settings.sound} onChange={(v) => updateSettings({ sound: v })} label="Sound cues" />
            </div>
          </div>

          <div className="list-item between">
            <div>
              <div style={{ fontWeight: 700 }}>Vibration</div>
              <div className="small muted">Haptic buzz when rest ends (on supported devices)</div>
            </div>
            <Switch id="setting-vibe" checked={settings.vibration} onChange={(v) => updateSettings({ vibration: v })} label="Vibration" />
          </div>

          <div className="list-item between">
            <div>
              <div style={{ fontWeight: 700 }}>Keep screen awake</div>
              <div className="small muted">Prevent screen lock while a session is running</div>
            </div>
            <Switch id="setting-awake" checked={settings.keepAwake} onChange={(v) => updateSettings({ keepAwake: v })} label="Keep screen awake" />
          </div>

          <div className="list-item between">
            <div>
              <div style={{ fontWeight: 700 }}>Pre-workout safety check</div>
              <div className="small muted">Quick band inspection reminder before warm-up</div>
            </div>
            <Switch
              id="setting-safety"
              checked={settings.showSafetyCheck}
              onChange={(v) => updateSettings({ showSafetyCheck: v })}
              label="Pre-workout safety check"
            />
          </div>
        </div>
      </section>

      <section className="section">
        <h2>Your data</h2>
        <p className="small muted">Data is cached locally for offline use and synced privately to your account when signed in. Export a JSON backup anytime.</p>
        <div className="row wrap">
          <button type="button" className="btn btn-ghost" onClick={exportJSON} id="export-data">
            <Icon name="download" /> Export JSON
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => fileRef.current?.click()} id="import-data">
            <Icon name="upload" /> Import JSON
          </button>
          <input ref={fileRef} type="file" accept="application/json" className="sr-only" onChange={onFile} />
        </div>
        <div>
          <button
            type="button"
            className="btn btn-danger"
            id="reset-data"
            onClick={() => {
              if (window.confirm('Erase all local workouts, custom plans, and reset settings on this device?')) {
                resetAll()
                onToast('Local data cleared')
              }
            }}
          >
            <Icon name="trash" /> Clear local data
          </button>
        </div>
      </section>

      {authModal && <AuthSheet initialMode={authModal} onClose={() => setAuthModal(null)} onSuccess={onToast} />}
    </div>
  )
}
