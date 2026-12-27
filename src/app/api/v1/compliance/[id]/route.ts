import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiError, isUuid, requireAuth } from "@/lib/api";

const patchSchema = z.object({
  filedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  statusCode: z.enum(["DUE", "FILED", "OVERDUE"]).optional(),
  verificationStatus: z.enum(["CONFIRMED", "UNCONFIRMED"]).optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const { ctx, error } = await requireAuth("compliance.manage");
  if (error) return error;

  const { id } = await context.params;
  if (!isUuid(id)) return apiError("NOT_FOUND", "Compliance item not found.", 404);

  const existing = await prisma.complianceItem.findFirst({
    where: { id, companyId: ctx.companyId, deletedAt: null },
  });
  if (!existing) return apiError("NOT_FOUND", "Compliance item not found.", 404);

  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError("VALIDATION_ERROR", parsed.error.message, 422);

  const updated = await prisma.complianceItem.update({
    where: { id: existing.id },
    data: {
      ...(parsed.data.filedOn !== undefined
        ? {
            filedOn: parsed.data.filedOn ? new Date(`${parsed.data.filedOn}T00:00:00.000Z`) : null,
            statusCode: parsed.data.filedOn ? "FILED" : "DUE",
          }
        : {}),
      ...(parsed.data.statusCode ? { statusCode: parsed.data.statusCode } : {}),
      ...(parsed.data.verificationStatus ? { verificationStatus: parsed.data.verificationStatus } : {}),
      ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
    },
  });

  await prisma.auditLog.create({
    data: {
      companyId: ctx.companyId,
      warehouseId: existing.warehouseId,
      actorId: ctx.userId,
      action: "COMPLIANCE_ITEM_UPDATED",
      entityType: "compliance_item",
      entityId: existing.id,
      newValue: parsed.data,
    },
  });

  return NextResponse.json({ data: updated });
}
