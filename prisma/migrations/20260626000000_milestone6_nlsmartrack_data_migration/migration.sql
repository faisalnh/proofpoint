-- Milestone 6: NLSmartrack legacy data migration support
-- Additive only: do not alter historical migrations.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS nlsmartrack_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS users_nlsmartrack_id_key
  ON users(nlsmartrack_id)
  WHERE nlsmartrack_id IS NOT NULL;

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS migration_source TEXT;

ALTER TABLE assessments
  ADD COLUMN IF NOT EXISTS nlsmartrack_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS assessments_nlsmartrack_id_key
  ON assessments(nlsmartrack_id)
  WHERE nlsmartrack_id IS NOT NULL;

ALTER TABLE observations
  ADD COLUMN IF NOT EXISTS nlsmartrack_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS observations_nlsmartrack_id_key
  ON observations(nlsmartrack_id)
  WHERE nlsmartrack_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS migration_log (
  id          SERIAL PRIMARY KEY,
  entity_type TEXT        NOT NULL,
  source_id   TEXT        NOT NULL,
  target_id   TEXT        NOT NULL,
  status      TEXT        NOT NULL DEFAULT 'success',
  notes       TEXT,
  migrated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'migration_log_entity_source_key'
  ) THEN
    ALTER TABLE migration_log
      ADD CONSTRAINT migration_log_entity_source_key UNIQUE (entity_type, source_id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS migration_log_entity_type_idx
  ON migration_log(entity_type);

CREATE INDEX IF NOT EXISTS migration_log_status_idx
  ON migration_log(status);
