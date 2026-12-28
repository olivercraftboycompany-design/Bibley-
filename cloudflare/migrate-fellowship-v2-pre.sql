-- 2026-12-28 Fellowship v2, step 1 of 2. ONLY for a database that never ran the Fellowship-tools migration of PR #49
-- (reverted on 2026-12-28 as PR #50). The live database already has these four columns (that migration ran on it before the
-- revert), so do NOT run this file on live: SQLite has no ADD COLUMN IF NOT EXISTS and the whole file would fail.
-- Check first:  npx wrangler d1 execute bibley --remote --command "PRAGMA table_info(fs_messages)"
--   (if reply_id / edited_at / deleted_at / activity_at are listed, skip this file)
ALTER TABLE fs_messages ADD COLUMN reply_id TEXT;
ALTER TABLE fs_messages ADD COLUMN edited_at INTEGER;
ALTER TABLE fs_messages ADD COLUMN deleted_at INTEGER;
ALTER TABLE fs_messages ADD COLUMN activity_at INTEGER NOT NULL DEFAULT 0;
