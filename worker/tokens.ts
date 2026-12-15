// Personal API tokens used by the MCP server and bots.
import { randomHex, sha256Hex } from './crypto'
import { json } from './http'
import type { ApiTokenRow, UserApiContext } from './types'

/** Personal API tokens for the MCP server and bots. Returns null when no route matches. */
export async function handleTokenRoutes(ctx: UserApiContext): Promise<Response | null> {
  const { request, db, path, method, now, userId } = ctx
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

  return null
}
