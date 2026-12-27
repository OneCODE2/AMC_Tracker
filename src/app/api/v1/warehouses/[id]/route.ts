import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { apiError, isUuid, requireAuth } from "@/lib/api";
import { hasPermission } from "@/lib/authz";

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { ctx, error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  if (!isUuid(id)) return apiError("NOT_FOUND", "Warehouse not found.", 404);

  const warehouse = await prisma.warehouse.findFirst({
    where: { id, deletedAt: null },
    include: {
      site: { select: { id: true, code: true, name: true } },
      occupancies: { orderBy: { startDate: "desc" } },
    },
  });

  if (
    !warehouse ||
    !hasPermission(ctx, "org.view", {
      companyId: warehouse.companyId,
      siteId: warehouse.siteId,
      warehouseId: warehouse.id,
    })
  ) {
    return apiError("NOT_FOUND", "Warehouse not found.", 404);
  }

  return NextResponse.json({ data: warehouse });
}
