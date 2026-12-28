import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/api";
import { hasPermission, resolveAllowedScope, warehouseScopeWhere } from "@/lib/authz";
import { computeEquipmentTotals, SERVICE_FREQUENCIES } from "@/modules/equipment-lists/service";
import {
  loadServiceStatusLookup,
  resolveLineFrequencyStatus,
  type EvaluatedFrequency,
} from "@/modules/equipment-lists/service-status";

interface MatrixCell extends EvaluatedFrequency {
  warehouseId: string;
  equipmentTypeId: string;
  presence: string;
  quantity: number | null;
  canEditFrequency: boolean;
}

export async function GET() {
  const { ctx, error } = await requireAuth();
  if (error) return error;

  const scope = resolveAllowedScope(ctx, "equipment_list.view");
  const warehouses = await prisma.warehouse.findMany({
    where: {
      companyId: ctx.companyId,
      deletedAt: null,
      ...warehouseScopeWhere(scope),
    },
    include: {
      occupancies: {
        where: { endDate: null },
        take: 1,
        orderBy: { startDate: "desc" },
        select: { occupantName: true },
      },
      equipmentLists: {
        where: { status: "PUBLISHED", deletedAt: null },
        take: 1,
        include: {
          lines: {
            include: { equipmentType: { select: { id: true, code: true, name: true, ownerWarehouseId: true } } },
          },
        },
      },
    },
    orderBy: { code: "asc" },
  });

  const warehouseIds = warehouses.map((w) => w.id);
  const [sharedAssets, openFlags, statusLookup] = await Promise.all([
    prisma.asset.findMany({
      where: { companyId: ctx.companyId, deletedAt: null, sharingVerificationStatus: { in: ["UNCONFIRMED", "CONFIRMED"] } },
      include: {
        homeWarehouse: { select: { code: true } },
        equipmentType: { select: { code: true } },
        servedByLinks: { include: { warehouse: { select: { code: true } } } },
      },
    }),
    prisma.dataQualityFlag.findMany({
      where: { companyId: ctx.companyId, status: "OPEN", flagCode: { in: ["PUMP_SHARING_UNCONFIRMED", "DETECTOR_WITHOUT_PANEL"] } },
      orderBy: { createdAt: "desc" },
    }),
    loadServiceStatusLookup(prisma, ctx.companyId, warehouseIds),
  ]);

  const allTypesMap = new Map<string, { code: string; name: string }>();
  const flatLines: Array<{ warehouseCode: string; typeCode: string; presence: string; quantity: number | null }> = [];
  const matrix: Record<string, Record<string, MatrixCell>> = {};
  const now = new Date();
  let setOkCount = 0;
  let dueCount = 0;
  let unsetCount = 0;

  for (const w of warehouses) {
    const active = w.equipmentLists[0];
    if (!active) continue;
    const target = { companyId: ctx.companyId, siteId: w.siteId, warehouseId: w.id };
    const canEditFrequency =
      hasPermission(ctx, "equipment_list.edit", target) || hasPermission(ctx, "catalog.manage", target);

    for (const l of active.lines) {
      const freqStatus = resolveLineFrequencyStatus(statusLookup, w.id, l.equipmentTypeId, now);

      if (l.presence === "PRESENT") {
        if (freqStatus.serviceStatus === "OK") setOkCount += 1;
        else if (freqStatus.serviceStatus === "DUE") dueCount += 1;
        else unsetCount += 1;
      }

      allTypesMap.set(l.equipmentType.code, { code: l.equipmentType.code, name: l.equipmentType.name });
      matrix[l.equipmentType.code] ??= {};
      matrix[l.equipmentType.code]![w.code] = {
        warehouseId: w.id,
        equipmentTypeId: l.equipmentTypeId,
        presence: l.presence,
        quantity: l.quantity,
        ...freqStatus,
        canEditFrequency,
      };
      flatLines.push({
        warehouseCode: w.code,
        typeCode: l.equipmentType.code,
        presence: l.presence,
        quantity: l.quantity,
      });
    }
  }

  const sharedSpecs = sharedAssets
    .filter((a) => a.servedByLinks.length > 1)
    .map((a) => {
      const attrs = (a.attributes ?? {}) as Record<string, unknown>;
      return {
        homeWarehouseCode: a.homeWarehouse.code,
        servedWarehouseCodes: a.servedByLinks.map((s) => s.warehouse.code),
        typeCode: a.equipmentType.code,
        unitCount: Number(attrs.pumpCount ?? 1),
      };
    });

  const totals = computeEquipmentTotals(flatLines, sharedSpecs);

  return NextResponse.json({
    data: {
      warehouses: warehouses.map((w) => ({
        id: w.id,
        code: w.code,
        occupant: w.occupancies[0]?.occupantName ?? "",
        isDemo: w.isDemo,
        listedSum: (w.equipmentLists[0]?.lines ?? []).reduce(
          (s, l) => s + (l.presence === "PRESENT" && l.quantity ? l.quantity : 0),
          0,
        ),
      })),
      types: Array.from(allTypesMap.values()).sort((a, b) => a.name.localeCompare(b.name)),
      frequencies: SERVICE_FREQUENCIES,
      matrix,
      totals,
      frequencySummary: { setOkCount, dueCount, unsetCount },
      openFlags,
    },
  });
}
