#!/bin/sh

# Image-based manual deployment helper.
# The application container runs Prisma migrate deploy + migrate status before
# Next.js starts, so every deployment uses the same migration gate as CI/Komodo.

set -eu

SERVER_HOST="${SERVER_HOST:-root@172.16.0.189}"
SERVER_DIR="${SERVER_DIR:-/root/proofpoint-dashboard}"
PROOFPOINT_IMAGE_TAG="${PROOFPOINT_IMAGE_TAG:-staging}"
BACKUP_FILE="/tmp/proofpoint_backup_$(date +%Y%m%d_%H%M%S).sql"

if ! command -v ssh >/dev/null 2>&1; then
  echo "ssh is required." >&2
  exit 1
fi

echo "Creating database backup on ${SERVER_HOST}: ${BACKUP_FILE}"
ssh "$SERVER_HOST" \
  "docker exec proofpoint-db pg_dump -U proofpoint proofpoint > '$BACKUP_FILE'"

echo "Pulling image tag ${PROOFPOINT_IMAGE_TAG} and recreating the app container..."
ssh "$SERVER_HOST" \
  "cd '$SERVER_DIR' && PROOFPOINT_IMAGE_TAG='$PROOFPOINT_IMAGE_TAG' PRISMA_AUTO_SEED=false docker compose pull app && PROOFPOINT_IMAGE_TAG='$PROOFPOINT_IMAGE_TAG' PRISMA_AUTO_SEED=false docker compose up -d --force-recreate app"

echo "Waiting for migration-gated startup health..."
ssh "$SERVER_HOST" \
  "for attempt in 1 2 3 4 5 6 7 8 9 10 11 12; do status=\$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' proofpoint-app 2>/dev/null || true); [ \"\$status\" = healthy ] && exit 0; [ \"\$status\" = exited ] && break; sleep 5; done; docker logs --tail 200 proofpoint-app; exit 1"

echo "Deployment completed. Backup: ${BACKUP_FILE}"
