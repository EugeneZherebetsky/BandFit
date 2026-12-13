import { useState } from 'react'
import type { FormEvent } from 'react'
import { useStore } from '../lib/store'
import { Sheet } from './ui'

export function AuthSheet({
  initialMode = 'login',
  onClose,
  onSuccess,
}: {
  initialMode?: 'login' | 'register'
  onClose: () => void
  onSuccess: (message: string) => void
}) {
  const { login, register } = useStore()
  const [mode, setMode] = useState<'login' | 'register'>(initialMode)
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    const res =
      mode === 'login'
        ? await login(username, password)
        : await register(username, password, displayName || undefined)
    setBusy(false)
    if (res.ok) {
      onSuccess(res.message)
      onClose()
    } else {
      setError(res.message)
    }
  }

  return (
    <Sheet
      title={mode === 'login' ? 'Sign in' : 'Create account'}
      eyebrow="Personal BandFit account"
      onClose={onClose}
      id="auth-sheet"
    >
      <div className="seg" role="group" aria-label="Authentication mode" style={{ alignSelf: 'flex-start' }}>
        <button
          type="button"
          id="auth-mode-login"
          aria-pressed={mode === 'login'}
          onClick={() => {
            setMode('login')
            setError(null)
          }}
        >
          Sign in
        </button>
        <button
          type="button"
          id="auth-mode-register"
          aria-pressed={mode === 'register'}
          onClick={() => {
            setMode('register')
            setError(null)
          }}
        >
          Create account
        </button>
      </div>

      <p className="small muted">
        {mode === 'login'
          ? 'Sign in to load your private workout history, custom plans, and settings.'
          : 'Create your own account to keep your custom plans and workout history private and synced across devices.'}
      </p>

      <form className="stack" onSubmit={(e) => void submit(e)}>
        <div className="field">
          <label htmlFor="auth-username">Username</label>
          <input
            id="auth-username"
            type="text"
            className="input"
            autoComplete="username"
            autoCapitalize="none"
            placeholder="e.g. eugene"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
          {mode === 'register' && (
            <span className="tiny muted">3–24 characters: letters, numbers, `_` or `-`</span>
          )}
        </div>

        {mode === 'register' && (
          <div className="field">
            <label htmlFor="auth-display-name">Display name (optional)</label>
            <input
              id="auth-display-name"
              type="text"
              className="input"
              autoComplete="name"
              placeholder="e.g. Eugene"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </div>
        )}

        <div className="field">
          <label htmlFor="auth-password">Password</label>
          <input
            id="auth-password"
            type="password"
            className="input"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            placeholder={mode === 'register' ? 'At least 6 characters' : 'Enter password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        {error && (
          <div className="tiny" style={{ color: 'var(--danger)', fontWeight: 700 }} id="auth-error">
            {error}
          </div>
        )}

        <button type="submit" className="btn btn-primary btn-lg btn-block" id="auth-submit" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
        </button>
      </form>
    </Sheet>
  )
}
