import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContextFromCookie, hasPermission } from "@/lib/authz";
import { linkVisitSchema } from "@/modules/work-orders/service";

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

  const parsed = linkVisitSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: parsed.error.message } }, { status: 422 });
  }

  const visit = await prisma.visit.findFirst({
    where: { id: parsed.data.visitId, warehouseId: wo.warehouseId, deletedAt: null },
  });
  if (!visit) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Visit not found for this warehouse." } }, { status: 404 });
  }

  const link = await prisma.workOrderVisit.upsert({
    where: { workOrderId_visitId: { workOrderId: wo.id, visitId: visit.id } },
    update: { visitNote: parsed.data.visitNote ?? null },
    create: { workOrderId: wo.id, visitId: visit.id, visitNote: parsed.data.visitNote ?? null },
  });

  return NextResponse.json({ data: link }, { status: 201 });
}
