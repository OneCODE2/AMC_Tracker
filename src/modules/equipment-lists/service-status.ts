import { Prisma, type PrismaClient } from "@prisma/client";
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

  const [overrides, latestServices, latestVisits] = await Promise.all([
    prisma.warehouseTypeOverride.findMany({
      where: { warehouseId: { in: warehouseIds } },
      select: { warehouseId: true, equipmentTypeId: true, inspectionIntervalDays: true, updatedAt: true },
    }),
    // Aggregate latest inspection/work-order date per (warehouse, equipmentType) in Postgres
    // instead of downloading full historical tables to Node.js.
    prisma.$queryRaw<Array<{ warehouse_id: string; equipment_type_id: string; last_date: Date }>>`
      SELECT warehouse_id, equipment_type_id, MAX(service_date) AS last_date
      FROM (
        SELECT i.warehouse_id, ell.equipment_type_id, i.inspected_on AS service_date
        FROM inspections i
        INNER JOIN equipment_list_lines ell ON ell.id = i.list_line_id
        WHERE i.company_id = ${companyId}::uuid
          AND i.warehouse_id IN (${Prisma.join(warehouseIds.map((id) => Prisma.sql`${id}::uuid`))})
          AND i.deleted_at IS NULL
        UNION ALL
        SELECT wo.warehouse_id, wo.equipment_type_id, wo.reported_on AS service_date
        FROM work_orders wo
        WHERE wo.company_id = ${companyId}::uuid
          AND wo.warehouse_id IN (${Prisma.join(warehouseIds.map((id) => Prisma.sql`${id}::uuid`))})
          AND wo.deleted_at IS NULL
          AND wo.equipment_type_id IS NOT NULL
          AND wo.status_code IN ('DONE', 'VERIFIED')
      ) s
      GROUP BY warehouse_id, equipment_type_id
    `,
    prisma.visit.groupBy({
      by: ["warehouseId"],
      where: { companyId, warehouseId: { in: warehouseIds }, deletedAt: null, statusCode: "SUBMITTED" },
      _max: { visitDate: true },
    }),
  ]);

  for (const o of overrides) {
    overridesByKey.set(pairKey(o.warehouseId, o.equipmentTypeId), {
      intervalDays: o.inspectionIntervalDays,
      updatedAt: o.updatedAt,
    });
  }

  for (const row of latestServices) {
    lastServiceByKey.set(pairKey(row.warehouse_id, row.equipment_type_id), new Date(row.last_date));
  }
  for (const v of latestVisits) {
    if (v._max.visitDate) {
      latestVisitByWarehouse.set(v.warehouseId, v._max.visitDate);
    }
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
