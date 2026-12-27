import { readFile } from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { applyOclpImport, buildErrorReportWorkbook } from "@/modules/imports/oclp-importer";
import { parseOclpWorkbookBuffer } from "@/modules/imports/oclp-parser";

const DATABASE_URL = process.env.DATABASE_URL;
const WORKBOOK_PATH = path.resolve(process.cwd(), "docs/source/AMC_Tracker_OCLP.xlsx");

describe("Phase 3 live DB acceptance tests (AT-1..AT-6, AT-9)", () => {
  const itIfDb = DATABASE_URL ? it : it.skip;

  itIfDb(
    "imports workbook idempotently twice (zero duplicates), isolates WH-07 edits from WH-08, supports UI-only category/local type, and generates error report .xlsx",
    async () => {
      const prisma = new PrismaClient();
      const buffer = await readFile(WORKBOOK_PATH);
      const parsed = await parseOclpWorkbookBuffer(buffer);
      const companyCode = "TEST-P3-ISOLATED";

      try {
        const company = await prisma.company.upsert({
          where: { code: companyCode },
          update: {},
          create: { code: companyCode, name: "[TEST] Phase 3 Isolated Company", isDemo: true },
        });
        const actor = await prisma.user.upsert({
          where: { email: "p3-test@test.local" },
          update: {},
          create: {
            companyId: company.id,
            email: "p3-test@test.local",
            fullName: "Phase 3 Test Admin",
            isDemo: true,
          },
        });

        // First import
        const run1 = await applyOclpImport(prisma, parsed, {
          companyId: company.id,
          actorId: actor.id,
          filename: "AMC_Tracker_OCLP.xlsx",
          fileBuffer: buffer,
        });

        // AT-9: Second import of the EXACT same workbook -> ZERO duplicates!
        const run2 = await applyOclpImport(prisma, parsed, {
          companyId: company.id,
          actorId: actor.id,
          filename: "AMC_Tracker_OCLP.xlsx",
          fileBuffer: buffer,
        });

        expect(run1.summary.warehouseCount).toBe(8);
        expect(run2.summary.quarantinedLogCount).toBe(340);

        const [whCount, slotCount, doneSlotCount, woCount, qCount, flagCount] = await Promise.all([
          prisma.warehouse.count({ where: { companyId: company.id } }),
          prisma.scheduleSlot.count({ where: { companyId: company.id } }),
          prisma.scheduleSlot.count({ where: { companyId: company.id, statusCode: "DONE" } }),
          prisma.workOrder.count({ where: { companyId: company.id } }),
          prisma.quarantinedRecord.count({ where: { importJobId: run1.importJobId } }),
          prisma.dataQualityFlag.count({ where: { companyId: company.id } }),
        ]);

        // AT-1, AT-2, AT-9 assertions
        expect(whCount).toBe(8);
        expect(slotCount).toBe(96);
        expect(doneSlotCount).toBe(5);
        expect(woCount).toBe(25);
        expect(qCount).toBe(340);
        expect(flagCount).toBeGreaterThanOrEqual(8); // pump sharing (2) + done-no-log (5) + WH-08 (1) + detection scope (2)

        // Error report .xlsx generation
        const reportBuf = await buildErrorReportWorkbook(prisma, run1.importJobId, company.id);
        expect(reportBuf).not.toBeNull();
        expect(reportBuf!.byteLength).toBeGreaterThan(2000);

        // AT-5: Editing WH-07 leaves WH-08 unchanged
        const wh07 = await prisma.warehouse.findFirstOrThrow({ where: { companyId: company.id, code: "WH-07" } });
        const wh08 = await prisma.warehouse.findFirstOrThrow({ where: { companyId: company.id, code: "WH-08" } });
        const wh08Before = await prisma.equipmentListLine.findMany({
          where: { version: { warehouseId: wh08.id } },
          orderBy: { equipmentTypeId: "asc" },
        });
        const wh07List = await prisma.equipmentListVersion.findFirstOrThrow({
          where: { warehouseId: wh07.id, status: "PUBLISHED" },
        });
        const pumpType = await prisma.equipmentType.findFirstOrThrow({
          where: { companyId: company.id, code: "FIRE_PUMP" },
        });
        await prisma.equipmentListLine.update({
          where: {
            versionId_equipmentTypeId_variant: {
              versionId: wh07List.id,
              equipmentTypeId: pumpType.id,
              variant: "",
            },
          },
          data: { quantity: 99 },
        });
        const wh08After = await prisma.equipmentListLine.findMany({
          where: { version: { warehouseId: wh08.id } },
          orderBy: { equipmentTypeId: "asc" },
        });
        expect(wh08After).toEqual(wh08Before);

        // AT-6: Add new category & warehouse-local type with zero code change
        const hvacCat = await prisma.equipmentCategory.upsert({
          where: { companyId_code: { companyId: company.id, code: "HVAC" } },
          update: {},
          create: { companyId: company.id, code: "HVAC", name: "HVAC Systems" },
        });
        const existingLocal = await prisma.equipmentType.findFirst({
          where: { categoryId: hvacCat.id, normalisedName: "local chiller unit" },
        });
        const localType =
          existingLocal ??
          (await prisma.equipmentType.create({
            data: {
              companyId: company.id,
              categoryId: hvacCat.id,
              ownerWarehouseId: wh07.id,
              code: "LOCAL_CHILLER",
              name: "Local Chiller Unit",
              normalisedName: "local chiller unit",
            },
          }));
        const visibleInWh07 = await prisma.equipmentType.findMany({
          where: { companyId: company.id, OR: [{ ownerWarehouseId: null }, { ownerWarehouseId: wh07.id }] },
        });
        const visibleInWh08 = await prisma.equipmentType.findMany({
          where: { companyId: company.id, OR: [{ ownerWarehouseId: null }, { ownerWarehouseId: wh08.id }] },
        });
        expect(visibleInWh07.some((t) => t.id === localType.id)).toBe(true);
        expect(visibleInWh08.some((t) => t.id === localType.id)).toBe(false);
      } finally {
        await prisma.$disconnect();
      }
    },
    30_000,
  );
});
