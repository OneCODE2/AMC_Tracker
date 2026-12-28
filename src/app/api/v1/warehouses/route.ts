import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { apiError, requireAuth } from "@/lib/api";
import { isScopeEmpty, resolveAllowedScope, warehouseScopeWhere } from "@/lib/authz";
import { loadServiceStatusLookup, summarizeFrequencyLines } from "@/modules/equipment-lists/service-status";

export async function GET(req: Request) {
  const { ctx, error } = await requireAuth();
  if (error) return error;

  const scope = resolveAllowedScope(ctx, "org.view");
  if (isScopeEmpty(scope)) {
    return NextResponse.json({ data: [], meta: { total: 0 } });
  }

  const url = new URL(req.url);
  const requestedWarehouseId = url.searchParams.get("warehouseId");

  // Always intersect caller request with allowed scope — never trust browser filter
  const warehouses = await prisma.warehouse.findMany({
    where: {
      companyId: ctx.companyId,
      deletedAt: null,
      ...warehouseScopeWhere(scope),
      ...(requestedWarehouseId ? { id: requestedWarehouseId } : {}),
    },
    include: {
      site: { select: { id: true, code: true, name: true } },
      occupancies: {
        where: { endDate: null },
        orderBy: { startDate: "desc" },
        take: 1,
        select: { occupantName: true },
      },
      equipmentLists: {
        where: { status: "PUBLISHED", deletedAt: null },
        take: 1,
        include: { lines: { select: { equipmentTypeId: true, presence: true } } },
      },
    },
    orderBy: { code: "asc" },
  });

  if (requestedWarehouseId && warehouses.length === 0) {
    return apiError("NOT_FOUND", "Warehouse not found.", 404);
  }

  const lookup = await loadServiceStatusLookup(
    prisma,
    ctx.companyId,
    warehouses.map((w) => w.id),
  );
  const now = new Date();

  return NextResponse.json({
    data: warehouses.map((w) => ({
      id: w.id,
      code: w.code,
      displayName: w.displayName,
      statusCode: w.statusCode,
      isDemo: w.isDemo,
      site: w.site,
      currentOccupant: w.occupancies[0]?.occupantName ?? null,
      serviceSummary: summarizeFrequencyLines(lookup, w.id, w.equipmentLists[0]?.lines ?? [], now),
    })),
    meta: { total: warehouses.length },
  });
}
