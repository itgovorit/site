-- Supporter accounts, their sessions, and one progress row per user and task.
-- Times are unix milliseconds. Deleting a user removes their sessions and
-- progress (D1 enforces foreign keys).

CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT,
  -- pbkdf2$<iterations>$<base64 salt>$<base64 hash>; never the code itself.
  password_hash TEXT NOT NULL,
  -- Wrong codes in a row; at 10 the username is locked for 15 minutes.
  failed_logins INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER,
  created_at INTEGER NOT NULL
);

CREATE TABLE sessions (
  -- SHA-256 of the cookie token, so a leaked table cannot log anyone in.
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE progress (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  -- The task page's folder name, e.g. "state-task2" (see src/data/tasks.json).
  task_id TEXT NOT NULL,
  started_at INTEGER,
  completions INTEGER NOT NULL DEFAULT 0,
  best_score INTEGER,
  max_score INTEGER,
  -- NULL until a finished run reports mistakes (flashcards never do).
  min_mistakes INTEGER,
  had_mistakes INTEGER NOT NULL DEFAULT 0,
  -- Finished with no mistakes after an earlier run had some ("git revert").
  clean_after_mistake INTEGER NOT NULL DEFAULT 0,
  completed_friday INTEGER NOT NULL DEFAULT 0,
  completed_night INTEGER NOT NULL DEFAULT 0,
  first_completed_at INTEGER,
  last_completed_at INTEGER,
  PRIMARY KEY (user_id, task_id)
);
