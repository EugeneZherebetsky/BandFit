import { describe, expect, it } from 'vitest'
import { call, makeEnv, register, sessionCookieFrom } from './helpers'

describe('auth', () => {
  it('registers a user, sets an HttpOnly Secure session cookie, and reports them via /me', async () => {
    const env = makeEnv()
    const { res, cookie } = await register(env, 'Alice')
    expect(res.status).toBe(201)
    const setCookie = res.headers.get('set-cookie') ?? ''
    expect(setCookie).toMatch(/HttpOnly/)
    expect(setCookie).toMatch(/Secure/)
    expect(setCookie).toMatch(/SameSite=Lax/)

    const me = await call(env, '/api/auth/me', { cookie })
    const body = (await me.json()) as { user: { username: string } }
    expect(body.user.username).toBe('alice')
  })

  it('rejects duplicate usernames, case-insensitively', async () => {
    const env = makeEnv()
    await register(env, 'bob')
    const { res } = await register(env, 'BOB')
    expect(res.status).toBe(409)
  })

  it('rejects invalid usernames and short passwords', async () => {
    const env = makeEnv()
    expect((await register(env, 'ab')).res.status).toBe(400)
    expect((await register(env, 'has space')).res.status).toBe(400)
    expect((await register(env, 'carol', '12345')).res.status).toBe(400)
  })

  it('logs in with the right password only, with the same error for unknown users', async () => {
    const env = makeEnv()
    await register(env, 'dave', 'right password')

    const ok = await call(env, '/api/auth/login', { method: 'POST', body: { username: 'dave', password: 'right password' } })
    expect(ok.status).toBe(200)
    expect(sessionCookieFrom(ok)).toMatch(/^bandfit_session=/)

    const wrong = await call(env, '/api/auth/login', { method: 'POST', body: { username: 'dave', password: 'wrong password' } })
    const unknown = await call(env, '/api/auth/login', { method: 'POST', body: { username: 'nobody', password: 'x' } })
    expect(wrong.status).toBe(401)
    expect(unknown.status).toBe(401)
    expect(await wrong.json()).toEqual(await unknown.json())
  })

  it('logout invalidates the session token', async () => {
    const env = makeEnv()
    const { cookie } = await register(env, 'erin')
    await call(env, '/api/auth/logout', { method: 'POST', cookie })
    const me = (await (await call(env, '/api/auth/me', { cookie })).json()) as { user: unknown }
    expect(me.user).toBeNull()
  })

  it('does not store passwords or session tokens in plain text', async () => {
    const env = makeEnv()
    const { cookie } = await register(env, 'frank', 'plain secret value')
    const token = cookie.split('=')[1]
    const user = await env.DB.prepare('SELECT password_hash FROM users WHERE username = ?1').bind('frank').first<{ password_hash: string }>()
    expect(user?.password_hash).not.toContain('plain secret value')
    const session = await env.DB.prepare('SELECT token_hash FROM auth_sessions').first<{ token_hash: string }>()
    expect(session?.token_hash).not.toBe(token)
  })

  it('requires sign-in for data endpoints', async () => {
    const env = makeEnv()
    expect((await call(env, '/api/sync')).status).toBe(401)
    expect((await call(env, '/api/sync', { cookie: 'bandfit_session=forged' })).status).toBe(401)
  })

  it('reports health without a database and refuses data calls with 503', async () => {
    const env = makeEnv({ DB: undefined })
    expect((await call(env, '/api/health')).status).toBe(200)
    expect((await call(env, '/api/auth/me')).status).toBe(503)
  })

  it('starts Google sign-in only when both secrets are set', async () => {
    const off = makeEnv()
    expect((await call(off, '/api/auth/google')).status).not.toBe(302)
    const on = makeEnv({ GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret' })
    const res = await call(on, '/api/auth/google')
    expect(res.status).toBe(302)
    const location = new URL(res.headers.get('location') ?? '')
    expect(location.searchParams.get('code_challenge_method')).toBe('S256')
    expect(location.searchParams.get('state')).toBeTruthy()
  })

  it('rejects a Google callback whose state does not match the cookie', async () => {
    const env = makeEnv({ GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret' })
    const res = await call(env, '/api/auth/google/callback?code=abc&state=attacker', {
      cookie: 'bandfit_oauth_state=victim.verifier',
    })
    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toContain('google_state_invalid')
  })
})
