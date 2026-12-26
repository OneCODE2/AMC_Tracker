-- Critical PostgreSQL invariants applied after initial Prisma schema creation.
-- Copy into the generated prisma/migrations/<timestamp>_init/migration.sql (or apply as a follow-up migration).

-- 1. Equipment list line presence/quantity invariant
ALTER TABLE "equipment_list_lines"
  DROP CONSTRAINT IF EXISTS "chk_equipment_list_line_presence_qty";
ALTER TABLE "equipment_list_lines"
  ADD CONSTRAINT "chk_equipment_list_line_presence_qty"
  CHECK (
    ("presence" = 'PRESENT' AND "quantity" IS NOT NULL AND "quantity" > 0) OR
    ("presence" = 'NONE' AND "quantity" = 0) OR
    ("presence" IN ('EXCLUDED_PRIVATE', 'NOT_SURVEYED') AND "quantity" IS NULL)
  );

-- 2. Only one active PUBLISHED equipment list version per warehouse
CREATE UNIQUE INDEX IF NOT EXISTS "uq_one_published_list_per_warehouse"
  ON "equipment_list_versions" ("warehouse_id")
  WHERE "status" = 'PUBLISHED' AND "deleted_at" IS NULL;

-- 3. Separation of duties: creator cannot approve own work order
ALTER TABLE "work_orders"
  DROP CONSTRAINT IF EXISTS "chk_work_order_no_self_approve";
ALTER TABLE "work_orders"
  ADD CONSTRAINT "chk_work_order_no_self_approve"
  CHECK ("approved_by_id" IS NULL OR "approved_by_id" <> "created_by_id");

-- 4. Work order line quantity / unit price non-negative checks
ALTER TABLE "work_order_lines"
  DROP CONSTRAINT IF EXISTS "chk_work_order_line_qty_pos";
ALTER TABLE "work_order_lines"
  ADD CONSTRAINT "chk_work_order_line_qty_pos"
  CHECK ("quantity" IS NULL OR "quantity" > 0);

ALTER TABLE "work_order_lines"
  DROP CONSTRAINT IF EXISTS "chk_work_order_line_price_nonneg";
ALTER TABLE "work_order_lines"
  ADD CONSTRAINT "chk_work_order_line_price_nonneg"
  CHECK ("unit_price" IS NULL OR "unit_price" >= 0);

-- 5. Contract & occupancy date ranges
ALTER TABLE "amc_contracts"
  DROP CONSTRAINT IF EXISTS "chk_amc_contract_dates";
ALTER TABLE "amc_contracts"
  ADD CONSTRAINT "chk_amc_contract_dates"
  CHECK ("end_date" >= "start_date");

ALTER TABLE "occupancies"
  DROP CONSTRAINT IF EXISTS "chk_occupancy_dates";
ALTER TABLE "occupancies"
  ADD CONSTRAINT "chk_occupancy_dates"
  CHECK ("end_date" IS NULL OR "end_date" >= "start_date");

ALTER TABLE "schedule_slots"
  DROP CONSTRAINT IF EXISTS "chk_schedule_slot_month_no";
ALTER TABLE "schedule_slots"
  ADD CONSTRAINT "chk_schedule_slot_month_no"
  CHECK ("month_no" BETWEEN 1 AND 12);

-- 6. Rate card checks
ALTER TABLE "rate_card_entries"
  DROP CONSTRAINT IF EXISTS "chk_rate_card_unit_price_nonneg";
ALTER TABLE "rate_card_entries"
  ADD CONSTRAINT "chk_rate_card_unit_price_nonneg"
  CHECK ("unit_price" >= 0);

-- 7. Unique role assignment including NULL scopes (PostgreSQL 15+)
CREATE UNIQUE INDEX IF NOT EXISTS "uq_role_assignment_scope"
  ON "role_assignments" ("user_id", "role_id", "company_id", "site_id", "warehouse_id", "category_id")
  NULLS NOT DISTINCT;

-- 8. Unique compliance item including NULL warehouse_id (PostgreSQL 15+)
CREATE UNIQUE INDEX IF NOT EXISTS "uq_compliance_item_scope_due"
  ON "compliance_items" ("site_id", "compliance_type_code", "due_date", "warehouse_id")
  NULLS NOT DISTINCT;

-- 9. Append-only audit log enforcement trigger
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only; % is not allowed', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS "trg_audit_logs_append_only" ON "audit_logs";
CREATE TRIGGER "trg_audit_logs_append_only"
  BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();
