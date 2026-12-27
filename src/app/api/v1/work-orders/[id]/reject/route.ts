import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiError, isUuid, requireAuth } from "@/lib/api";
import { hasPermission } from "@/lib/authz";

const rejectSchema = z.object({ comment: z.string().trim().min(1).max(1000) });

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const { ctx, error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  if (!isUuid(id)) return apiError("NOT_FOUND", "Work order not found.", 404);

  const wo = await prisma.workOrder.findFirst({
    where: { id, companyId: ctx.companyId, deletedAt: null },
    include: { warehouse: true },
  });
  if (!wo) return apiError("NOT_FOUND", "Work order not found.", 404);

  if (
    !hasPermission(ctx, "work_order.approve", {
      companyId: wo.companyId,
      siteId: wo.warehouse.siteId,
      warehouseId: wo.warehouseId,
    })
  ) {
    return apiError("FORBIDDEN", "Approval permission required.", 403);
  }

  const parsed = rejectSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError("REASON_REQUIRED", "A rejection comment is required.", 422);

  const updated = await prisma.workOrder.update({
    where: { id: wo.id },
    data: {
      statusCode: "REJECTED",
      approvalComment: parsed.data.comment,
    },
  });

  await prisma.auditLog.create({
    data: {
      companyId: wo.companyId,
      warehouseId: wo.warehouseId,
      actorId: ctx.userId,
      action: "WORK_ORDER_REJECTED",
      entityType: "work_order",
      entityId: wo.id,
      newValue: { comment: parsed.data.comment },
    },
  });

  return NextResponse.json({ data: updated });
}
