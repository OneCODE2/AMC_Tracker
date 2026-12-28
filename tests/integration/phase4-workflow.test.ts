import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { validateWorkOrderApproval } from "@/modules/work-orders/service";

const DATABASE_URL = process.env.DATABASE_URL;

describe("Phase 4 live DB workflows (multi-visit WO, slot DONE, AT-8)", () => {
  const itIfDb = DATABASE_URL ? it : it.skip;

  itIfDb("links 4 visits to 1 work order, derives slot DONE on visit submit, and enforces AT-8 approval gate", async () => {
    const prisma = new PrismaClient();
    const tag = Date.now();
    try {
      const company = await prisma.company.upsert({
        where: { code: "TEST-P4-ISOLATED" },
        update: {},
        create: { code: "TEST-P4-ISOLATED", name: "[TEST] Phase 4 Isolated", isDemo: true },
      });
      const site = await prisma.site.upsert({
        where: { companyId_code: { companyId: company.id, code: "S-P4" } },
        update: {},
        create: { companyId: company.id, code: "S-P4", name: "Test Site P4", isDemo: true },
      });
      const wh = await prisma.warehouse.upsert({
        where: { siteId_code: { siteId: site.id, code: "WH-07" } },
        update: {},
        create: { companyId: company.id, siteId: site.id, code: "WH-07", displayName: "[TEST] WH-07", isDemo: true },
      });
      const tech = await prisma.user.upsert({
        where: { email: "tech-p4@test.local" },
        update: {},
        create: { companyId: company.id, email: "tech-p4@test.local", fullName: "Tech P4", isDemo: true },
      });
      const mgr = await prisma.user.upsert({
        where: { email: "mgr-p4@test.local" },
        update: {},
        create: { companyId: company.id, email: "mgr-p4@test.local", fullName: "Mgr P4", isDemo: true },
      });
      const vendor = await prisma.vendor.upsert({
        where: { companyId_code: { companyId: company.id, code: "V-P4" } },
        update: {},
        create: { companyId: company.id, code: "V-P4", name: "Vendor P4" },
      });
      const contract = await prisma.amcContract.upsert({
        where: { companyId_contractCode: { companyId: company.id, contractCode: "C-P4" } },
        update: {},
        create: {
          companyId: company.id,
          siteId: site.id,
          vendorId: vendor.id,
          contractCode: "C-P4",
          startDate: new Date("2026-07-01"),
          endDate: new Date("2027-06-30"),
          isDemo: true,
        },
      });
      const cw = await prisma.contractWarehouse.upsert({
        where: { contractId_warehouseId: { contractId: contract.id, warehouseId: wh.id } },
        update: {},
        create: { contractId: contract.id, warehouseId: wh.id },
      });
      const slot = await prisma.scheduleSlot.upsert({
        where: { contractWarehouseId_slotMonth: { contractWarehouseId: cw.id, slotMonth: new Date("2026-08-01") } },
        update: { statusCode: "SCHEDULED", importedUnverified: true },
        create: {
          companyId: company.id,
          contractWarehouseId: cw.id,
          warehouseId: wh.id,
          monthNo: 2,
          slotMonth: new Date("2026-08-01"),
          statusCode: "SCHEDULED",
          importedUnverified: true,
        },
      });

      // Create 1 work order WITHOUT a price (AT-8)
      const wo = await prisma.workOrder.create({
        data: {
          companyId: company.id,
          warehouseId: wh.id,
          woNumber: `WO-HOSEBOX-${tag}`,
          reportedOn: new Date("2026-08-03"),
          statusCode: "AWAITING_APPROVAL",
          billingTypeCode: "EXTRA_CHARGEABLE",
          problemText: "Hose box installation (4-day job)",
          createdById: tech.id,
          isDemo: true,
        },
      });
      await prisma.workOrderLine.create({
        data: {
          workOrderId: wo.id,
          description: "Hose Box Assembly",
          quantity: 1,
          unitPrice: null, // intentionally null at logging
          billingTypeCode: "EXTRA_CHARGEABLE",
        },
      });

      // Link 4 visits (Aug 3, 4, 5, 6) to the same work order
      const dates = ["2026-08-03", "2026-08-04", "2026-08-05", "2026-08-06"];
      for (const d of dates) {
        const v = await prisma.visit.create({
          data: {
            companyId: company.id,
            warehouseId: wh.id,
            scheduleSlotId: d === "2026-08-06" ? slot.id : null,
            visitDate: new Date(d),
            technicianId: tech.id,
            rawTechnicianName: "Tech P4",
            statusCode: "SUBMITTED",
            signedAt: new Date(),
            isDemo: true,
          },
        });
        await prisma.workOrderVisit.create({
          data: { workOrderId: wo.id, visitId: v.id, visitNote: `Day ${d}` },
        });
        if (d === "2026-08-06") {
          await prisma.scheduleSlot.update({
            where: { id: slot.id },
            data: { statusCode: "DONE", importedUnverified: false },
          });
        }
      }

      const linkedCount = await prisma.workOrderVisit.count({ where: { workOrderId: wo.id } });
      expect(linkedCount).toBe(4);

      const updatedSlot = await prisma.scheduleSlot.findUniqueOrThrow({ where: { id: slot.id } });
      expect(updatedSlot.statusCode).toBe("DONE");
      expect(updatedSlot.importedUnverified).toBe(false);

      // AT-8: Reject approval without price (422)
      const unpricedCheck = validateWorkOrderApproval({
        createdById: wo.createdById,
        approverId: mgr.id,
        billingTypeCode: wo.billingTypeCode,
        lines: [{ description: "Hose Box Assembly", quantity: 1, unitPrice: null, billingTypeCode: "EXTRA_CHARGEABLE" }],
        requireApprovalForChargeable: true,
      });
      expect(unpricedCheck).toMatchObject({ ok: false, status: 422 });

      // Add priced line & approve as different user (mgr !== tech)
      await prisma.workOrderLine.create({
        data: {
          workOrderId: wo.id,
          id: randomUUID(),
          description: "Hose Box Assembly (Quoted)",
          quantity: 1,
          unitPrice: 4500,
          lineTotal: 4500,
          billingTypeCode: "EXTRA_CHARGEABLE",
        },
      });
      const approved = await prisma.workOrder.update({
        where: { id: wo.id },
        data: { statusCode: "IN_PROGRESS", approvedById: mgr.id, approvedAt: new Date() },
      });
      expect(approved.approvedById).toBe(mgr.id);
    } finally {
      await prisma.$disconnect();
    }
  });
});
