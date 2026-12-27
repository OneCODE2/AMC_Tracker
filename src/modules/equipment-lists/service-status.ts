import type { PrismaClient } from "@prisma/client";
import {
  evaluateServiceStatus,
  getServiceFrequency,
  type ServiceStatus,
} from "./service";

export interface ServiceStatusLookup {
  overridesByKey: Map<string, { intervalDays: number | null; updatedAt: Date }>;
  lastServiceByKey: Map<string, Date>;
  latestVisitByWarehouse: Map<string, Date>;
}

export interface EvaluatedFrequency {
  intervalDays: number | null;
  frequencyLabel: string | null;
  serviceStatus: ServiceStatus;
  nextDueDate: string | null;
  dueBasis: "LAST_SERVICE" | "CONFIGURED_AT" | null;
  daysRemaining: number | null;
  lastServicedOn: string | null;
}

export interface FrequencySummary {
  setOkCount: number;
  dueCount: number;
  unsetCount: number;
}

export function pairKey(warehouseId: string, equipmentTypeId: string): string {
  return `${warehouseId}:${equipmentTypeId}`;
}

/**
 * Load all overrides and latest real service dates for a set of warehouses in one batched round-trip.
 */
export async function loadServiceStatusLookup(
  prisma: PrismaClient,
  companyId: string,
  warehouseIds: string[],
): Promise<ServiceStatusLookup> {
  const overridesByKey = new Map<string, { intervalDays: number | null; updatedAt: Date }>();
  const lastServiceByKey = new Map<string, Date>();
  const latestVisitByWarehouse = new Map<string, Date>();

  if (warehouseIds.length === 0) {
    return { overridesByKey, lastServiceByKey, latestVisitByWarehouse };
  }

  const [overrides, inspections, doneWorkOrders, submittedVisits] = await Promise.all([
    prisma.warehouseTypeOverride.findMany({
      where: { warehouseId: { in: warehouseIds } },
      select: { warehouseId: true, equipmentTypeId: true, inspectionIntervalDays: true, updatedAt: true },
    }),
    prisma.inspection.findMany({
      where: { companyId, warehouseId: { in: warehouseIds }, deletedAt: null },
      select: { warehouseId: true, inspectedOn: true, listLine: { select: { equipmentTypeId: true } } },
      orderBy: { inspectedOn: "desc" },
    }),
    prisma.workOrder.findMany({
      where: {
        companyId,
        warehouseId: { in: warehouseIds },
        deletedAt: null,
        equipmentTypeId: { not: null },
        statusCode: { in: ["DONE", "VERIFIED"] },
      },
      select: { warehouseId: true, equipmentTypeId: true, reportedOn: true },
      orderBy: { reportedOn: "desc" },
    }),
    prisma.visit.findMany({
      where: { companyId, warehouseId: { in: warehouseIds }, deletedAt: null, statusCode: "SUBMITTED" },
      select: { warehouseId: true, visitDate: true },
      orderBy: { visitDate: "desc" },
    }),
  ]);

  for (const o of overrides) {
    overridesByKey.set(pairKey(o.warehouseId, o.equipmentTypeId), {
      intervalDays: o.inspectionIntervalDays,
      updatedAt: o.updatedAt,
    });
  }

  const keepLatest = (key: string, dt: Date) => {
    const prev = lastServiceByKey.get(key);
    if (!prev || dt > prev) lastServiceByKey.set(key, dt);
  };
  for (const ins of inspections) {
    if (ins.listLine?.equipmentTypeId) {
      keepLatest(pairKey(ins.warehouseId, ins.listLine.equipmentTypeId), ins.inspectedOn);
    }
  }
  for (const wo of doneWorkOrders) {
    if (wo.equipmentTypeId) {
      keepLatest(pairKey(wo.warehouseId, wo.equipmentTypeId), wo.reportedOn);
    }
  }
  for (const v of submittedVisits) {
    const prev = latestVisitByWarehouse.get(v.warehouseId);
    if (!prev || v.visitDate > prev) latestVisitByWarehouse.set(v.warehouseId, v.visitDate);
  }

  return { overridesByKey, lastServiceByKey, latestVisitByWarehouse };
}

export function resolveLineFrequencyStatus(
  lookup: ServiceStatusLookup,
  warehouseId: string,
  equipmentTypeId: string,
  now = new Date(),
): EvaluatedFrequency {
  const key = pairKey(warehouseId, equipmentTypeId);
  const override = lookup.overridesByKey.get(key);
  const intervalDays = override?.intervalDays ?? null;
  const lastServicedOn = lookup.lastServiceByKey.get(key) ?? lookup.latestVisitByWarehouse.get(warehouseId) ?? null;
  const freq = getServiceFrequency(intervalDays);
  const evaluated = evaluateServiceStatus({
    intervalDays,
    lastServicedOn,
    configuredAt: override?.updatedAt ?? now,
    now,
  });

  return {
    intervalDays,
    frequencyLabel: freq?.label ?? null,
    serviceStatus: evaluated.status,
    nextDueDate: evaluated.nextDueDate,
    dueBasis: evaluated.dueBasis,
    daysRemaining: evaluated.daysRemaining,
    lastServicedOn: lastServicedOn ? lastServicedOn.toISOString().slice(0, 10) : null,
  };
}

export function summarizeFrequencyLines(
  lookup: ServiceStatusLookup,
  warehouseId: string,
  lines: Array<{ equipmentTypeId: string; presence: string }>,
  now = new Date(),
): FrequencySummary {
  let setOkCount = 0;
  let dueCount = 0;
  let unsetCount = 0;
  for (const line of lines) {
    if (line.presence !== "PRESENT") continue;
    const status = resolveLineFrequencyStatus(lookup, warehouseId, line.equipmentTypeId, now).serviceStatus;
    if (status === "OK") setOkCount += 1;
    else if (status === "DUE") dueCount += 1;
    else unsetCount += 1;
  }
  return { setOkCount, dueCount, unsetCount };
}
