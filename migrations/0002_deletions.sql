-- Tombstones for propagating deleted sessions and custom plans across devices

CREATE TABLE IF NOT EXISTS deletions (
  kind TEXT NOT NULL,
  id TEXT NOT NULL,
  deleted_at INTEGER NOT NULL,
  PRIMARY KEY (kind, id)
);
