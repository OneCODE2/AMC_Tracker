import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContextFromCookie, hasPermission } from "@/lib/authz";

const idSchema = z.string().uuid();

export async function POST(_req: Request, context: { params: Promise<{ id: string }> }) {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });

  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Warehouse not found." } }, { status: 404 });
  }

  const warehouse = await prisma.warehouse.findFirst({ where: { id, deletedAt: null } });
  if (!warehouse) return NextResponse.json({ error: { code: "NOT_FOUND", message: "Warehouse not found." } }, { status: 404 });

  if (
    !hasPermission(ctx, "equipment_list.publish", {
      companyId: warehouse.companyId,
      siteId: warehouse.siteId,
      warehouseId: warehouse.id,
    })
  ) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Warehouse not found." } }, { status: 404 });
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

  if (!published) {
    return NextResponse.json({ error: { code: "NO_DRAFT", message: "No draft version to publish." } }, { status: 400 });
  }

  return NextResponse.json({ data: published });
}
