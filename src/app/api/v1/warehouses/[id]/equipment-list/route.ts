import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertWarehouseAccess, AuthorizationError, getAuthContextFromCookie, hasPermission } from "@/lib/authz";
import { buildChecklistFromLines, equipmentLineInputSchema } from "@/modules/equipment-lists/service";

const idSchema = z.string().uuid();
const saveDraftSchema = z.object({
  changeReason: z.string().trim().max(500).optional(),
  lines: z.array(equipmentLineInputSchema).min(1),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });

  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Warehouse not found." } }, { status: 404 });
  }

  const warehouse = await prisma.warehouse.findFirst({ where: { id, deletedAt: null } });
  if (!warehouse) return NextResponse.json({ error: { code: "NOT_FOUND", message: "Warehouse not found." } }, { status: 404 });

  try {
    assertWarehouseAccess(ctx, "equipment_list.view", {
      companyId: warehouse.companyId,
      siteId: warehouse.siteId,
      warehouseId: warehouse.id,
    });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: { code: "NOT_FOUND", message: "Warehouse not found." } }, { status: 404 });
    }
    throw err;
  }

  const url = new URL(req.url);
  const versionParam = url.searchParams.get("version");

  const versions = await prisma.equipmentListVersion.findMany({
    where: { warehouseId: warehouse.id, deletedAt: null },
    select: { id: true, versionNo: true, status: true, effectiveFrom: true, changeReason: true, approvedAt: true },
    orderBy: { versionNo: "desc" },
  });

  const targetMeta = versionParam
    ? versions.find((v) => v.versionNo === Number(versionParam))
    : versions.find((v) => v.status === "DRAFT") ?? versions.find((v) => v.status === "PUBLISHED") ?? versions[0];

  const activeVersion = targetMeta
    ? await prisma.equipmentListVersion.findUnique({
        where: { id: targetMeta.id },
        include: {
          lines: {
            include: {
              equipmentType: {
                include: { category: { select: { name: true } } },
              },
            },
            orderBy: [{ equipmentType: { name: "asc" } }, { variant: "asc" }],
          },
        },
      })
    : null;

  const formattedLines = (activeVersion?.lines ?? []).map((l) => ({
    id: l.id,
    equipmentTypeId: l.equipmentTypeId,
    typeCode: l.equipmentType.code,
    typeName: l.equipmentType.name,
    categoryName: l.equipmentType.category.name,
    isLocal: Boolean(l.equipmentType.ownerWarehouseId),
    variant: l.variant,
    presence: l.presence,
    quantity: l.quantity,
    notes: l.notes,
    rawSourceValue: l.rawSourceValue,
  }));

  return NextResponse.json({
    data: {
      warehouse: { id: warehouse.id, code: warehouse.code, displayName: warehouse.displayName },
      versions,
      activeVersion: activeVersion
        ? {
            id: activeVersion.id,
            versionNo: activeVersion.versionNo,
            status: activeVersion.status,
            effectiveFrom: activeVersion.effectiveFrom,
            changeReason: activeVersion.changeReason,
            lines: formattedLines,
            checklistPreview: buildChecklistFromLines(formattedLines),
          }
        : null,
    },
  });
}

export async function PUT(req: Request, context: { params: Promise<{ id: string }> }) {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });

  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Warehouse not found." } }, { status: 404 });
  }

  const warehouse = await prisma.warehouse.findFirst({ where: { id, deletedAt: null } });
  if (!warehouse) return NextResponse.json({ error: { code: "NOT_FOUND", message: "Warehouse not found." } }, { status: 404 });

  if (
    !hasPermission(ctx, "equipment_list.edit", {
      companyId: warehouse.companyId,
      siteId: warehouse.siteId,
      warehouseId: warehouse.id,
    })
  ) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Warehouse not found." } }, { status: 404 });
  }

  const parsed = saveDraftSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message ?? "Invalid lines." } },
      { status: 422 },
    );
  }

  const result = await prisma.$transaction(async (tx) => {
    let draft = await tx.equipmentListVersion.findFirst({
      where: { warehouseId: warehouse.id, status: "DRAFT", deletedAt: null },
      orderBy: { versionNo: "desc" },
    });

    if (!draft) {
      const latest = await tx.equipmentListVersion.findFirst({
        where: { warehouseId: warehouse.id },
        orderBy: { versionNo: "desc" },
      });
      draft = await tx.equipmentListVersion.create({
        data: {
          companyId: warehouse.companyId,
          warehouseId: warehouse.id,
          versionNo: (latest?.versionNo ?? 0) + 1,
          status: "DRAFT",
          effectiveFrom: new Date(),
          changeReason: parsed.data.changeReason ?? "Draft equipment list update",
          createdById: ctx.userId,
        },
      });
    } else if (parsed.data.changeReason) {
      draft = await tx.equipmentListVersion.update({
        where: { id: draft.id },
        data: { changeReason: parsed.data.changeReason },
      });
    }

    for (const line of parsed.data.lines) {
      await tx.equipmentListLine.upsert({
        where: {
          versionId_equipmentTypeId_variant: {
            versionId: draft.id,
            equipmentTypeId: line.equipmentTypeId,
            variant: line.variant,
          },
        },
        update: {
          presence: line.presence,
          quantity: line.quantity,
          notes: line.notes ?? null,
        },
        create: {
          versionId: draft.id,
          equipmentTypeId: line.equipmentTypeId,
          variant: line.variant,
          presence: line.presence,
          quantity: line.quantity,
          notes: line.notes ?? null,
        },
      });
    }

    await tx.auditLog.create({
      data: {
        companyId: warehouse.companyId,
        warehouseId: warehouse.id,
        actorId: ctx.userId,
        action: "EQUIPMENT_LIST_DRAFT_SAVED",
        entityType: "equipment_list_version",
        entityId: draft.id,
        newValue: { versionNo: draft.versionNo, lineCount: parsed.data.lines.length },
      },
    });

    return draft;
  });

  return NextResponse.json({ data: result });
}
