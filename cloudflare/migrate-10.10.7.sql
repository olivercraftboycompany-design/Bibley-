-- Bibley 10.10.7: key/value table for Lightning's self-updating tunnel address and wake time. Safe to re-run.
-- npx wrangler d1 execute bibley --remote --file=migrate-10.10.7.sql   (the Worker also creates it on the first register)
CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT, at INTEGER);
