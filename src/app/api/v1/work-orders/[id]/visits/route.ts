import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { apiError, isUuid, requireAuth } from "@/lib/api";
import { hasPermission } from "@/lib/authz";
import { linkVisitSchema } from "@/modules/work-orders/service";

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const { ctx, error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  if (!isUuid(id)) return apiError("NOT_FOUND", "Work order not found.", 404);

  const wo = await prisma.workOrder.findFirst({
    where: { id, companyId: ctx.companyId, deletedAt: null },
    include: { warehouse: true },
  });
  if (
    !wo ||
    !hasPermission(ctx, "work_order.manage", {
      companyId: wo.companyId,
      siteId: wo.warehouse.siteId,
      warehouseId: wo.warehouseId,
    })
  ) {
    return apiError("NOT_FOUND", "Work order not found.", 404);
  }

  const parsed = linkVisitSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError("VALIDATION_ERROR", parsed.error.message, 422);

  const visit = await prisma.visit.findFirst({
    where: { id: parsed.data.visitId, warehouseId: wo.warehouseId, deletedAt: null },
  });
  if (!visit) return apiError("NOT_FOUND", "Visit not found for this warehouse.", 404);

  const link = await prisma.workOrderVisit.upsert({
    where: { workOrderId_visitId: { workOrderId: wo.id, visitId: visit.id } },
    update: { visitNote: parsed.data.visitNote ?? null },
    create: { workOrderId: wo.id, visitId: visit.id, visitNote: parsed.data.visitNote ?? null },
  });

  return NextResponse.json({ data: link }, { status: 201 });
}
