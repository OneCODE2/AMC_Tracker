import path from "node:path";
import { describe, expect, it } from "vitest";
import { normalizeWarehouseCode, sanitizeExcelText } from "@/lib/excel/sanitize";
import { buildChecklistFromLines, computeEquipmentTotals, equipmentLineInputSchema } from "@/modules/equipment-lists/service";
import { parseOclpWorkbookFile } from "@/modules/imports/oclp-parser";

const WORKBOOK_PATH = path.resolve(process.cwd(), "docs/source/AMC_Tracker_OCLP.xlsx");

describe("Excel sanitizers & normalisers", () => {
  it("normalises all 3 warehouse code formats to WH-XX", () => {
    expect(normalizeWarehouseCode("WH 01")).toBe("WH-01");
    expect(normalizeWarehouseCode("WH - 01")).toBe("WH-01");
    expect(normalizeWarehouseCode("WH-01")).toBe("WH-01");
    expect(normalizeWarehouseCode(" wh - 7 ")).toBe("WH-07");
    expect(normalizeWarehouseCode("INVALID")).toBeNull();
  });

  it("prefixes formula-injection characters on export", () => {
    expect(sanitizeExcelText("=CMD()")).toBe("'=CMD()");
    expect(sanitizeExcelText("+1")).toBe("'+1");
    expect(sanitizeExcelText("Normal text")).toBe("Normal text");
  });
});

describe("Equipment list presence/quantity rules", () => {
  const typeId = "11111111-1111-4111-8111-111111111111";

  it("enforces all 4 presence states cleanly", () => {
    expect(equipmentLineInputSchema.safeParse({ equipmentTypeId: typeId, presence: "PRESENT", quantity: 5 }).success).toBe(true);
    expect(equipmentLineInputSchema.safeParse({ equipmentTypeId: typeId, presence: "PRESENT", quantity: 0 }).success).toBe(false);
    expect(equipmentLineInputSchema.safeParse({ equipmentTypeId: typeId, presence: "NONE", quantity: 0 }).success).toBe(true);
    expect(equipmentLineInputSchema.safeParse({ equipmentTypeId: typeId, presence: "NONE", quantity: 2 }).success).toBe(false);
    expect(equipmentLineInputSchema.safeParse({ equipmentTypeId: typeId, presence: "EXCLUDED_PRIVATE", quantity: null }).success).toBe(true);
    expect(equipmentLineInputSchema.safeParse({ equipmentTypeId: typeId, presence: "EXCLUDED_PRIVATE", quantity: 1 }).success).toBe(false);
    expect(equipmentLineInputSchema.safeParse({ equipmentTypeId: typeId, presence: "NOT_SURVEYED", quantity: null }).success).toBe(true);
  });
});

describe("Legacy OCLP workbook parser (AT-1, AT-2, AT-3, AT-4)", () => {
  it("parses exact verified counts from docs/source/AMC_Tracker_OCLP.xlsx", async () => {
    const parsed = await parseOclpWorkbookFile(WORKBOOK_PATH);

    // AT-1: 8 warehouses, 25 accepted dated rows, 340 quarantined undated rows
    expect(parsed.summary.warehouseCount).toBe(8);
    expect(parsed.summary.acceptedLogCount).toBe(25);
    expect(parsed.summary.quarantinedLogCount).toBe(340);

    // Log breakdowns
    expect(parsed.summary.extraChargeableLogCount).toBe(16);
    expect(parsed.summary.coveredLogCount).toBe(9);
    expect(parsed.summary.missingTechLogCount).toBe(15);

    // Spare parts: 17 billing-only, 33 empty
    expect(parsed.summary.sparePartsPartialCount).toBe(17);
    expect(parsed.summary.sparePartsEmptyCount).toBe(33);

    // AT-2: 96 slots (8 x 12), 5 true DONE slots (WH-01: 4, WH-02: 1)
    expect(parsed.summary.scheduleSlotCount).toBe(96);
    expect(parsed.summary.trueDoneCount).toBe(5);
    const wh01 = parsed.warehouses.find((w) => w.code === "WH-01")!;
    const wh02 = parsed.warehouses.find((w) => w.code === "WH-02")!;
    expect(wh01.scheduleMonths.filter((m) => m.statusCode === "DONE")).toHaveLength(4);
    expect(wh02.scheduleMonths.filter((m) => m.statusCode === "DONE")).toHaveLength(1);

    // AT-3: 559 listed, 547 deduplicated
    expect(parsed.summary.listedEquipmentTotal).toBe(559);
    expect(parsed.summary.deduplicatedEquipmentTotal).toBe(547);

    // Verify shared calculation helper agrees
    const flatLines = parsed.warehouses.flatMap((w) =>
      w.equipmentLines.map((l) => ({
        warehouseCode: w.code,
        typeCode: l.typeCode,
        presence: l.presence,
        quantity: l.quantity,
      })),
    );
    const totals = computeEquipmentTotals(flatLines, [
      { homeWarehouseCode: "WH-01", servedWarehouseCodes: ["WH-01", "WH-02"], typeCode: "FIRE_PUMP", unitCount: 5 },
      { homeWarehouseCode: "WH-03", servedWarehouseCodes: ["WH-03", "WH-04"], typeCode: "FIRE_PUMP", unitCount: 7 },
    ]);
    expect(totals).toEqual({ listedTotal: 559, deduplicatedTotal: 547, sharedDeduction: 12 });

    // AT-4: WH-05 smoke detectors EXCLUDED_PRIVATE & excluded from technician checklist
    const wh05 = parsed.warehouses.find((w) => w.code === "WH-05")!;
    const wh05Smoke = wh05.equipmentLines.find((l) => l.typeCode === "SMOKE_DETECTOR")!;
    expect(wh05Smoke.presence).toBe("EXCLUDED_PRIVATE");
    expect(wh05Smoke.quantity).toBeNull();
    const wh05Checklist = buildChecklistFromLines(
      wh05.equipmentLines.map((l) => ({
        equipmentTypeId: l.typeCode,
        typeCode: l.typeCode,
        typeName: l.typeName,
        presence: l.presence,
        quantity: l.quantity,
      })),
    );
    expect(wh05Checklist.some((i) => i.typeCode === "SMOKE_DETECTOR")).toBe(false);
    expect(wh05Checklist.some((i) => i.typeCode === "FIRE_PUMP")).toBe(true);

    // Distinct 0 vs blank vs excluded on Sprinkler
    expect(wh01.equipmentLines.find((l) => l.typeCode === "SPRINKLER_SYSTEM")?.presence).toBe("NONE");
    expect(wh02.equipmentLines.find((l) => l.typeCode === "SPRINKLER_SYSTEM")?.presence).toBe("NOT_SURVEYED");

    // WH-08: 19 smoke detectors and 0 FACP
    const wh08 = parsed.warehouses.find((w) => w.code === "WH-08")!;
    expect(wh08.equipmentLines.find((l) => l.typeCode === "FACP")?.presence).toBe("NONE");
    expect(wh08.equipmentLines.find((l) => l.typeCode === "SMOKE_DETECTOR")?.quantity).toBe(19);
  });
});
