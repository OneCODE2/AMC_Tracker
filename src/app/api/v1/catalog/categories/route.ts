import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiError, requireAuth } from "@/lib/api";
import { normalizeCatalogName, slugifyCode } from "@/lib/excel/sanitize";

const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(100),
  code: z.string().trim().min(2).max(50).optional(),
  sortOrder: z.number().int().min(0).default(10),
});

export async function GET() {
  const { ctx, error } = await requireAuth("catalog.view", "Forbidden.");
  if (error) return error;

  const categories = await prisma.equipmentCategory.findMany({
    where: { companyId: ctx.companyId, deletedAt: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });

  return NextResponse.json({ data: categories });
}

export async function POST(req: Request) {
  const { ctx, error } = await requireAuth("catalog.manage");
  if (error) return error;

  const parsed = createCategorySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError("VALIDATION_ERROR", parsed.error.message, 400);

  const code = parsed.data.code ? slugifyCode(parsed.data.code) : slugifyCode(parsed.data.name);
  const norm = normalizeCatalogName(parsed.data.name);

  const existing = await prisma.equipmentCategory.findMany({
    where: { companyId: ctx.companyId, deletedAt: null },
    select: { name: true, code: true },
  });
  if (existing.some((c) => normalizeCatalogName(c.name) === norm || c.code === code)) {
    return apiError("DUPLICATE_CATEGORY", `Category "${parsed.data.name}" already exists.`, 409);
  }

  const created = await prisma.equipmentCategory.create({
    data: {
      companyId: ctx.companyId,
      code,
      name: parsed.data.name,
      sortOrder: parsed.data.sortOrder,
    },
  });

  await prisma.auditLog.create({
    data: {
      companyId: ctx.companyId,
      actorId: ctx.userId,
      action: "CATEGORY_CREATED",
      entityType: "equipment_category",
      entityId: created.id,
      newValue: { code: created.code, name: created.name },
    },
  });

  return NextResponse.json({ data: created }, { status: 201 });
}
