import { NextResponse } from "next/server";
import { resolveAndValidateRoleAssignments, updateUserSchema } from "@/lib/admin-users";
import { apiError, isUuid, requireAuth } from "@/lib/api";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/password";

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const { ctx, error } = await requireAuth("users.manage", "You do not have permission to update users.");
  if (error) return error;

  const { id } = await context.params;
  if (!isUuid(id)) {
    return apiError("INVALID_ID", "Invalid user ID.", 400);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid user payload.", 400);
  }

  const existing = await prisma.user.findFirst({
    where: { id, companyId: ctx.companyId, deletedAt: null },
    select: {
      id: true,
      email: true,
      fullName: true,
      isActive: true,
      isExternalVendor: true,
    },
  });

  if (!existing) {
    return apiError("NOT_FOUND", "User not found.", 404);
  }

  const { fullName, email, password, isActive, isExternalVendor, roleAssignments } = parsed.data;

  if (id === ctx.userId && isActive === false) {
    return apiError("CANNOT_DEACTIVATE_SELF", "You cannot deactivate your own account.", 400);
  }

  if (email && email !== existing.email) {
    const conflict = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (conflict) {
      return apiError("EMAIL_EXISTS", "Another user with this email address already exists.", 409);
    }
  }

  let resolvedRoles = undefined;
  if (roleAssignments) {
    const validated = await resolveAndValidateRoleAssignments(ctx.companyId, roleAssignments);
    if (validated.error || !validated.data) {
      return apiError("VALIDATION_ERROR", validated.error ?? "Invalid role assignment.", 400);
    }
    resolvedRoles = validated.data;
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (resolvedRoles) {
      await tx.roleAssignment.deleteMany({ where: { userId: id, companyId: ctx.companyId } });
      await tx.roleAssignment.createMany({
        data: resolvedRoles.map((ra) => ({
          companyId: ctx.companyId,
          userId: id,
          roleId: ra.roleId,
          siteId: ra.siteId,
          warehouseId: ra.warehouseId,
        })),
      });
    }

    const user = await tx.user.update({
      where: { id },
      data: {
        ...(fullName !== undefined ? { fullName } : {}),
        ...(email !== undefined ? { email } : {}),
        ...(password ? { passwordHash: hashPassword(password) } : {}),
        ...(isActive !== undefined ? { isActive } : {}),
        ...(isExternalVendor !== undefined ? { isExternalVendor } : {}),
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        isActive: true,
        isExternalVendor: true,
        isDemo: true,
        lastLoginAt: true,
        roleAssignments: {
          select: {
            id: true,
            role: { select: { id: true, code: true, name: true } },
            site: { select: { id: true, code: true } },
            warehouse: { select: { id: true, code: true, displayName: true } },
          },
        },
      },
    });

    await tx.auditLog.create({
      data: {
        companyId: ctx.companyId,
        actorId: ctx.userId,
        action: "USER_UPDATED",
        entityType: "user",
        entityId: user.id,
        oldValue: existing,
        newValue: {
          email: user.email,
          fullName: user.fullName,
          isActive: user.isActive,
          isExternalVendor: user.isExternalVendor,
          passwordChanged: Boolean(password),
          ...(resolvedRoles
            ? {
                roleAssignments: resolvedRoles.map((ra) => ({
                  roleId: ra.roleId,
                  siteId: ra.siteId,
                  warehouseId: ra.warehouseId,
                })),
              }
            : {}),
        },
      },
    });

    return user;
  });

  return NextResponse.json({ data: updated });
}
