import { MCP_CORS_HEADERS, handleMcpPost } from './mcp'

export interface Env {
  ASSETS: Fetcher
  DB?: D1Database
  SYNC_SECRET?: string
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  /** Cloudflare rate limiting binding for sign-in endpoints, keyed by client IP. Optional in local dev. */
  AUTH_RATE_LIMITER?: RateLimit
}

interface ApiTokenRow {
  id: string
  user_id: string
  label: string
  token_prefix: string
  token_hash: string
  scopes: string
  created_at: number
  last_used_at: number | null
}

interface UserRow {
  id: string
  username: string
  display_name: string
  password_hash: string
  password_salt: string
  google_sub: string | null
  email: string | null
  created_at: number
}

interface PublicUser {
  id: string
  username: string
  displayName: string
  email?: string
  hasGoogle?: boolean
}

interface SessionRow {
  id: string
  user_id: string
  workout: string
  plan_id: string | null
  plan_name: string | null
  started_at: number
  ended_at: number
  duration_sec: number
  week: number
  warmup_done: number
  cooldown_done: number
  exercises_json: string
  effort: number | null
  notes: string | null
  updated_at: number
}

interface PlanRow {
  id: string
  user_id: string
  name: string
  notes: string | null
  items_json: string
  created_at: number
  updated_at: number
}

interface SettingsRow {
  key: string
  value_json: string
  updated_at: number
}

interface DeletionRow {
  kind: 'session' | 'plan'
  id: string
  deleted_at: number
}

const COOKIE_NAME = 'bandfit_session'
const OAUTH_COOKIE_NAME = 'bandfit_oauth_state'
const SESSION_TTL_SEC = 60 * 60 * 24 * 90 // 90 days
const PBKDF2_ITERATIONS = 100_000
const MIN_PASSWORD_LENGTH = 8
const MAX_PASSWORD_LENGTH = 256
/** Failed password logins allowed per username inside LOGIN_WINDOW_MS before it is locked. */
const LOGIN_MAX_FAILURES = 10
const LOGIN_WINDOW_MS = 15 * 60 * 1000
/** Salt used to hash a password for unknown usernames, so those requests take as long as real ones. */
const DUMMY_SALT = '00000000000000000000000000000000'

let schemaReady = false

async function ensureSchema(db: D1Database): Promise<void> {
  if (schemaReady) return
  await db.batch([
    db.prepare(
      `CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        password_salt TEXT NOT NULL,
        google_sub TEXT,
        email TEXT,
        created_at INTEGER NOT NULL
      )`,
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS auth_sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      )`,
    ),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id)'),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS user_deletions (
        user_id TEXT NOT NULL,
        kind TEXT NOT NULL,
        id TEXT NOT NULL,
        deleted_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, kind, id)
      )`,
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS api_tokens (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        label TEXT NOT NULL,
        token_prefix TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        scopes TEXT NOT NULL DEFAULT 'read',
        created_at INTEGER NOT NULL,
        last_used_at INTEGER
      )`,
    ),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_api_tokens_user ON api_tokens(user_id, created_at DESC)'),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS login_failures (
        username TEXT PRIMARY KEY,
        failures INTEGER NOT NULL,
        window_start INTEGER NOT NULL
      )`,
    ),
  ])
  // Add columns if migrating an existing D1 database in place.
  for (const sql of [
    "ALTER TABLE sessions ADD COLUMN user_id TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE custom_plans ADD COLUMN user_id TEXT NOT NULL DEFAULT ''",
    'ALTER TABLE users ADD COLUMN google_sub TEXT',
    'ALTER TABLE users ADD COLUMN email TEXT',
  ]) {
    try {
      await db.prepare(sql).run()
    } catch {
      // Column already exists.
    }
  }
  await db.batch([
    db.prepare('CREATE INDEX IF NOT EXISTS idx_sessions_user_started ON sessions(user_id, started_at DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_custom_plans_user_updated ON custom_plans(user_id, updated_at DESC)'),
    db.prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub) WHERE google_sub IS NOT NULL'),
  ])
  schemaReady = true
}

function json(data: unknown, status = 200, extraHeaders?: HeadersInit): Response {
  const headers = new Headers({
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  if (extraHeaders) {
    new Headers(extraHeaders).forEach((v, k) => headers.append(k, v))
  }
  return new Response(JSON.stringify(data), { status, headers })
}

function toHex(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  let out = ''
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0')
  return out
}

function fromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2)
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return out
}

function randomHex(bytes: number): string {
  const buf = new Uint8Array(bytes)
  crypto.getRandomValues(buf)
  return toHex(buf)
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input))
  return toHex(digest)
}

async function hashPassword(password: string, saltHex: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const saltBytes = fromHex(saltHex)
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes.buffer as ArrayBuffer, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    key,
    256,
  )
  return toHex(bits)
}

function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder()
  const ba = enc.encode(a)
  const bb = enc.encode(b)
  const len = Math.max(ba.length, bb.length)
  let diff = ba.length ^ bb.length
  for (let i = 0; i < len; i++) diff |= (ba[i] ?? 0) ^ (bb[i] ?? 0)
  return diff === 0
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get('cookie')
  if (!header) return null
  for (const part of header.split(';')) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    if (part.slice(0, idx).trim() === name) return decodeURIComponent(part.slice(idx + 1).trim())
  }
  return null
}

