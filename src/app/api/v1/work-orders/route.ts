import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContextFromCookie, hasPermission, resolveAllowedScope } from "@/lib/authz";
import { createWorkOrderSchema } from "@/modules/work-orders/service";

export async function GET(req: Request) {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });

  const url = new URL(req.url);
  const statusFilter = url.searchParams.get("status");
  const billingFilter = url.searchParams.get("billingType");
  const approvalsOnly = url.searchParams.get("approvalsOnly") === "true";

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
      ...(scope.allInCompany
        ? {}
        : {
            OR: [
              ...(scope.siteIds.length > 0 ? [{ warehouse: { siteId: { in: scope.siteIds } } }] : []),
              ...(scope.warehouseIds.length > 0 ? [{ warehouseId: { in: scope.warehouseIds } }] : []),
            ],
          }),
    },
    include: {
      warehouse: { select: { id: true, code: true, displayName: true } },
      equipmentType: { select: { id: true, code: true, name: true } },
      createdBy: { select: { id: true, fullName: true } },
      approvedBy: { select: { id: true, fullName: true } },
      lines: true,
      visits: { include: { visit: { select: { id: true, visitDate: true, statusCode: true } } } },
    },
    orderBy: [{ reportedOn: "desc" }, { createdAt: "desc" }],
  });

  return NextResponse.json({
    data: workOrders.map((wo) => ({
      ...wo,
      lines: wo.lines.map((l) => ({
        ...l,
        unitPrice: canViewPrices && l.unitPrice !== null ? Number(l.unitPrice) : null,
        lineTotal: canViewPrices && l.lineTotal !== null ? Number(l.lineTotal) : null,
        quantity: l.quantity !== null ? Number(l.quantity) : null,
        hasPrice: l.unitPrice !== null,
      })),
    })),
    meta: { canViewPrices, total: workOrders.length },
  });
}

export async function POST(req: Request) {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });

  const parsed = createWorkOrderSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message ?? "Invalid work order." } },
      { status: 422 },
    );
  }

  const wh = await prisma.warehouse.findFirst({
    where: { id: parsed.data.warehouseId, companyId: ctx.companyId, deletedAt: null },
  });
  if (!wh || !hasPermission(ctx, "work_order.create", { companyId: ctx.companyId, siteId: wh.siteId, warehouseId: wh.id })) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Warehouse not found." } }, { status: 404 });
  }

  const settings = await prisma.companySettings.findUnique({ where: { companyId: ctx.companyId } });
  const requiresApproval =
    parsed.data.billingTypeCode === "EXTRA_CHARGEABLE" &&
    (settings?.requireApprovalForChargeable ?? true);

  const count = await prisma.workOrder.count({ where: { companyId: ctx.companyId } });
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
      const total = qty !== null && price !== null ? Number((qty * price).toFixed(2)) : null;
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
