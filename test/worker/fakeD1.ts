// Minimal in-memory stand-in for Cloudflare D1, backed by node:sqlite.
// Supports the subset of the D1 API the worker uses: prepare/bind/first/all/run and batch.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

type Param = string | number | bigint | null | Uint8Array

function toParam(v: unknown): Param {
  if (v === undefined || v === null) return null
  if (typeof v === 'boolean') return v ? 1 : 0
  return v as Param
}

class FakeStatement {
  constructor(
    private readonly db: DatabaseSync,
    readonly sql: string,
    private readonly params: Param[] = [],
  ) {}

  bind(...values: unknown[]): FakeStatement {
    return new FakeStatement(this.db, this.sql, values.map(toParam))
  }

  async first<T>(column?: string): Promise<T | null> {
    const row = this.db.prepare(this.sql).get(...this.params) as Record<string, unknown> | undefined
    if (!row) return null
    return (column ? row[column] : { ...row }) as T
  }

  async all<T>(): Promise<{ results: T[]; success: true }> {
    const rows = this.db.prepare(this.sql).all(...this.params) as T[]
    return { results: rows.map((r) => ({ ...r })), success: true }
  }

  async run(): Promise<{ success: true; meta: { changes: number } }> {
    return { success: true, meta: { changes: this.runSync() } }
  }

  runSync(): number {
    return Number(this.db.prepare(this.sql).run(...this.params).changes)
  }
}

export class FakeD1 {
  readonly sqlite = new DatabaseSync(':memory:')

  prepare(sql: string): FakeStatement {
    return new FakeStatement(this.sqlite, sql)
  }

  async batch(stmts: FakeStatement[]) {
    this.sqlite.exec('BEGIN')
    try {
      const out = stmts.map((s) => ({ success: true, meta: { changes: s.runSync() } }))
      this.sqlite.exec('COMMIT')
      return out
    } catch (err) {
      this.sqlite.exec('ROLLBACK')
      throw err
    }
  }

  async exec(sql: string) {
    this.sqlite.exec(sql)
    return { count: 0, duration: 0 }
  }
}

/** A fresh database with every migration in /migrations applied, like production. */
export function migratedDb(): FakeD1 {
  const db = new FakeD1()
  const dir = join(import.meta.dirname, '../../migrations')
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    db.sqlite.exec(readFileSync(join(dir, file), 'utf8'))
  }
  return db
}
