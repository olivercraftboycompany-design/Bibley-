

CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, username_lower TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL, password_salt TEXT NOT NULL, password_hash TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  pw_v INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, device_label TEXT,
  created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id);
CREATE TABLE IF NOT EXISTS user_sync_state (user_id TEXT NOT NULL, key TEXT NOT NULL, value_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL, PRIMARY KEY (user_id, key));
CREATE TABLE IF NOT EXISTS auth_failures (k TEXT PRIMARY KEY, count INTEGER NOT NULL, window_start INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS prayers (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active', visibility TEXT NOT NULL DEFAULT 'private', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS prayers_user ON prayers (user_id);
CREATE TABLE IF NOT EXISTS public_notes (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, verse_ref TEXT NOT NULL, body TEXT NOT NULL,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS public_notes_ref ON public_notes (verse_ref);
CREATE TABLE IF NOT EXISTS friendships (id TEXT PRIMARY KEY, requester_id TEXT NOT NULL, addressee_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS friendships_pair ON friendships (requester_id, addressee_id);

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

CREATE TABLE IF NOT EXISTS tab_people (username_lower TEXT PRIMARY KEY, username TEXT NOT NULL, display_name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS migrations (user_id TEXT PRIMARY KEY, moved_at INTEGER NOT NULL, last_at INTEGER NOT NULL,
  runs INTEGER NOT NULL DEFAULT 1, sync_keys INTEGER NOT NULL DEFAULT 0, writings INTEGER NOT NULL DEFAULT 0);

CREATE TABLE IF NOT EXISTS ai_usage (user_id TEXT NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0,
  neurons REAL NOT NULL DEFAULT 0, PRIMARY KEY (user_id, day));
CREATE TABLE IF NOT EXISTS ai_budget (day TEXT PRIMARY KEY, neurons REAL NOT NULL DEFAULT 0, calls INTEGER NOT NULL DEFAULT 0,
  exhausted INTEGER NOT NULL DEFAULT 0);

CREATE TABLE IF NOT EXISTS ai_unlimited (user_id TEXT PRIMARY KEY, reason TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL, decided_at INTEGER, decided_by TEXT);
CREATE INDEX IF NOT EXISTS ai_unlimited_status ON ai_unlimited (status, created_at);

CREATE TABLE IF NOT EXISTS daily_active (day TEXT NOT NULL, user_id TEXT NOT NULL, PRIMARY KEY (day, user_id));
CREATE TABLE IF NOT EXISTS rate_limits (k TEXT PRIMARY KEY, count INTEGER NOT NULL, window_start INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS users_created ON users (created_at);

CREATE TABLE IF NOT EXISTS ai_model_day (day TEXT NOT NULL, model TEXT NOT NULL, replies INTEGER NOT NULL DEFAULT 0,
  neurons REAL NOT NULL DEFAULT 0, PRIMARY KEY (day, model));

CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT, at INTEGER);
CREATE TABLE IF NOT EXISTS calls (id INTEGER PRIMARY KEY AUTOINCREMENT, caller_user_id TEXT NOT NULL, caller_name TEXT NOT NULL, title TEXT,
  status TEXT NOT NULL DEFAULT 'ringing', end_reason TEXT, created_at INTEGER NOT NULL, answered_at INTEGER, ended_at INTEGER);
CREATE INDEX IF NOT EXISTS calls_status ON calls (status);
CREATE TABLE IF NOT EXISTS call_members (id INTEGER PRIMARY KEY AUTOINCREMENT, call_id INTEGER NOT NULL, user_id TEXT NOT NULL, name TEXT NOT NULL, username TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'callee', state TEXT NOT NULL DEFAULT 'ringing', invited_at INTEGER NOT NULL, invited_by TEXT, joined_at INTEGER, left_at INTEGER,
  last_seen INTEGER, mic INTEGER NOT NULL DEFAULT 0, seq INTEGER NOT NULL DEFAULT 0, UNIQUE (call_id, user_id));
CREATE INDEX IF NOT EXISTS call_members_user ON call_members (user_id, state);
CREATE TABLE IF NOT EXISTS call_signals (id INTEGER PRIMARY KEY AUTOINCREMENT, call_id INTEGER NOT NULL, from_mid INTEGER NOT NULL, from_seq INTEGER NOT NULL,
  to_mid INTEGER NOT NULL, to_seq INTEGER NOT NULL, kind TEXT NOT NULL, body TEXT, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS call_signals_to ON call_signals (call_id, to_mid, id);
