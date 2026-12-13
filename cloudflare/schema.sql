-- Bibley API on Cloudflare D1 (Bibley 10.1, 2026-12-06).
-- The first block is the same tables as the Tab server's schema.sql (users, sessions, user_sync_state, auth_failures,
-- prayers, public_notes, friendships, writings, writing_comments, writing_editors). D1 has no WAL pragma; the rest is
-- unchanged. Times are milliseconds since 1970 (Date.now()). Passwords: PBKDF2-SHA256, 16-byte salt, never plain text.
-- The second block is new in 10.1: moving from Tab, Cloud AI limits, unlimited requests, daily actives, rate limits.
-- Run: npx wrangler d1 execute bibley --remote --file=schema.sql

-- Accounts & Cloud Sync
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, username_lower TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL, password_salt TEXT NOT NULL, password_hash TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  pw_v INTEGER NOT NULL DEFAULT 1);   -- 10.2.1: 1 = server PBKDF2 (legacy), 2 = SHA-256(salt || key made on the phone). Existing databases: migrate-10.2.1.sql
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, device_label TEXT,
  created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id);
CREATE TABLE IF NOT EXISTS user_sync_state (user_id TEXT NOT NULL, key TEXT NOT NULL, value_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL, PRIMARY KEY (user_id, key));
CREATE TABLE IF NOT EXISTS auth_failures (k TEXT PRIMARY KEY, count INTEGER NOT NULL, window_start INTEGER NOT NULL);

-- Community (future features)
CREATE TABLE IF NOT EXISTS prayers (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active', visibility TEXT NOT NULL DEFAULT 'private', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS prayers_user ON prayers (user_id);
CREATE TABLE IF NOT EXISTS public_notes (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, verse_ref TEXT NOT NULL, body TEXT NOT NULL,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS public_notes_ref ON public_notes (verse_ref);
CREATE TABLE IF NOT EXISTS friendships (id TEXT PRIMARY KEY, requester_id TEXT NOT NULL, addressee_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS friendships_pair ON friendships (requester_id, addressee_id);

-- Writings
CREATE TABLE IF NOT EXISTS writings (id TEXT PRIMARY KEY, author_id TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, updated_by_id TEXT);
CREATE INDEX IF NOT EXISTS writings_updated ON writings (updated_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS writings_author ON writings (author_id, updated_at DESC);
CREATE TABLE IF NOT EXISTS writing_comments (id TEXT PRIMARY KEY, writing_id TEXT NOT NULL, author_id TEXT NOT NULL,
  body TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS writing_comments_w ON writing_comments (writing_id, created_at);
CREATE TABLE IF NOT EXISTS writing_editors (writing_id TEXT NOT NULL, user_id TEXT NOT NULL, added_at INTEGER NOT NULL,
  PRIMARY KEY (writing_id, user_id));
CREATE INDEX IF NOT EXISTS writing_editors_user ON writing_editors (user_id);

-- 10.1: moving from Tab
-- tab_people: names of Tab users seen in moved writings (comment authors, editors) who haven't moved yet. Their rows in
-- writing_comments / writing_editors / writings.updated_by_id use the placeholder id 'tab:<username_lower>' until that
-- person moves (verified against Tab), then the placeholder is swapped for their real id.
CREATE TABLE IF NOT EXISTS tab_people (username_lower TEXT PRIMARY KEY, username TEXT NOT NULL, display_name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS migrations (user_id TEXT PRIMARY KEY, moved_at INTEGER NOT NULL, last_at INTEGER NOT NULL,
  runs INTEGER NOT NULL DEFAULT 1, sync_keys INTEGER NOT NULL DEFAULT 0, writings INTEGER NOT NULL DEFAULT 0);

-- 10.1: Cloud AI limits (days are UTC dates, YYYY-MM-DD; Workers AI's free allocation also resets at 00:00 UTC)
CREATE TABLE IF NOT EXISTS ai_usage (user_id TEXT NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0,
  neurons REAL NOT NULL DEFAULT 0, PRIMARY KEY (user_id, day));
CREATE TABLE IF NOT EXISTS ai_budget (day TEXT PRIMARY KEY, neurons REAL NOT NULL DEFAULT 0, calls INTEGER NOT NULL DEFAULT 0,
  exhausted INTEGER NOT NULL DEFAULT 0);
-- one row per person: their latest "Request unlimited" (status pending | approved | denied)
CREATE TABLE IF NOT EXISTS ai_unlimited (user_id TEXT PRIMARY KEY, reason TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL, decided_at INTEGER, decided_by TEXT);
CREATE INDEX IF NOT EXISTS ai_unlimited_status ON ai_unlimited (status, created_at);

-- 10.1: admin dashboard + light rate limits
CREATE TABLE IF NOT EXISTS daily_active (day TEXT NOT NULL, user_id TEXT NOT NULL, PRIMARY KEY (day, user_id));
CREATE TABLE IF NOT EXISTS rate_limits (k TEXT PRIMARY KEY, count INTEGER NOT NULL, window_start INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS users_created ON users (created_at);
-- Bibley 10.2: Bibley Cloud replies per model per day (admin dashboard). Safe to re-run.
CREATE TABLE IF NOT EXISTS ai_model_day (day TEXT NOT NULL, model TEXT NOT NULL, replies INTEGER NOT NULL DEFAULT 0,
  neurons REAL NOT NULL DEFAULT 0, PRIMARY KEY (day, model));
-- Bibley 10.10.7: small key/value store. "light_url" = the Lightning Studio's current tunnel address (POST /api/light/register),
-- "light_wake" = the last time the Worker asked Lightning AI to start the Studio. Safe to re-run.
CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT, at INTEGER);
