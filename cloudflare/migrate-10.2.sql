-- Bibley 10.2: Bibley Cloud replies per model per day (admin dashboard). Safe to re-run.
CREATE TABLE IF NOT EXISTS ai_model_day (day TEXT NOT NULL, model TEXT NOT NULL, replies INTEGER NOT NULL DEFAULT 0,
  neurons REAL NOT NULL DEFAULT 0, PRIMARY KEY (day, model));
