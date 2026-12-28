#!/usr/bin/env bash
set -euo pipefail

# Nightly backup script for OCLP AMC Tracker (PostgreSQL + attachments + SHA-256 + throwaway restore test).
# Usage: ./scripts/backup.sh [NIGHTLY|PRE_DEPLOY|MANUAL]

BACKUP_TYPE="${1:-MANUAL}"
BACKUP_ROOT="${BACKUP_ROOT:-./backups}"
STORAGE_ROOT="${STORAGE_ROOT:-./storage/attachments}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"
DB_CONTAINER="${DB_CONTAINER:-oclp-amc-db}"
POSTGRES_DB="${POSTGRES_DB:-oclp_amc_tracker}"
POSTGRES_USER="${POSTGRES_USER:-oclp_app}"

DOCKER_BIN="$(command -v docker || echo "/Applications/Docker.app/Contents/Resources/bin/docker")"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DEST_DIR="${BACKUP_ROOT}/${TIMESTAMP}"
DB_DUMP_FILE="${DEST_DIR}/db.dump"
ATT_TAR_FILE="${DEST_DIR}/attachments.tar.gz"
MANIFEST_FILE="${DEST_DIR}/manifest.sha256"

mkdir -p "${DEST_DIR}" "${STORAGE_ROOT}"

echo "[backup] Starting ${BACKUP_TYPE} backup -> ${DEST_DIR}"

# 1. Record RUNNING backup_runs entry
RUN_ID="$(${DOCKER_BIN} exec "${DB_CONTAINER}" psql -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" -tAc \
  "INSERT INTO backup_runs (id, started_at, status, backup_type) VALUES (gen_random_uuid(), now(), 'RUNNING', '${BACKUP_TYPE}') RETURNING id;" | head -n 1 | tr -d '[:space:]')"

# 2. Dump PostgreSQL custom format
${DOCKER_BIN} exec "${DB_CONTAINER}" pg_dump -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" -Fc > "${DB_DUMP_FILE}"

# 3. Archive attachments directory
tar -czf "${ATT_TAR_FILE}" -C "$(dirname "${STORAGE_ROOT}")" "$(basename "${STORAGE_ROOT}")"

# 4. Compute SHA-256 manifest
if command -v shasum >/dev/null 2>&1; then
  (cd "${DEST_DIR}" && shasum -a 256 db.dump attachments.tar.gz > manifest.sha256)
  ARCHIVE_SHA="$(shasum -a 256 "${DB_DUMP_FILE}" | awk '{print $1}')"
else
  (cd "${DEST_DIR}" && sha256sum db.dump attachments.tar.gz > manifest.sha256)
  ARCHIVE_SHA="$(sha256sum "${DB_DUMP_FILE}" | awk '{print $1}')"
fi

TOTAL_BYTES="$(wc -c < "${DB_DUMP_FILE}" | tr -d '[:space:]')"
ATT_BYTES="$(wc -c < "${ATT_TAR_FILE}" | tr -d '[:space:]')"
COMBINED_BYTES=$((TOTAL_BYTES + ATT_BYTES))

# 5. Automated restore verification into a throwaway database (AT-10)
VERIFY_DB="oclp_restore_verify_${TIMESTAMP//[^0-9]/}"
VERIFY_STATUS="FAILED"
cleanup_verify() {
  ${DOCKER_BIN} exec "${DB_CONTAINER}" psql -U "${POSTGRES_USER}" -d postgres -c "DROP DATABASE IF EXISTS \"${VERIFY_DB}\";" >/dev/null 2>&1 || true
}
trap cleanup_verify EXIT

echo "[backup] Running automated restore test into throwaway DB ${VERIFY_DB}..."
${DOCKER_BIN} exec "${DB_CONTAINER}" psql -U "${POSTGRES_USER}" -d postgres -c "CREATE DATABASE \"${VERIFY_DB}\";" >/dev/null
${DOCKER_BIN} exec -i "${DB_CONTAINER}" pg_restore -U "${POSTGRES_USER}" -d "${VERIFY_DB}" --no-owner --no-privileges < "${DB_DUMP_FILE}"

CHECK_SQL="SELECT
  (SELECT count(*) FROM companies)::text || ',' ||
  (SELECT count(*) FROM warehouses)::text || ',' ||
  (SELECT count(*) FROM schedule_slots)::text || ',' ||
  (SELECT count(*) FROM work_orders)::text || ',' ||
  (SELECT count(*) FROM equipment_list_lines)::text || ',' ||
  (SELECT count(*) FROM audit_logs)::text;"

SRC_COUNTS="$(${DOCKER_BIN} exec "${DB_CONTAINER}" psql -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" -tAc "${CHECK_SQL}" | tr -d '[:space:]')"
RST_COUNTS="$(${DOCKER_BIN} exec "${DB_CONTAINER}" psql -U "${POSTGRES_USER}" -d "${VERIFY_DB}" -tAc "${CHECK_SQL}" | tr -d '[:space:]')"

# Note: backup_runs row is created before dump; compare domain tables!
if [ "${SRC_COUNTS}" = "${RST_COUNTS}" ]; then
  VERIFY_STATUS="PASSED"
  echo "[backup] Restore test PASSED — counts match (${SRC_COUNTS})"
else
  echo "[backup] ERROR: Restore count mismatch! src=${SRC_COUNTS} restored=${RST_COUNTS}" >&2
  ${DOCKER_BIN} exec "${DB_CONTAINER}" psql -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" -c \
    "UPDATE backup_runs SET completed_at=now(), status='FAILED', error_message='Restore count mismatch: src=${SRC_COUNTS} rst=${RST_COUNTS}', restore_test_status='FAILED', restore_test_at=now() WHERE id='${RUN_ID}';" >/dev/null
  exit 1
fi

# 6. Mark SUCCESS in backup_runs
${DOCKER_BIN} exec "${DB_CONTAINER}" psql -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" -c \
  "UPDATE backup_runs SET completed_at=now(), status='SUCCESS', db_file='${DB_DUMP_FILE}', attachments_file='${ATT_TAR_FILE}', sha256='${ARCHIVE_SHA}', size_bytes=${COMBINED_BYTES}, restore_test_status='${VERIFY_STATUS}', restore_test_at=now() WHERE id='${RUN_ID}';" >/dev/null

# 7. Retention pruning
find "${BACKUP_ROOT}" -mindepth 1 -maxdepth 1 -type d -mtime "+${RETENTION_DAYS}" -exec rm -rf {} + 2>/dev/null || true

echo "[backup] Completed SUCCESS (run_id=${RUN_ID}, bytes=${COMBINED_BYTES}, sha256=${ARCHIVE_SHA:0:16}...)"
