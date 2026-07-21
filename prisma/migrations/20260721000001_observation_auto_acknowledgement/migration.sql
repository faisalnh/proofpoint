CREATE TABLE IF NOT EXISTS system_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  description TEXT,
  updated_by_id TEXT,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE system_settings
  DROP CONSTRAINT IF EXISTS system_settings_updated_by_id_fkey;

ALTER TABLE system_settings
  ALTER COLUMN updated_by_id TYPE TEXT USING updated_by_id::text;

CREATE INDEX IF NOT EXISTS system_settings_updated_by_id_idx
  ON system_settings(updated_by_id);

INSERT INTO system_settings (key, value, description)
VALUES (
  'observation_auto_acknowledgement',
  '{"enabled": true, "days": 30}'::jsonb,
  'Automatically acknowledge submitted observations when the observee has not responded within the configured number of days.'
)
ON CONFLICT (key) DO NOTHING;

CREATE INDEX IF NOT EXISTS observations_auto_acknowledgement_due_idx
  ON observations(status, submitted_at)
  WHERE status IN ('pending', 'submitted');
