# Observation Workspace Production Rollout

This runbook covers deployment of the role-aware Observation workspace after legacy route removal.

## Required environment variables

Production requires the normal application settings:

- `DATABASE_URL`
- `NEXTAUTH_URL`, `NEXTAUTH_SECRET`, and `AUTH_TRUST_HOST`
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` when Google sign-in is enabled
- MinIO variables when evidence storage is used
- Email variables when notification delivery is enabled
- `PROOFPOINT_IMAGE_TAG=staging` in the staging Compose environment (`latest` is the production default)
- `PRISMA_AUTO_SEED=false`; normal startup must migrate but must not re-import data
- `PRISMA_AUTO_REPAIR_KNOWN_MIGRATIONS=false`; emergency repair is opt-in and requires backup/log review

`TEST_DATABASE_URL` is required only for destructive integration/performance checks. It must point to a separate disposable database and must never equal `DATABASE_URL`.

There is no Observation V2 feature flag. The legacy page and `POST /api/observations/answer` route have been removed, so setting `NEXT_PUBLIC_OBSERVATION_WORKSPACE_V2` has no effect and should not be added to production configuration.

## Pre-deployment

1. Back up PostgreSQL and record the backup identifier.
2. Record counts by observation status:
   ```sql
   SELECT status, COUNT(*) FROM observations GROUP BY status ORDER BY status;
   ```
3. Confirm no `pending` or `reviewed` records remain.
4. Confirm active observation templates have sections and indicators.
5. Confirm staff profiles have departments and active role/workflow assignments.
6. Run `npm run test:observations`.
7. Against a disposable database, run:
   ```bash
   npm run test:observations:integration
   npm run test:observations:performance
   ```
8. Set `MIGRATION_TEST_DATABASE_URL` to a disposable PostgreSQL database and run `npm run db:migrate:check`. This force-resets only that database, applies every committed migration, verifies migration status, and confirms a second deploy is idempotent.
9. Run `npm run lint` and `npm run build`.
10. Apply and verify the migrations on staging:
   ```bash
   npm run db:migrate:deploy
   npm run db:migrate:verify
   ```
11. Confirm the application startup log contains `Prisma migrations complete and database schema is up to date` before the Next.js server starts.
12. Keep `PRISMA_AUTO_SEED=false`. If the one-time NLSmartrack import is still required, follow `docs/nlsmartrack-migration.md` explicitly instead of enabling startup seeding.

The disposable test commands force-reset `TEST_DATABASE_URL` from the current Prisma schema. Never point them at a shared, staging, or production database.

## Deployment order

1. Put the application in the normal low-traffic deployment window.
2. Deploy the application image containing the canonical Observation routes. Its startup command runs `prisma migrate deploy` and `prisma migrate status` before starting Next.js; migration failure must keep the container unhealthy/stopped.
3. Confirm the startup log reports no pending migrations and the application health check passes.
4. Run the smoke tests below before enabling email delivery if it was temporarily disabled.
5. Monitor errors, latency, and notification failures for at least one complete workflow.

## Monitoring signals

Watch server logs for:

- failed observation creation or invalid assignment attempts
- answer save failures
- incomplete submit attempts
- successful submission, acknowledgement, reopening, and reassignment
- permission denials
- notification failures

Do not log answer text, notes, scores, evidence, or other sensitive report content.

Recommended operational metrics:

- p50/p95/p99 latency for list, summary, detail, and answer-save routes
- 4xx/5xx counts by Observation route
- answer save failure rate
- average draft age and stale draft count
- submitted-to-acknowledged duration
- overdue observation count
- notification delivery failure count

## Post-deployment smoke tests

Use separate manager, staff, and admin accounts:

1. Manager sees only eligible staff in their department.
2. Manager creates a draft with an assigned form and future due date.
3. Staff cannot see draft responses or progress.
4. Manager saves each question type and refreshes the editor.
5. Incomplete submission is blocked; complete submission succeeds.
6. Staff opens the stable detail URL, reads the report, and acknowledges it.
7. Admin reassigns the manager and confirms an activity entry appears.
8. Admin reopens the report with a reason; staff responses become private again.
9. Overview counts, filtered list results, and notification links match the changed record.
10. Repeat creation and editing at a mobile viewport.

## Rollback

Because the legacy UI and answer endpoint are removed, rollback is an application-image rollback, not a feature-flag switch.

1. Stop further deployments and preserve logs and request identifiers.
2. Roll back to the previous known-good application image only if it is compatible with the currently deployed additive schema.
3. Leave additive columns and indexes in place. Do not attempt a destructive schema rollback during incident response.
4. If status data was transformed, restore only from the recorded pre-deployment export after an explicit data-recovery decision.
5. Disable email delivery if repeated lifecycle actions could send duplicate messages.
6. Re-run read-only smoke checks and status counts after rollback.

If the prior image depends on the removed legacy endpoint, do not roll it back blindly. Deploy a forward fix or a known compatible image instead.
