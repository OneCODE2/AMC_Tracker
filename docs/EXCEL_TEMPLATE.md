# Excel Template & Import/Export Specification

> **Important:** **Excel exports are NOT backups.** They exclude uploaded attachments (photos, PDFs, signatures), password hashes, RBAC role assignments, and full append-only audit history. Use the nightly server backup (`pg_dump` + attachments tarball) for disaster recovery.

---

## 1. Two Supported Excel Flows

1. **Legacy OCLP Workbook Importer** (one-time/re-runnable migration of `docs/source/AMC_Tracker_OCLP.xlsx`):
   - Reads the 6 source sheets verbatim (treats text strictly as data).
   - Normalises warehouse codes (`WH 01`, `WH - 01`, `WH-01` → `WH-01`).
   - Trims trailing spaces on statuses (`"Done "` → `DONE`) and equipment names (`"Hydrant Valve "`).
   - Maps `"Not Available (Private Individual)"` → `EXCLUDED_PRIVATE` (`quantity = NULL`), blank → `NOT_SURVEYED` (`quantity = NULL`), `0` → `NONE` (`quantity = 0`), positive number → `PRESENT`.
   - Parses pump-house cell comments (`C4:C11`) into `Asset` / `AssetWarehouse` rows with `sharingVerificationStatus = UNCONFIRMED` for `WH-01/02` and `WH-03/04`.
   - Quarantines all **340 undated log rows** (`Sr. 26–365`) into `quarantined_records` (never inserted as visits/work orders).
   - Accepts **25 dated log rows** (`Sr. 1–25`) as imported visits/work orders with `unitPrice = NULL`, flagging missing technicians (15 rows), `WH-03`/`05` detection entries, and unconfirmed billing discrepancies (`WH-07` hose box `Sr. 17, 20, 21, 23`).
   - Imports **0 price items** from `Spare Parts and Price List`; reports the 17 billing-type-only rows and 33 empty rows.
   - Re-running the same workbook is **idempotent** (zero duplicates).
2. **Standard Re-Importable Template** (16 domain sheets + `Instructions` + hidden `_Ref` sheet below).

---

## 2. Standard Template Sheet Structure

Every importable sheet has a **stable key column** in Column A so re-importing the same file updates/skips safely without creating duplicates. Required columns are marked with `*` in the header row and shaded in Excel.

| # | Sheet Name | Stable Key Column | Import Mode | Key Columns |
|---|---|---|---|---|
| 0 | `Instructions` | — | Read-only | Legend, date format (`YYYY-MM-DD`), enum lists, **"Exports are not backups"** notice |
| 1 | `Companies` | `company_code` | Upsert | `company_code*`, `name*`, `default_currency` |
| 2 | `Sites` | `site_key` (`company:site`) | Upsert | `site_key*`, `company_code*`, `site_code*`, `name*`, `address` |
| 3 | `Warehouses` | `warehouse_key` (`site_key:WH-XX`) | Upsert | `warehouse_key*`, `site_key*`, `code*`, `display_name*`, `occupant_name`, `occupant_from`, `status_code` |
| 4 | `Categories` | `category_code` | Upsert | `category_code*`, `company_code*`, `name*`, `sort_order`, `is_active` |
| 5 | `Items` | `item_sku` | Upsert | `item_sku*`, `company_code*`, `category_code*`, `uom_code*`, `name*`, `description`, `default_billing_type`, `unit_price`, `currency`, `effective_from`, `is_active` |
| 6 | `WarehouseEquipmentLists` | `list_key` (`wh_key:vN`) | Upsert | `list_key*`, `warehouse_key*`, `version_no*`, `status*`, `effective_from*`, `change_reason` |
| 7 | `WarehouseItems` | `line_key` (`list_key:type_code:variant`) | Upsert | `line_key*`, `list_key*`, `type_code*`, `variant`, `presence*`, `quantity`, `notes` |
| 8 | `SerialAssets` | `asset_tag` | Upsert | `asset_tag*`, `company_code*`, `type_code*`, `home_warehouse_key*`, `served_warehouse_keys`, `serial_number`, `make`, `model`, `capacity`, `location`, `condition_code`, `sharing_status` |
| 9 | `Vendors` | `vendor_code` | Upsert | `vendor_code*`, `company_code*`, `name*`, `license_number`, `contact_name`, `contact_email`, `contact_phone`, `is_active` |
| 10 | `Users` | `email` | Profile upsert only | `email*`, `company_code*`, `full_name*`, `is_active`, `is_external_vendor` (**NO password or permission columns accepted!**) |
| 11 | `Contracts` | `contract_code` | Upsert | `contract_code*`, `site_key*`, `vendor_code*`, `start_date*`, `end_date*`, `annual_fee`, `visits_per_month`, `warehouse_keys*`, `status_code` |
| 12 | `Schedule` | `slot_key` (`contract:wh:YYYY-MM`) | Upsert | `slot_key*`, `contract_code*`, `warehouse_key*`, `month_no*`, `slot_month*`, `planned_date`, `assigned_tech_email`, `status_code` |
| 13 | `Inspections` | `inspection_code` | Upsert | `inspection_code*`, `warehouse_key*`, `inspected_on*`, `asset_tag`, `type_code`, `result_code*`, `next_due_on`, `inspector_email`, `notes` |
| 14 | `WorkOrders` | `wo_number` | Upsert | `wo_number*`, `warehouse_key*`, `reported_on*`, `type_code`, `asset_tag`, `status_code*`, `billing_type*`, `fault_code`, `action_code`, `problem_text`, `action_text`, `remarks`, `is_urgent`, `unregistered_or_excluded`, `part_sku`, `part_qty`, `unit_price` |
| 15 | `Compliance` | `compliance_key` | Upsert | `compliance_key*`, `site_key*`, `warehouse_key`, `compliance_type_code*`, `title*`, `due_date*`, `filed_on`, `status_code*`, `responsible_email`, `verification_status`, `notes` |
| 16 | `AuditLog` | `audit_id` | **Export only** | `audit_id`, `timestamp`, `actor_email`, `warehouse_code`, `action`, `entity_type`, `entity_id`, `old_value`, `new_value` |
| — | `_Ref` | — | Hidden / locked | Dropdown validation ranges generated dynamically from DB lookup tables |

---

## 3. Transactional Import Pipeline

```
1. Upload (.xlsx)          → Store temporarily; compute SHA-256; create ImportJob
2. Parse & Validate        → ExcelJS (no macro execution); Zod per row; DB ref checks; RBAC warehouse scope check
3. Preview Diff            → Return counts per sheet: CREATE / UPDATE / UNCHANGED / QUARANTINE / ERROR
4. Confirm                 → User clicks "Apply Valid Changes" (blocked if blocking errors exist, unless quarantine-eligible legacy import)
5. Single DB Transaction   → prisma.$transaction() applies all sheets in dependency order; writes AuditLog entries
6. Error / Exception File  → Downloadable .xlsx with columns: Sheet | Row | Column | RawValue | Severity | ErrorCode | Reason | SuggestedFix
```

### Security & Integrity Rules
- **Passwords and role permissions are never imported from Excel.** Any uploaded columns named `password`, `password_hash`, `role`, or `permissions` are rejected with a warning/error.
- **Scope check on import:** A user without access to `WH-02` cannot import rows targeting `WH-02` (rejected in validation).
- **Idempotency:** Upserting by stable key means uploading the exact same workbook twice produces `0` creates, `0` duplicates, and matches all row counts.
- **Formula safety:** Exported user text starting with `=`, `+`, `-`, `@` is neutralised to prevent Excel formula injection.
