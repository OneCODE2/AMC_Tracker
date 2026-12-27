import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api";
import { hasPermission, relatedWarehouseScopeWhere, resolveAllowedScope } from "@/lib/authz";
import { prisma } from "@/lib/db";

/**
 * Dedicated Approvals Inbox endpoint.
 * Decoupled from GET /api/v1/work-orders so the Approvals module only fetches
 * the minimal columns needed for commercial review.
 */
export async function GET(req: Request) {
  const { ctx, error } = await requireAuth();
  if (error) return error;

  const url = new URL(req.url);
  const limitParam = Number(url.searchParams.get("limit") || "100");
  const limit = Number.isFinite(limitParam) ? Math.min(200, Math.max(1, Math.trunc(limitParam))) : 100;
  const cursor = url.searchParams.get("cursor") || undefined;

  const scope = resolveAllowedScope(ctx, "work_order.view");
  const canViewPrices = hasPermission(ctx, "prices.view", { companyId: ctx.companyId });

  const where = {
    companyId: ctx.companyId,
    deletedAt: null,
    billingTypeCode: "EXTRA_CHARGEABLE",
    statusCode: { in: ["AWAITING_APPROVAL", "REPAIRED_PENDING_APPROVAL"] },
    ...relatedWarehouseScopeWhere(scope),
  };

  const rows = await prisma.workOrder.findMany({
    where,
    select: {
      id: true,
      woNumber: true,
      reportedOn: true,
      statusCode: true,
      isUrgent: true,
      problemText: true,
      warehouse: { select: { id: true, code: true, displayName: true } },
      lines: {
        select: {
          id: true,
          unitPrice: true,
          lineTotal: canViewPrices,
        },
      },
    },
    orderBy: [{ isUrgent: "desc" }, { reportedOn: "desc" }, { id: "asc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });

  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? pageRows[pageRows.length - 1]?.id ?? null : null;

  return NextResponse.json({
    data: pageRows.map((wo) => ({
      id: wo.id,
      woNumber: wo.woNumber,
      reportedOn: wo.reportedOn,
      statusCode: wo.statusCode,
      isUrgent: wo.isUrgent,
      problemText: wo.problemText,
      warehouse: wo.warehouse,
      lines: wo.lines.map((l) => ({
        id: l.id,
        hasPrice: l.unitPrice !== null,
        lineTotal: canViewPrices && l.lineTotal !== null ? Number(l.lineTotal) : null,
      })),
    })),
    meta: { canViewPrices, count: pageRows.length, hasMore, nextCursor },
  });
}
