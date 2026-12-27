import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContextFromCookie, resolveAllowedScope } from "@/lib/authz";
import { computeEquipmentTotals } from "@/modules/equipment-lists/service";

export async function GET() {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });

  const scope = resolveAllowedScope(ctx, "equipment_list.view");
  const warehouses = await prisma.warehouse.findMany({
    where: scope.allInCompany
      ? { companyId: ctx.companyId, deletedAt: null }
      : {
          companyId: ctx.companyId,
          deletedAt: null,
          OR: [
            ...(scope.siteIds.length > 0 ? [{ siteId: { in: scope.siteIds } }] : []),
            ...(scope.warehouseIds.length > 0 ? [{ id: { in: scope.warehouseIds } }] : []),
          ],
        },
    include: {
      occupancies: { where: { endDate: null }, take: 1, orderBy: { startDate: "desc" } },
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

  const sharedAssets = await prisma.asset.findMany({
    where: { companyId: ctx.companyId, deletedAt: null, sharingVerificationStatus: { in: ["UNCONFIRMED", "CONFIRMED"] } },
    include: {
      homeWarehouse: { select: { code: true } },
      equipmentType: { select: { code: true } },
      servedByLinks: { include: { warehouse: { select: { code: true } } } },
    },
  });

  const allTypesMap = new Map<string, { code: string; name: string }>();
  const flatLines: Array<{ warehouseCode: string; typeCode: string; presence: string; quantity: number | null }> = [];
  const matrix: Record<string, Record<string, { presence: string; quantity: number | null }>> = {};

  for (const w of warehouses) {
    const active = w.equipmentLists[0];
    if (!active) continue;
    for (const l of active.lines) {
      allTypesMap.set(l.equipmentType.code, { code: l.equipmentType.code, name: l.equipmentType.name });
      matrix[l.equipmentType.code] ??= {};
      matrix[l.equipmentType.code]![w.code] = { presence: l.presence, quantity: l.quantity };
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

  const openFlags = await prisma.dataQualityFlag.findMany({
    where: { companyId: ctx.companyId, status: "OPEN", flagCode: { in: ["PUMP_SHARING_UNCONFIRMED", "DETECTOR_WITHOUT_PANEL"] } },
    orderBy: { createdAt: "desc" },
  });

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
      matrix,
      totals,
      openFlags,
    },
  });
}
