-- Failed password logins per username, used to lock a username for 15 minutes
-- after 10 failures. (The worker also creates this table on first request.)
CREATE TABLE IF NOT EXISTS login_failures (
  username TEXT PRIMARY KEY,
  failures INTEGER NOT NULL,
  window_start INTEGER NOT NULL
);
