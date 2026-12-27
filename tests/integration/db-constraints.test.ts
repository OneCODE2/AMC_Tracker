import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { describe, expect, it } from "vitest";

const DATABASE_URL = process.env.DATABASE_URL;

describe("PostgreSQL schema invariants (live DB)", () => {
  const itIfDb = DATABASE_URL ? it : it.skip;

  itIfDb("has all expected CHECK constraints, partial unique index, and trigger", async () => {
    const client = new Client({ connectionString: DATABASE_URL });
    await client.connect();
    try {
      const checks = await client.query<{ conname: string }>(
        `SELECT conname FROM pg_constraint WHERE conname IN (
          'chk_equipment_list_line_presence_qty',
          'chk_work_order_no_self_approve',
          'chk_amc_contract_dates',
          'chk_occupancy_dates',
          'chk_schedule_slot_month_no',
          'chk_work_order_line_qty_pos',
          'chk_work_order_line_price_nonneg',
          'chk_rate_card_unit_price_nonneg'
        )`,
      );
      expect(checks.rows.map((r) => r.conname).sort()).toEqual([
        "chk_amc_contract_dates",
        "chk_equipment_list_line_presence_qty",
        "chk_occupancy_dates",
        "chk_rate_card_unit_price_nonneg",
        "chk_schedule_slot_month_no",
        "chk_work_order_line_price_nonneg",
        "chk_work_order_line_qty_pos",
        "chk_work_order_no_self_approve",
      ]);

      const idx = await client.query<{ indexname: string }>(
        `SELECT indexname FROM pg_indexes WHERE indexname IN (
          'uq_one_published_list_per_warehouse',
          'uq_role_assignment_scope',
          'uq_compliance_item_scope_due'
        )`,
      );
      expect(idx.rows).toHaveLength(3);

      const trig = await client.query<{ tgname: string }>(
        `SELECT tgname FROM pg_trigger WHERE tgname = 'trg_audit_logs_append_only'`,
      );
      expect(trig.rows).toHaveLength(1);
    } finally {
      await client.end();
    }
  });

  itIfDb("actively rejects bad presence/quantity, double PUBLISHED lists, self-approval, and audit mutation (rolled back)", async () => {
    const client = new Client({ connectionString: DATABASE_URL });
    await client.connect();
    try {
      await client.query("BEGIN");

      const companyId = randomUUID();
      const siteId = randomUUID();
      const whId = randomUUID();
      const userId = randomUUID();
      const catId = randomUUID();
      const typeId = randomUUID();
      const listId1 = randomUUID();
      const listId2 = randomUUID();

      await client.query(`INSERT INTO companies (id, code, name, updated_at) VALUES ($1, $2, 'Test Co', now())`, [
        companyId,
        `T-${companyId.slice(0, 8)}`,
      ]);
      await client.query(`INSERT INTO sites (id, company_id, code, name, updated_at) VALUES ($1, $2, 'S1', 'Test Site', now())`, [
        siteId,
        companyId,
      ]);
      await client.query(`INSERT INTO warehouses (id, company_id, site_id, code, display_name, updated_at) VALUES ($1, $2, $3, 'WH-99', 'Test WH', now())`, [
        whId,
        companyId,
        siteId,
      ]);
      await client.query(`INSERT INTO users (id, company_id, email, full_name, updated_at) VALUES ($1, $2, $3, 'Test User', now())`, [
        userId,
        companyId,
        `u-${userId.slice(0, 8)}@test.local`,
      ]);
      await client.query(`INSERT INTO equipment_categories (id, company_id, code, name, updated_at) VALUES ($1, $2, 'CAT1', 'Test Cat', now())`, [
        catId,
        companyId,
      ]);
      await client.query(
        `INSERT INTO equipment_types (id, company_id, category_id, code, name, normalised_name, updated_at) VALUES ($1, $2, $3, 'T1', 'Pump', 'pump', now())`,
        [typeId, companyId, catId],
      );

      // 1. Insert first PUBLISHED list
      await client.query(
        `INSERT INTO equipment_list_versions (id, company_id, warehouse_id, version_no, status, effective_from, created_by_id, updated_at) VALUES ($1, $2, $3, 1, 'PUBLISHED', '2026-07-01', $4, now())`,
        [listId1, companyId, whId, userId],
      );

      // 2. Reject second PUBLISHED list for same warehouse
      await client.query("SAVEPOINT sp_pub");
      await expect(
        client.query(
          `INSERT INTO equipment_list_versions (id, company_id, warehouse_id, version_no, status, effective_from, created_by_id, updated_at) VALUES ($1, $2, $3, 2, 'PUBLISHED', '2026-07-02', $4, now())`,
          [listId2, companyId, whId, userId],
        ),
      ).rejects.toThrow();
      await client.query("ROLLBACK TO SAVEPOINT sp_pub");

      // 3. Reject PRESENT with quantity = 0
      await client.query("SAVEPOINT sp_chk1");
      await expect(
        client.query(
          `INSERT INTO equipment_list_lines (id, version_id, equipment_type_id, variant, presence, quantity) VALUES ($1, $2, $3, '', 'PRESENT', 0)`,
          [randomUUID(), listId1, typeId],
        ),
      ).rejects.toThrow();
      await client.query("ROLLBACK TO SAVEPOINT sp_chk1");

      // 4. Reject NONE with quantity = 5
      await client.query("SAVEPOINT sp_chk2");
      await expect(
        client.query(
          `INSERT INTO equipment_list_lines (id, version_id, equipment_type_id, variant, presence, quantity) VALUES ($1, $2, $3, '', 'NONE', 5)`,
          [randomUUID(), listId1, typeId],
        ),
      ).rejects.toThrow();
      await client.query("ROLLBACK TO SAVEPOINT sp_chk2");

      // 5. Reject EXCLUDED_PRIVATE with non-null quantity
      await client.query("SAVEPOINT sp_chk3");
      await expect(
        client.query(
          `INSERT INTO equipment_list_lines (id, version_id, equipment_type_id, variant, presence, quantity) VALUES ($1, $2, $3, '', 'EXCLUDED_PRIVATE', 1)`,
          [randomUUID(), listId1, typeId],
        ),
      ).rejects.toThrow();
      await client.query("ROLLBACK TO SAVEPOINT sp_chk3");

      // 6. Accept valid EXCLUDED_PRIVATE with NULL quantity
      await client.query(
        `INSERT INTO equipment_list_lines (id, version_id, equipment_type_id, variant, presence, quantity) VALUES ($1, $2, $3, '', 'EXCLUDED_PRIVATE', NULL)`,
        [randomUUID(), listId1, typeId],
      );

      // 7. Reject self-approved work order
      await client.query("SAVEPOINT sp_wo");
      await expect(
        client.query(
          `INSERT INTO work_orders (id, company_id, warehouse_id, wo_number, reported_on, created_by_id, approved_by_id, updated_at) VALUES ($1, $2, $3, 'WO-SELF', '2026-07-07', $4, $4, now())`,
          [randomUUID(), companyId, whId, userId],
        ),
      ).rejects.toThrow();
      await client.query("ROLLBACK TO SAVEPOINT sp_wo");

      // 8. Reject UPDATE and DELETE on audit_logs
      const auditId = randomUUID();
      await client.query(
        `INSERT INTO audit_logs (id, company_id, actor_id, action, entity_type, entity_id) VALUES ($1, $2, $3, 'TEST', 'company', $4)`,
        [auditId, companyId, userId, companyId],
      );
      await client.query("SAVEPOINT sp_aud1");
      await expect(
        client.query(`UPDATE audit_logs SET action = 'TAMPERED' WHERE id = $1`, [auditId]),
      ).rejects.toThrow(/append-only/i);
      await client.query("ROLLBACK TO SAVEPOINT sp_aud1");

      await client.query("SAVEPOINT sp_aud2");
      await expect(
        client.query(`DELETE FROM audit_logs WHERE id = $1`, [auditId]),
      ).rejects.toThrow(/append-only/i);
      await client.query("ROLLBACK TO SAVEPOINT sp_aud2");

      await client.query("ROLLBACK");
    } finally {
      await client.end();
    }
  });
});
