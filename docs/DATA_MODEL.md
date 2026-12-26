# Release 1 Data Model & Database Constraints

**Database:** PostgreSQL  
**ORM:** Prisma (with raw SQL migrations for `CHECK` constraints, partial unique indexes, and append-only triggers)  
**Scope:** Release 1 only — maintenance, AMC, inspections, compliance, imports, audit. **No inventory/stock tables are created in Release 1.**

---

## 1. Core Design Principles

1. **Surrogate UUID primary keys** (`id UUID PRIMARY KEY DEFAULT gen_random_uuid()`) on every table.
2. **Tenant & warehouse scoping on transactional data:** `company_id` is present on root and transactional tables; `warehouse_id` is present on warehouse-scoped records so server-side authorization never trusts client filters.
3. **Configuration is data, not code:** Categories, types, units of measure, billing types, fault codes, action codes, statuses, roles, and permissions are database rows, not hardcoded business enums.
4. **Soft delete & restore:** Mutable records carry `deleted_at TIMESTAMPTZ NULL` and `deleted_by_id UUID NULL`. Signed/approved records and `audit_logs` are immutable.
5. **Real vs. Demo isolation:** Real workbook seeds and fake demo seeds live in separate scripts; `is_demo BOOLEAN DEFAULT false` marks any demo record created for testing.
6. **Three distinct meanings of "nothing":** `presence` uses `PRESENT | NONE | EXCLUDED_PRIVATE | NOT_SURVEYED` (never collapsed into `0`).
7. **Deterministic `variant` uniqueness:** `equipment_list_lines.variant` is `TEXT NOT NULL DEFAULT ''` (no NULL loophole in PostgreSQL `UNIQUE`).
8. **Shared assets counted once:** `assets.home_warehouse_id` counts toward deduplicated site totals (`547`); `asset_warehouses` links every warehouse served. Listed sum (`559`) remains reportable alongside deduplicated sum (`547`).

---

## 2. Table Catalog (Release 1 — 42 Tables)

### 2.1 Organisation, Settings & Access Control

| Table | Key Columns & FKs | Unique / Check Constraints | Notes |
|---|---|---|---|
| `companies` | `id`, `code`, `name`, `is_demo`, `deleted_at` | `UNIQUE (code)` | Tenant root |
| `company_settings` | `id`, `company_id` FK, `default_currency` (`INR`), `require_approval_for_chargeable` (default `true`), `allow_urgent_repair_before_approval` (default `true`), `default_reminder_offsets_days` (`JSONB` `[60,30,7]`), `maintenance_mode` (`false`) | `UNIQUE (company_id)` | Switchable business rules |
| `sites` | `id`, `company_id` FK, `code`, `name`, `address`, `raw_source_name`, `deleted_at` | `UNIQUE (company_id, code)` | e.g., Orange City Logistic Park, Nagpur |
| `warehouses` | `id`, `company_id` FK, `site_id` FK, `code`, `display_name`, `status_code`, `deleted_at` | `UNIQUE (site_id, code)`; `CHECK (code ~ '^WH-[0-9]{2}$')` or configurable pattern | Normalised `WH-01`..`WH-08` |
| `occupancies` | `id`, `company_id` FK, `warehouse_id` FK, `occupant_name`, `contact_name`, `contact_email`, `start_date`, `end_date` | `CHECK (end_date IS NULL OR end_date >= start_date)`; exclude overlapping ranges | Keeps history when occupant changes (`Honda` holds WH-02 & WH-07 separately) |
| `users` | `id`, `company_id` FK, `email`, `full_name`, `password_hash`, `is_active`, `mfa_enabled`, `mfa_secret_enc`, `is_external_vendor`, `is_unverified_ref`, `deleted_at` | `UNIQUE (email)` | Individual logins only; never imported with passwords |
| `roles` | `id`, `company_id` FK (nullable for system role templates), `code`, `name`, `description` | `UNIQUE (company_id, code)` | 7 default seeded roles |
| `permissions` | `id`, `code`, `module`, `description` | `UNIQUE (code)` | e.g., `work_order.approve`, `equipment_list.publish` |
| `role_permissions` | `role_id` FK, `permission_id` FK | `PRIMARY KEY (role_id, permission_id)` | Data-driven RBAC matrix |
| `role_assignments` | `id`, `user_id` FK, `role_id` FK, `company_id` FK, `site_id` FK?, `warehouse_id` FK?, `category_id` FK?, `created_at` | `UNIQUE NULLS NOT DISTINCT (user_id, role_id, company_id, site_id, warehouse_id, category_id)` | Scoped assignment evaluated on every request |

