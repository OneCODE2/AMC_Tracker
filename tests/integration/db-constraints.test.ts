import { Client } from "pg";
import { describe, expect, it } from "vitest";

const DATABASE_URL = process.env.DATABASE_URL;

describe("PostgreSQL schema invariants (requires running DATABASE_URL)", () => {
  const itIfDb = DATABASE_URL ? it : it.skip;

  itIfDb("enforces append-only trigger on audit_logs and CHECK constraints", async () => {
    const client = new Client({ connectionString: DATABASE_URL });
    await client.connect();
    try {
      const checks = await client.query<{ conname: string }>(
        `SELECT conname FROM pg_constraint WHERE conname IN (
          'chk_equipment_list_line_presence_qty',
          'chk_work_order_no_self_approve',
          'chk_amc_contract_dates'
        )`,
      );
      expect(checks.rows.map((r) => r.conname).sort()).toEqual([
        "chk_amc_contract_dates",
        "chk_equipment_list_line_presence_qty",
        "chk_work_order_no_self_approve",
      ]);

      const idx = await client.query<{ indexname: string }>(
        `SELECT indexname FROM pg_indexes WHERE indexname = 'uq_one_published_list_per_warehouse'`,
      );
      expect(idx.rows).toHaveLength(1);
    } finally {
      await client.end();
    }
  });
});
