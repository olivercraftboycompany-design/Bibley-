-- 2026-12-28 Fellowship v2, step 2 of 2: @mentions, replies, reactions, edit / delete, kick / ban / report, roles. Additive only:
-- new columns and tables; nothing is dropped or rewritten. Run once on the live database before deploying the Worker that reads it:
--   npx wrangler d1 execute bibley --remote --file=cloudflare/migrate-fellowship-v2.sql
-- (a database that never had PR #49's migration runs migrate-fellowship-v2-pre.sql first)
-- The CREATE TABLE IF NOT EXISTS lines give the tables PR #49 made their original shape where they are missing (on live they exist,
-- empty) so the ALTERs below work on both.
CREATE TABLE IF NOT EXISTS fs_roles (id TEXT PRIMARY KEY, community_id TEXT NOT NULL, name TEXT NOT NULL, color TEXT NOT NULL, powers TEXT NOT NULL, UNIQUE(community_id,name COLLATE NOCASE));
CREATE TABLE IF NOT EXISTS fs_member_roles (community_id TEXT NOT NULL, user_id TEXT NOT NULL, role_id TEXT NOT NULL, PRIMARY KEY(community_id,user_id,role_id));
CREATE TABLE IF NOT EXISTS fs_bans (community_id TEXT NOT NULL, user_id TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(community_id,user_id));
CREATE TABLE IF NOT EXISTS fs_reactions (message_id TEXT NOT NULL,user_id TEXT NOT NULL,reaction TEXT NOT NULL,PRIMARY KEY(message_id,user_id,reaction));
CREATE TABLE IF NOT EXISTS fs_reports (id TEXT PRIMARY KEY, community_id TEXT, channel_id TEXT, message_id TEXT, reporter_id TEXT NOT NULL, path TEXT NOT NULL, reason TEXT NOT NULL, excerpt TEXT, created_at INTEGER NOT NULL, resolved_at INTEGER);

ALTER TABLE fs_messages ADD COLUMN mentions_json TEXT;
ALTER TABLE fs_messages ADD COLUMN deleted_by TEXT;
ALTER TABLE fs_communities ADD COLUMN member_perms INTEGER NOT NULL DEFAULT 64;
ALTER TABLE fs_roles ADD COLUMN position INTEGER NOT NULL DEFAULT 0;
ALTER TABLE fs_roles ADD COLUMN created_at INTEGER NOT NULL DEFAULT 0;
ALTER TABLE fs_bans ADD COLUMN reason TEXT NOT NULL DEFAULT '';
ALTER TABLE fs_bans ADD COLUMN banned_by TEXT;
ALTER TABLE fs_reactions ADD COLUMN created_at INTEGER NOT NULL DEFAULT 0;
ALTER TABLE fs_reports ADD COLUMN chat_id TEXT;
ALTER TABLE fs_reports ADD COLUMN target_user_id TEXT;
ALTER TABLE fs_reports ADD COLUMN note TEXT NOT NULL DEFAULT '';
ALTER TABLE fs_reports ADD COLUMN status TEXT NOT NULL DEFAULT 'open';
ALTER TABLE fs_reports ADD COLUMN resolved_by TEXT;

CREATE INDEX IF NOT EXISTS fs_member_roles_role ON fs_member_roles (role_id);
CREATE INDEX IF NOT EXISTS fs_reports_status ON fs_reports (status, created_at);
CREATE TABLE IF NOT EXISTS fs_mention_hits (user_id TEXT NOT NULL, message_id TEXT NOT NULL, n INTEGER NOT NULL, room TEXT NOT NULL, community_id TEXT,
  created_at INTEGER NOT NULL, PRIMARY KEY (user_id, message_id));
CREATE INDEX IF NOT EXISTS fs_mention_hits_room ON fs_mention_hits (user_id, room, n);
CREATE INDEX IF NOT EXISTS fs_mention_hits_msg ON fs_mention_hits (message_id);
CREATE TABLE IF NOT EXISTS fs_channel_reads (user_id TEXT NOT NULL, channel_id TEXT NOT NULL, last_read_n INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, channel_id));
