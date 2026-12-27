import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContextFromCookie, hasPermission } from "@/lib/authz";

const idSchema = z.string().uuid();
const patchAssetSchema = z.object({
  sharingVerificationStatus: z.enum(["SINGLE", "UNCONFIRMED", "CONFIRMED"]).optional(),
  servedWarehouseIds: z.array(z.string().uuid()).min(1).optional(),
  serialNumber: z.string().trim().max(120).nullable().optional(),
  conditionCode: z.string().trim().max(40).optional(),
  capacity: z.string().trim().max(160).nullable().optional(),
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });

  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Asset not found." } }, { status: 404 });
  }

  const asset = await prisma.asset.findFirst({
    where: { id, companyId: ctx.companyId, deletedAt: null },
    include: { homeWarehouse: true },
  });
  if (!asset) return NextResponse.json({ error: { code: "NOT_FOUND", message: "Asset not found." } }, { status: 404 });

  // Editing requires rights on its HOME warehouse
  if (
    !hasPermission(ctx, "asset.manage", {
      companyId: asset.companyId,
      siteId: asset.homeWarehouse.siteId,
      warehouseId: asset.homeWarehouseId,
    })
  ) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Asset not found." } }, { status: 404 });
  }

  const parsed = patchAssetSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: parsed.error.message } }, { status: 400 });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.asset.update({
      where: { id: asset.id },
      data: {
        ...(parsed.data.sharingVerificationStatus ? { sharingVerificationStatus: parsed.data.sharingVerificationStatus } : {}),
        ...(parsed.data.serialNumber !== undefined ? { serialNumber: parsed.data.serialNumber } : {}),
        ...(parsed.data.conditionCode ? { conditionCode: parsed.data.conditionCode } : {}),
        ...(parsed.data.capacity !== undefined ? { capacity: parsed.data.capacity } : {}),
      },
    });

    if (parsed.data.servedWarehouseIds) {
      const uniqueIds = Array.from(new Set([asset.homeWarehouseId, ...parsed.data.servedWarehouseIds]));
      await tx.assetWarehouse.deleteMany({ where: { assetId: asset.id } });
      await tx.assetWarehouse.createMany({
        data: uniqueIds.map((whId) => ({
          assetId: asset.id,
          warehouseId: whId,
          isHome: whId === asset.homeWarehouseId,
        })),
      });
    }

    // Resolving pump sharing flag when confirmed
    if (parsed.data.sharingVerificationStatus === "CONFIRMED") {
      await tx.dataQualityFlag.updateMany({
        where: { companyId: asset.companyId, entityType: "asset", entityId: asset.id, status: "OPEN" },
        data: { status: "RESOLVED", resolvedById: ctx.userId, resolvedAt: new Date() },
      });
    }

    await tx.auditLog.create({
      data: {
        companyId: asset.companyId,
        warehouseId: asset.homeWarehouseId,
        actorId: ctx.userId,
        action: "ASSET_UPDATED",
        entityType: "asset",
        entityId: asset.id,
        oldValue: { sharingVerificationStatus: asset.sharingVerificationStatus },
        newValue: parsed.data,
      },
    });

    return next;
  });

  return NextResponse.json({ data: updated });
}
