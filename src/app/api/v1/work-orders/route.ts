import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { apiError, requireAuth } from "@/lib/api";
import { hasPermission, relatedWarehouseScopeWhere, resolveAllowedScope } from "@/lib/authz";
import { computeLineTotal, createWorkOrderSchema } from "@/modules/work-orders/service";

export async function GET(req: Request) {
  const { ctx, error } = await requireAuth();
  if (error) return error;

  const url = new URL(req.url);
  const statusFilter = url.searchParams.get("status");
  const billingFilter = url.searchParams.get("billingType");
  const approvalsOnly = url.searchParams.get("approvalsOnly") === "true";
  const limitParam = Number(url.searchParams.get("limit") || "100");
  const limit = Number.isFinite(limitParam) ? Math.min(200, Math.max(1, Math.trunc(limitParam))) : 100;
  const cursor = url.searchParams.get("cursor") || undefined;

  const scope = resolveAllowedScope(ctx, "work_order.view");
  const canViewPrices = hasPermission(ctx, "prices.view", { companyId: ctx.companyId });

  const workOrders = await prisma.workOrder.findMany({
    where: {
      companyId: ctx.companyId,
      deletedAt: null,
      ...(statusFilter ? { statusCode: statusFilter } : {}),
      ...(billingFilter ? { billingTypeCode: billingFilter } : {}),
      ...(approvalsOnly
        ? {
            billingTypeCode: "EXTRA_CHARGEABLE",
            statusCode: { in: ["AWAITING_APPROVAL", "REPAIRED_PENDING_APPROVAL"] },
          }
        : {}),
      ...relatedWarehouseScopeWhere(scope),
    },
    select: {
      id: true,
      woNumber: true,
      reportedOn: true,
      statusCode: true,
      billingTypeCode: true,
      payerTypeCode: true,
      isUrgent: true,
      isImported: true,
      problemText: true,
      actionText: true,
      unregisteredOrExcluded: true,
      createdAt: true,
      warehouse: { select: { id: true, code: true, displayName: true } },
      equipmentType: { select: { id: true, code: true, name: true } },
      createdBy: { select: { id: true, fullName: true } },
      approvedBy: { select: { id: true, fullName: true } },
      lines: {
        select: {
          id: true,
          description: true,
          uomCode: true,
          quantity: true,
          unitPrice: true,
          lineTotal: true,
          billingTypeCode: true,
        },
      },
      visits: {
        select: {
          visit: { select: { id: true, visitDate: true, statusCode: true } },
        },
      },
    },
    orderBy: [{ reportedOn: "desc" }, { createdAt: "desc" }, { id: "asc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });

  const hasMore = workOrders.length > limit;
  const pageRows = hasMore ? workOrders.slice(0, limit) : workOrders;
  const nextCursor = hasMore ? pageRows[pageRows.length - 1]?.id ?? null : null;

  return NextResponse.json({
    data: pageRows.map((wo) => ({
      ...wo,
      lines: wo.lines.map((l) => ({
        ...l,
        unitPrice: canViewPrices && l.unitPrice !== null ? Number(l.unitPrice) : null,
        lineTotal: canViewPrices && l.lineTotal !== null ? Number(l.lineTotal) : null,
        quantity: l.quantity !== null ? Number(l.quantity) : null,
        hasPrice: l.unitPrice !== null,
      })),
    })),
    meta: { canViewPrices, total: pageRows.length, hasMore, nextCursor },
  });
}

export async function POST(req: Request) {
  const { ctx, error } = await requireAuth();
  if (error) return error;

  const parsed = createWorkOrderSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid work order.", 422);
  }

  const [wh, settings, count] = await Promise.all([
    prisma.warehouse.findFirst({
      where: { id: parsed.data.warehouseId, companyId: ctx.companyId, deletedAt: null },
    }),
    prisma.companySettings.findUnique({
      where: { companyId: ctx.companyId },
      select: { requireApprovalForChargeable: true },
    }),
    prisma.workOrder.count({ where: { companyId: ctx.companyId } }),
  ]);
  if (!wh || !hasPermission(ctx, "work_order.create", { companyId: ctx.companyId, siteId: wh.siteId, warehouseId: wh.id })) {
    return apiError("NOT_FOUND", "Warehouse not found.", 404);
  }

  const requiresApproval =
    parsed.data.billingTypeCode === "EXTRA_CHARGEABLE" &&
    (settings?.requireApprovalForChargeable ?? true);

  const woNumber = `WO-${String(count + 1).padStart(4, "0")}-${Date.now().toString().slice(-4)}`;

  const created = await prisma.$transaction(async (tx) => {
    const wo = await tx.workOrder.create({
      data: {
        companyId: ctx.companyId,
        warehouseId: wh.id,
        equipmentTypeId: parsed.data.equipmentTypeId ?? null,
        listLineId: parsed.data.listLineId ?? null,
        assetId: parsed.data.assetId ?? null,
        woNumber,
        reportedOn: new Date(`${parsed.data.reportedOn}T00:00:00.000Z`),
        statusCode: requiresApproval ? "AWAITING_APPROVAL" : "OPEN",
        billingTypeCode: parsed.data.billingTypeCode,
        payerTypeCode: parsed.data.payerTypeCode,
        faultCode: parsed.data.faultCode ?? null,
        actionCode: parsed.data.actionCode ?? null,
        problemText: parsed.data.problemText ?? null,
        actionText: parsed.data.actionText ?? null,
        remarks: parsed.data.remarks ?? null,
        isUrgent: parsed.data.isUrgent,
        unregisteredOrExcluded: parsed.data.unregisteredOrExcluded,
        requiresApproval,
        billingOverrideReason: parsed.data.billingOverrideReason ?? null,
        createdById: ctx.userId,
      },
    });

    // Initial line MAY have null unitPrice/quantity at fault logging (AT-8!)
    if (parsed.data.initialLine) {
      const qty = parsed.data.initialLine.quantity ?? null;
      const price = parsed.data.initialLine.unitPrice ?? null;
      const total = computeLineTotal(qty, price);
      await tx.workOrderLine.create({
        data: {
          workOrderId: wo.id,
          description: parsed.data.initialLine.description,
          quantity: qty,
          unitPrice: price,
          lineTotal: total,
          billingTypeCode: parsed.data.initialLine.billingTypeCode ?? parsed.data.billingTypeCode,
        },
      });
    }

    await tx.auditLog.create({
      data: {
        companyId: ctx.companyId,
        warehouseId: wh.id,
        actorId: ctx.userId,
        action: "WORK_ORDER_CREATED",
        entityType: "work_order",
        entityId: wo.id,
        newValue: { woNumber, billingTypeCode: wo.billingTypeCode, isUrgent: wo.isUrgent },
      },
    });

    return wo;
  });

  return NextResponse.json({ data: created }, { status: 201 });
}
