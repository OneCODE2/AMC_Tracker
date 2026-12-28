import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiError, requireAuth } from "@/lib/api";
import { hasPermission, isScopeEmpty, resolveAllowedScope } from "@/lib/authz";

const createAssetSchema = z.object({
  equipmentTypeId: z.string().uuid(),
  homeWarehouseId: z.string().uuid(),
  servedWarehouseIds: z.array(z.string().uuid()).optional(),
  assetTag: z.string().trim().min(2).max(80),
  serialNumber: z.string().trim().max(120).nullable().optional(),
  make: z.string().trim().max(120).nullable().optional(),
  model: z.string().trim().max(120).nullable().optional(),
  capacity: z.string().trim().max(160).nullable().optional(),
  locationInBuilding: z.string().trim().max(200).nullable().optional(),
  conditionCode: z.string().trim().max(40).default("GOOD"),
  sharingVerificationStatus: z.enum(["SINGLE", "UNCONFIRMED", "CONFIRMED"]).optional(),
});

export async function GET(req: Request) {
  const { ctx, error } = await requireAuth();
  if (error) return error;

  const scope = resolveAllowedScope(ctx, "asset.view");
  if (isScopeEmpty(scope)) return NextResponse.json({ data: [], meta: { total: 0, hasMore: false, nextCursor: null } });

  const url = new URL(req.url);
  const limitParam = Number(url.searchParams.get("limit") || "100");
  const limit = Number.isFinite(limitParam) ? Math.min(200, Math.max(1, Math.trunc(limitParam))) : 100;
  const cursor = url.searchParams.get("cursor") || undefined;

  const assets = await prisma.asset.findMany({
    where: {
      companyId: ctx.companyId,
      deletedAt: null,
      ...(scope.allInCompany
        ? {}
        : {
            OR: [
              ...(scope.siteIds.length > 0 ? [{ homeWarehouse: { siteId: { in: scope.siteIds } } }] : []),
              ...(scope.warehouseIds.length > 0
                ? [
                    { homeWarehouseId: { in: scope.warehouseIds } },
                    { servedByLinks: { some: { warehouseId: { in: scope.warehouseIds } } } },
                  ]
                : []),
            ],
          }),
    },
    select: {
      id: true,
      assetTag: true,
      serialNumber: true,
      make: true,
      model: true,
      capacity: true,
      locationInBuilding: true,
      conditionCode: true,
      sharingVerificationStatus: true,
      isDemo: true,
      equipmentType: { select: { id: true, code: true, name: true } },
      homeWarehouse: { select: { id: true, code: true, displayName: true } },
      servedByLinks: {
        select: {
          isHome: true,
          warehouse: { select: { id: true, code: true } },
        },
      },
    },
    orderBy: [{ assetTag: "asc" }, { id: "asc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });

  const hasMore = assets.length > limit;
  const pageRows = hasMore ? assets.slice(0, limit) : assets;
  const nextCursor = hasMore ? pageRows[pageRows.length - 1]?.id ?? null : null;

  return NextResponse.json({
    data: pageRows,
    meta: { total: pageRows.length, hasMore, nextCursor },
  });
}

export async function POST(req: Request) {
  const { ctx, error } = await requireAuth();
  if (error) return error;

  const parsed = createAssetSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError("VALIDATION_ERROR", parsed.error.message, 400);

  const homeWh = await prisma.warehouse.findFirst({
    where: { id: parsed.data.homeWarehouseId, companyId: ctx.companyId, deletedAt: null },
  });
  if (!homeWh || !hasPermission(ctx, "asset.manage", { companyId: ctx.companyId, siteId: homeWh.siteId, warehouseId: homeWh.id })) {
    return apiError("NOT_FOUND", "Warehouse not found.", 404);
  }

  const servedIds = Array.from(new Set([homeWh.id, ...(parsed.data.servedWarehouseIds ?? [])]));
  const sharingStatus = parsed.data.sharingVerificationStatus ?? (servedIds.length > 1 ? "UNCONFIRMED" : "SINGLE");

  const asset = await prisma.$transaction(async (tx) => {
    const created = await tx.asset.create({
      data: {
        companyId: ctx.companyId,
        equipmentTypeId: parsed.data.equipmentTypeId,
        homeWarehouseId: homeWh.id,
        assetTag: parsed.data.assetTag,
        serialNumber: parsed.data.serialNumber ?? null,
        make: parsed.data.make ?? null,
        model: parsed.data.model ?? null,
        capacity: parsed.data.capacity ?? null,
        locationInBuilding: parsed.data.locationInBuilding ?? null,
        conditionCode: parsed.data.conditionCode,
        sharingVerificationStatus: sharingStatus,
      },
    });

    await tx.assetWarehouse.createMany({
      data: servedIds.map((whId) => ({
        assetId: created.id,
        warehouseId: whId,
        isHome: whId === homeWh.id,
      })),
    });

    await tx.auditLog.create({
      data: {
        companyId: ctx.companyId,
        warehouseId: homeWh.id,
        actorId: ctx.userId,
        action: "ASSET_CREATED",
        entityType: "asset",
        entityId: created.id,
        newValue: { assetTag: created.assetTag, servedCount: servedIds.length },
      },
    });

    return created;
  });

  return NextResponse.json({ data: asset }, { status: 201 });
}
