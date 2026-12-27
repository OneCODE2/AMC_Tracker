import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContextFromCookie, hasPermission } from "@/lib/authz";

const idSchema = z.string().uuid();
const patchSchema = z.object({
  statusCode: z.enum(["OPEN", "AWAITING_APPROVAL", "REPAIRED_PENDING_APPROVAL", "IN_PROGRESS", "DONE", "VERIFIED"]).optional(),
  billingTypeCode: z.enum(["COVERED_AMC", "EXTRA_CHARGEABLE"]).optional(),
  billingOverrideReason: z.string().trim().max(500).optional(),
  isUrgent: z.boolean().optional(),
  remarks: z.string().trim().max(2000).optional(),
});

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });

  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Work order not found." } }, { status: 404 });
  }

  const wo = await prisma.workOrder.findFirst({
    where: { id, companyId: ctx.companyId, deletedAt: null },
    include: {
      warehouse: true,
      equipmentType: { select: { id: true, code: true, name: true } },
      asset: { select: { id: true, assetTag: true } },
      createdBy: { select: { id: true, fullName: true, email: true } },
      approvedBy: { select: { id: true, fullName: true, email: true } },
      lines: { orderBy: { id: "asc" } },
      visits: {
        include: {
          visit: { select: { id: true, visitDate: true, rawTechnicianName: true, statusCode: true, summary: true } },
        },
        orderBy: { visit: { visitDate: "asc" } },
      },
    },
  });

  if (
    !wo ||
    !hasPermission(ctx, "work_order.view", {
      companyId: wo.companyId,
      siteId: wo.warehouse.siteId,
      warehouseId: wo.warehouseId,
    })
  ) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Work order not found." } }, { status: 404 });
  }

  const canViewPrices = hasPermission(ctx, "prices.view", { companyId: ctx.companyId });
  const canApprove = hasPermission(ctx, "work_order.approve", {
    companyId: wo.companyId,
    siteId: wo.warehouse.siteId,
    warehouseId: wo.warehouseId,
  });

  return NextResponse.json({
    data: {
      ...wo,
      lines: wo.lines.map((l) => ({
        ...l,
        quantity: l.quantity !== null ? Number(l.quantity) : null,
        unitPrice: canViewPrices && l.unitPrice !== null ? Number(l.unitPrice) : null,
        lineTotal: canViewPrices && l.lineTotal !== null ? Number(l.lineTotal) : null,
        hasPrice: l.unitPrice !== null,
      })),
    },
    meta: { canViewPrices, canApprove, isCreator: wo.createdById === ctx.userId },
  });
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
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

  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: parsed.error.message } }, { status: 422 });
  }

  if (parsed.data.billingTypeCode && parsed.data.billingTypeCode !== wo.billingTypeCode && !parsed.data.billingOverrideReason) {
    return NextResponse.json(
      { error: { code: "REASON_REQUIRED", message: "A reason is required when overriding billing type." } },
      { status: 422 },
    );
  }

  const updated = await prisma.workOrder.update({
    where: { id: wo.id },
    data: {
      ...(parsed.data.statusCode ? { statusCode: parsed.data.statusCode } : {}),
      ...(parsed.data.billingTypeCode ? { billingTypeCode: parsed.data.billingTypeCode } : {}),
      ...(parsed.data.billingOverrideReason ? { billingOverrideReason: parsed.data.billingOverrideReason } : {}),
      ...(parsed.data.isUrgent !== undefined ? { isUrgent: parsed.data.isUrgent } : {}),
      ...(parsed.data.remarks !== undefined ? { remarks: parsed.data.remarks } : {}),
    },
  });

  await prisma.auditLog.create({
    data: {
      companyId: wo.companyId,
      warehouseId: wo.warehouseId,
      actorId: ctx.userId,
      action: "WORK_ORDER_UPDATED",
      entityType: "work_order",
      entityId: wo.id,
      oldValue: { statusCode: wo.statusCode, billingTypeCode: wo.billingTypeCode },
      newValue: parsed.data,
    },
  });

  return NextResponse.json({ data: updated });
}
