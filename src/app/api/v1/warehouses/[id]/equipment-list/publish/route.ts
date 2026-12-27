import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { apiError, isUuid, requireAuth } from "@/lib/api";
import { hasPermission } from "@/lib/authz";

export async function POST(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { ctx, error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  if (!isUuid(id)) return apiError("NOT_FOUND", "Warehouse not found.", 404);

  const warehouse = await prisma.warehouse.findFirst({ where: { id, deletedAt: null } });
  if (
    !warehouse ||
    !hasPermission(ctx, "equipment_list.publish", {
      companyId: warehouse.companyId,
      siteId: warehouse.siteId,
      warehouseId: warehouse.id,
    })
  ) {
    return apiError("NOT_FOUND", "Warehouse not found.", 404);
  }

  const published = await prisma.$transaction(async (tx) => {
    const draft = await tx.equipmentListVersion.findFirst({
      where: { warehouseId: warehouse.id, status: "DRAFT", deletedAt: null },
      orderBy: { versionNo: "desc" },
    });
    if (!draft) return null;

    await tx.equipmentListVersion.updateMany({
      where: { warehouseId: warehouse.id, status: "PUBLISHED", deletedAt: null },
      data: { status: "ARCHIVED" },
    });

    const now = new Date();
    const updated = await tx.equipmentListVersion.update({
      where: { id: draft.id },
      data: { status: "PUBLISHED", approvedById: ctx.userId, approvedAt: now },
    });

    await tx.auditLog.create({
      data: {
        companyId: warehouse.companyId,
        warehouseId: warehouse.id,
        actorId: ctx.userId,
        action: "EQUIPMENT_LIST_PUBLISHED",
        entityType: "equipment_list_version",
        entityId: updated.id,
        newValue: { versionNo: updated.versionNo, approvedAt: now.toISOString() },
      },
    });

    return updated;
  });

  if (!published) return apiError("NO_DRAFT", "No draft version to publish.", 400);

  return NextResponse.json({ data: published });
}
