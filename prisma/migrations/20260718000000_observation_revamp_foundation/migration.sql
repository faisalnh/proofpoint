-- Observation workspace revamp: additive Phase 0 foundation.
-- Keep legacy enum values temporarily for backward compatibility, but normalize rows.

ALTER TABLE observations
  ADD COLUMN IF NOT EXISTS observation_date TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS due_at TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS reopened_at TIMESTAMP(3);

ALTER TABLE rubric_indicators
  ADD COLUMN IF NOT EXISTS is_required BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE observation_updates
  ADD COLUMN IF NOT EXISTS event_type TEXT NOT NULL DEFAULT 'status_changed';

CREATE INDEX IF NOT EXISTS observations_due_at_idx
  ON observations(due_at);
CREATE INDEX IF NOT EXISTS observations_observation_date_idx
  ON observations(observation_date);
CREATE INDEX IF NOT EXISTS observations_status_due_at_idx
  ON observations(status, due_at);
CREATE INDEX IF NOT EXISTS observations_manager_status_updated_idx
  ON observations("managerId", status, updated_at);
CREATE INDEX IF NOT EXISTS observations_staff_status_updated_idx
  ON observations("staffId", status, updated_at);

UPDATE observation_updates
SET event_type = CASE status_to
  WHEN 'submitted' THEN 'submitted'
  WHEN 'acknowledged' THEN 'acknowledged'
  WHEN 'draft' THEN 'reopened'
  ELSE 'status_changed'
END
WHERE event_type = 'status_changed';

UPDATE observations
SET status = 'draft'
WHERE status = 'pending';

UPDATE observations
SET status = CASE
  WHEN acknowledged_at IS NOT NULL THEN 'acknowledged'::"ObservationStatus"
  ELSE 'submitted'::"ObservationStatus"
END
WHERE status = 'reviewed';