function sessionCookie(request: Request, token: string, maxAgeSec: number): string {
  const isHttps = new URL(request.url).protocol === 'https:'
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`,
  ]
  if (isHttps) parts.push('Secure')
  return parts.join('; ')
}

async function createAuthSession(db: D1Database, userId: string, now: number): Promise<string> {
  const token = randomHex(32)
  const tokenHash = await sha256Hex(token)
  const expiresAt = now + SESSION_TTL_SEC * 1000
  await db
    .prepare('INSERT INTO auth_sessions (token_hash, user_id, created_at, expires_at) VALUES (?1, ?2, ?3, ?4)')
    .bind(tokenHash, userId, now, expiresAt)
    .run()
  return token
}

function toBase64Url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function pkceChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return toBase64Url(digest)
}

function oauthStateCookie(request: Request, value: string, maxAgeSec: number): string {
  const isHttps = new URL(request.url).protocol === 'https:'
  const parts = [
    `${OAUTH_COOKIE_NAME}=${encodeURIComponent(value)}`,
    'HttpOnly',
    'Path=/api/auth/google/callback',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`,
  ]
  if (isHttps) parts.push('Secure')
  return parts.join('; ')
}

function redirectWithCookies(location: string, cookies: string[]): Response {
  const headers = new Headers({
    location,
    'cache-control': 'no-store',
  })
  for (const c of cookies) headers.append('set-cookie', c)
  return new Response(null, { status: 302, headers })
}

async function uniqueUsernameForGoogle(db: D1Database, email?: string, name?: string): Promise<string> {
  const raw = (email ? email.split('@')[0] : name ?? 'user').toLowerCase().replace(/[^a-z0-9_-]+/g, '')
  let base = raw.replace(/^[^a-z0-9]+/, '').slice(0, 18)
  if (base.length < 3) base = `user_${randomHex(3)}`
  for (let i = 0; i < 8; i++) {
    const candidate = i === 0 ? base : `${base.slice(0, 18)}_${randomHex(2)}`
    const exists = await db.prepare('SELECT id FROM users WHERE username = ?1').bind(candidate).first()
    if (!exists) return candidate
  }
  return `user_${randomHex(6)}`
}

async function getAuthenticatedUser(request: Request, db: D1Database): Promise<PublicUser | null> {
  const token = readCookie(request, COOKIE_NAME)
  if (!token) return null
  const tokenHash = await sha256Hex(token)
  const now = Date.now()
  const row = await db
    .prepare(
      `SELECT u.id, u.username, u.display_name, u.email, u.google_sub
       FROM auth_sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?1 AND s.expires_at > ?2`,
    )
    .bind(tokenHash, now)
    .first<{ id: string; username: string; display_name: string; email: string | null; google_sub: string | null }>()
  if (!row) return null
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    ...(row.email ? { email: row.email } : {}),
    hasGoogle: Boolean(row.google_sub),
  }
}

/** True when this client IP has made too many sign-in attempts recently (Cloudflare rate limiting binding). */
async function ipRateLimited(request: Request, env: Env, scope: string): Promise<boolean> {
  if (!env.AUTH_RATE_LIMITER) return false
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown'
  const { success } = await env.AUTH_RATE_LIMITER.limit({ key: `${scope}:${ip}` })
  return !success
}

function tooManyAttempts(retryAfterSec: number): Response {
  return json(
    { error: 'Too many attempts. Please wait a few minutes and try again.' },
    429,
    { 'retry-after': String(Math.max(1, Math.ceil(retryAfterSec))) },
  )
}

/** Seconds until this username may try a password again, or 0 when it is not locked. */
async function loginLockSeconds(db: D1Database, username: string, now: number): Promise<number> {
  const row = await db
    .prepare('SELECT failures, window_start FROM login_failures WHERE username = ?1')
    .bind(username)
    .first<{ failures: number; window_start: number }>()
  if (!row || row.failures < LOGIN_MAX_FAILURES) return 0
  const remainingMs = row.window_start + LOGIN_WINDOW_MS - now
  return remainingMs > 0 ? remainingMs / 1000 : 0
}

async function recordLoginFailure(db: D1Database, username: string, now: number): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM login_failures WHERE window_start < ?1').bind(now - LOGIN_WINDOW_MS),
    db
      .prepare(
        `INSERT INTO login_failures (username, failures, window_start) VALUES (?1, 1, ?2)
        ON CONFLICT(username) DO UPDATE SET
          failures = CASE WHEN ?2 - window_start >= ?3 THEN 1 ELSE failures + 1 END,
          window_start = CASE WHEN ?2 - window_start >= ?3 THEN ?2 ELSE window_start END`,
      )
      .bind(username, now, LOGIN_WINDOW_MS),
  ])
}

function normalizeUsername(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const u = raw.trim().toLowerCase()
  if (!/^[a-z0-9][a-z0-9_-]{2,23}$/.test(u)) return null
  return u
}

function rowToSession(r: SessionRow) {
  return {
    id: r.id,
    workout: r.workout,
    ...(r.plan_id ? { planId: r.plan_id } : {}),
    ...(r.plan_name ? { planName: r.plan_name } : {}),
    startedAt: r.started_at,
    endedAt: r.ended_at,
    durationSec: r.duration_sec,
    week: r.week,
    warmupDone: r.warmup_done === 1,
    cooldownDone: r.cooldown_done === 1,
    exercises: JSON.parse(r.exercises_json),
    ...(r.effort !== null ? { effort: r.effort } : {}),
    ...(r.notes ? { notes: r.notes } : {}),
  }
}

