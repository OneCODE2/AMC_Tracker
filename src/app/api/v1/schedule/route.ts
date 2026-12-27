import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContextFromCookie, resolveAllowedScope } from "@/lib/authz";

export async function GET() {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });

  const scope = resolveAllowedScope(ctx, "schedule.view");
  const warehouses = await prisma.warehouse.findMany({
    where: scope.allInCompany
      ? { companyId: ctx.companyId, deletedAt: null }
      : {
          companyId: ctx.companyId,
          deletedAt: null,
          OR: [
            ...(scope.siteIds.length > 0 ? [{ siteId: { in: scope.siteIds } }] : []),
            ...(scope.warehouseIds.length > 0 ? [{ id: { in: scope.warehouseIds } }] : []),
          ],
        },
    include: {
      occupancies: { where: { endDate: null }, take: 1, orderBy: { startDate: "desc" } },
      scheduleSlots: {
        include: {
          visits: {
            where: { deletedAt: null, statusCode: "SUBMITTED" },
            select: { id: true, visitDate: true },
          },
        },
        orderBy: { monthNo: "asc" },
      },
    },
    orderBy: { code: "asc" },
  });

  const contract = await prisma.amcContract.findFirst({
    where: { companyId: ctx.companyId, deletedAt: null },
    include: { vendor: { select: { name: true } } },
    orderBy: { startDate: "desc" },
  });

  const rows = warehouses.map((w) => {
    const doneCount = w.scheduleSlots.filter((s) => s.statusCode === "DONE").length;
    const verifiedDoneCount = w.scheduleSlots.filter((s) => s.statusCode === "DONE" && s.visits.length > 0).length;
    return {
      warehouseId: w.id,
      code: w.code,
      displayName: w.displayName,
      occupant: w.occupancies[0]?.occupantName ?? "",
      doneCount,
      verifiedDoneCount,
      slots: w.scheduleSlots.map((s) => ({
        id: s.id,
        monthNo: s.monthNo,
        slotMonth: s.slotMonth,
        statusCode: s.statusCode,
        importedUnverified: s.importedUnverified,
        rawSourceStatus: s.rawSourceStatus,
        submittedVisitCount: s.visits.length,
      })),
    };
  });

  const summary = {
    totalSlots: rows.reduce((s, r) => s + r.slots.length, 0),
    doneSlots: rows.reduce((s, r) => s + r.doneCount, 0),
    verifiedDoneSlots: rows.reduce((s, r) => s + r.verifiedDoneCount, 0),
    unverifiedImportedDone: rows.reduce((s, r) => s + (r.doneCount - r.verifiedDoneCount), 0),
  };

  return NextResponse.json({ data: { contract, rows, summary } });
}
