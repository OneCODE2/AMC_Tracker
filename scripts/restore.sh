#!/usr/bin/env bash
set -euo pipefail

# CLI-ONLY restore script (NEVER exposed as a web UI button).
# Usage: ./scripts/restore.sh <backup_dir> <env_name>

if [ "$#" -ne 2 ]; then
  echo "Usage: $0 <backup_dir> <env_name>" >&2
  exit 1
fi

BACKUP_DIR="$1"
ENV_NAME="$2"
DB_CONTAINER="${DB_CONTAINER:-oclp-amc-db}"
POSTGRES_DB="${POSTGRES_DB:-oclp_amc_tracker}"
POSTGRES_USER="${POSTGRES_USER:-oclp_app}"
STORAGE_ROOT="${STORAGE_ROOT:-./storage/attachments}"
DOCKER_BIN="$(command -v docker || echo "/Applications/Docker.app/Contents/Resources/bin/docker")"

if [ ! -f "${BACKUP_DIR}/db.dump" ] || [ ! -f "${BACKUP_DIR}/manifest.sha256" ]; then
  echo "ERROR: Invalid backup directory (missing db.dump or manifest.sha256)." >&2
  exit 1
fi

echo "Verifying SHA-256 checksums..."
if command -v shasum >/dev/null 2>&1; then
  (cd "${BACKUP_DIR}" && shasum -a 256 -c manifest.sha256)
else
  (cd "${BACKUP_DIR}" && sha256sum -c manifest.sha256)
fi

EXPECTED="RESTORE ${ENV_NAME}"
printf "Type '%s' to overwrite database '%s' and attachments in '%s': " "${EXPECTED}" "${POSTGRES_DB}" "${STORAGE_ROOT}"
read -r CONFIRM
if [ "${CONFIRM}" != "${EXPECTED}" ]; then
  echo "Aborted: confirmation did not match." >&2
  exit 1
fi

echo "[restore] Restoring PostgreSQL database..."
${DOCKER_BIN} exec -i "${DB_CONTAINER}" pg_restore -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" --clean --if-exists --no-owner --no-privileges < "${BACKUP_DIR}/db.dump"

if [ -f "${BACKUP_DIR}/attachments.tar.gz" ]; then
  echo "[restore] Restoring attachments..."
  mkdir -p "$(dirname "${STORAGE_ROOT}")"
  tar -xzf "${BACKUP_DIR}/attachments.tar.gz" -C "$(dirname "${STORAGE_ROOT}")"
fi

echo "[restore] Complete. Verify /api/v1/health and login immediately."