function rowToPlan(r: PlanRow) {
  return {
    id: r.id,
    name: r.name,
    ...(r.notes ? { notes: r.notes } : {}),
    items: JSON.parse(r.items_json),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }
}

function validateSessionBody(body: unknown): Record<string, unknown> | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null
  const s = body as Record<string, unknown>
  if (typeof s.id !== 'string' || !s.id) return null
  if (s.workout !== 'A' && s.workout !== 'B' && s.workout !== 'Custom') return null
  if (typeof s.startedAt !== 'number' || typeof s.endedAt !== 'number' || typeof s.durationSec !== 'number') return null
  if (typeof s.week !== 'number' || !Array.isArray(s.exercises) || s.exercises.length === 0) return null
  return s
}

function validatePlanBody(body: unknown): Record<string, unknown> | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null
  const p = body as Record<string, unknown>
  if (typeof p.id !== 'string' || !p.id) return null
  if (typeof p.name !== 'string' || !p.name.trim()) return null
  if (!Array.isArray(p.items) || p.items.length === 0) return null
  return p
}

function upsertSessionStmt(db: D1Database, userId: string, s: Record<string, unknown>, now: number) {
  return db
    .prepare(
      `INSERT INTO sessions (
        id, user_id, workout, plan_id, plan_name, started_at, ended_at, duration_sec,
        week, warmup_done, cooldown_done, exercises_json, effort, notes, updated_at
      ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)
      ON CONFLICT(id) DO UPDATE SET
        workout = excluded.workout,
        plan_id = excluded.plan_id,
        plan_name = excluded.plan_name,
        started_at = excluded.started_at,
        ended_at = excluded.ended_at,
        duration_sec = excluded.duration_sec,
        week = excluded.week,
        warmup_done = excluded.warmup_done,
        cooldown_done = excluded.cooldown_done,
        exercises_json = excluded.exercises_json,
        effort = excluded.effort,
        notes = excluded.notes,
        updated_at = excluded.updated_at
      WHERE sessions.user_id = excluded.user_id`,
    )
    .bind(
      s.id,
      userId,
      s.workout,
      typeof s.planId === 'string' ? s.planId : null,
      typeof s.planName === 'string' ? s.planName : null,
      s.startedAt,
      s.endedAt,
      s.durationSec,
      s.week,
      s.warmupDone ? 1 : 0,
      s.cooldownDone ? 1 : 0,
      JSON.stringify(s.exercises),
      typeof s.effort === 'number' ? s.effort : null,
      typeof s.notes === 'string' && s.notes.trim() ? s.notes.trim() : null,
      now,
    )
}

function upsertPlanStmt(db: D1Database, userId: string, p: Record<string, unknown>, now: number) {
  return db
    .prepare(
      `INSERT INTO custom_plans (id, user_id, name, notes, items_json, created_at, updated_at)
      VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        notes = excluded.notes,
        items_json = excluded.items_json,
        updated_at = excluded.updated_at
      WHERE custom_plans.user_id = excluded.user_id`,
    )
    .bind(
      p.id,
      userId,
      (p.name as string).trim(),
      typeof p.notes === 'string' && p.notes.trim() ? p.notes.trim() : null,
      JSON.stringify(p.items),
      typeof p.createdAt === 'number' ? p.createdAt : now,
      typeof p.updatedAt === 'number' ? p.updatedAt : now,
    )
}

function upsertDeletionStmt(db: D1Database, userId: string, kind: 'session' | 'plan', id: string, deletedAt: number) {
  return db
    .prepare(
      `INSERT INTO user_deletions (user_id, kind, id, deleted_at)
      VALUES (?1, ?2, ?3, ?4)
      ON CONFLICT(user_id, kind, id) DO UPDATE SET
        deleted_at = CASE WHEN excluded.deleted_at > user_deletions.deleted_at THEN excluded.deleted_at ELSE user_deletions.deleted_at END`,
    )
    .bind(userId, kind, id, deletedAt)
}

function upsertSettingsStmt(db: D1Database, userId: string, settings: Record<string, unknown>, now: number) {
  return db
    .prepare(
      `INSERT INTO app_settings (key, value_json, updated_at)
      VALUES (?1, ?2, ?3)
      ON CONFLICT(key) DO UPDATE SET
        value_json = excluded.value_json,
        updated_at = excluded.updated_at`,
    )
    .bind(`settings:${userId}`, JSON.stringify(settings), now)
}

