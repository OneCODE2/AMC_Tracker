import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { apiError, isUuid, requireAuth } from "@/lib/api";
import { hasPermission } from "@/lib/authz";
import { approveWorkOrderSchema, validateWorkOrderApproval } from "@/modules/work-orders/service";

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const { ctx, error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  if (!isUuid(id)) return apiError("NOT_FOUND", "Work order not found.", 404);

  const wo = await prisma.workOrder.findFirst({
    where: { id, companyId: ctx.companyId, deletedAt: null },
    include: { warehouse: true, lines: true },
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

  const parsed = approveWorkOrderSchema.safeParse(await req.json().catch(() => ({})));
  const settings = await prisma.companySettings.findUnique({ where: { companyId: ctx.companyId } });

  const check = validateWorkOrderApproval({
    createdById: wo.createdById,
    approverId: ctx.userId,
    billingTypeCode: wo.billingTypeCode,
    lines: wo.lines.map((l) => ({
      description: l.description,
      quantity: l.quantity !== null ? Number(l.quantity) : null,
      unitPrice: l.unitPrice !== null ? Number(l.unitPrice) : null,
      billingTypeCode: l.billingTypeCode,
    })),
    requireApprovalForChargeable: settings?.requireApprovalForChargeable ?? true,
  });

  if (!check.ok) return apiError(check.code, check.message, check.status);

  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.workOrder.update({
      where: { id: wo.id },
      data: {
        statusCode: wo.statusCode === "REPAIRED_PENDING_APPROVAL" ? "VERIFIED" : "IN_PROGRESS",
        approvedById: ctx.userId,
        approvedAt: now,
        approvalComment: parsed.success ? parsed.data.comment ?? null : null,
      },
    });

    await tx.auditLog.create({
      data: {
        companyId: wo.companyId,
        warehouseId: wo.warehouseId,
        actorId: ctx.userId,
        action: "WORK_ORDER_APPROVED",
        entityType: "work_order",
        entityId: wo.id,
        newValue: { approvedAt: now.toISOString(), comment: parsed.success ? parsed.data.comment ?? null : null },
      },
    });

    return next;
  });

  return NextResponse.json({ data: updated });
}
