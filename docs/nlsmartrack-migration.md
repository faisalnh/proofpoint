# NLSmartrack Legacy Data Migration

## Status and removal deadline

NLSmartrack is a retired source system. ProofPoint does not use it as a live integration.

The scraper, importer, environment variables, and retained scrape artifacts remain in this repository only for migration audit/recovery during the staging and production stabilization window. Delete them after **2027-01-21** (six months after the 2026-07-21 staging-readiness review), once the data checks below have remained stable and no recovery rerun is needed.

Temporary files/code covered by this deadline:

- `prisma/scrape-nlsmartrack.ts`
- `prisma/seed-nlsmartrack.ts`
- `prisma/nlsmartrack-data.json`
- `prisma/nlsmartrack-data.before-sanitize.*.json`
- `prisma/debug-nlsmartrack-*.html`
- `scripts/sanitize-nlsmartrack-data.ts`
- `scrape:nlsmartrack` and `db:seed:nlsmartrack` package scripts
- `NLSMARTRACK_*` environment variables
- the NLSmartrack call from `prisma/seed.ts`

Do not add new product behavior that reads NLSmartrack or reruns this tooling on normal application startup.

## How the data was scraped

`npm run scrape:nlsmartrack` runs `prisma/scrape-nlsmartrack.ts`.

The scraper:

1. Loads `NLSMARTRACK_BASE_URL`, `NLSMARTRACK_USER`, `NLSMARTRACK_PASS`, and `NLSMARTRACK_SCHOOL_VALUE`.
2. Signs in to the legacy observation tool and keeps the returned session cookies in memory.
3. Reads legacy users, departments, observation toolsets/templates, and observation summary records.
4. Visits each observation detail page to collect question responses, notes, feedback, and lifecycle dates.
5. Writes the normalized snapshot to `prisma/nlsmartrack-data.json`.

Credentials must be supplied through the environment and must never be committed. Because scraping sends authenticated requests to the retired system and writes personal/workflow data to disk, run it only from an approved environment and handle the output as sensitive data.

## One-time import procedure

This is an explicit operational action, not part of a normal deployment:

1. Back up the target PostgreSQL database.
2. Confirm the retained snapshot timestamp and review/sanitize it if necessary.
3. Set a strong temporary `NLSMARTRACK_DEFAULT_PASSWORD` for imported accounts.
4. Apply and verify schema migrations:
   ```bash
   npm run db:migrate:deploy
   npm run db:migrate:verify
   ```
5. Import the legacy snapshot:
   ```bash
   npm run db:seed:nlsmartrack
   ```
6. Repeat the validation queries below and compare them with the source snapshot.
7. Rotate or remove migration credentials after the run.

The importer is designed to reconcile known source records, but a rerun can update imported entities. Never run it casually against staging or production.

## Validation after import

At minimum, record and compare:

```sql
SELECT COUNT(*) AS imported_users
FROM users
WHERE nlsmartrack_id IS NOT NULL;

SELECT migration_source, COUNT(*)
FROM profiles
GROUP BY migration_source
ORDER BY migration_source;

SELECT status, COUNT(*)
FROM observations
GROUP BY status
ORDER BY status;

SELECT COUNT(*) AS imported_observations
FROM observations
WHERE source_id IS NOT NULL;

SELECT COUNT(*) AS orphan_answers
FROM observation_answers oa
LEFT JOIN observations o ON o.id = oa.observation_id
LEFT JOIN rubric_indicators ri ON ri.id = oa.indicator_id
WHERE o.id IS NULL OR ri.id IS NULL;
```

Also verify representative observations for each status, manager/staff ownership, template sections/indicators, answer values, notes, submission dates, and acknowledgement dates through the application UI.

## Removal checklist for 2027-01-21

Before deleting the temporary tooling:

1. Confirm staging and production backups are restorable.
2. Confirm no open incident or audit requires another source scrape/import.
3. Export final migration counts and spot-check evidence to the operational record.
4. Delete the files, scripts, and environment variables listed above.
5. Remove NLSmartrack from `prisma/seed.ts` so the normal seed contains only current ProofPoint bootstrap data.
6. Re-run lint, tests, build, and a clean-database migration test.
