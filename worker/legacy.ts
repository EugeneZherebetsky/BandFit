// Migration path for data saved before multi-user accounts existed.
import { safeEqual } from './crypto'
import { json } from './http'
import type { SettingsRow, UserApiContext } from './types'

/** Status and one-time claim of data saved before multi-user accounts. Returns null when no route matches. */
export async function handleLegacyRoutes(ctx: UserApiContext): Promise<Response | null> {
  const { request, env, db, path, method, userId } = ctx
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

  return null
}
