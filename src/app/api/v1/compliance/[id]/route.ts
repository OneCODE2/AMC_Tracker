import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContextFromCookie, hasPermission } from "@/lib/authz";

const idSchema = z.string().uuid();
const patchSchema = z.object({
  filedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  statusCode: z.enum(["DUE", "FILED", "OVERDUE"]).optional(),
  verificationStatus: z.enum(["CONFIRMED", "UNCONFIRMED"]).optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });
  if (!hasPermission(ctx, "compliance.manage", { companyId: ctx.companyId })) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Permission compliance.manage required." } }, { status: 403 });
  }

  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Compliance item not found." } }, { status: 404 });
  }

  const existing = await prisma.complianceItem.findFirst({
    where: { id, companyId: ctx.companyId, deletedAt: null },
  });
  if (!existing) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Compliance item not found." } }, { status: 404 });
  }

  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: parsed.error.message } }, { status: 422 });
  }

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
