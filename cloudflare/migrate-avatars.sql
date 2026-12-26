-- 2026-12-26 premade profile pictures: the picture a person chose, as a short preset id ("preset:dove") or '' for initials.
-- Run once on the live database before deploying the Worker that reads it:
--   npx wrangler d1 execute bibley --remote --file=cloudflare/migrate-avatars.sql
ALTER TABLE fs_profiles ADD COLUMN avatar TEXT NOT NULL DEFAULT '';
