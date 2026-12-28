# Backup & Restore Guide

> **Critical:** **Excel exports are NOT backups.** They omit uploaded attachments, password hashes, RBAC assignments, and complete append-only audit history.

## What Is Backed Up
1. **PostgreSQL database:** custom-format dump (`pg_dump -Fc`).
2. **Attachments:** compressed tarball of `STORAGE_ROOT` (`attachments.tar.gz`).
3. **Manifest:** SHA-256 checksums (`manifest.sha256`).
4. **History:** recorded in `backup_runs` table and viewable read-only at `/admin/backups`.

## Running a Backup (+ Automated Restore Test)
```bash
chmod +x scripts/backup.sh scripts/restore.sh scripts/deploy.sh
./scripts/backup.sh NIGHTLY   # or PRE_DEPLOY / MANUAL
```
Every run automatically creates a temporary throwaway database (`oclp_restore_verify_*`), restores the dump, compares row counts across core tables (`companies`, `warehouses`, `schedule_slots`, `work_orders`, `equipment_list_lines`, `audit_logs`), drops the throwaway DB, and marks `restore_test_status = PASSED` (or `FAILED`).

## Scheduling Nightly Backups (cron example)
```cron
0 2 * * * cd /srv/amc-tracker && BACKUP_ROOT=/mnt/secondary-backups ./scripts/backup.sh NIGHTLY >> /var/log/oclp-backup.log 2>&1
```

## Restoring (CLI-Only — No Web UI Button!)
```bash
./scripts/restore.sh ./backups/<TIMESTAMP> production
```
The script:
1. Verifies SHA-256 checksums against `manifest.sha256`.
2. Requires typing **`RESTORE <env_name>`** verbatim.
3. Restores PostgreSQL dump (`pg_restore --clean --if-exists --no-owner --no-privileges`) and attachments tarball.
4. Reminds operator to verify `/api/v1/health` and sign-in immediately.