async function handleApi(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)
  const path = url.pathname
  const method = request.method

  const googleEnabled = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)

  if (path === '/api/health' && method === 'GET') {
    return json({ ok: true, dbConfigured: Boolean(env.DB), googleEnabled })
  }

  if (!env.DB) {
    return json({ error: 'Server database (D1) is not bound yet.' }, 503)
  }

  const db = env.DB
  await ensureSchema(db)
  const now = Date.now()

  // ---------------- Auth endpoints ----------------
  if (path === '/api/auth/me' && method === 'GET') {
    const user = await getAuthenticatedUser(request, db)
    return json({ user, googleEnabled })
  }

  if (path === '/api/auth/google' && method === 'GET') {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      return json({ error: 'Google sign-in is not configured on this server.' }, 503)
    }
    if (await ipRateLimited(request, env, 'google')) return tooManyAttempts(60)
    const state = randomHex(24)
    const verifierBytes = new Uint8Array(32)
    crypto.getRandomValues(verifierBytes)
    const codeVerifier = toBase64Url(verifierBytes)
    const codeChallenge = await pkceChallenge(codeVerifier)
    const redirectUri = `${url.origin}/api/auth/google/callback`

    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth')
    authUrl.searchParams.set('client_id', env.GOOGLE_CLIENT_ID)
    authUrl.searchParams.set('redirect_uri', redirectUri)
    authUrl.searchParams.set('response_type', 'code')
    authUrl.searchParams.set('scope', 'openid email profile')
    authUrl.searchParams.set('state', state)
    authUrl.searchParams.set('code_challenge', codeChallenge)
    authUrl.searchParams.set('code_challenge_method', 'S256')
    authUrl.searchParams.set('prompt', 'select_account')

    return redirectWithCookies(authUrl.toString(), [
      oauthStateCookie(request, `${state}.${codeVerifier}`, 600),
    ])
  }

  if (path === '/api/auth/google/callback' && method === 'GET') {
    const clearOAuth = oauthStateCookie(request, '', 0)
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      return redirectWithCookies('/?auth_error=google_not_configured', [clearOAuth])
    }
    const errParam = url.searchParams.get('error')
    if (errParam) {
      return redirectWithCookies(`/?auth_error=${encodeURIComponent(errParam === 'access_denied' ? 'google_cancelled' : 'google_failed')}`, [clearOAuth])
    }
    const code = url.searchParams.get('code') ?? ''
    const state = url.searchParams.get('state') ?? ''
    const rawCookie = readCookie(request, OAUTH_COOKIE_NAME) ?? ''
    const dotIdx = rawCookie.indexOf('.')
    const savedState = dotIdx > 0 ? rawCookie.slice(0, dotIdx) : ''
    const codeVerifier = dotIdx > 0 ? rawCookie.slice(dotIdx + 1) : ''

    if (!code || !state || !savedState || !codeVerifier || !safeEqual(state, savedState)) {
      return redirectWithCookies('/?auth_error=google_state_invalid', [clearOAuth])
    }

    const redirectUri = `${url.origin}/api/auth/google/callback`
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
        code_verifier: codeVerifier,
      }),
    })
    if (!tokenRes.ok) {
      return redirectWithCookies('/?auth_error=google_token_failed', [clearOAuth])
    }
    const tokenBody = (await tokenRes.json().catch(() => null)) as { access_token?: string } | null
    if (!tokenBody?.access_token) {
      return redirectWithCookies('/?auth_error=google_token_failed', [clearOAuth])
    }

    const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { authorization: `Bearer ${tokenBody.access_token}` },
    })
    if (!profileRes.ok) {
      return redirectWithCookies('/?auth_error=google_profile_failed', [clearOAuth])
    }
    const profile = (await profileRes.json().catch(() => null)) as {
      sub?: string
      email?: string
      email_verified?: boolean
      name?: string
    } | null
    if (!profile?.sub) {
      return redirectWithCookies('/?auth_error=google_profile_failed', [clearOAuth])
    }

    const googleSub = profile.sub
    const verifiedEmail = profile.email && profile.email_verified !== false ? profile.email.trim().toLowerCase() : null
    const googleName = typeof profile.name === 'string' && profile.name.trim() ? profile.name.trim().slice(0, 40) : null

    const existingGoogleUser = await db
      .prepare('SELECT * FROM users WHERE google_sub = ?1')
      .bind(googleSub)
      .first<UserRow>()

    const currentUser = await getAuthenticatedUser(request, db)

    if (existingGoogleUser) {
      if (currentUser && currentUser.id !== existingGoogleUser.id && !currentUser.hasGoogle) {
        return redirectWithCookies('/?auth_error=google_already_linked', [clearOAuth])
      }
      if (verifiedEmail && existingGoogleUser.email !== verifiedEmail) {
        await db.prepare('UPDATE users SET email = ?1 WHERE id = ?2').bind(verifiedEmail, existingGoogleUser.id).run()
      }
      const token = await createAuthSession(db, existingGoogleUser.id, now)
      return redirectWithCookies('/', [clearOAuth, sessionCookie(request, token, SESSION_TTL_SEC)])
    }

    // Link Google sign-in onto the currently authenticated password account
    if (currentUser) {
      await db
        .prepare('UPDATE users SET google_sub = ?1, email = COALESCE(email, ?2) WHERE id = ?3')
        .bind(googleSub, verifiedEmail, currentUser.id)
        .run()
      return redirectWithCookies('/?auth=google_linked', [clearOAuth])
    }

    // Create a new user for this Google account
    const userId = crypto.randomUUID()
    const username = await uniqueUsernameForGoogle(db, verifiedEmail ?? undefined, googleName ?? undefined)
    const displayName = googleName ?? (verifiedEmail ? verifiedEmail.split('@')[0].slice(0, 40) : username)

    await db
      .prepare(
        'INSERT INTO users (id, username, display_name, password_hash, password_salt, google_sub, email, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)',
      )
      .bind(userId, username, displayName, '', '', googleSub, verifiedEmail, now)
      .run()

    const token = await createAuthSession(db, userId, now)
    return redirectWithCookies('/?auth=google_created', [clearOAuth, sessionCookie(request, token, SESSION_TTL_SEC)])
  }

  if (path === '/api/auth/register' && method === 'POST') {
    if (await ipRateLimited(request, env, 'register')) return tooManyAttempts(60)
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const username = normalizeUsername(body?.username)
    const password = typeof body?.password === 'string' ? body.password : ''
    const displayName =
      typeof body?.displayName === 'string' && body.displayName.trim() ? body.displayName.trim().slice(0, 40) : username ?? ''

    if (!username) {
      return json({ error: 'Username must be 3–24 characters (letters, numbers, _ or -).' }, 400)
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      return json({ error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.` }, 400)
    }
    if (password.length > MAX_PASSWORD_LENGTH) {
      return json({ error: `Password must be at most ${MAX_PASSWORD_LENGTH} characters.` }, 400)
    }

    const existing = await db.prepare('SELECT id FROM users WHERE username = ?1').bind(username).first()
    if (existing) {
      return json({ error: 'That username is already taken.' }, 409)
    }

    const userId = crypto.randomUUID()
    const salt = randomHex(16)
    const hash = await hashPassword(password, salt)

    await db
      .prepare('INSERT INTO users (id, username, display_name, password_hash, password_salt, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)')
      .bind(userId, username, displayName, hash, salt, now)
      .run()

    const token = await createAuthSession(db, userId, now)
    return json(
      { user: { id: userId, username, displayName, hasGoogle: false } },
      201,
      { 'set-cookie': sessionCookie(request, token, SESSION_TTL_SEC) },
    )
  }

  if (path === '/api/auth/login' && method === 'POST') {
    if (await ipRateLimited(request, env, 'login')) return tooManyAttempts(60)
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const username = normalizeUsername(body?.username)
    const password = typeof body?.password === 'string' ? body.password : ''
    if (!username || !password) {
      return json({ error: 'Invalid username or password.' }, 401)
    }

    const lockedFor = await loginLockSeconds(db, username, now)
    if (lockedFor > 0) return tooManyAttempts(lockedFor)

    const row = await db.prepare('SELECT * FROM users WHERE username = ?1').bind(username).first<UserRow>()
    const hasPassword = Boolean(row?.password_hash && row?.password_salt)
    // Always hash, even for unknown users, so response time does not reveal which usernames exist.
    const computed = await hashPassword(password, hasPassword ? row!.password_salt : DUMMY_SALT)
    if (!row || !hasPassword || !safeEqual(computed, row.password_hash)) {
      await recordLoginFailure(db, username, now)
      return json({ error: 'Invalid username or password.' }, 401)
    }
    await db.prepare('DELETE FROM login_failures WHERE username = ?1').bind(username).run()

    const token = await createAuthSession(db, row.id, now)
    return json(
      {
        user: {
          id: row.id,
          username: row.username,
          displayName: row.display_name,
          ...(row.email ? { email: row.email } : {}),
          hasGoogle: Boolean(row.google_sub),
        },
      },
      200,
      { 'set-cookie': sessionCookie(request, token, SESSION_TTL_SEC) },
    )
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    const token = readCookie(request, COOKIE_NAME)
    if (token) {
      const tokenHash = await sha256Hex(token)
      await db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?1').bind(tokenHash).run()
    }
    return json({ ok: true }, 200, { 'set-cookie': sessionCookie(request, '', 0) })
  }

  // ---------------- Authenticated user-scoped data endpoints ----------------
  const user = await getAuthenticatedUser(request, db)
  if (!user) {
    return json({ error: 'Sign in required.' }, 401)
  }
  const userId = user.id

  // Full pull for this user only
  if (path === '/api/sync' && method === 'GET') {
    const [sessionsRes, plansRes, settingsRow, deletionsRes] = await Promise.all([
      db.prepare('SELECT * FROM sessions WHERE user_id = ?1 ORDER BY started_at ASC').bind(userId).all<SessionRow>(),
      db.prepare('SELECT * FROM custom_plans WHERE user_id = ?1 ORDER BY updated_at DESC').bind(userId).all<PlanRow>(),
      db.prepare('SELECT * FROM app_settings WHERE key = ?1').bind(`settings:${userId}`).first<SettingsRow>(),
      db.prepare('SELECT kind, id, deleted_at FROM user_deletions WHERE user_id = ?1').bind(userId).all<DeletionRow>(),
    ])
    const deletedSessions: Record<string, number> = {}
    const deletedPlans: Record<string, number> = {}
    for (const d of deletionsRes.results ?? []) {
      if (d.kind === 'session') deletedSessions[d.id] = d.deleted_at
      else if (d.kind === 'plan') deletedPlans[d.id] = d.deleted_at
    }
    return json({
      sessions: (sessionsRes.results ?? []).map(rowToSession),
      customPlans: (plansRes.results ?? []).map(rowToPlan),
      settings: settingsRow ? JSON.parse(settingsRow.value_json) : null,
      deletions: { sessions: deletedSessions, plans: deletedPlans },
      serverTime: now,
    })
  }

  // Bulk push for this user only
  if (path === '/api/sync/push' && method === 'POST') {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    if (!body || typeof body !== 'object') return json({ error: 'Invalid JSON body.' }, 400)

    const [existingDelRes, existingPlansRes] = await Promise.all([
      db.prepare('SELECT kind, id, deleted_at FROM user_deletions WHERE user_id = ?1').bind(userId).all<DeletionRow>(),
      db.prepare('SELECT id FROM custom_plans WHERE user_id = ?1').bind(userId).all<{ id: string }>(),
    ])
    const delSessions = new Map<string, number>()
    const delPlans = new Map<string, number>()
    for (const d of existingDelRes.results ?? []) {
      if (d.kind === 'session') delSessions.set(d.id, d.deleted_at)
      else if (d.kind === 'plan') delPlans.set(d.id, d.deleted_at)
    }
    const livePlanIds = new Set((existingPlansRes.results ?? []).map((r) => r.id))

    const stmts: D1PreparedStatement[] = []

    if (body.deletions && typeof body.deletions === 'object' && !Array.isArray(body.deletions)) {
      const del = body.deletions as Record<string, unknown>
      if (del.sessions && typeof del.sessions === 'object' && !Array.isArray(del.sessions)) {
        for (const [id, ts] of Object.entries(del.sessions as Record<string, unknown>)) {
          if (typeof ts === 'number' && Number.isFinite(ts)) {
            delSessions.set(id, Math.max(delSessions.get(id) ?? 0, ts))
            stmts.push(upsertDeletionStmt(db, userId, 'session', id, ts))
            stmts.push(db.prepare('DELETE FROM sessions WHERE id = ?1 AND user_id = ?2').bind(id, userId))
          }
        }
      }
      if (del.plans && typeof del.plans === 'object' && !Array.isArray(del.plans)) {
        for (const [id, ts] of Object.entries(del.plans as Record<string, unknown>)) {
          if (typeof ts === 'number' && Number.isFinite(ts)) {
            delPlans.set(id, Math.max(delPlans.get(id) ?? 0, ts))
            livePlanIds.delete(id)
            stmts.push(upsertDeletionStmt(db, userId, 'plan', id, ts))
            stmts.push(db.prepare('DELETE FROM custom_plans WHERE id = ?1 AND user_id = ?2').bind(id, userId))
          }
        }
      }
    }

    if (Array.isArray(body.sessions)) {
      for (const item of body.sessions) {
        const s = validateSessionBody(item)
        if (!s) continue
        const deletedAt = delSessions.get(s.id as string)
        if (deletedAt !== undefined && deletedAt >= (s.endedAt as number)) continue
        stmts.push(upsertSessionStmt(db, userId, s, now))
        if (deletedAt !== undefined) {
          stmts.push(db.prepare("DELETE FROM user_deletions WHERE user_id = ?1 AND kind = 'session' AND id = ?2").bind(userId, s.id))
        }
      }
    }
    if (Array.isArray(body.customPlans)) {
      for (const item of body.customPlans) {
        const p = validatePlanBody(item)
        if (!p) continue
        const planId = p.id as string
        const updatedAt = typeof p.updatedAt === 'number' ? p.updatedAt : now
        const deletedAt = delPlans.get(planId)
        if (deletedAt !== undefined && deletedAt >= updatedAt) continue
        if (!livePlanIds.has(planId)) {
          if (livePlanIds.size >= 10) {
            return json({ error: 'You can save up to 10 custom plans.' }, 400)
          }
          livePlanIds.add(planId)
        }
        stmts.push(upsertPlanStmt(db, userId, p, now))
        if (deletedAt !== undefined) {
          stmts.push(db.prepare("DELETE FROM user_deletions WHERE user_id = ?1 AND kind = 'plan' AND id = ?2").bind(userId, planId))
        }
      }
    }
    if (body.settings && typeof body.settings === 'object' && !Array.isArray(body.settings)) {
      stmts.push(upsertSettingsStmt(db, userId, body.settings as Record<string, unknown>, now))
    }
    if (stmts.length > 0) await db.batch(stmts)
    return json({ ok: true, applied: stmts.length, serverTime: now })
  }

  // Sessions CRUD (scoped to userId)
  if (path === '/api/sessions' && method === 'POST') {
    const s = validateSessionBody(await request.json().catch(() => null))
    if (!s) return json({ error: 'Invalid session payload.' }, 400)
    await db.batch([
      upsertSessionStmt(db, userId, s, now),
      db.prepare("DELETE FROM user_deletions WHERE user_id = ?1 AND kind = 'session' AND id = ?2").bind(userId, s.id),
    ])
    return json({ ok: true, id: s.id })
  }

  if (path.startsWith('/api/sessions/') && method === 'DELETE') {
    const id = decodeURIComponent(path.slice('/api/sessions/'.length))
    if (!id) return json({ error: 'Missing session id.' }, 400)
    await db.batch([
      db.prepare('DELETE FROM sessions WHERE id = ?1 AND user_id = ?2').bind(id, userId),
      upsertDeletionStmt(db, userId, 'session', id, now),
    ])
    return json({ ok: true, id, deletedAt: now })
  }

  // Custom plans CRUD (scoped to userId, max 10 plans per user)
  if (path === '/api/plans' && method === 'POST') {
    const p = validatePlanBody(await request.json().catch(() => null))
    if (!p) return json({ error: 'Invalid custom plan payload.' }, 400)
    const [existing, countRow] = await Promise.all([
      db.prepare('SELECT id FROM custom_plans WHERE id = ?1 AND user_id = ?2').bind(p.id, userId).first(),
      db.prepare('SELECT COUNT(*) as n FROM custom_plans WHERE user_id = ?1').bind(userId).first<{ n: number }>(),
    ])
    if (!existing && (countRow?.n ?? 0) >= 10) {
      return json({ error: 'You can save up to 10 custom plans.' }, 400)
    }
    await db.batch([
      upsertPlanStmt(db, userId, p, now),
      db.prepare("DELETE FROM user_deletions WHERE user_id = ?1 AND kind = 'plan' AND id = ?2").bind(userId, p.id),
    ])
    return json({ ok: true, id: p.id })
  }

  if (path.startsWith('/api/plans/') && method === 'DELETE') {
    const id = decodeURIComponent(path.slice('/api/plans/'.length))
    if (!id) return json({ error: 'Missing plan id.' }, 400)
    await db.batch([
      db.prepare('DELETE FROM custom_plans WHERE id = ?1 AND user_id = ?2').bind(id, userId),
      upsertDeletionStmt(db, userId, 'plan', id, now),
    ])
    return json({ ok: true, id, deletedAt: now })
  }

  // Settings (scoped to userId)
  if (path === '/api/settings' && method === 'PUT') {
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'Invalid settings payload.' }, 400)
    await upsertSettingsStmt(db, userId, body as Record<string, unknown>, now).run()
    return json({ ok: true })
  }

  // Legacy single-user data status & explicit claim
  if (path === '/api/legacy' && method === 'GET') {
    const [sessCount, planCount, legacySettings] = await Promise.all([
      db.prepare("SELECT COUNT(*) as n FROM sessions WHERE user_id = ''").first<{ n: number }>(),
      db.prepare("SELECT COUNT(*) as n FROM custom_plans WHERE user_id = ''").first<{ n: number }>(),
      db.prepare("SELECT key FROM app_settings WHERE key = 'settings'").first<{ key: string }>(),
    ])
    const sessions = sessCount?.n ?? 0
    const customPlans = planCount?.n ?? 0
    const hasSettings = Boolean(legacySettings)
    return json({
      available: sessions > 0 || customPlans > 0 || hasSettings,
      sessions,
      customPlans,
      hasSettings,
      requiresPassphrase: Boolean(env.SYNC_SECRET?.trim()),
    })
  }

  if (path === '/api/legacy/claim' && method === 'POST') {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const secret = env.SYNC_SECRET?.trim()
    if (secret) {
      const pass = typeof body?.passphrase === 'string' ? body.passphrase.trim() : ''
      if (!pass || !safeEqual(pass, secret)) {
        return json({ error: 'Invalid legacy sync passphrase.' }, 401)
      }
    } else {
      const firstUser = await db.prepare('SELECT id FROM users ORDER BY created_at ASC LIMIT 1').first<{ id: string }>()
      if (!firstUser || firstUser.id !== userId) {
        return json({ error: 'Only the first account can claim legacy data when SYNC_SECRET is unset.' }, 403)
      }
    }

    const [sessCount, planCount, legacySettings, userSettings] = await Promise.all([
      db.prepare("SELECT COUNT(*) as n FROM sessions WHERE user_id = ''").first<{ n: number }>(),
      db.prepare("SELECT COUNT(*) as n FROM custom_plans WHERE user_id = ''").first<{ n: number }>(),
      db.prepare("SELECT value_json, updated_at FROM app_settings WHERE key = 'settings'").first<SettingsRow>(),
      db.prepare('SELECT key FROM app_settings WHERE key = ?1').bind(`settings:${userId}`).first<{ key: string }>(),
    ])

    const stmts: D1PreparedStatement[] = [
      db.prepare("UPDATE sessions SET user_id = ?1 WHERE user_id = ''").bind(userId),
      db.prepare("UPDATE custom_plans SET user_id = ?1 WHERE user_id = ''").bind(userId),
    ]
    if (legacySettings) {
      if (!userSettings) {
        stmts.push(
          db
            .prepare('INSERT INTO app_settings (key, value_json, updated_at) VALUES (?1, ?2, ?3)')
            .bind(`settings:${userId}`, legacySettings.value_json, legacySettings.updated_at),
        )
      }
      stmts.push(db.prepare("DELETE FROM app_settings WHERE key = 'settings'"))
    }
    await db.batch(stmts)

    // Also migrate any rows from the legacy single-user deletions table if present.
    try {
      await db
        .prepare(
          `INSERT INTO user_deletions (user_id, kind, id, deleted_at)
           SELECT ?1, kind, id, deleted_at FROM deletions
           ON CONFLICT(user_id, kind, id) DO UPDATE SET
             deleted_at = CASE WHEN excluded.deleted_at > user_deletions.deleted_at THEN excluded.deleted_at ELSE user_deletions.deleted_at END`,
        )
        .bind(userId)
        .run()
      await db.prepare('DELETE FROM deletions').run()
    } catch {
      // Legacy deletions table does not exist.
    }

    return json({
      ok: true,
      claimedSessions: sessCount?.n ?? 0,
      claimedPlans: planCount?.n ?? 0,
      claimedSettings: Boolean(legacySettings),
    })
  }

  // ---------------- Personal API Tokens for MCP & Bots ----------------
  if (path === '/api/tokens' && method === 'GET') {
    const res = await db
      .prepare('SELECT id, label, token_prefix, scopes, created_at, last_used_at FROM api_tokens WHERE user_id = ?1 ORDER BY created_at DESC')
      .bind(userId)
      .all<ApiTokenRow>()
    return json({
      tokens: (res.results ?? []).map((r) => ({
        id: r.id,
        label: r.label,
        tokenPrefix: r.token_prefix,
        scopes: r.scopes,
        createdAt: r.created_at,
        lastUsedAt: r.last_used_at,
      })),
    })
  }

  if (path === '/api/tokens' && method === 'POST') {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const label = typeof body?.label === 'string' && body.label.trim() ? body.label.trim().slice(0, 48) : 'MCP Bot'
    const scopes = body?.scopes === 'read,write' ? 'read,write' : 'read'

    const countRow = await db
      .prepare('SELECT COUNT(*) as n FROM api_tokens WHERE user_id = ?1')
      .bind(userId)
      .first<{ n: number }>()
    if ((countRow?.n ?? 0) >= 10) {
      return json({ error: 'Maximum of 10 active API tokens reached. Revoke an unused token first.' }, 400)
    }

    const id = crypto.randomUUID()
    const rawToken = `fa_${randomHex(24)}`
    const tokenPrefix = `${rawToken.slice(0, 10)}…`
    const tokenHash = await sha256Hex(rawToken)

    await db
      .prepare(
        'INSERT INTO api_tokens (id, user_id, label, token_prefix, token_hash, scopes, created_at, last_used_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, NULL)',
      )
      .bind(id, userId, label, tokenPrefix, tokenHash, scopes, now)
      .run()

    return json(
      {
        token: rawToken,
        item: { id, label, tokenPrefix, scopes, createdAt: now, lastUsedAt: null },
      },
      201,
    )
  }

  if (path.startsWith('/api/tokens/') && method === 'DELETE') {
    const id = decodeURIComponent(path.slice('/api/tokens/'.length))
    if (!id) return json({ error: 'Missing token id.' }, 400)
    await db.prepare('DELETE FROM api_tokens WHERE id = ?1 AND user_id = ?2').bind(id, userId).run()
    return json({ ok: true, id })
  }

  return json({ error: 'Not found.' }, 404)
}

async function handleMcpRequest(request: Request, env: Env): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: MCP_CORS_HEADERS })
  }
  if (request.method !== 'POST') {
    return new Response(
      JSON.stringify({ error: 'FormArc MCP endpoint accepts JSON-RPC 2.0 POST requests with Authorization: Bearer <token>.' }),
      {
        status: 405,
        headers: {
          'content-type': 'application/json; charset=utf-8',
          allow: 'POST, OPTIONS',
          ...MCP_CORS_HEADERS,
        },
      },
    )
  }
  if (!env.DB) {
    return new Response(JSON.stringify({ error: 'Server database (D1) is not bound.' }), {
      status: 503,
      headers: { 'content-type': 'application/json; charset=utf-8', ...MCP_CORS_HEADERS },
    })
  }

  const authHeader = request.headers.get('authorization') ?? ''
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim())
  const rawToken = match?.[1]?.trim() ?? ''
  if (!rawToken) {
    return new Response(JSON.stringify({ error: 'Missing Authorization: Bearer <token> header.' }), {
      status: 401,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'www-authenticate': 'Bearer realm="FormArc MCP"',
        ...MCP_CORS_HEADERS,
      },
    })
  }

  const db = env.DB
  await ensureSchema(db)
  const tokenHash = await sha256Hex(rawToken)
  const row = await db
    .prepare(
      `SELECT t.id, t.user_id, t.scopes, u.username, u.display_name
       FROM api_tokens t
       JOIN users u ON u.id = t.user_id
       WHERE t.token_hash = ?1`,
    )
    .bind(tokenHash)
    .first<{ id: string; user_id: string; scopes: string; username: string; display_name: string }>()

  if (!row) {
    return new Response(JSON.stringify({ error: 'Invalid or revoked API token.' }), {
      status: 401,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'www-authenticate': 'Bearer realm="FormArc MCP", error="invalid_token"',
        ...MCP_CORS_HEADERS,
      },
    })
  }

  // Update last_used_at asynchronously without delaying response significantly
  await db.prepare('UPDATE api_tokens SET last_used_at = ?1 WHERE id = ?2').bind(Date.now(), row.id).run()

  const scopeSet = new Set(row.scopes.split(',').map((s) => s.trim()))
  return handleMcpPost(request, {
    db,
    assets: env.ASSETS,
    requestUrl: request.url,
    userId: row.user_id,
    username: row.username,
    displayName: row.display_name,
    canWrite: scopeSet.has('write'),
  })
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname === '/mcp') {
      try {
        return await handleMcpRequest(request, env)
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Internal server error'
        return new Response(JSON.stringify({ error: message }), {
          status: 500,
          headers: { 'content-type': 'application/json; charset=utf-8', ...MCP_CORS_HEADERS },
        })
      }
    }
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApi(request, env)
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Internal server error'
        return json({ error: message }, 500)
      }
    }
    return env.ASSETS.fetch(request)
  },
}
