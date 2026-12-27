import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { apiError, isUuid, requireAuth } from "@/lib/api";
import { hasPermission } from "@/lib/authz";
import {
  evaluateServiceStatus,
  getServiceFrequency,
  serviceFrequencyInputSchema,
} from "@/modules/equipment-lists/service";

export async function PUT(req: Request, context: { params: Promise<{ id: string }> }) {
  const { ctx, error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  if (!isUuid(id)) return apiError("NOT_FOUND", "Warehouse not found.", 404);

  const warehouse = await prisma.warehouse.findFirst({
    where: { id, companyId: ctx.companyId, deletedAt: null },
  });
  const target = warehouse
    ? { companyId: warehouse.companyId, siteId: warehouse.siteId, warehouseId: warehouse.id }
    : null;
  if (
    !warehouse ||
    !target ||
    !(hasPermission(ctx, "equipment_list.edit", target) || hasPermission(ctx, "catalog.manage", target))
  ) {
    return apiError("NOT_FOUND", "Warehouse not found.", 404);
  }

  const parsed = serviceFrequencyInputSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid frequency.", 422);
  }

  const eqType = await prisma.equipmentType.findFirst({
    where: { id: parsed.data.equipmentTypeId, companyId: ctx.companyId, deletedAt: null },
    select: { id: true, code: true, name: true },
  });
  if (!eqType) return apiError("NOT_FOUND", "Equipment type not found.", 404);

  const override = await prisma.warehouseTypeOverride.upsert({
    where: {
      warehouseId_equipmentTypeId: {
        warehouseId: warehouse.id,
        equipmentTypeId: eqType.id,
      },
    },
    update: { inspectionIntervalDays: parsed.data.intervalDays },
    create: {
      warehouseId: warehouse.id,
      equipmentTypeId: eqType.id,
      inspectionIntervalDays: parsed.data.intervalDays,
    },
  });

  await prisma.auditLog.create({
    data: {
      companyId: warehouse.companyId,
      warehouseId: warehouse.id,
      actorId: ctx.userId,
      action: "EQUIPMENT_FREQUENCY_UPDATED",
      entityType: "warehouse_type_override",
      entityId: override.id,
      newValue: {
        equipmentTypeCode: eqType.code,
        inspectionIntervalDays: parsed.data.intervalDays,
      },
    },
  });

  const freq = getServiceFrequency(override.inspectionIntervalDays);
  const service = evaluateServiceStatus({
    intervalDays: override.inspectionIntervalDays,
    lastServicedOn: null,
    configuredAt: override.updatedAt,
  });

  return NextResponse.json({
    data: {
      warehouseId: warehouse.id,
      equipmentTypeId: eqType.id,
      intervalDays: override.inspectionIntervalDays,
      frequencyCode: freq?.code ?? null,
      frequencyLabel: freq?.label ?? null,
      ...service,
    },
  });
}
