import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { apiError, isUuid, requireAuth } from "@/lib/api";
import { hasPermission } from "@/lib/authz";
import { addWorkOrderLineSchema, computeLineTotal } from "@/modules/work-orders/service";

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

  const parsed = addWorkOrderLineSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid line.", 422);
  }

  const qty = parsed.data.quantity ?? null;
  const price = parsed.data.unitPrice ?? null;
  const lineTotal = computeLineTotal(qty, price);

  const line = await prisma.workOrderLine.create({
    data: {
      workOrderId: wo.id,
      itemId: parsed.data.itemId ?? null,
      description: parsed.data.description,
      uomCode: parsed.data.uomCode ?? null,
      quantity: qty,
      unitPrice: price,
      taxRatePct: parsed.data.taxRatePct ?? null,
      lineTotal,
      billingTypeCode: parsed.data.billingTypeCode,
    },
  });

  await prisma.auditLog.create({
    data: {
      companyId: wo.companyId,
      warehouseId: wo.warehouseId,
      actorId: ctx.userId,
      action: "WORK_ORDER_LINE_ADDED",
      entityType: "work_order",
      entityId: wo.id,
      newValue: { description: line.description, qty, price, billingTypeCode: line.billingTypeCode },
    },
  });

  return NextResponse.json({ data: line }, { status: 201 });
}
