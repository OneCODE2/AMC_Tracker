import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContextFromCookie, hasPermission } from "@/lib/authz";

const idSchema = z.string().uuid();
const rejectSchema = z.object({ comment: z.string().trim().min(1).max(1000) });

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
  if (!wo) return NextResponse.json({ error: { code: "NOT_FOUND", message: "Work order not found." } }, { status: 404 });

  if (
    !hasPermission(ctx, "work_order.approve", {
      companyId: wo.companyId,
      siteId: wo.warehouse.siteId,
      warehouseId: wo.warehouseId,
    })
  ) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Approval permission required." } }, { status: 403 });
  }

  const parsed = rejectSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "REASON_REQUIRED", message: "A rejection comment is required." } },
      { status: 422 },
    );
  }

  const updated = await prisma.workOrder.update({
    where: { id: wo.id },
    data: {
      statusCode: "REJECTED",
      approvalComment: parsed.data.comment,
    },
  });

  await prisma.auditLog.create({
    data: {
      companyId: wo.companyId,
      warehouseId: wo.warehouseId,
      actorId: ctx.userId,
      action: "WORK_ORDER_REJECTED",
      entityType: "work_order",
      entityId: wo.id,
      newValue: { comment: parsed.data.comment },
    },
  });

  return NextResponse.json({ data: updated });
}
