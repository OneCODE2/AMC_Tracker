#!/usr/bin/env bash
set -euo pipefail

# Safe deploy script:
#   1. Backup first (PRE_DEPLOY)
#   2. Apply additive-first Prisma migrations
#   3. Build application
#   4. Health-check target URL; instruct/trigger rollback on failure

APP_URL="${APP_URL:-http://127.0.0.1:3000}"

echo "[deploy] Step 1/4: Creating PRE_DEPLOY backup..."
./scripts/backup.sh PRE_DEPLOY

echo "[deploy] Step 2/4: Applying database migrations (additive-first)..."
pnpm run db:migrate

echo "[deploy] Step 3/4: Building application..."
pnpm run build

echo "[deploy] Step 4/4: Checking health endpoint (${APP_URL}/api/v1/health)..."
if curl -fsS "${APP_URL}/api/v1/health" | grep -q '"status":"ok"'; then
  echo "[deploy] Health check PASSED."
else
  echo "[deploy] WARNING: App not healthy or not yet restarted at ${APP_URL}. Roll back app container/process if needed." >&2
  exit 1
fi
