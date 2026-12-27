import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiError, requireAuth } from "@/lib/api";

const patchSettingsSchema = z.object({
  defaultCurrency: z.string().trim().min(3).max(6).optional(),
  requireApprovalForChargeable: z.boolean().optional(),
  allowUrgentRepairBeforeApprove: z.boolean().optional(),
  defaultReminderOffsetsDays: z.array(z.number().int().min(1).max(365)).min(1).max(5).optional(),
  maintenanceMode: z.boolean().optional(),
});

export async function GET() {
  const { ctx, error } = await requireAuth("settings.manage");
  if (error) return error;

  const settings = await prisma.companySettings.upsert({
    where: { companyId: ctx.companyId },
    update: {},
    create: { companyId: ctx.companyId },
  });

  return NextResponse.json({ data: settings });
}

export async function PATCH(req: Request) {
  const { ctx, error } = await requireAuth("settings.manage");
  if (error) return error;

  const parsed = patchSettingsSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError("VALIDATION_ERROR", parsed.error.message, 422);

  const before = await prisma.companySettings.findUnique({ where: { companyId: ctx.companyId } });
  const updated = await prisma.companySettings.upsert({
    where: { companyId: ctx.companyId },
    update: parsed.data,
    create: { companyId: ctx.companyId, ...parsed.data },
  });

  await prisma.auditLog.create({
    data: {
      companyId: ctx.companyId,
      actorId: ctx.userId,
      action: "SETTINGS_UPDATED",
      entityType: "company_settings",
      entityId: updated.id,
      oldValue: before ?? {},
      newValue: parsed.data,
    },
  });

  return NextResponse.json({ data: updated });
}
