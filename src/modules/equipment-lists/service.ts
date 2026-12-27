import { z } from "zod";

export const PRESENCE_VALUES = ["PRESENT", "NONE", "EXCLUDED_PRIVATE", "NOT_SURVEYED"] as const;
export type PresenceStatus = (typeof PRESENCE_VALUES)[number];

export const equipmentLineInputSchema = z
  .object({
    equipmentTypeId: z.string().uuid(),
    variant: z.string().trim().default(""),
    presence: z.enum(PRESENCE_VALUES),
    quantity: z.number().int().nullable(),
    notes: z.string().trim().max(1000).nullable().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.presence === "PRESENT" && (val.quantity === null || val.quantity <= 0)) {
      ctx.addIssue({
        code: "custom",
        path: ["quantity"],
        message: "Quantity must be greater than 0 when presence is PRESENT.",
      });
    }
    if (val.presence === "NONE" && val.quantity !== 0) {
      ctx.addIssue({
        code: "custom",
        path: ["quantity"],
        message: "Quantity must be 0 when presence is NONE.",
      });
    }
    if ((val.presence === "EXCLUDED_PRIVATE" || val.presence === "NOT_SURVEYED") && val.quantity !== null) {
      ctx.addIssue({
        code: "custom",
        path: ["quantity"],
        message: "Quantity must be empty (null) when presence is EXCLUDED_PRIVATE or NOT_SURVEYED.",
      });
    }
  });

export type EquipmentLineInput = z.infer<typeof equipmentLineInputSchema>;

/**
 * Pure helper: compute both listed total (559) and deduplicated total (547)
 * where shared pump-house assets are counted once at their home warehouse.
 */
export function computeEquipmentTotals(
  warehouseLines: Array<{ warehouseCode: string; typeCode: string; presence: string; quantity: number | null }>,
  sharedAssets: Array<{ homeWarehouseCode: string; servedWarehouseCodes: string[]; typeCode: string; unitCount: number }>,
): { listedTotal: number; deduplicatedTotal: number; sharedDeduction: number } {
  const listedTotal = warehouseLines.reduce(
    (sum, line) => sum + (line.presence === "PRESENT" && line.quantity ? line.quantity : 0),
    0,
  );

  // Deduplicate shared assets counted at non-home served warehouses
  let sharedDeduction = 0;
  for (const asset of sharedAssets) {
    const nonHomeCount = asset.servedWarehouseCodes.filter((c) => c !== asset.homeWarehouseCode).length;
    if (nonHomeCount > 0) {
      sharedDeduction += asset.unitCount * nonHomeCount;
    }
  }

  return {
    listedTotal,
    deduplicatedTotal: listedTotal - sharedDeduction,
    sharedDeduction,
  };
}

/**
 * Pure helper: build technician inspection checklist items from a warehouse's published equipment list.
 * Strictly excludes EXCLUDED_PRIVATE, NONE, and NOT_SURVEYED items (e.g., WH-05 smoke detectors).
 */
export function buildChecklistFromLines<
  T extends { equipmentTypeId: string; typeCode: string; typeName: string; presence: string; quantity: number | null },
>(lines: T[]): T[] {
  return lines.filter((line) => line.presence === "PRESENT" && (line.quantity ?? 0) > 0);
}
