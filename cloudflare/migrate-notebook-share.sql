-- 10.11.7 Notebook sharing + live co-editing, note messages, call notebooks.
-- Run ONCE on the live database BEFORE deploying the 10.11.7 Worker:
--   npx wrangler d1 execute bibley --remote --file=migrate-notebook-share.sql
-- The CREATE ... IF NOT EXISTS lines are safe to repeat. A second run stops at the first ALTER with
-- "duplicate column name"; that only means the columns are already there (the migration is done).
CREATE TABLE IF NOT EXISTS fs_note_presence (note_id TEXT NOT NULL, user_id TEXT NOT NULL, at INTEGER NOT NULL, caret INTEGER NOT NULL DEFAULT 0, sel_end INTEGER NOT NULL DEFAULT 0,
  typing_at INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (note_id, user_id));
-- "Oliver shared a note: ..." messages carry the note (Open in Notebook); older apps just show the text
ALTER TABLE fs_messages ADD COLUMN att_json TEXT;
-- the call's shared notebook page (one per call; it stays after the call)
ALTER TABLE fs_calls ADD COLUMN note_id TEXT;
