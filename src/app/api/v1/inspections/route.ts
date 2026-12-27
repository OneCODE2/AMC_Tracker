import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiError, requireAuth } from "@/lib/api";
import { hasPermission, relatedWarehouseScopeWhere, resolveAllowedScope } from "@/lib/authz";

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
  const { ctx, error } = await requireAuth();
  if (error) return error;

  const scope = resolveAllowedScope(ctx, "inspection.view");
  const rows = await prisma.inspection.findMany({
    where: {
      companyId: ctx.companyId,
      deletedAt: null,
      ...relatedWarehouseScopeWhere(scope),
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
  const { ctx, error } = await requireAuth();
  if (error) return error;

  const parsed = createInspectionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError("VALIDATION_ERROR", parsed.error.message, 422);

  const wh = await prisma.warehouse.findFirst({ where: { id: parsed.data.warehouseId, companyId: ctx.companyId, deletedAt: null } });
  if (!wh || !hasPermission(ctx, "inspection.record", { companyId: ctx.companyId, siteId: wh.siteId, warehouseId: wh.id })) {
    return apiError("NOT_FOUND", "Warehouse not found.", 404);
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
    const hasFailedItems = parsed.data.items.some((i) => i.resultCode === "FAIL");
    let nextCount = hasFailedItems ? await tx.workOrder.count({ where: { companyId: ctx.companyId } }) : 0;
    const inspectionItemsData: Array<{
      inspectionId: string;
      checklistKey: string;
      prompt: string;
      resultCode: "PASS" | "FAIL" | "NA";
      notes: string | null;
      generatedWorkOrderId: string | null;
    }> = [];

    for (const item of parsed.data.items) {
      let generatedWorkOrderId: string | null = null;
      if (item.resultCode === "FAIL") {
        nextCount += 1;
        const wo = await tx.workOrder.create({
          data: {
            companyId: ctx.companyId,
            warehouseId: wh.id,
            woNumber: `WO-INSP-${String(nextCount).padStart(4, "0")}-${Date.now().toString().slice(-3)}`,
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

      inspectionItemsData.push({
        inspectionId: inspection.id,
        checklistKey: item.checklistKey,
        prompt: item.prompt,
        resultCode: item.resultCode,
        notes: item.notes ?? null,
        generatedWorkOrderId,
      });
    }

    await tx.inspectionItem.createMany({ data: inspectionItemsData });

    return { inspection, createdWorkOrderIds };
  });

  return NextResponse.json({ data: created }, { status: 201 });
}
