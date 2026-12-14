import { useState } from 'react'
import type { FormEvent } from 'react'
import { useI18n } from '../lib/i18n'
import { useStore } from '../lib/store'
import { GoogleButton } from './GoogleButton'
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
  const { login, register, googleAuthEnabled } = useStore()
  const { t } = useI18n()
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
      title={mode === 'login' ? t('Sign in', 'Вход') : t('Create account', 'Создать аккаунт')}
      eyebrow={t('Personal FormArc account', 'Личный аккаунт FormArc')}
      onClose={onClose}
      id="auth-sheet"
    >
      {googleAuthEnabled && (
        <>
          <GoogleButton
            id="auth-google"
            block
            label={t('Continue with Google', 'Войти через Google')}
          />
          <div className="auth-divider">
            <span>{t('or with username', 'или по логину')}</span>
          </div>
        </>
      )}

      <div className="seg" role="group" aria-label={t('Authentication mode', 'Режим входа')} style={{ alignSelf: 'flex-start' }}>
        <button
          type="button"
          id="auth-mode-login"
          aria-pressed={mode === 'login'}
          onClick={() => {
            setMode('login')
            setError(null)
          }}
        >
          {t('Sign in', 'Вход')}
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
          {t('Create account', 'Регистрация')}
        </button>
      </div>

      <p className="small muted">
        {mode === 'login'
          ? t('Sign in to load your private workout history, custom plans, and settings.', 'Войдите, чтобы загрузить свою историю тренировок, личные планы и настройки.')
          : t(
              'Create your own account to keep your custom plans and workout history private and synced across devices.',
              'Создайте аккаунт, чтобы ваши планы и история тренировок хранились приватно и синхронизировались между устройствами.',
            )}
      </p>

      <form className="stack" onSubmit={(e) => void submit(e)}>
        <div className="field">
          <label htmlFor="auth-username">{t('Username', 'Логин')}</label>
          <input
            id="auth-username"
            type="text"
            className="input"
            autoComplete="username"
            autoCapitalize="none"
            placeholder={t('e.g. eugene', 'например, eugene')}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
          {mode === 'register' && (
            <span className="tiny muted">{t('3–24 characters: letters, numbers, `_` or `-`', '3–24 символа: латинские буквы, цифры, `_` или `-`')}</span>
          )}
        </div>

        {mode === 'register' && (
          <div className="field">
            <label htmlFor="auth-display-name">{t('Display name (optional)', 'Имя (необязательно)')}</label>
            <input
              id="auth-display-name"
              type="text"
              className="input"
              autoComplete="name"
              placeholder={t('e.g. Eugene', 'например, Евгений')}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </div>
        )}

        <div className="field">
          <label htmlFor="auth-password">{t('Password', 'Пароль')}</label>
          <input
            id="auth-password"
            type="password"
            className="input"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            placeholder={mode === 'register' ? t('At least 6 characters', 'Минимум 6 символов') : t('Enter password', 'Введите пароль')}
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
          {busy ? t('Please wait…', 'Подождите…') : mode === 'login' ? t('Sign in', 'Войти') : t('Create account', 'Создать аккаунт')}
        </button>
      </form>
    </Sheet>
  )
}
