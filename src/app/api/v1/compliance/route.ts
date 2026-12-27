import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContextFromCookie, hasPermission, resolveAllowedScope } from "@/lib/authz";

const createComplianceSchema = z.object({
  warehouseId: z.string().uuid().nullable().optional(),
  complianceTypeCode: z.string().trim().min(2).max(60),
  title: z.string().trim().min(2).max(200),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
  verificationStatus: z.enum(["CONFIRMED", "UNCONFIRMED"]).default("UNCONFIRMED"),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export async function GET() {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });

  const scope = resolveAllowedScope(ctx, "compliance.view");
  const [rules, items, settings] = await Promise.all([
    prisma.complianceRule.findMany({ where: { companyId: ctx.companyId }, orderBy: { code: "asc" } }),
    prisma.complianceItem.findMany({
      where: {
        companyId: ctx.companyId,
        deletedAt: null,
        ...(scope.allInCompany
          ? {}
          : {
              OR: [
                { warehouseId: null },
                ...(scope.siteIds.length > 0 ? [{ siteId: { in: scope.siteIds } }] : []),
                ...(scope.warehouseIds.length > 0 ? [{ warehouseId: { in: scope.warehouseIds } }] : []),
              ],
            }),
      },
      include: {
        warehouse: { select: { id: true, code: true } },
        site: { select: { id: true, name: true } },
      },
      orderBy: { dueDate: "asc" },
    }),
    prisma.companySettings.findUnique({ where: { companyId: ctx.companyId } }),
  ]);

  const nowMs = Date.now();
  const offsets = Array.isArray(settings?.defaultReminderOffsetsDays)
    ? (settings!.defaultReminderOffsetsDays as number[])
    : [60, 30, 7];
  const maxOffset = Math.max(7, ...offsets);

  const enriched = items.map((item) => {
    const daysUntilDue = Math.ceil((new Date(item.dueDate).getTime() - nowMs) / 86_400_000);
    const derivedStatus =
      item.filedOn ? "FILED" : daysUntilDue < 0 ? "OVERDUE" : daysUntilDue <= maxOffset ? "DUE_SOON" : "UPCOMING";
    return { ...item, daysUntilDue, derivedStatus };
  });

  return NextResponse.json({ data: { rules, items: enriched, reminderOffsetsDays: offsets } });
}

export async function POST(req: Request) {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });
  if (!hasPermission(ctx, "compliance.manage", { companyId: ctx.companyId })) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Permission compliance.manage required." } }, { status: 403 });
  }

  const parsed = createComplianceSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: parsed.error.message } }, { status: 422 });
  }

  const site = await prisma.site.findFirst({ where: { companyId: ctx.companyId, deletedAt: null } });
  if (!site) return NextResponse.json({ error: { code: "NO_SITE", message: "No site configured." } }, { status: 400 });

  const item = await prisma.complianceItem.create({
    data: {
      companyId: ctx.companyId,
      siteId: site.id,
      warehouseId: parsed.data.warehouseId ?? null,
      complianceTypeCode: parsed.data.complianceTypeCode,
      title: parsed.data.title,
      dueDate: new Date(`${parsed.data.dueDate}T00:00:00.000Z`),
      statusCode: "DUE",
      verificationStatus: parsed.data.verificationStatus,
      notes: parsed.data.notes ?? null,
      responsibleUserId: ctx.userId,
    },
  });

  await prisma.auditLog.create({
    data: {
      companyId: ctx.companyId,
      warehouseId: item.warehouseId,
      actorId: ctx.userId,
      action: "COMPLIANCE_ITEM_CREATED",
      entityType: "compliance_item",
      entityId: item.id,
      newValue: { title: item.title, dueDate: parsed.data.dueDate },
    },
  });

  return NextResponse.json({ data: item }, { status: 201 });
}
