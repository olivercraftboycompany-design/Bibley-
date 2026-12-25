-- 10.13 admin dashboard: per-user AI model usage, per-user AI limits, admin audit log.
-- npx wrangler d1 execute bibley --remote --file=migrate-admin-ai.sql   (safe to rerun)
CREATE TABLE IF NOT EXISTS ai_user_model_day (user_id TEXT NOT NULL, day TEXT NOT NULL, product TEXT NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL,
  requests INTEGER NOT NULL DEFAULT 0, neurons REAL NOT NULL DEFAULT 0, PRIMARY KEY (user_id, day, product, provider, model));
CREATE INDEX IF NOT EXISTS ai_user_model_day_day ON ai_user_model_day (day);
CREATE TABLE IF NOT EXISTS ai_user_limits (user_id TEXT PRIMARY KEY, daily_requests INTEGER, daily_neurons REAL, blocked INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '', updated_at INTEGER NOT NULL, updated_by TEXT);
CREATE TABLE IF NOT EXISTS admin_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, admin TEXT NOT NULL, action TEXT NOT NULL, target_user_id TEXT, detail TEXT);
CREATE INDEX IF NOT EXISTS daily_active_user ON daily_active (user_id, day);
