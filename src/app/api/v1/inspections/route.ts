import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContextFromCookie, hasPermission, resolveAllowedScope } from "@/lib/authz";

const createInspectionSchema = z.object({
  warehouseId: z.string().uuid(),
  visitId: z.string().uuid().nullable().optional(),
  inspectedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  nextDueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  notes: z.string().trim().max(1000).optional(),
  items: z
    .array(
      z.object({
        checklistKey: z.string().trim().min(1),
        prompt: z.string().trim().min(1),
        resultCode: z.enum(["PASS", "FAIL", "NA"]),
        notes: z.string().trim().max(500).optional(),
      }),
    )
    .min(1),
});

export async function GET() {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });

  const scope = resolveAllowedScope(ctx, "inspection.view");
  const rows = await prisma.inspection.findMany({
    where: {
      companyId: ctx.companyId,
      deletedAt: null,
      ...(scope.allInCompany
        ? {}
        : {
            OR: [
              ...(scope.siteIds.length > 0 ? [{ warehouse: { siteId: { in: scope.siteIds } } }] : []),
              ...(scope.warehouseIds.length > 0 ? [{ warehouseId: { in: scope.warehouseIds } }] : []),
            ],
          }),
    },
    include: {
      warehouse: { select: { code: true } },
      items: true,
    },
    orderBy: { inspectedOn: "desc" },
  });
  return NextResponse.json({ data: rows });
}

/**
 * Records an inspection checklist. Any item marked FAIL automatically creates a linked WorkOrder.
 */
export async function POST(req: Request) {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });

  const parsed = createInspectionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: parsed.error.message } }, { status: 422 });
  }

  const wh = await prisma.warehouse.findFirst({ where: { id: parsed.data.warehouseId, companyId: ctx.companyId, deletedAt: null } });
  if (!wh || !hasPermission(ctx, "inspection.record", { companyId: ctx.companyId, siteId: wh.siteId, warehouseId: wh.id })) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Warehouse not found." } }, { status: 404 });
  }

  const hasFail = parsed.data.items.some((i) => i.resultCode === "FAIL");
  const overall = hasFail ? "FAIL" : "PASS";

  const created = await prisma.$transaction(async (tx) => {
    const inspection = await tx.inspection.create({
      data: {
        companyId: ctx.companyId,
        warehouseId: wh.id,
        visitId: parsed.data.visitId ?? null,
        inspectedOn: new Date(`${parsed.data.inspectedOn}T00:00:00.000Z`),
        nextDueOn: parsed.data.nextDueOn ? new Date(`${parsed.data.nextDueOn}T00:00:00.000Z`) : null,
        overallResultCode: overall,
        inspectorId: ctx.userId,
        notes: parsed.data.notes ?? null,
      },
    });

    const createdWorkOrderIds: string[] = [];
    for (const item of parsed.data.items) {
      let generatedWorkOrderId: string | null = null;
      if (item.resultCode === "FAIL") {
        const count = await tx.workOrder.count({ where: { companyId: ctx.companyId } });
        const wo = await tx.workOrder.create({
          data: {
            companyId: ctx.companyId,
            warehouseId: wh.id,
            woNumber: `WO-INSP-${String(count + 1).padStart(4, "0")}-${Date.now().toString().slice(-3)}`,
            reportedOn: new Date(`${parsed.data.inspectedOn}T00:00:00.000Z`),
            statusCode: "OPEN",
            billingTypeCode: "COVERED_AMC",
            problemText: `Failed inspection item: ${item.prompt}`,
            remarks: item.notes ?? null,
            createdById: ctx.userId,
          },
        });
        generatedWorkOrderId = wo.id;
        createdWorkOrderIds.push(wo.id);
      }

      await tx.inspectionItem.create({
        data: {
          inspectionId: inspection.id,
          checklistKey: item.checklistKey,
          prompt: item.prompt,
          resultCode: item.resultCode,
          notes: item.notes ?? null,
          generatedWorkOrderId,
        },
      });
    }

    return { inspection, createdWorkOrderIds };
  });

  return NextResponse.json({ data: created }, { status: 201 });
}
