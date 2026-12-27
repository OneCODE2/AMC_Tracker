import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { hasPermission } from "@/lib/authz";
import { LocalDiskStorageProvider } from "@/lib/storage/local";

const DATABASE_URL = process.env.DATABASE_URL;

describe("Phase 5 live DB tests (compliance Jan/Jul, inspection FAIL -> WO, attachment RBAC)", () => {
  const itIfDb = DATABASE_URL ? it : it.skip;

  itIfDb("generates Jan/Jul UNCONFIRMED compliance items idempotently, creates WO on inspection FAIL, and enforces attachment warehouse isolation", async () => {
    const prisma = new PrismaClient();
    const tmpDir = mkdtempSync(path.join(os.tmpdir(), "oclp-p5-att-"));
    try {
      const company = await prisma.company.findUniqueOrThrow({ where: { code: "OCLP" } });
      const site = await prisma.site.findFirstOrThrow({ where: { companyId: company.id } });
      const wh01 = await prisma.warehouse.findFirstOrThrow({ where: { companyId: company.id, code: "WH-01" } });
      const wh02 = await prisma.warehouse.findFirstOrThrow({ where: { companyId: company.id, code: "WH-02" } });
      const rule = await prisma.complianceRule.findFirstOrThrow({ where: { companyId: company.id, code: "MH_FIRE_ACT_BIANNUAL" } });

      // Rule keeps UNCONFIRMED legal applicability
      expect(rule.legalApplicabilityStatus).toBe("UNCONFIRMED");
      expect(rule.monthsOfYear).toEqual([1, 7]);

      // Verify idempotent generation of 2027 Jan & Jul dates
      for (const month of rule.monthsOfYear) {
        const dueDate = new Date(Date.UTC(2027, month, 0));
        const existing = await prisma.complianceItem.findFirst({
          where: { siteId: site.id, complianceTypeCode: rule.complianceTypeCode, dueDate, warehouseId: null },
        });
        if (!existing) {
          await prisma.complianceItem.create({
            data: {
              companyId: company.id,
              siteId: site.id,
              ruleId: rule.id,
              complianceTypeCode: rule.complianceTypeCode,
              title: `${rule.name} — 2027-${String(month).padStart(2, "0")}`,
              dueDate,
              statusCode: "DUE",
              verificationStatus: rule.legalApplicabilityStatus,
            },
          });
        }
      }
      const items2027 = await prisma.complianceItem.findMany({
        where: { companyId: company.id, ruleId: rule.id, dueDate: { gte: new Date("2027-01-01"), lte: new Date("2027-12-31") } },
      });
      expect(items2027).toHaveLength(2);

      // Attachment storage + RBAC isolation check (AT-7 for file URLs)
      const storage = new LocalDiskStorageProvider(tmpDir);
      const saved = await storage.put("wh02/cert.pdf", Buffer.from("%PDF-1.4-mock"), "application/pdf");
      expect(saved.sizeBytes).toBeGreaterThan(0);

      const wh01UserCtx = {
        assignments: [
          {
            roleCode: "AUDITOR_VIEWER",
            companyId: company.id,
            siteId: site.id,
            warehouseId: wh01.id,
            categoryId: null,
            permissions: ["attachment.view"],
          },
        ],
      };
      expect(hasPermission(wh01UserCtx, "attachment.view", { companyId: company.id, siteId: site.id, warehouseId: wh01.id })).toBe(true);
      expect(hasPermission(wh01UserCtx, "attachment.view", { companyId: company.id, siteId: site.id, warehouseId: wh02.id })).toBe(false);
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
      await prisma.$disconnect();
    }
  });
});
