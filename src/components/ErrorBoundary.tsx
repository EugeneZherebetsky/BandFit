import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { STORAGE_KEYS } from '../lib/store'

interface State {
  error: Error | null
}

/** Last-resort screen so a bad saved state can't leave the app stuck on a blank page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('BandFit crashed', error, info.componentStack)
  }

  private downloadData = () => {
    const raw: Record<string, string | null> = {}
    for (const key of Object.values(STORAGE_KEYS)) raw[key] = localStorage.getItem(key)
    const url = URL.createObjectURL(new Blob([JSON.stringify(raw, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'bandfit-raw-data.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  private discardWorkout = () => {
    localStorage.removeItem(STORAGE_KEYS.active)
    location.reload()
  }

  private resetAll = () => {
    if (!window.confirm('Erase all saved workouts and settings on this device?')) return
    for (const key of Object.values(STORAGE_KEYS)) localStorage.removeItem(key)
    location.reload()
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="page" id="app-error" role="alert" style={{ maxWidth: 520, margin: '0 auto' }}>
        <h1>Something went wrong</h1>
        <p className="muted">
          BandFit hit an error, probably from saved data it couldn't read. Try the options below in order. Download your data first so nothing is lost.
        </p>
        <p className="small muted">{this.state.error.message}</p>
        <div className="stack">
          <button type="button" className="btn btn-primary btn-lg btn-block" onClick={() => location.reload()} id="error-reload">
            Reload
          </button>
          <button type="button" className="btn btn-ghost btn-lg btn-block" onClick={this.downloadData} id="error-download">
            Download my data
          </button>
          <button type="button" className="btn btn-ghost btn-lg btn-block" onClick={this.discardWorkout} id="error-discard-active">
            Discard the workout in progress
          </button>
          <button type="button" className="btn btn-danger btn-lg btn-block" onClick={this.resetAll} id="error-reset">
            Erase all data
          </button>
        </div>
      </div>
    )
  }
}
