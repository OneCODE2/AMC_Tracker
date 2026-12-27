import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContextFromCookie, hasPermission, resolveAllowedScope } from "@/lib/authz";

export async function GET() {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });
  if (!hasPermission(ctx, "report.view", { companyId: ctx.companyId })) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Permission report.view required." } }, { status: 403 });
  }

  const scope = resolveAllowedScope(ctx, "report.view");
  const canViewPrices = hasPermission(ctx, "prices.view", { companyId: ctx.companyId });
  const whWhere = scope.allInCompany
    ? { companyId: ctx.companyId, deletedAt: null }
    : {
        companyId: ctx.companyId,
        deletedAt: null,
        OR: [
          ...(scope.siteIds.length > 0 ? [{ siteId: { in: scope.siteIds } }] : []),
          ...(scope.warehouseIds.length > 0 ? [{ id: { in: scope.warehouseIds } }] : []),
        ],
      };

  const warehouses = await prisma.warehouse.findMany({
    where: whWhere,
    select: { id: true, code: true, displayName: true },
    orderBy: { code: "asc" },
  });
  const allowedIds = warehouses.map((w) => w.id);

  const [slots, workOrders, compliance] = await Promise.all([
    prisma.scheduleSlot.findMany({
      where: { companyId: ctx.companyId, warehouseId: { in: allowedIds } },
      select: { monthNo: true, slotMonth: true, statusCode: true, importedUnverified: true },
    }),
    prisma.workOrder.findMany({
      where: { companyId: ctx.companyId, warehouseId: { in: allowedIds }, deletedAt: null },
      include: { lines: true, warehouse: { select: { code: true } } },
    }),
    prisma.complianceItem.findMany({
      where: {
        companyId: ctx.companyId,
        deletedAt: null,
        OR: [{ warehouseId: null }, { warehouseId: { in: allowedIds } }],
      },
      select: { statusCode: true, filedOn: true, dueDate: true },
    }),
  ]);

  const totalSlots = slots.length;
  const doneSlots = slots.filter((s) => s.statusCode === "DONE").length;
  const openWo = workOrders.filter((w) => !["DONE", "VERIFIED", "REJECTED"].includes(w.statusCode)).length;
  const chargeableWo = workOrders.filter((w) => w.billingTypeCode === "EXTRA_CHARGEABLE").length;
  const coveredWo = workOrders.filter((w) => w.billingTypeCode === "COVERED_AMC").length;
  const approvedSpend = canViewPrices
    ? workOrders
        .filter((w) => w.approvedAt !== null)
        .reduce(
          (sum, w) =>
            sum +
            w.lines.reduce(
              (s, l) => s + (l.billingTypeCode === "EXTRA_CHARGEABLE" && l.lineTotal ? Number(l.lineTotal) : 0),
              0,
            ),
          0,
        )
    : null;

  // Group work orders by YYYY-MM
  const monthlyMap = new Map<
    string,
    { month: string; workOrders: number; chargeable: number; covered: number; approvedInr: number }
  >();
  for (const wo of workOrders) {
    const key = wo.reportedOn.toISOString().slice(0, 7);
    const curr = monthlyMap.get(key) ?? { month: key, workOrders: 0, chargeable: 0, covered: 0, approvedInr: 0 };
    curr.workOrders += 1;
    if (wo.billingTypeCode === "EXTRA_CHARGEABLE") curr.chargeable += 1;
    else curr.covered += 1;
    if (canViewPrices && wo.approvedAt) {
      curr.approvedInr += wo.lines.reduce(
        (s, l) => s + (l.billingTypeCode === "EXTRA_CHARGEABLE" && l.lineTotal ? Number(l.lineTotal) : 0),
        0,
      );
    }
    monthlyMap.set(key, curr);
  }

  return NextResponse.json({
    data: {
      warehouses,
      kpis: {
        warehouseCount: warehouses.length,
        totalSlots,
        doneSlots,
        visitCompliancePct: totalSlots > 0 ? Math.round((doneSlots / totalSlots) * 100) : 0,
        totalWorkOrders: workOrders.length,
        openWorkOrders: openWo,
        chargeableWorkOrders: chargeableWo,
        coveredWorkOrders: coveredWo,
        approvedSpendInr: approvedSpend,
        complianceTotal: compliance.length,
        complianceFiled: compliance.filter((c) => c.filedOn !== null).length,
      },
      monthly: Array.from(monthlyMap.values()).sort((a, b) => a.month.localeCompare(b.month)),
      canViewPrices,
    },
  });
}
