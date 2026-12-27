import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContextFromCookie, hasPermission } from "@/lib/authz";

const bodySchema = z.object({
  year: z.number().int().min(2025).max(2040).default(2027),
});

/**
 * Generates upcoming semi-annual certificate reminders from active ComplianceRule rows (idempotent).
 * Keeps legal applicability status UNCONFIRMED until business verifies (OQ-12).
 */
export async function POST(req: Request) {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });
  if (!hasPermission(ctx, "compliance.manage", { companyId: ctx.companyId })) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Permission compliance.manage required." } }, { status: 403 });
  }

  const parsed = bodySchema.safeParse(await req.json().catch(() => ({})));
  const year = parsed.success ? parsed.data.year : 2027;

  const site = await prisma.site.findFirst({ where: { companyId: ctx.companyId, deletedAt: null } });
  if (!site) return NextResponse.json({ error: { code: "NO_SITE", message: "No site configured." } }, { status: 400 });

  const rules = await prisma.complianceRule.findMany({ where: { companyId: ctx.companyId, isActive: true } });
  let createdCount = 0;

  for (const rule of rules) {
    for (const month of rule.monthsOfYear) {
      // Last day of month
      const dueDate = new Date(Date.UTC(year, month, 0));
      const existing = await prisma.complianceItem.findFirst({
        where: {
          siteId: site.id,
          complianceTypeCode: rule.complianceTypeCode,
          dueDate,
          warehouseId: null,
        },
      });
      if (!existing) {
        await prisma.complianceItem.create({
          data: {
            companyId: ctx.companyId,
            siteId: site.id,
            ruleId: rule.id,
            complianceTypeCode: rule.complianceTypeCode,
            title: `${rule.name} — ${dueDate.toLocaleString("en-US", { month: "short", year: "numeric", timeZone: "UTC" })}`,
            dueDate,
            statusCode: "DUE",
            verificationStatus: rule.legalApplicabilityStatus,
            responsibleUserId: ctx.userId,
          },
        });
        createdCount++;
      }
    }
  }

  return NextResponse.json({ data: { year, createdCount } });
}
