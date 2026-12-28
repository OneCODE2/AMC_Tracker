-- Add composite and foreign-key indexes matching hot API read paths.
-- Non-destructive: uses CREATE INDEX IF NOT EXISTS so re-runs are safe.

CREATE INDEX IF NOT EXISTS "warehouses_company_id_deleted_at_code_idx" ON "warehouses"("company_id", "deleted_at", "code");
CREATE INDEX IF NOT EXISTS "occupancies_warehouse_id_end_date_start_date_idx" ON "occupancies"("warehouse_id", "end_date", "start_date");
CREATE INDEX IF NOT EXISTS "equipment_types_company_id_deleted_at_owner_warehouse_id_idx" ON "equipment_types"("company_id", "deleted_at", "owner_warehouse_id");
CREATE INDEX IF NOT EXISTS "equipment_list_versions_company_id_status_deleted_at_wareho_idx" ON "equipment_list_versions"("company_id", "status", "deleted_at", "warehouse_id");
CREATE INDEX IF NOT EXISTS "equipment_list_versions_warehouse_id_status_deleted_at_idx" ON "equipment_list_versions"("warehouse_id", "status", "deleted_at");
CREATE INDEX IF NOT EXISTS "equipment_list_lines_equipment_type_id_idx" ON "equipment_list_lines"("equipment_type_id");
CREATE INDEX IF NOT EXISTS "assets_company_id_deleted_at_asset_tag_idx" ON "assets"("company_id", "deleted_at", "asset_tag");
CREATE INDEX IF NOT EXISTS "assets_company_id_deleted_at_sharing_verification_status_idx" ON "assets"("company_id", "deleted_at", "sharing_verification_status");
CREATE INDEX IF NOT EXISTS "asset_warehouses_warehouse_id_idx" ON "asset_warehouses"("warehouse_id");
CREATE INDEX IF NOT EXISTS "amc_contracts_company_id_deleted_at_start_date_idx" ON "amc_contracts"("company_id", "deleted_at", "start_date");
CREATE INDEX IF NOT EXISTS "schedule_slots_company_id_warehouse_id_month_no_idx" ON "schedule_slots"("company_id", "warehouse_id", "month_no");
CREATE INDEX IF NOT EXISTS "visits_company_id_warehouse_id_status_code_deleted_at_visit_idx" ON "visits"("company_id", "warehouse_id", "status_code", "deleted_at", "visit_date");
CREATE INDEX IF NOT EXISTS "visits_schedule_slot_id_status_code_deleted_at_idx" ON "visits"("schedule_slot_id", "status_code", "deleted_at");
CREATE INDEX IF NOT EXISTS "work_orders_company_id_deleted_at_reported_on_created_at_idx" ON "work_orders"("company_id", "deleted_at", "reported_on", "created_at");
CREATE INDEX IF NOT EXISTS "work_orders_company_id_billing_type_code_status_code_delete_idx" ON "work_orders"("company_id", "billing_type_code", "status_code", "deleted_at");
CREATE INDEX IF NOT EXISTS "work_orders_company_id_warehouse_id_status_code_deleted_at__idx" ON "work_orders"("company_id", "warehouse_id", "status_code", "deleted_at", "reported_on");
CREATE INDEX IF NOT EXISTS "work_order_visits_visit_id_idx" ON "work_order_visits"("visit_id");
CREATE INDEX IF NOT EXISTS "inspections_company_id_deleted_at_inspected_on_idx" ON "inspections"("company_id", "deleted_at", "inspected_on");
CREATE INDEX IF NOT EXISTS "inspection_items_inspection_id_idx" ON "inspection_items"("inspection_id");
CREATE INDEX IF NOT EXISTS "compliance_items_company_id_deleted_at_due_date_idx" ON "compliance_items"("company_id", "deleted_at", "due_date");
CREATE INDEX IF NOT EXISTS "compliance_items_company_id_warehouse_id_deleted_at_idx" ON "compliance_items"("company_id", "warehouse_id", "deleted_at");
CREATE INDEX IF NOT EXISTS "attachments_company_id_deleted_at_created_at_idx" ON "attachments"("company_id", "deleted_at", "created_at");
CREATE INDEX IF NOT EXISTS "attachments_company_id_warehouse_id_deleted_at_idx" ON "attachments"("company_id", "warehouse_id", "deleted_at");
CREATE INDEX IF NOT EXISTS "audit_logs_company_id_entity_type_created_at_idx" ON "audit_logs"("company_id", "entity_type", "created_at");
CREATE INDEX IF NOT EXISTS "audit_logs_company_id_warehouse_id_created_at_idx" ON "audit_logs"("company_id", "warehouse_id", "created_at");
CREATE INDEX IF NOT EXISTS "data_quality_flags_company_id_status_flag_code_created_at_idx" ON "data_quality_flags"("company_id", "status", "flag_code", "created_at");