### 2.2 Lookup & Reference Data

| Table | Key Columns | Unique / Check Constraints | Notes |
|---|---|---|---|
| `lookup_values` | `id`, `company_id` FK, `group_code`, `code`, `label`, `sort_order`, `is_active`, `metadata` JSONB | `UNIQUE (company_id, group_code, code)` | Groups: `BILLING_TYPE`, `SCHEDULE_STATUS`, `WORK_ORDER_STATUS`, `FAULT_CODE`, `ACTION_CODE`, `COMPLIANCE_TYPE`, `INSPECTION_RESULT`, `PAYER_TYPE`, `INCIDENT_SEVERITY` |
| `units_of_measure` | `id`, `company_id` FK, `code`, `label`, `symbol` | `UNIQUE (company_id, code)` | e.g., `NOS`, `SET`, `MTR`, `KG`, `LTR`, `JOB` |

### 2.3 Catalog, Rate Card, Equipment Lists & Assets

| Table | Key Columns & FKs | Unique / Check Constraints | Notes |
|---|---|---|---|
| `equipment_categories` | `id`, `company_id` FK, `code`, `name`, `sort_order`, `is_active`, `deleted_at` | `UNIQUE (company_id, code)`; case/space-normalised unique on `name` | `"Fire Equipment"` is one seeded category |
| `equipment_types` | `id`, `company_id` FK, `category_id` FK, `parent_id` FK?, `owner_warehouse_id` FK?, `uom_id` FK?, `code`, `name`, `normalised_name`, `is_trackable_asset`, `attribute_schema` JSONB, `default_checklist` JSONB, `is_active`, `deleted_at` | `UNIQUE (category_id, normalised_name)` | `parent_id` models system → component; `owner_warehouse_id` keeps warehouse-local types hidden elsewhere |
| `warehouse_type_overrides` | `id`, `warehouse_id` FK, `equipment_type_id` FK, `override_label`, `checklist_override` JSONB, `inspection_interval_days`, `is_excluded` | `UNIQUE (warehouse_id, equipment_type_id)` | Override global template for one warehouse without changing others |
| `items` | `id`, `company_id` FK, `category_id` FK, `uom_id` FK, `sku`, `name`, `description`, `default_billing_type_code`, `is_active`, `deleted_at` | `UNIQUE (company_id, sku)` | Buyable part/service template (reused by Release 2 stock) |
| `rate_card_entries` | `id`, `company_id` FK, `vendor_id` FK?, `item_id` FK, `unit_price` NUMERIC(12,2), `currency`, `tax_rate_pct` NUMERIC(5,2)?, `billing_type_code`, `effective_from`, `effective_to` | `CHECK (unit_price >= 0)`; `CHECK (effective_to IS NULL OR effective_to >= effective_from)` | Effective-dated; price changes never alter historical `work_order_lines` |
| `equipment_list_versions` | `id`, `company_id` FK, `warehouse_id` FK, `version_no`, `status` (`DRAFT` \| `PUBLISHED` \| `ARCHIVED`), `effective_from`, `change_reason`, `approved_by_id` FK?, `approved_at`, `created_by_id` FK, `deleted_at` | `UNIQUE (warehouse_id, version_no)`; partial unique: one `PUBLISHED` per warehouse | Versioned register; never overwrite history |
| `equipment_list_lines` | `id`, `version_id` FK, `equipment_type_id` FK, `variant` TEXT NOT NULL DEFAULT `''`, `presence` (`PRESENT` \| `NONE` \| `EXCLUDED_PRIVATE` \| `NOT_SURVEYED`), `quantity` INT?, `notes`, `raw_source_value` | `UNIQUE (version_id, equipment_type_id, variant)`; **`CHECK` constraint below** | Core per-warehouse equipment row |
| `assets` | `id`, `company_id` FK, `equipment_type_id` FK, `home_warehouse_id` FK, `list_line_id` FK?, `asset_tag`, `serial_number`?, `make`, `model`, `capacity`, `location_in_building`, `installed_on`, `condition_code`, `sharing_verification_status` (`SINGLE` \| `CONFIRMED` \| `UNCONFIRMED`), `attributes` JSONB, `deleted_at` | `UNIQUE (company_id, asset_tag)` | Pumps, FACP panels, etc. |
| `asset_warehouses` | `asset_id` FK, `warehouse_id` FK, `is_home` BOOLEAN, `notes` | `PRIMARY KEY (asset_id, warehouse_id)` | Shared pump-house links |

