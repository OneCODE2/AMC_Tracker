import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContextFromCookie, hasPermission } from "@/lib/authz";

const patchSettingsSchema = z.object({
  defaultCurrency: z.string().trim().min(3).max(6).optional(),
  requireApprovalForChargeable: z.boolean().optional(),
  allowUrgentRepairBeforeApprove: z.boolean().optional(),
  defaultReminderOffsetsDays: z.array(z.number().int().min(1).max(365)).min(1).max(5).optional(),
  maintenanceMode: z.boolean().optional(),
});

export async function GET() {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });
  if (!hasPermission(ctx, "settings.manage", { companyId: ctx.companyId })) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Permission settings.manage required." } }, { status: 403 });
  }

  const settings = await prisma.companySettings.upsert({
    where: { companyId: ctx.companyId },
    update: {},
    create: { companyId: ctx.companyId },
  });

  return NextResponse.json({ data: settings });
}

export async function PATCH(req: Request) {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });
  if (!hasPermission(ctx, "settings.manage", { companyId: ctx.companyId })) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Permission settings.manage required." } }, { status: 403 });
  }

  const parsed = patchSettingsSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: parsed.error.message } }, { status: 422 });
  }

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
