import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiError, isUuid, requireAuth } from "@/lib/api";
import { hasPermission } from "@/lib/authz";

const patchSchema = z.object({
  statusCode: z.enum(["OPEN", "AWAITING_APPROVAL", "REPAIRED_PENDING_APPROVAL", "IN_PROGRESS", "DONE", "VERIFIED"]).optional(),
  billingTypeCode: z.enum(["COVERED_AMC", "EXTRA_CHARGEABLE"]).optional(),
  billingOverrideReason: z.string().trim().max(500).optional(),
  isUrgent: z.boolean().optional(),
  remarks: z.string().trim().max(2000).optional(),
});

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { ctx, error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  if (!isUuid(id)) return apiError("NOT_FOUND", "Work order not found.", 404);

  const wo = await prisma.workOrder.findFirst({
    where: { id, companyId: ctx.companyId, deletedAt: null },
    select: {
      id: true,
      companyId: true,
      warehouseId: true,
      woNumber: true,
      reportedOn: true,
      statusCode: true,
      billingTypeCode: true,
      payerTypeCode: true,
      faultCode: true,
      actionCode: true,
      problemText: true,
      actionText: true,
      remarks: true,
      isUrgent: true,
      unregisteredOrExcluded: true,
      requiresApproval: true,
      billingOverrideReason: true,
      createdById: true,
      approvedAt: true,
      approvalComment: true,
      verifiedAt: true,
      isImported: true,
      isDemo: true,
      createdAt: true,
      updatedAt: true,
      warehouse: { select: { id: true, siteId: true, code: true, displayName: true } },
      equipmentType: { select: { id: true, code: true, name: true } },
      asset: { select: { id: true, assetTag: true } },
      createdBy: { select: { id: true, fullName: true, email: true } },
      approvedBy: { select: { id: true, fullName: true, email: true } },
      lines: {
        select: {
          id: true,
          description: true,
          uomCode: true,
          quantity: true,
          unitPrice: true,
          taxRatePct: true,
          lineTotal: true,
          billingTypeCode: true,
          rawSourcePartText: true,
        },
        orderBy: { id: "asc" },
      },
      visits: {
        select: {
          visitNote: true,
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
    return apiError("NOT_FOUND", "Work order not found.", 404);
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

  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError("VALIDATION_ERROR", parsed.error.message, 422);

  if (parsed.data.billingTypeCode && parsed.data.billingTypeCode !== wo.billingTypeCode && !parsed.data.billingOverrideReason) {
    return apiError("REASON_REQUIRED", "A reason is required when overriding billing type.", 422);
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
