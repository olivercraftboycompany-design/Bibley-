-- 2026-12-25 "Currently on": each person's reading position (shown under their name to friends and to people who share a
-- community with them) and their "Share what I'm reading" switch (share 1 = on, the default; 0 = off, position cleared).
-- Safe to repeat. Run before deploying the Worker that has /api/fs/reading:
--   npx wrangler d1 execute bibley --remote --file=migrate-reading.sql
CREATE TABLE IF NOT EXISTS fs_reading (user_id TEXT PRIMARY KEY, share INTEGER NOT NULL DEFAULT 1, version TEXT, book INTEGER, chapter INTEGER,
  verse INTEGER, at INTEGER NOT NULL DEFAULT 0);
