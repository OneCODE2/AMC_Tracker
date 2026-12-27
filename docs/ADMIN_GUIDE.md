# Administrator Guide — OCLP AMC Tracker

## Daily & Weekly Admin Tasks (Web UI)
- **Users & Roles (`/admin/users`):** Review scoped role assignments (`companyId`, `siteId`, `warehouseId`, optional `categoryId`). Never share logins.
- **Equipment Catalog (`/catalog`):** Add new categories or global/warehouse-local equipment types without code changes.
- **Warehouse Registers (`/warehouses/[id]`):** Save draft changes, publish new versions (prior versions stay archived), and verify the Technician Checklist Preview excludes `EXCLUDED_PRIVATE` items.
- **Shared Assets (`/assets`):** Verify physical pump-house sharing on site and click **Confirm Sharing** to resolve `PUMP_SHARING_UNCONFIRMED` flags.
- **Settings (`/admin/settings`):** Toggle chargeable approval gate, urgent repair-before-approval, compliance reminder offsets (`60, 30, 7`), currency, and maintenance mode.
- **Audit Log (`/admin/audit`):** Inspect append-only history of logins, imports, publications, approvals, and settings changes; export Excel snapshot.
- **System Health (`/admin/health`) & Backup Status (`/admin/backups`):** Verify database ping is `connected` and nightly backups show `SUCCESS` + `PASSED` restore test.

## Technical Maintainer Tasks (CLI / Server)
- Run `./scripts/backup.sh NIGHTLY` on cron and monitor disk usage.
- Deploy updates via `./scripts/deploy.sh` (backs up first, applies additive migrations, builds, health-checks).
- Restore ONLY via `./scripts/restore.sh <backup_dir> <env_name>` (requires typed confirmation).
