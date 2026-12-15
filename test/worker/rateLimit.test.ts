import { afterEach, describe, expect, it, vi } from 'vitest'
import { call, makeEnv, register } from './helpers'

const login = (env: ReturnType<typeof makeEnv>, username: string, password: string, ip = '203.0.113.1') =>
  call(env, '/api/auth/login', { method: 'POST', body: { username, password }, headers: { 'cf-connecting-ip': ip } })

afterEach(() => {
  vi.useRealTimers()
})

describe('password rules', () => {
  it('requires 8 to 256 characters for new accounts', async () => {
    const env = makeEnv()
    expect((await register(env, 'short', '1234567')).res.status).toBe(400)
    expect((await register(env, 'long', 'x'.repeat(257))).res.status).toBe(400)
    expect((await register(env, 'okay', '12345678')).res.status).toBe(201)
  })
})

describe('per-username login lockout', () => {
  it('locks a username after 10 failed logins, even for the right password', async () => {
    const env = makeEnv()
    await register(env, 'alice', 'right password')
    for (let i = 0; i < 10; i++) {
      expect((await login(env, 'alice', `wrong ${i}`)).status).toBe(401)
    }
    const locked = await login(env, 'alice', 'right password')
    expect(locked.status).toBe(429)
    expect(Number(locked.headers.get('retry-after'))).toBeGreaterThan(0)
  })

  it('unlocks after the 15-minute window', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-15T10:00:00Z'))
    const env = makeEnv()
    await register(env, 'alice', 'right password')
    for (let i = 0; i < 10; i++) await login(env, 'alice', 'wrong')
    expect((await login(env, 'alice', 'right password')).status).toBe(429)

    vi.setSystemTime(new Date('2026-12-15T10:15:01Z'))
    expect((await login(env, 'alice', 'right password')).status).toBe(200)
  })

  it('a successful login resets the failure count', async () => {
    const env = makeEnv()
    await register(env, 'alice', 'right password')
    for (let i = 0; i < 9; i++) await login(env, 'alice', 'wrong')
    expect((await login(env, 'alice', 'right password')).status).toBe(200)
    for (let i = 0; i < 9; i++) await login(env, 'alice', 'wrong')
    expect((await login(env, 'alice', 'right password')).status).toBe(200)
  })

  it('locks unknown usernames the same way, so lockouts do not reveal which accounts exist', async () => {
    const env = makeEnv()
    for (let i = 0; i < 10; i++) expect((await login(env, 'ghost', 'wrong')).status).toBe(401)
    expect((await login(env, 'ghost', 'wrong')).status).toBe(429)
  })

  it('does not lock other usernames', async () => {
    const env = makeEnv()
    await register(env, 'bob', 'bob password')
    for (let i = 0; i < 10; i++) await login(env, 'alice', 'wrong')
    expect((await login(env, 'bob', 'bob password')).status).toBe(200)
  })
})

describe('per-IP rate limiting', () => {
  function fakeLimiter(limit: number) {
    const counts = new Map<string, number>()
    const keys: string[] = []
    const limiter = {
      async limit({ key }: { key: string }) {
        keys.push(key)
        const n = (counts.get(key) ?? 0) + 1
        counts.set(key, n)
        return { success: n <= limit }
      },
    }
    return { limiter: limiter as unknown as RateLimit, keys }
  }

  it('returns 429 once an IP exceeds the limit, keyed by endpoint and IP', async () => {
    const { limiter, keys } = fakeLimiter(2)
    const env = makeEnv({ AUTH_RATE_LIMITER: limiter })
    expect((await login(env, 'a', 'x')).status).toBe(401)
    expect((await login(env, 'a', 'x')).status).toBe(401)
    expect((await login(env, 'a', 'x')).status).toBe(429)
    // A different IP is not affected.
    expect((await login(env, 'a', 'x', '198.51.100.7')).status).toBe(401)
    expect(keys).toContain('login:203.0.113.1')
    expect(keys).toContain('login:198.51.100.7')
  })

  it('also limits sign-up', async () => {
    const { limiter } = fakeLimiter(1)
    const env = makeEnv({ AUTH_RATE_LIMITER: limiter })
    const signUp = (u: string) =>
      call(env, '/api/auth/register', { method: 'POST', body: { username: u, password: 'long enough' }, headers: { 'cf-connecting-ip': '203.0.113.9' } })
    expect((await signUp('first')).status).toBe(201)
    expect((await signUp('second')).status).toBe(429)
  })
})
