#!/bin/sh

# Fast image refresh for staging. This does not mutate the database from the
# host checkout: the recreated container applies and verifies Prisma migrations
# before Next.js starts.

set -eu

SERVER_HOST="${SERVER_HOST:-root@172.16.0.189}"
SERVER_DIR="${SERVER_DIR:-/root/proofpoint-dashboard}"
PROOFPOINT_IMAGE_TAG="${PROOFPOINT_IMAGE_TAG:-staging}"

ssh "$SERVER_HOST" \
  "cd '$SERVER_DIR' && PROOFPOINT_IMAGE_TAG='$PROOFPOINT_IMAGE_TAG' PRISMA_AUTO_SEED=false docker compose pull app && PROOFPOINT_IMAGE_TAG='$PROOFPOINT_IMAGE_TAG' PRISMA_AUTO_SEED=false docker compose up -d --force-recreate app"

ssh "$SERVER_HOST" "docker logs --tail 100 proofpoint-app"
