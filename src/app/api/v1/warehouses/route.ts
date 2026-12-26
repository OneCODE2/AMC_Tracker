import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContextFromCookie, resolveAllowedScope } from "@/lib/authz";

export async function GET(req: Request) {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Sign in required." } },
      { status: 401 },
    );
  }

  const scope = resolveAllowedScope(ctx, "org.view");
  if (!scope.allInCompany && scope.siteIds.length === 0 && scope.warehouseIds.length === 0) {
    return NextResponse.json({ data: [], meta: { total: 0 } });
  }

  const url = new URL(req.url);
  const requestedWarehouseId = url.searchParams.get("warehouseId");

  // Always intersect caller request with allowed scope — never trust browser filter
  const whereClause = scope.allInCompany
    ? {
        companyId: ctx.companyId,
        deletedAt: null,
        ...(requestedWarehouseId ? { id: requestedWarehouseId } : {}),
      }
    : {
        companyId: ctx.companyId,
        deletedAt: null,
        OR: [
          ...(scope.siteIds.length > 0 ? [{ siteId: { in: scope.siteIds } }] : []),
          ...(scope.warehouseIds.length > 0 ? [{ id: { in: scope.warehouseIds } }] : []),
        ],
        ...(requestedWarehouseId ? { id: requestedWarehouseId } : {}),
      };

  const warehouses = await prisma.warehouse.findMany({
    where: whereClause,
    include: {
      site: { select: { id: true, code: true, name: true } },
      occupancies: {
        where: { endDate: null },
        orderBy: { startDate: "desc" },
        take: 1,
      },
    },
    orderBy: { code: "asc" },
  });

  if (requestedWarehouseId && warehouses.length === 0) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Warehouse not found." } },
      { status: 404 },
    );
  }

  return NextResponse.json({
    data: warehouses.map((w) => ({
      id: w.id,
      code: w.code,
      displayName: w.displayName,
      statusCode: w.statusCode,
      isDemo: w.isDemo,
      site: w.site,
      currentOccupant: w.occupancies[0]?.occupantName ?? null,
    })),
    meta: { total: warehouses.length },
  });
}
