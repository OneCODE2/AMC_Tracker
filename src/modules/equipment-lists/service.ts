import { z } from "zod";

export const PRESENCE_VALUES = ["PRESENT", "NONE", "EXCLUDED_PRIVATE", "NOT_SURVEYED"] as const;
export type PresenceStatus = (typeof PRESENCE_VALUES)[number];

export const SERVICE_FREQUENCIES = [
  { code: "MONTHLY", label: "Monthly", days: 30 },
  { code: "QUARTERLY", label: "Quarterly", days: 90 },
  { code: "HALF_YEARLY", label: "Half Yearly", days: 180 },
  { code: "YEARLY", label: "Yearly", days: 365 },
] as const;

export type ServiceFrequency = (typeof SERVICE_FREQUENCIES)[number];
export type ServiceStatus = "NOT_SET" | "OK" | "DUE";

const ALLOWED_INTERVAL_DAYS = new Set<number>(SERVICE_FREQUENCIES.map((f) => f.days));

export const serviceFrequencyInputSchema = z.object({
  equipmentTypeId: z.string().uuid(),
  intervalDays: z
    .number()
    .int()
    .refine((d) => ALLOWED_INTERVAL_DAYS.has(d), "Frequency must be Monthly (30), Quarterly (90), Half Yearly (180), or Yearly (365).")
    .nullable(),
});

export function getServiceFrequency(days: number | null | undefined): ServiceFrequency | null {
  if (days === null || days === undefined) return null;
  return SERVICE_FREQUENCIES.find((f) => f.days === days) ?? null;
}

const DAY_MS = 86_400_000;

/**
 * Pure helper: derive service status for a warehouse × equipment type cell.
 * - Unset frequency -> NOT_SET (neutral)
 * - Anchor date is the latest real service date, or `configuredAt` when none is recorded yet
 *   (so setting a frequency turns Green immediately and turns Red once the interval elapses).
 */
export function evaluateServiceStatus(params: {
  intervalDays: number | null | undefined;
  lastServicedOn: Date | null;
  configuredAt: Date;
  now?: Date;
}): {
  status: ServiceStatus;
  nextDueDate: string | null;
  dueBasis: "LAST_SERVICE" | "CONFIGURED_AT" | null;
  daysRemaining: number | null;
} {
  if (!params.intervalDays) {
    return { status: "NOT_SET", nextDueDate: null, dueBasis: null, daysRemaining: null };
  }
  const nowMs = (params.now ?? new Date()).getTime();
  const anchor = params.lastServicedOn ?? params.configuredAt;
  const dueBasis = params.lastServicedOn ? "LAST_SERVICE" : "CONFIGURED_AT";
  const anchorUtcDay = Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), anchor.getUTCDate());
  const dueMs = anchorUtcDay + params.intervalDays * DAY_MS;
  const nowUtcDay = Date.UTC(
    new Date(nowMs).getUTCFullYear(),
    new Date(nowMs).getUTCMonth(),
    new Date(nowMs).getUTCDate(),
  );
  const daysRemaining = Math.round((dueMs - nowUtcDay) / DAY_MS);

  return {
    status: daysRemaining <= 0 ? "DUE" : "OK",
    nextDueDate: new Date(dueMs).toISOString().slice(0, 10),
    dueBasis,
    daysRemaining,
  };
}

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
