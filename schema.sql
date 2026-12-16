

PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, username_lower TEXT UNIQUE NOT NULL, 
  display_name TEXT NOT NULL, password_salt TEXT NOT NULL, password_hash TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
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