### 2.4 Vendors, AMC Contracts, Schedule, Visits & Work Orders

| Table | Key Columns & FKs | Unique / Check Constraints | Notes |
|---|---|---|---|
| `vendors` | `id`, `company_id` FK, `code`, `name`, `license_number`?, `contact_name`, `contact_email`, `contact_phone`, `is_active`, `deleted_at` | `UNIQUE (company_id, code)` | APEX Fire Pro-Tech seeded here |
| `amc_contracts` | `id`, `company_id` FK, `site_id` FK, `vendor_id` FK, `contract_code`, `start_date`, `end_date`, `end_date_is_assumed` BOOLEAN, `annual_fee` NUMERIC(12,2)?, `visits_per_month` INT DEFAULT 1, `sla_notes`, `status_code`, `deleted_at` | `UNIQUE (company_id, contract_code)`; `CHECK (end_date >= start_date)` | End date required (`2027-07-06` assumed) |
| `contract_warehouses` | `id`, `contract_id` FK, `warehouse_id` FK, `excluded_type_ids` JSONB DEFAULT `'[]'` | `UNIQUE (contract_id, warehouse_id)` | Scope of contract |
| `schedule_slots` | `id`, `company_id` FK, `contract_warehouse_id` FK, `warehouse_id` FK, `month_no` (1–12), `slot_month` DATE (1st of month), `planned_date`?, `assigned_tech_id` FK?, `status_code`, `imported_unverified` BOOLEAN DEFAULT `false`, `raw_source_status` | `UNIQUE (contract_warehouse_id, slot_month)`; `CHECK (month_no BETWEEN 1 AND 12)` | 8 × 12 = 96 generated slots |
| `visits` | `id`, `company_id` FK, `warehouse_id` FK, `schedule_slot_id` FK?, `visit_date` DATE NOT NULL, `technician_id` FK?, `raw_technician_name`?, `status_code` (`DRAFT` \| `SUBMITTED`), `started_at`, `ended_at`, `summary`, `signed_by_name`, `signed_at`, `is_imported` BOOLEAN, `deleted_at` | `visit_date` NOT NULL | Submitting a visit marks its slot `DONE` |
| `work_orders` | `id`, `company_id` FK, `warehouse_id` FK, `equipment_type_id` FK?, `list_line_id` FK?, `asset_id` FK?, `wo_number`, `reported_on` DATE NOT NULL, `status_code`, `billing_type_code`, `payer_type_code`, `fault_code`, `action_code`, `problem_text`, `action_text`, `remarks`, `unregistered_or_excluded` BOOLEAN DEFAULT `false`, `is_urgent` BOOLEAN DEFAULT `false`, `requires_approval` BOOLEAN DEFAULT `true`, `billing_override_reason`?, `created_by_id` FK, `approved_by_id` FK?, `approved_at`, `approval_comment`, `verified_at`, `is_imported`, `raw_source_sr_no`?, `deleted_at` | `UNIQUE (company_id, wo_number)`; `CHECK (approved_by_id IS NULL OR approved_by_id <> created_by_id)` | Separation of duties enforced at DB level too |
| `work_order_visits` | `work_order_id` FK, `visit_id` FK, `visit_note` | `PRIMARY KEY (work_order_id, visit_id)` | Multi-day jobs link 1 WO to N visits |
| `work_order_lines` | `id`, `work_order_id` FK, `item_id` FK?, `description`, `uom_code`, `quantity` NUMERIC(12,3)?, `unit_price` NUMERIC(12,2)?, `tax_rate_pct` NUMERIC(5,2)?, `line_total` NUMERIC(14,2)?, `billing_type_code`, `raw_source_part_text` | `CHECK (quantity IS NULL OR quantity > 0)`; `CHECK (unit_price IS NULL OR unit_price >= 0)` | Nullable price allowed at fault logging; required at approval for chargeable lines |

