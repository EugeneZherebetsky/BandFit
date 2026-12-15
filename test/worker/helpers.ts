import worker, { type Env } from '../../worker/index'
import { migratedDb, type FakeD1 } from './fakeD1'

export const ORIGIN = 'https://fit.example.test'

export function makeEnv(overrides: Partial<Env> = {}): Env & { DB: D1Database } {
  const db: FakeD1 = migratedDb()
  return {
    ASSETS: { fetch: async () => new Response('asset') } as unknown as Fetcher,
    DB: db as unknown as D1Database,
    ...overrides,
  } as Env & { DB: D1Database }
}

export async function call(
  env: Env,
  path: string,
  init: { method?: string; body?: unknown; cookie?: string; headers?: Record<string, string> } = {},
): Promise<Response> {
  const headers = new Headers(init.headers)
  if (init.cookie) headers.set('cookie', init.cookie)
  if (init.body !== undefined) headers.set('content-type', 'application/json')
  const request = new Request(`${ORIGIN}${path}`, {
    method: init.method ?? 'GET',
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  })
  return worker.fetch(request, env)
}

/** Returns "name=value" for the session cookie set by a response, for use in later requests. */
export function sessionCookieFrom(res: Response): string {
  const raw = res.headers.get('set-cookie') ?? ''
  const first = raw.split(';')[0]
  if (!first.startsWith('bandfit_session=')) throw new Error(`No session cookie in: ${raw}`)
  return first
}

export async function register(env: Env, username: string, password = 'correct horse battery') {
  const res = await call(env, '/api/auth/register', { method: 'POST', body: { username, password } })
  return { res, cookie: res.status === 201 ? sessionCookieFrom(res) : '' }
}
