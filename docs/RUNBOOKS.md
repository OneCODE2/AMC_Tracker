# Troubleshooting Runbooks

## 1. `/api/v1/health` Returns `503 degraded`
1. Check PostgreSQL container: `docker compose ps` and `docker compose logs --tail=50 db`.
2. Verify `DATABASE_URL` in `.env` matches `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT`.
3. Restart DB if stopped: `docker compose up -d db`.

## 2. Backup Failed or Restore Test Mismatch
1. Inspect latest row at `/admin/backups` or `SELECT * FROM backup_runs ORDER BY started_at DESC LIMIT 5;`.
2. Check available disk space (`df -h`).
3. Re-run manually: `./scripts/backup.sh MANUAL`.

## 3. User Sees `404` on a Warehouse, Work Order, or Attachment
- By design, requesting an unassigned warehouse returns **`404 Not Found`** (prevents ID enumeration).
- Check `Users & Roles` (`/admin/users`) to verify the user's `RoleAssignment` scope includes the target `companyId`, `siteId`, or `warehouseId`.

## 4. Chargeable Work Order Approval Returns `422`
- Ensure every `EXTRA_CHARGEABLE` line has `quantity > 0` and `unitPrice >= 0` (not blank).
- Confirm the approver is **not** the same user who created the work order (separation of duties returns `403`).

## 5. `next build` Fails with `NODE_ENV=development`
- Do not export `.env` (`NODE_ENV=development`) into the shell running `pnpm run build`. Run `pnpm run build` in a clean shell.
