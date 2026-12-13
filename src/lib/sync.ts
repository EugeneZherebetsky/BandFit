import type { CustomPlan, Session, Settings } from './types'

export interface HealthResponse {
  ok: boolean
  dbConfigured: boolean
  secretConfigured: boolean
  authRequired: boolean
}

export interface SyncDeletions {
  sessions: Record<string, number>
  plans: Record<string, number>
}

export interface SyncPullResponse {
  sessions: Session[]
  customPlans: CustomPlan[]
  settings: Settings | null
  deletions?: SyncDeletions
  serverTime: number
}

function headers(syncKey: string): HeadersInit {
  const h: Record<string, string> = { 'content-type': 'application/json' }
  if (syncKey.trim()) h.authorization = `Bearer ${syncKey.trim()}`
  return h
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function req<T>(path: string, init: RequestInit): Promise<T> {
  const res = await fetch(path, init)
  const contentType = res.headers.get('content-type') ?? ''
  if (!contentType.includes('application/json')) {
    throw new ApiError(res.status || 503, 'Server API is not available on this host.')
  }
  const body = (await res.json()) as Record<string, unknown>
  if (!res.ok) {
    throw new ApiError(res.status, typeof body.error === 'string' ? body.error : `Request failed (${res.status})`)
  }
  return body as T
}

export const syncApi = {
  health: () => req<HealthResponse>('/api/health', { method: 'GET' }),

  pull: (syncKey: string) =>
    req<SyncPullResponse>('/api/sync', {
      method: 'GET',
      headers: headers(syncKey),
    }),

  pushAll: (
    syncKey: string,
    payload: { sessions: Session[]; customPlans: CustomPlan[]; settings: Settings; deletions?: SyncDeletions },
  ) =>
    req<{ ok: boolean; applied: number; serverTime: number }>('/api/sync/push', {
      method: 'POST',
      headers: headers(syncKey),
      body: JSON.stringify(payload),
    }),

  saveSession: (syncKey: string, session: Session) =>
    req<{ ok: boolean; id: string }>('/api/sessions', {
      method: 'POST',
      headers: headers(syncKey),
      body: JSON.stringify(session),
    }),

  deleteSession: (syncKey: string, id: string) =>
    req<{ ok: boolean; id: string; deletedAt?: number }>(`/api/sessions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: headers(syncKey),
    }),

  savePlan: (syncKey: string, plan: CustomPlan) =>
    req<{ ok: boolean; id: string }>('/api/plans', {
      method: 'POST',
      headers: headers(syncKey),
      body: JSON.stringify(plan),
    }),

  deletePlan: (syncKey: string, id: string) =>
    req<{ ok: boolean; id: string; deletedAt?: number }>(`/api/plans/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: headers(syncKey),
    }),

  saveSettings: (syncKey: string, settings: Settings) =>
    req<{ ok: boolean }>('/api/settings', {
      method: 'PUT',
      headers: headers(syncKey),
      body: JSON.stringify(settings),
    }),
}
