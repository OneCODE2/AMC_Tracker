# OCLP Multi-Warehouse Equipment & AMC Tracker

Fire-system Annual Maintenance Contract (AMC) tracker for **Orange City Logistic Park, Nagpur** (vendor: **APEX Fire Pro-Tech**). Built as a modular monolith with **Next.js (App Router, TypeScript)**, **PostgreSQL 16**, **Prisma**, **Tailwind CSS v4** (porting Vesta/Aergia ADS light/dark tokens), **Zod**, **ExcelJS**, **Vitest**, **Playwright**, and **Docker Compose** — managed with **`pnpm`**.

> **Important:** **Excel exports are NOT backups.** Use `./scripts/backup.sh` for disaster recovery.  
> **Release 2 (Inventory / Stock):** Deferred until the business confirms spare-part stock is held on site.

## Quick Start (Local Development)

```bash
# 1. Install dependencies
pnpm install

# 2. Configure environment (never commit .env!)
cp .env.example .env

# 3. Start PostgreSQL 16
docker compose up -d db

# 4. Apply migrations (42 Release 1 tables + CHECK constraints + triggers)
pnpm run db:migrate

# 5. Seed real configuration (no fake visits, prices, or certificates)
pnpm run db:seed:real

# 6. Import the real OCLP workbook (idempotent — safe to re-run)
pnpm exec tsx scripts/import-oclp.ts

# 7. (Optional) Seed clearly labeled [DEMO] warehouses & users for RBAC demos
pnpm run db:seed:demo

# 8. Start the dev server
pnpm dev
```

Open `http://localhost:3000/login`. Credentials for bootstrapped local accounts are read from your local `.env` (`SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`, `SEED_DEMO_PASSWORD`).

## Verification Commands

```bash
pnpm run typecheck
pnpm run test:unit
pnpm run test:integration
pnpm run build
./scripts/backup.sh MANUAL   # creates DB + attachments backup & verifies throwaway restore (AT-10)
```

## Documentation

- [AGENTS.md](AGENTS.md) — rules & phase discipline
- [docs/WORKBOOK_AUDIT.md](docs/WORKBOOK_AUDIT.md) — verified workbook audit (`D1–D23`)
- [docs/OPEN_QUESTIONS.md](docs/OPEN_QUESTIONS.md) — open business questions (`OQ-01`–`OQ-16`)
- [docs/DATA_MODEL.md](docs/DATA_MODEL.md) — 42-table schema & PostgreSQL invariants
- [docs/ERD.md](docs/ERD.md) — Mermaid entity-relationship diagrams
- [docs/EXCEL_TEMPLATE.md](docs/EXCEL_TEMPLATE.md) — 16-sheet import/export specification
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — modular monolith architecture & RBAC
- [docs/UI_BLUEPRINT_VESTA.md](docs/UI_BLUEPRINT_VESTA.md) — Vesta/Aergia ADS design token adoption
- [docs/BACKUP_RESTORE.md](docs/BACKUP_RESTORE.md) — backup, restore & verification guide
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — deployment & migration guide
- [docs/RUNBOOKS.md](docs/RUNBOOKS.md) — troubleshooting runbooks
- OpenAPI 3.1 JSON: `GET /api/v1/openapi.json`
