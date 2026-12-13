-- BandFit server-side SQLite schema (Cloudflare D1)

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  workout TEXT NOT NULL,
  plan_id TEXT,
  plan_name TEXT,
  started_at INTEGER NOT NULL,
  ended_at INTEGER NOT NULL,
  duration_sec INTEGER NOT NULL,
  week INTEGER NOT NULL,
  warmup_done INTEGER NOT NULL DEFAULT 0,
  cooldown_done INTEGER NOT NULL DEFAULT 0,
  exercises_json TEXT NOT NULL,
  effort INTEGER,
  notes TEXT,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_started_at ON sessions(started_at DESC);

CREATE TABLE IF NOT EXISTS custom_plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  notes TEXT,
  items_json TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
