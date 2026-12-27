import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContextFromCookie, hasPermission } from "@/lib/authz";
import { addWorkOrderLineSchema } from "@/modules/work-orders/service";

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
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Work order not found." } }, { status: 404 });
  }

  const parsed = addWorkOrderLineSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message ?? "Invalid line." } },
      { status: 422 },
    );
  }

  const qty = parsed.data.quantity ?? null;
  const price = parsed.data.unitPrice ?? null;
  const lineTotal = qty !== null && price !== null ? Number((qty * price).toFixed(2)) : null;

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
