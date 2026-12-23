-- Fellowship servers (10.11): public / invite-only servers, invite codes, public directory.
-- Run ONCE on the live database BEFORE deploying the 10.11 Worker:
--   npx wrangler d1 execute bibley --remote --file=migrate-fellowship-servers.sql
-- A second run stops at the ALTER with "duplicate column name: visibility"; that only means it is already done
-- (the CREATE ... IF NOT EXISTS lines after it are safe to run again on their own).
-- Every existing community stays public (DEFAULT 'public'), so nothing changes for current members.
ALTER TABLE fs_communities ADD COLUMN visibility TEXT NOT NULL DEFAULT 'public';
CREATE TABLE IF NOT EXISTS fs_invites (code TEXT PRIMARY KEY, community_id TEXT NOT NULL, created_by TEXT NOT NULL, created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL DEFAULT 0, max_uses INTEGER NOT NULL DEFAULT 0, uses INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS fs_invites_com ON fs_invites (community_id, created_at);
CREATE INDEX IF NOT EXISTS fs_communities_vis ON fs_communities (visibility, member_count DESC);