### 2.5 Inspections, Compliance & Incidents

| Table | Key Columns & FKs | Unique / Check Constraints | Notes |
|---|---|---|---|
| `inspections` | `id`, `company_id` FK, `warehouse_id` FK, `visit_id` FK?, `asset_id` FK?, `list_line_id` FK?, `inspected_on`, `overall_result_code`, `next_due_on`?, `inspector_id` FK?, `notes`, `deleted_at` | — | Drives checklist completion |
| `inspection_items` | `id`, `inspection_id` FK, `checklist_key`, `prompt`, `result_code` (`PASS` \| `FAIL` \| `NA`), `notes`, `generated_work_order_id` FK? | — | Failed item creates/links a `WorkOrder` |
| `compliance_rules` | `id`, `company_id` FK, `code`, `name`, `compliance_type_code`, `months_of_year` INT[], `reminder_offsets_days` INT[], `legal_applicability_status` (`CONFIRMED` \| `UNCONFIRMED`), `is_active` | `UNIQUE (company_id, code)` | Configurable Jan/Jul Maharashtra Fire Act rule (`UNCONFIRMED`) |
| `compliance_items` | `id`, `company_id` FK, `site_id` FK, `warehouse_id` FK?, `asset_id` FK?, `rule_id` FK?, `compliance_type_code`, `title`, `due_date`, `filed_on`?, `status_code`, `responsible_user_id` FK?, `notes`, `verification_status`, `deleted_at` | `UNIQUE (site_id, compliance_type_code, due_date, warehouse_id)` (NULLS NOT DISTINCT) | Certificates, refills, hydro-tests |
| `incidents` | `id`, `company_id` FK, `warehouse_id` FK, `asset_id` FK?, `occurred_at`, `severity_code`, `title`, `description`, `reported_by_id` FK, `status_code`, `deleted_at` | — | Simple incident & false-alarm log |

### 2.6 Platform: Attachments, Notifications, Audit, Imports, Quality & Backups

