ALTER TABLE observations
  ADD COLUMN IF NOT EXISTS acknowledgement_response TEXT;
