import { describe, expect, it } from 'vitest'
import { call, makeEnv, register } from './helpers'

type Env = ReturnType<typeof makeEnv>

async function createToken(env: Env, cookie: string, scopes: 'read' | 'read,write' = 'read') {
  const res = await call(env, '/api/tokens', { method: 'POST', cookie, body: { label: 'Test bot', scopes } })
  expect(res.status).toBe(201)
  return (await res.json()) as { token: string; item: { id: string } }
}

const rpc = (env: Env, token: string | null, body: unknown) =>
  call(env, '/mcp', { method: 'POST', body, headers: token ? { authorization: `Bearer ${token}` } : {} })

describe('API tokens', () => {
  it('creates, lists and revokes tokens without exposing the secret again', async () => {
    const env = makeEnv()
    const { cookie } = await register(env, 'alice')
    const { token, item } = await createToken(env, cookie)
    expect(token).toMatch(/^fa_/)

    const list = (await (await call(env, '/api/tokens', { cookie })).json()) as { tokens: { id: string; tokenPrefix: string }[] }
    expect(list.tokens.map((t) => t.id)).toEqual([item.id])
    expect(JSON.stringify(list)).not.toContain(token)

    await call(env, `/api/tokens/${item.id}`, { method: 'DELETE', cookie })
    expect((await rpc(env, token, { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })).status).toBe(401)
  })

  it('does not let one user revoke another user’s token', async () => {
    const env = makeEnv()
    const a = await register(env, 'alice')
    const b = await register(env, 'bob')
    const { token, item } = await createToken(env, a.cookie)
    await call(env, `/api/tokens/${item.id}`, { method: 'DELETE', cookie: b.cookie })
    expect((await rpc(env, token, { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })).status).toBe(200)
  })
})

describe('MCP endpoint', () => {
  it('requires a bearer token', async () => {
    const env = makeEnv()
    expect((await rpc(env, null, { jsonrpc: '2.0', id: 1, method: 'initialize' })).status).toBe(401)
    expect((await rpc(env, 'fa_not_a_real_token', { jsonrpc: '2.0', id: 1, method: 'initialize' })).status).toBe(401)
  })

  it('answers initialize and tools/list for a valid token', async () => {
    const env = makeEnv()
    const { cookie } = await register(env, 'alice')
    const { token } = await createToken(env, cookie)
    const init = await rpc(env, token, { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })
    expect(init.status).toBe(200)
    expect(((await init.json()) as { result?: unknown }).result).toBeTruthy()

    const tools = (await (await rpc(env, token, { jsonrpc: '2.0', id: 2, method: 'tools/list' })).json()) as {
      result: { tools: { name: string }[] }
    }
    expect(tools.result.tools.map((t) => t.name)).toContain('list_sessions')
  })

  it('rejects non-POST methods', async () => {
    const env = makeEnv()
    expect((await call(env, '/mcp')).status).toBe(405)
  })
})
