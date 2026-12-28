# Release 1 Handover Checklist

## Delivered Modules (Phases 1–8)
- [x] Phase 1: Workbook audit (`D1–D23`), open questions (`OQ-01`–`OQ-16`), 42-table data model, Mermaid ERD, 16-sheet Excel template spec, architecture note.
- [x] Phase 2: Next.js App Router + pnpm + PostgreSQL 16 + Prisma + Vesta/Aergia ADS light/dark design system, sign-in, server-side RBAC (`404` cross-warehouse isolation), live DB constraint migrations, separate real & demo seeds.
- [x] Phase 3: Data-driven catalog (global & warehouse-local types), versioned warehouse registers, Compare Matrix (`559` listed / `547` deduplicated), idempotent OCLP Excel importer (8 warehouses, 25 dated rows accepted, 340 undated quarantined, downloadable `.xlsx` report).
- [x] Phase 4: Shared/tracked assets, 12-month AMC schedule board (`96` slots, `5` done), mobile-first visit submission, multi-visit work orders, chargeable approvals inbox (no self-approval, `422` missing price).
- [x] Phase 5: Inspections (`FAIL` → auto `WorkOrder`), Compliance Calendar (configurable Jan/Jul `UNCONFIRMED` rule), RBAC-protected attachment storage (`StorageProvider` outside `public/`), Settings UI.
- [x] Phase 6: Reports & KPIs, RBAC-scoped Excel exports (formula-sanitised, *"Exports are NOT backups"* notice), Printable Warehouse Register, Append-only Audit Log UI.
- [x] Phase 7: `backup.sh` (`pg_dump` + attachments + SHA-256 + throwaway restore test `AT-10` verified live), CLI-only `restore.sh`, `deploy.sh`, OpenAPI 3.1 JSON, read-only Backup Status UI, Maintenance page, ops docs.
- [x] Phase 8: Playwright E2E config & spec, Admin Guide, User Guide, Training & Maintenance Checklist, Acceptance Test Matrix, Handover Checklist.

## Deferred Scope (Explicitly Out of Release 1)
- **Release 2 — Spare-Part Inventory / Stock & Purchases:** Do NOT start until business confirms it holds spare-part stock on site (`OQ-15`).

## Pending Business Confirmations (See `docs/OPEN_QUESTIONS.md`)
- [ ] System owner (`OQ-01`): Park operator vs. APEX Fire Pro-Tech.
- [ ] January 2027 Maharashtra Fire Act certificate applicability & owner (`OQ-12`).
- [ ] Signed visit sheets for Aug–Dec 2026 (`OQ-14`).
- [ ] Pump-house sharing confirmation for WH-03/04 (`OQ-04`: notes say `"2 & 3"`, formula excludes WH-02 & WH-04).
- [ ] Meaning of `"Not Available (Private Individual)"` at WH-03/04/05 (`OQ-05`) and WH-08 `FACP = 0` (`OQ-07`).
- [ ] Rate card descriptions, units, and INR prices from APEX (`OQ-10`).
- [ ] Optional: connect hosted Supabase `DATABASE_URL` when deploying to cloud.
