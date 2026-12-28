import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiError, requireAuth } from "@/lib/api";
import { hasPermission, relatedWarehouseScopeWhere, resolveAllowedScope } from "@/lib/authz";

const createVisitSchema = z.object({
  warehouseId: z.string().uuid(),
  scheduleSlotId: z.string().uuid().nullable().optional(),
  visitDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Visit date is required (YYYY-MM-DD)."),
  technicianName: z.string().trim().min(1).max(120),
  summary: z.string().trim().max(2000).optional(),
  signedByName: z.string().trim().max(120).optional(),
});

export async function GET(req: Request) {
  const { ctx, error } = await requireAuth();
  if (error) return error;

  const url = new URL(req.url);
  const warehouseIdFilter = url.searchParams.get("warehouseId");
  const limitParam = Number(url.searchParams.get("limit") || "100");
  const limit = Number.isFinite(limitParam) ? Math.min(200, Math.max(1, Math.trunc(limitParam))) : 100;
  const cursor = url.searchParams.get("cursor") || undefined;
  const scope = resolveAllowedScope(ctx, "visit.view");

  const visits = await prisma.visit.findMany({
    where: {
      companyId: ctx.companyId,
      deletedAt: null,
      ...(warehouseIdFilter ? { warehouseId: warehouseIdFilter } : {}),
      ...relatedWarehouseScopeWhere(scope),
    },
    select: {
      id: true,
      visitDate: true,
      statusCode: true,
      rawTechnicianName: true,
      summary: true,
      signedByName: true,
      signedAt: true,
      isImported: true,
      isDemo: true,
      createdAt: true,
      warehouse: { select: { id: true, code: true, displayName: true } },
      scheduleSlot: { select: { id: true, monthNo: true, slotMonth: true, statusCode: true } },
      technician: { select: { id: true, fullName: true } },
      _count: { select: { workOrders: true } },
    },
    orderBy: [{ visitDate: "desc" }, { createdAt: "desc" }, { id: "asc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });

  const hasMore = visits.length > limit;
  const pageRows = hasMore ? visits.slice(0, limit) : visits;
  const nextCursor = hasMore ? pageRows[pageRows.length - 1]?.id ?? null : null;

  return NextResponse.json({
    data: pageRows,
    meta: { total: pageRows.length, hasMore, nextCursor },
  });
}

export async function POST(req: Request) {
  const { ctx, error } = await requireAuth();
  if (error) return error;

  const parsed = createVisitSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid visit payload.", 422);
  }

  const wh = await prisma.warehouse.findFirst({
    where: { id: parsed.data.warehouseId, companyId: ctx.companyId, deletedAt: null },
  });
  if (!wh || !hasPermission(ctx, "visit.record", { companyId: ctx.companyId, siteId: wh.siteId, warehouseId: wh.id })) {
    return apiError("NOT_FOUND", "Warehouse not found.", 404);
  }

  const visit = await prisma.visit.create({
    data: {
      companyId: ctx.companyId,
      warehouseId: wh.id,
      scheduleSlotId: parsed.data.scheduleSlotId ?? null,
      visitDate: new Date(`${parsed.data.visitDate}T00:00:00.000Z`),
      technicianId: ctx.userId,
      rawTechnicianName: parsed.data.technicianName,
      statusCode: "DRAFT",
      summary: parsed.data.summary ?? null,
      signedByName: parsed.data.signedByName ?? null,
    },
    include: {
      warehouse: { select: { id: true, code: true } },
      scheduleSlot: { select: { id: true, monthNo: true, statusCode: true } },
    },
  });

  await prisma.auditLog.create({
    data: {
      companyId: ctx.companyId,
      warehouseId: wh.id,
      actorId: ctx.userId,
      action: "VISIT_CREATED",
      entityType: "visit",
      entityId: visit.id,
      newValue: { visitDate: parsed.data.visitDate, technicianName: parsed.data.technicianName },
    },
  });

  return NextResponse.json({ data: visit }, { status: 201 });
}
