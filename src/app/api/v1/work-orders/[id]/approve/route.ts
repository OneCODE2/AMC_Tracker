import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContextFromCookie, hasPermission } from "@/lib/authz";
import { approveWorkOrderSchema, validateWorkOrderApproval } from "@/modules/work-orders/service";

const idSchema = z.string().uuid();

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });

  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Work order not found." } }, { status: 404 });
  }

  const wo = await prisma.workOrder.findFirst({
    where: { id, companyId: ctx.companyId, deletedAt: null },
    include: { warehouse: true, lines: true },
  });
  if (!wo) return NextResponse.json({ error: { code: "NOT_FOUND", message: "Work order not found." } }, { status: 404 });

  if (
    !hasPermission(ctx, "work_order.approve", {
      companyId: wo.companyId,
      siteId: wo.warehouse.siteId,
      warehouseId: wo.warehouseId,
    })
  ) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Approval permission required." } }, { status: 403 });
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

  if (!check.ok) {
    return NextResponse.json({ error: { code: check.code, message: check.message } }, { status: check.status });
  }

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