| Table | Key Columns & FKs | Unique / Check Constraints | Notes |
|---|---|---|---|
| `attachments` | `id`, `company_id` FK, `warehouse_id` FK?, `entity_type`, `entity_id`, `original_filename`, `storage_key`, `mime_type`, `size_bytes`, `sha256`, `uploaded_by_id` FK, `deleted_at` | `UNIQUE (storage_key)` | Files stored outside `public/`; RBAC-checked download |
| `notifications` | `id`, `company_id` FK, `user_id` FK, `warehouse_id` FK?, `channel` (`IN_APP` \| `EMAIL`), `kind`, `title`, `body`, `read_at`?, `sent_at`?, `error`? | — | Overdue visit & compliance reminders |
| `audit_logs` | `id`, `company_id` FK, `warehouse_id` FK?, `actor_id` FK?, `action`, `entity_type`, `entity_id`, `old_value` JSONB?, `new_value` JSONB?, `ip_address`, `user_agent`, `created_at` | **Append-only trigger** blocks `UPDATE`/`DELETE` | Kept 7 years (`ASSUMPTION`) |
| `import_jobs` | `id`, `company_id` FK, `source_type` (`LEGACY_OCLP` \| `STANDARD_TEMPLATE`), `filename`, `file_sha256`, `status` (`VALIDATED` \| `APPLIED` \| `FAILED`), `summary` JSONB, `uploaded_by_id` FK, `applied_at` | — | Tracks idempotent previews & applies |
| `import_row_errors` | `id`, `import_job_id` FK, `sheet_name`, `row_number`, `column_name`, `raw_value`, `severity` (`ERROR` \| `WARNING`), `error_code`, `reason`, `suggested_fix` | — | Powers downloadable error report `.xlsx` |
| `quarantined_records` | `id`, `import_job_id` FK, `sheet_name`, `row_number`, `source_sr_no`, `reason_code`, `payload` JSONB | `UNIQUE (import_job_id, sheet_name, row_number)` | Holds 340 undated rows + 17 blank-price rows |
| `data_quality_flags` | `id`, `company_id` FK, `warehouse_id` FK?, `entity_type`, `entity_id`, `flag_code`, `severity`, `message`, `status` (`OPEN` \| `ACKNOWLEDGED` \| `RESOLVED`), `resolved_by_id` FK?, `resolved_at`? | — | Surfaces `UNCONFIRMED` pump sharing, `DETECTOR_WITHOUT_PANEL`, `DONE_WITHOUT_VISIT_LOG`, etc. |
| `backup_runs` | `id`, `started_at`, `completed_at`?, `status` (`RUNNING` \| `SUCCESS` \| `FAILED`), `backup_type` (`NIGHTLY` \| `PRE_DEPLOY` \| `MANUAL`), `db_file`, `attachments_file`, `sha256`, `size_bytes`, `restore_test_status`, `restore_test_at`, `error_message` | — | Read-only status screen in UI |

---

## 3. Critical SQL Constraints (Added in Prisma Migration SQL)

```sql
-- 1. Equipment list line presence/quantity invariant
ALTER TABLE "equipment_list_lines"
ADD CONSTRAINT "chk_equipment_list_line_presence_qty"
CHECK (
  ("presence" = 'PRESENT' AND "quantity" IS NOT NULL AND "quantity" > 0) OR
  ("presence" = 'NONE' AND "quantity" = 0) OR
  ("presence" IN ('EXCLUDED_PRIVATE', 'NOT_SURVEYED') AND "quantity" IS NULL)
);

-- 2. Only one active PUBLISHED equipment list version per warehouse
CREATE UNIQUE INDEX "uq_one_published_list_per_warehouse"
ON "equipment_list_versions" ("warehouse_id")
WHERE "status" = 'PUBLISHED' AND "deleted_at" IS NULL;

-- 3. Separation of duties: creator cannot approve own work order
ALTER TABLE "work_orders"
ADD CONSTRAINT "chk_work_order_no_self_approve"
CHECK ("approved_by_id" IS NULL OR "approved_by_id" <> "created_by_id");

-- 4. Append-only audit log enforcement
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only; % is not allowed', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_logs_append_only
BEFORE UPDATE OR DELETE ON "audit_logs"
FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();
```

---

## 4. Release 2 (Inventory) Extension Seam — NOT Built in Release 1

When the business explicitly confirms it holds spare-part stock, Release 2 will add the following tables with **zero breaking changes** to Release 1:
- `stock_locations` (`warehouse_id`, `code`, `rack`)
- `stock_movements` (`item_id`, `warehouse_id`, `location_id`, `work_order_id?`, `movement_type`, `quantity <> 0`, `batch_no?`, `expiry_date?`)
- `stock_balances` (derived/constrained view or table enforcing balance = sum of movements and `>= 0`)
- `purchases` & `purchase_lines` (`vendor_id`, `item_id`, `receiving_warehouse_id`)
