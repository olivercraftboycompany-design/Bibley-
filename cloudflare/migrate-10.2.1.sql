-- Bibley 10.2.1: password hashing moved onto the phone (see worker.js "passwords"). Run once:
--   npx wrangler d1 execute bibley --remote --file=migrate-10.2.1.sql
-- pw_v 1 = legacy row (PBKDF2-SHA256 100k rounds made on the server), 2 = SHA-256(server salt || key made on the phone).
-- Existing rows stay 1 and are rewritten as 2 the first time a 10.2.1 app signs in. NOT safe to re-run: SQLite has no
-- "ADD COLUMN IF NOT EXISTS", so a second run stops with "duplicate column name: pw_v" (harmless, nothing changes).
ALTER TABLE users ADD COLUMN pw_v INTEGER NOT NULL DEFAULT 1;
