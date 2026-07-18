-- Restore observation metadata fields declared in Prisma and required by the revamp APIs.
-- An older compatibility migration removed these columns from the live database.

ALTER TABLE observations
  ADD COLUMN IF NOT EXISTS type TEXT NOT NULL DEFAULT 'MANAGER',
  ADD COLUMN IF NOT EXISTS title TEXT,
  ADD COLUMN IF NOT EXISTS description TEXT;
