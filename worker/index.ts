export interface Env {
  ASSETS: Fetcher
  DB?: D1Database
  SYNC_SECRET?: string
}

interface SessionRow {
  id: string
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

let deletionsTableReady = false

async function ensureDeletionsTable(db: D1Database): Promise<void> {
  if (deletionsTableReady) return
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS deletions (
        kind TEXT NOT NULL,
        id TEXT NOT NULL,
        deleted_at INTEGER NOT NULL,
        PRIMARY KEY (kind, id)
      )`,
    )
    .run()
  deletionsTableReady = true
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

function isLocalDev(request: Request): boolean {
  const host = new URL(request.url).hostname
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]'
}

/** Constant-time string comparison for bearer passphrase checks. */
function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder()
  const ba = enc.encode(a)
  const bb = enc.encode(b)
  const len = Math.max(ba.length, bb.length)
  let diff = ba.length ^ bb.length
  for (let i = 0; i < len; i++) {
    diff |= (ba[i] ?? 0) ^ (bb[i] ?? 0)
  }
  return diff === 0
}

function checkAuth(request: Request, env: Env): Response | null {
  const secret = env.SYNC_SECRET?.trim()
  if (!secret) {
    // Fail closed in production when SYNC_SECRET is missing; allow unauthenticated mode only on local loopback.
    if (isLocalDev(request)) return null
    return json({ error: 'SYNC_SECRET is not configured on the server.' }, 503)
  }
  const auth = request.headers.get('authorization') ?? ''
  if (!auth.startsWith('Bearer ')) return json({ error: 'Invalid or missing sync passphrase.' }, 401)
  const token = auth.slice(7).trim()
  if (token.length === 0 || !safeEqual(token, secret)) {
    return json({ error: 'Invalid or missing sync passphrase.' }, 401)
  }
  return null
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

function upsertSessionStmt(db: D1Database, s: Record<string, unknown>, now: number) {
  return db
    .prepare(
      `INSERT INTO sessions (
        id, workout, plan_id, plan_name, started_at, ended_at, duration_sec,
        week, warmup_done, cooldown_done, exercises_json, effort, notes, updated_at
      ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)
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
        updated_at = excluded.updated_at`,
    )
    .bind(
      s.id,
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

function upsertPlanStmt(db: D1Database, p: Record<string, unknown>, now: number) {
  return db
    .prepare(
      `INSERT INTO custom_plans (id, name, notes, items_json, created_at, updated_at)
      VALUES (?1, ?2, ?3, ?4, ?5, ?6)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        notes = excluded.notes,
        items_json = excluded.items_json,
        updated_at = excluded.updated_at`,
    )
    .bind(
      p.id,
      (p.name as string).trim(),
      typeof p.notes === 'string' && p.notes.trim() ? p.notes.trim() : null,
      JSON.stringify(p.items),
      typeof p.createdAt === 'number' ? p.createdAt : now,
      typeof p.updatedAt === 'number' ? p.updatedAt : now,
    )
}

function upsertDeletionStmt(db: D1Database, kind: 'session' | 'plan', id: string, deletedAt: number) {
  return db
    .prepare(
      `INSERT INTO deletions (kind, id, deleted_at)
      VALUES (?1, ?2, ?3)
      ON CONFLICT(kind, id) DO UPDATE SET
        deleted_at = CASE WHEN excluded.deleted_at > deletions.deleted_at THEN excluded.deleted_at ELSE deletions.deleted_at END`,
    )
    .bind(kind, id, deletedAt)
}

function upsertSettingsStmt(db: D1Database, settings: Record<string, unknown>, now: number) {
  return db
    .prepare(
      `INSERT INTO app_settings (key, value_json, updated_at)
      VALUES ('settings', ?1, ?2)
      ON CONFLICT(key) DO UPDATE SET
        value_json = excluded.value_json,
        updated_at = excluded.updated_at`,
    )
    .bind(JSON.stringify(settings), now)
}

async function handleApi(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)
  const path = url.pathname
  const method = request.method
  const secretConfigured = Boolean(env.SYNC_SECRET?.trim())

  if (path === '/api/health' && method === 'GET') {
    return json({
      ok: true,
      dbConfigured: Boolean(env.DB),
      secretConfigured,
      authRequired: secretConfigured || !isLocalDev(request),
    })
  }

  if (!env.DB) {
    return json({ error: 'Server database (D1) is not bound yet.' }, 503)
  }

  const authErr = checkAuth(request, env)
  if (authErr) return authErr

  const db = env.DB
  await ensureDeletionsTable(db)
  const now = Date.now()

  // Full pull
  if (path === '/api/sync' && method === 'GET') {
    const [sessionsRes, plansRes, settingsRow, deletionsRes] = await Promise.all([
      db.prepare('SELECT * FROM sessions ORDER BY started_at ASC').all<SessionRow>(),
      db.prepare('SELECT * FROM custom_plans ORDER BY updated_at DESC').all<PlanRow>(),
      db.prepare("SELECT * FROM app_settings WHERE key = 'settings'").first<SettingsRow>(),
      db.prepare('SELECT kind, id, deleted_at FROM deletions').all<DeletionRow>(),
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

  // Bulk push (initial sync / offline catch-up)
  if (path === '/api/sync/push' && method === 'POST') {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    if (!body || typeof body !== 'object') return json({ error: 'Invalid JSON body.' }, 400)

    const existingDelRes = await db.prepare('SELECT kind, id, deleted_at FROM deletions').all<DeletionRow>()
    const delSessions = new Map<string, number>()
    const delPlans = new Map<string, number>()
    for (const d of existingDelRes.results ?? []) {
      if (d.kind === 'session') delSessions.set(d.id, d.deleted_at)
      else if (d.kind === 'plan') delPlans.set(d.id, d.deleted_at)
    }

    const stmts: D1PreparedStatement[] = []

    // Apply incoming tombstones first
    if (body.deletions && typeof body.deletions === 'object' && !Array.isArray(body.deletions)) {
      const del = body.deletions as Record<string, unknown>
      if (del.sessions && typeof del.sessions === 'object' && !Array.isArray(del.sessions)) {
        for (const [id, ts] of Object.entries(del.sessions as Record<string, unknown>)) {
          if (typeof ts === 'number' && Number.isFinite(ts)) {
            delSessions.set(id, Math.max(delSessions.get(id) ?? 0, ts))
            stmts.push(upsertDeletionStmt(db, 'session', id, ts))
            stmts.push(db.prepare('DELETE FROM sessions WHERE id = ?1').bind(id))
          }
        }
      }
      if (del.plans && typeof del.plans === 'object' && !Array.isArray(del.plans)) {
        for (const [id, ts] of Object.entries(del.plans as Record<string, unknown>)) {
          if (typeof ts === 'number' && Number.isFinite(ts)) {
            delPlans.set(id, Math.max(delPlans.get(id) ?? 0, ts))
            stmts.push(upsertDeletionStmt(db, 'plan', id, ts))
            stmts.push(db.prepare('DELETE FROM custom_plans WHERE id = ?1').bind(id))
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
        stmts.push(upsertSessionStmt(db, s, now))
        if (deletedAt !== undefined) stmts.push(db.prepare("DELETE FROM deletions WHERE kind = 'session' AND id = ?1").bind(s.id))
      }
    }
    if (Array.isArray(body.customPlans)) {
      for (const item of body.customPlans) {
        const p = validatePlanBody(item)
        if (!p) continue
        const updatedAt = typeof p.updatedAt === 'number' ? p.updatedAt : now
        const deletedAt = delPlans.get(p.id as string)
        if (deletedAt !== undefined && deletedAt >= updatedAt) continue
        stmts.push(upsertPlanStmt(db, p, now))
        if (deletedAt !== undefined) stmts.push(db.prepare("DELETE FROM deletions WHERE kind = 'plan' AND id = ?1").bind(p.id))
      }
    }
    if (body.settings && typeof body.settings === 'object' && !Array.isArray(body.settings)) {
      stmts.push(upsertSettingsStmt(db, body.settings as Record<string, unknown>, now))
    }
    if (stmts.length > 0) await db.batch(stmts)
    return json({ ok: true, applied: stmts.length, serverTime: now })
  }

  // Sessions CRUD
  if (path === '/api/sessions' && method === 'POST') {
    const s = validateSessionBody(await request.json().catch(() => null))
    if (!s) return json({ error: 'Invalid session payload.' }, 400)
    await db.batch([
      upsertSessionStmt(db, s, now),
      db.prepare("DELETE FROM deletions WHERE kind = 'session' AND id = ?1").bind(s.id),
    ])
    return json({ ok: true, id: s.id })
  }

  if (path.startsWith('/api/sessions/') && method === 'DELETE') {
    const id = decodeURIComponent(path.slice('/api/sessions/'.length))
    if (!id) return json({ error: 'Missing session id.' }, 400)
    await db.batch([
      db.prepare('DELETE FROM sessions WHERE id = ?1').bind(id),
      upsertDeletionStmt(db, 'session', id, now),
    ])
    return json({ ok: true, id, deletedAt: now })
  }

  // Custom plans CRUD
  if (path === '/api/plans' && method === 'POST') {
    const p = validatePlanBody(await request.json().catch(() => null))
    if (!p) return json({ error: 'Invalid custom plan payload.' }, 400)
    await db.batch([
      upsertPlanStmt(db, p, now),
      db.prepare("DELETE FROM deletions WHERE kind = 'plan' AND id = ?1").bind(p.id),
    ])
    return json({ ok: true, id: p.id })
  }

  if (path.startsWith('/api/plans/') && method === 'DELETE') {
    const id = decodeURIComponent(path.slice('/api/plans/'.length))
    if (!id) return json({ error: 'Missing plan id.' }, 400)
    await db.batch([
      db.prepare('DELETE FROM custom_plans WHERE id = ?1').bind(id),
      upsertDeletionStmt(db, 'plan', id, now),
    ])
    return json({ ok: true, id, deletedAt: now })
  }

  // Settings
  if (path === '/api/settings' && method === 'PUT') {
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'Invalid settings payload.' }, 400)
    await upsertSettingsStmt(db, body as Record<string, unknown>, now).run()
    return json({ ok: true })
  }

  return json({ error: 'Not found.' }, 404)
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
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
