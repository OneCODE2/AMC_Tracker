import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, isUuid, requireAuth } from "@/lib/api";
import { isSuperAdminContext } from "@/lib/authz";
import { prisma } from "@/lib/db";

const updateWorkspaceSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  code: z
    .string()
    .trim()
    .min(2)
    .max(32)
    .regex(/^[A-Za-z0-9_-]+$/, "Code may only contain letters, numbers, dashes, and underscores.")
    .optional(),
  defaultCurrency: z.string().trim().min(3).max(3).optional(),
  archived: z.boolean().optional(),
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const { ctx, error } = await requireAuth();
  if (error) return error;

  if (!isSuperAdminContext(ctx)) {
    return apiError("FORBIDDEN", "Super Admin access required to manage workspaces.", 403);
  }

  const { id } = await context.params;
  if (!isUuid(id)) {
    return apiError("VALIDATION_ERROR", "Invalid workspace ID.", 400);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = updateWorkspaceSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid update payload.", 400);
  }

  const existing = await prisma.company.findUnique({
    where: { id },
    select: { id: true, code: true, name: true, deletedAt: true },
  });
  if (!existing) {
    return apiError("NOT_FOUND", "Workspace not found.", 404);
  }

  if (parsed.data.archived === true && id === ctx.homeCompanyId) {
    return apiError("VALIDATION_ERROR", "You cannot archive your own home workspace.", 400);
  }

  const nextCode = parsed.data.code?.toUpperCase();
  if (nextCode && nextCode !== existing.code) {
    const clash = await prisma.company.findUnique({ where: { code: nextCode }, select: { id: true } });
    if (clash && clash.id !== id) {
      return apiError("CODE_EXISTS", `A workspace with code "${nextCode}" already exists.`, 409);
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const company = await tx.company.update({
      where: { id },
      data: {
        ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
        ...(nextCode !== undefined ? { code: nextCode } : {}),
        ...(parsed.data.archived === true
          ? { deletedAt: new Date(), deletedById: ctx.userId }
          : parsed.data.archived === false
            ? { deletedAt: null, deletedById: null }
            : {}),
      },
      select: {
        id: true,
        code: true,
        name: true,
        isDemo: true,
        deletedAt: true,
        updatedAt: true,
      },
    });

    if (parsed.data.defaultCurrency !== undefined) {
      await tx.companySettings.upsert({
        where: { companyId: id },
        update: { defaultCurrency: parsed.data.defaultCurrency.toUpperCase() },
        create: {
          companyId: id,
          defaultCurrency: parsed.data.defaultCurrency.toUpperCase(),
        },
      });
    }

    await tx.auditLog.create({
      data: {
        companyId: id,
        actorId: ctx.userId,
        action: "WORKSPACE_UPDATED",
        entityType: "company",
        entityId: id,
        oldValue: { code: existing.code, name: existing.name, archived: Boolean(existing.deletedAt) },
        newValue: {
          code: company.code,
          name: company.name,
          archived: Boolean(company.deletedAt),
          ...(parsed.data.defaultCurrency !== undefined
            ? { defaultCurrency: parsed.data.defaultCurrency.toUpperCase() }
            : {}),
        },
      },
    });

    return company;
  });

  return NextResponse.json({ data: updated });
}
