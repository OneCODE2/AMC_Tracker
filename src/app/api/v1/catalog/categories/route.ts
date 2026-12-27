import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContextFromCookie, hasPermission } from "@/lib/authz";
import { normalizeCatalogName, slugifyCode } from "@/lib/excel/sanitize";

const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(100),
  code: z.string().trim().min(2).max(50).optional(),
  sortOrder: z.number().int().min(0).default(10),
});

export async function GET() {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });
  if (!hasPermission(ctx, "catalog.view", { companyId: ctx.companyId })) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Forbidden." } }, { status: 403 });
  }

  const categories = await prisma.equipmentCategory.findMany({
    where: { companyId: ctx.companyId, deletedAt: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });

  return NextResponse.json({ data: categories });
}

export async function POST(req: Request) {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });
  if (!hasPermission(ctx, "catalog.manage", { companyId: ctx.companyId })) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Permission catalog.manage required." } }, { status: 403 });
  }

  const parsed = createCategorySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: parsed.error.message } }, { status: 400 });
  }

  const code = parsed.data.code ? slugifyCode(parsed.data.code) : slugifyCode(parsed.data.name);
  const norm = normalizeCatalogName(parsed.data.name);

  const existing = await prisma.equipmentCategory.findMany({
    where: { companyId: ctx.companyId, deletedAt: null },
  });
  if (existing.some((c) => normalizeCatalogName(c.name) === norm || c.code === code)) {
    return NextResponse.json(
      { error: { code: "DUPLICATE_CATEGORY", message: `Category "${parsed.data.name}" already exists.` } },
      { status: 409 },
    );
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
