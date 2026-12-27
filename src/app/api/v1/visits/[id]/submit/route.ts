import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContextFromCookie, hasPermission } from "@/lib/authz";

const idSchema = z.string().uuid();

/**
 * Submitting a visit marks the linked ScheduleSlot DONE and clears `importedUnverified`.
 */
export async function POST(_req: Request, context: { params: Promise<{ id: string }> }) {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });

  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Visit not found." } }, { status: 404 });
  }

  const visit = await prisma.visit.findFirst({
    where: { id, companyId: ctx.companyId, deletedAt: null },
    include: { warehouse: true },
  });
  if (
    !visit ||
    !hasPermission(ctx, "visit.record", {
      companyId: visit.companyId,
      siteId: visit.warehouse.siteId,
      warehouseId: visit.warehouseId,
    })
  ) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Visit not found." } }, { status: 404 });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const now = new Date();
    const submitted = await tx.visit.update({
      where: { id: visit.id },
      data: { statusCode: "SUBMITTED", signedAt: now },
    });

    if (visit.scheduleSlotId) {
      await tx.scheduleSlot.update({
        where: { id: visit.scheduleSlotId },
        data: { statusCode: "DONE", importedUnverified: false },
      });
    }

    await tx.auditLog.create({
      data: {
        companyId: visit.companyId,
        warehouseId: visit.warehouseId,
        actorId: ctx.userId,
        action: "VISIT_SUBMITTED",
        entityType: "visit",
        entityId: visit.id,
        newValue: { statusCode: "SUBMITTED", scheduleSlotId: visit.scheduleSlotId },
      },
    });

    return submitted;
  });

  return NextResponse.json({ data: updated });
}
