# Architecture Note — OCLP Multi-Warehouse Equipment Tracker

## 1. Style: Modular Monolith

One Next.js (App Router, React, TypeScript) web & REST API application, one PostgreSQL database via Prisma ORM, and local disk attachment storage behind a clean interface (`StorageProvider`). No microservices, message queues, or Redis caches in Release 1.

---

## 2. Technology Stack (Pinned in Phase 2)

| Layer | Technology |
|---|---|
| Web UI & API | Next.js (App Router), React, TypeScript |
| Styling | Tailwind CSS |
| Database & ORM | PostgreSQL + Prisma ORM |
| Validation | Zod |
| Excel I/O | ExcelJS |
| Testing | Vitest (unit & integration), Playwright (E2E) |
| Packaging | Docker & Docker Compose |
| Storage | Local disk behind `StorageProvider` (S3-compatible ready) |

---

## 3. Repository Structure

```text
AMC_Tracker/
├── AGENTS.md
├── docs/                          # Audit, open questions, data model, ERD, guides
│   └── source/AMC_Tracker_OCLP.xlsx
├── prisma/
│   ├── schema.prisma
│   ├── migrations/                # Additive-first SQL + custom CHECK/index/trigger SQL
│   ├── seed-real.ts               # Real OCLP workbook master/reference seed (no fake data)
│   └── seed-demo.ts               # Clearly labeled demo data (optional, separate)
├── src/
│   ├── app/
│   │   ├── (auth)/login/
│   │   ├── (app)/                 # Authenticated screens (dashboard, warehouses, schedule, etc.)
│   │   ├── api/v1/                # Versioned REST API + /openapi.json + /health
│   │   └── maintenance/           # Maintenance mode 503 page
│   ├── modules/                   # Clean domain boundaries
│   │   ├── auth/                  # Sign-in, sessions, password hashing, RBAC
│   │   ├── org/                   # Companies, sites, warehouses, occupancies
│   │   ├── catalog/               # Categories, types, overrides, UOM, items, rate card
│   │   ├── equipment-lists/       # Versioned registers, presence/qty validation
│   │   ├── assets/                # Tracked & shared assets (pump-house deduplication)
│   │   ├── amc/                   # Vendors, contracts, 96-slot generator, schedule board
│   │   ├── visits/                # Mobile visit entry & submission
│   │   ├── work-orders/           # Multi-visit issues, part lines, chargeable approvals
│   │   ├── inspections/           # Checklists, pass/fail, auto-issue creation
│   │   ├── compliance/            # Certificates, refills, hydro-tests, Jan/Jul rules
│   │   ├── incidents/             # Simple safety/false-alarm log
│   │   ├── attachments/           # Metadata + RBAC-checked streaming download
│   │   ├── imports/               # Legacy OCLP importer + 16-sheet template engine
│   │   ├── reports/               # Dashboard KPIs, Excel/PDF exports, printable views
│   │   ├── audit/                 # Append-only log writer & viewer
│   │   └── settings/              # Company settings, lookups, backup status
│   └── lib/
│       ├── db.ts                  # Prisma client singleton
│       ├── authz.ts               # Central authorize(ctx, permission, scope) guard
│       ├── storage/               # StorageProvider interface + localDisk + s3 stub
│       ├── excel/                 # ExcelJS helpers + formula-injection sanitiser
│       ├── email/                 # SMTP alert abstraction (safe no-op if unset)
│       ├── openapi.ts             # OpenAPI 3.1 document builder from Zod schemas
│       └── logger.ts              # Structured JSON logger
├── scripts/
│   ├── backup.sh                  # Nightly pg_dump + attachments tar + SHA-256 + restore test
│   ├── restore.sh                 # CLI-only restore with typed confirmation
│   ├── deploy.sh                  # Backup → migrate → restart → healthcheck → rollback
│   └── healthcheck.sh
└── tests/
    ├── unit/
    ├── integration/               # Includes RBAC cross-warehouse & import idempotency tests
    └── e2e/                       # Playwright flows
```

---

## 4. Security & Server-Side Authorization

