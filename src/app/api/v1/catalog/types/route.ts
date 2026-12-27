import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContextFromCookie, hasPermission } from "@/lib/authz";
import { normalizeCatalogName, slugifyCode } from "@/lib/excel/sanitize";

const createTypeSchema = z.object({
  categoryId: z.string().uuid(),
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(60).optional(),
  parentId: z.string().uuid().nullable().optional(),
  ownerWarehouseId: z.string().uuid().nullable().optional(),
  isTrackableAsset: z.boolean().default(false),
});

export async function GET(req: Request) {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });
  if (!hasPermission(ctx, "catalog.view", { companyId: ctx.companyId })) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Forbidden." } }, { status: 403 });
  }

  const url = new URL(req.url);
  const warehouseId = url.searchParams.get("warehouseId");

  // Local types carry ownerWarehouseId and stay hidden elsewhere!
  const types = await prisma.equipmentType.findMany({
    where: {
      companyId: ctx.companyId,
      deletedAt: null,
      ...(warehouseId
        ? { OR: [{ ownerWarehouseId: null }, { ownerWarehouseId: warehouseId }] }
        : {}),
    },
    include: {
      category: { select: { id: true, code: true, name: true } },
      parent: { select: { id: true, name: true } },
      ownerWarehouse: { select: { id: true, code: true } },
    },
    orderBy: [{ category: { sortOrder: "asc" } }, { name: "asc" }],
  });

  return NextResponse.json({ data: types });
}

export async function POST(req: Request) {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });
  if (!hasPermission(ctx, "catalog.manage", { companyId: ctx.companyId })) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Permission catalog.manage required." } }, { status: 403 });
  }

  const parsed = createTypeSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: parsed.error.message } }, { status: 400 });
  }

  const normName = normalizeCatalogName(parsed.data.name);
  const dup = await prisma.equipmentType.findFirst({
    where: { categoryId: parsed.data.categoryId, normalisedName: normName, deletedAt: null },
  });
  if (dup) {
    return NextResponse.json(
      { error: { code: "DUPLICATE_TYPE", message: `Equipment type "${parsed.data.name}" already exists in this category.` } },
      { status: 409 },
    );
  }

  const created = await prisma.equipmentType.create({
    data: {
      companyId: ctx.companyId,
      categoryId: parsed.data.categoryId,
      parentId: parsed.data.parentId ?? null,
      ownerWarehouseId: parsed.data.ownerWarehouseId ?? null,
      code: parsed.data.code ? slugifyCode(parsed.data.code) : slugifyCode(parsed.data.name),
      name: parsed.data.name,
      normalisedName: normName,
      isTrackableAsset: parsed.data.isTrackableAsset,
    },
    include: {
      category: { select: { id: true, code: true, name: true } },
      ownerWarehouse: { select: { id: true, code: true } },
    },
  });

  await prisma.auditLog.create({
    data: {
      companyId: ctx.companyId,
      warehouseId: created.ownerWarehouseId,
      actorId: ctx.userId,
      action: "EQUIPMENT_TYPE_CREATED",
      entityType: "equipment_type",
      entityId: created.id,
      newValue: { name: created.name, code: created.code, ownerWarehouseId: created.ownerWarehouseId },
    },
  });

  return NextResponse.json({ data: created }, { status: 201 });
}