- **Authentication:** Individual user accounts (`email` + Argon2id/scrypt hashed password), HttpOnly/SameSite/Secure session cookie, MFA-ready schema fields. No shared logins.
- **Authorization:** Every Server Action, API handler, report generator, search endpoint, and attachment download calls `authorize(session, permissionCode, requestedScope)`:
  - Resolves allowed `companyId`, `siteIds`, `warehouseIds`, and optional `categoryIds` from `role_assignments`.
  - Intersects requested warehouse filter with the user's allowed set.
  - Asking for an unassigned warehouse returns **`404 Not Found`** (avoids leaking existence).
- **Separation of duties:** Approval endpoints verify `workOrder.createdById !== session.userId` (also enforced by PostgreSQL `CHECK` constraint).
- **Attachments:** Saved outside `public/` under UUID storage keys. Downloads stream through `/api/v1/attachments/[id]/download` after checking warehouse access.
- **Workbook safety:** All cell text is validated and escaped; Excel exports sanitise leading `=`, `+`, `-`, `@`.

---

## 5. REST API Conventions (`/api/v1`)

- JSON responses with consistent error envelope: `{ "error": { "code": "...", "message": "...", "details": ... } }`.
- Pagination: `?page=1&pageSize=25` returning `{ data, meta: { page, pageSize, total } }`.
- Filtering: `?siteId=&warehouseId=&month=&status=&search=` (always intersected server-side with caller scope).
- OpenAPI spec served at `GET /api/v1/openapi.json` with a lightweight viewer page in Settings/Docs.
- Health check at `GET /api/v1/health` (checks DB connectivity, storage writability, disk space, and age of last successful backup).

---

## 6. Attachment Storage Interface

```ts
export interface StorageProvider {
  put(key: string, data: Buffer | NodeJS.ReadableStream, contentType: string): Promise<{ sizeBytes: number; sha256: string }>;
  getStream(key: string): Promise<NodeJS.ReadableStream>;
  delete(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
}
```
Selected via `STORAGE_DRIVER=local` (default, using `STORAGE_ROOT`) or future `STORAGE_DRIVER=s3` with zero module rewrites.

---

## 7. Reliability, Backups & Maintenance

- **Nightly backup (`scripts/backup.sh`):**
  1. `pg_dump -Fc` to secondary backup destination.
  2. `tar -czf` of `STORAGE_ROOT` attachments.
  3. Generate SHA-256 manifest, prune old backups by retention policy (`BACKUP_RETENTION_DAYS`).
  4. Automated restore test into a throwaway database verifying row counts.
  5. Record outcome in `backup_runs` table (viewed read-only in UI; **no restore button in the web app**).
- **One-command restore (`scripts/restore.sh`):** Run from server CLI only; requires explicit typed confirmation (`RESTORE <ENV_NAME>`).
- **Zero-surprise deploy (`scripts/deploy.sh`):** Backup → `prisma migrate deploy` (additive-first, never drop data in same release) → restart app → poll `/api/v1/health` → roll back app container if unhealthy.
- **Maintenance mode:** Toggled via `company_settings.maintenance_mode` or sentinel file; serves clean 503 page (Super Admin bypass).
- **Email alerts:** Triggered on downtime, repeated 5xx errors, low disk threshold, or missed/failed backup via configurable SMTP vars in `.env.example`.

---

## 8. Non-Technical User vs. Technical Maintainer Boundary

| Task | Non-Technical Admin / Manager (UI) | Technical Maintainer (CLI / Ops) |
|---|---|---|
| Add warehouses, occupants, categories, types, units, lookups | Yes | — |
| Edit equipment lists, publish versions, manage assets | Yes | — |
| Import/export Excel templates & view error reports | Yes | — |
| Manage schedules, visits, work orders, approvals, compliance | Yes | — |
| View users, assign roles/warehouses, deactivate accounts | Yes | — |
| Toggle approval gate, reminder offsets, maintenance mode | Yes | — |
| View system health, audit log & backup status | Yes | — |
| Deploy updates, run migrations, configure `.env` / SMTP / TLS | — | Yes |
| Restore database/attachments from backup | — | Yes (`restore.sh`) |
| Investigate server logs, Docker restarts, disk expansion | — | Yes |

---

## 9. Release 2 Boundary (Deferred)

Do **not** create stock tables, stock movements, or purchase screens in Release 1. When confirmed, Release 2 plugs into `items`, `warehouses`, `vendors`, `work_orders`, and `permissions` inside a new `src/modules/inventory/` module.
