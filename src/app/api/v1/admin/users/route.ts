import { NextResponse } from "next/server";
import { createUserSchema, resolveAndValidateRoleAssignments } from "@/lib/admin-users";
import { apiError, requireAuth } from "@/lib/api";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/password";

export async function GET() {
  const { ctx, error } = await requireAuth("users.view", "You do not have permission to view users.");
  if (error) return error;

  const users = await prisma.user.findMany({
    where: { companyId: ctx.companyId, deletedAt: null },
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
    orderBy: { fullName: "asc" },
  });

  return NextResponse.json({ data: users, meta: { total: users.length } });
}

export async function POST(req: Request) {
  const { ctx, error } = await requireAuth("users.manage", "You do not have permission to create users.");
  if (error) return error;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid user payload.", 400);
  }

  const { fullName, email, password, isActive, isExternalVendor, roleAssignments } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    return apiError("EMAIL_EXISTS", "A user with this email address already exists.", 409);
  }

  const validatedRoles = await resolveAndValidateRoleAssignments(ctx.companyId, roleAssignments);
  if (validatedRoles.error || !validatedRoles.data) {
    return apiError("VALIDATION_ERROR", validatedRoles.error ?? "Invalid role assignment.", 400);
  }

  const resolvedAssignments = validatedRoles.data;
  const passwordHash = password ? hashPassword(password) : null;

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        companyId: ctx.companyId,
        fullName,
        email,
        passwordHash,
        isActive,
        isExternalVendor,
        roleAssignments: {
          create: resolvedAssignments.map((ra) => ({
            companyId: ctx.companyId,
            roleId: ra.roleId,
            siteId: ra.siteId,
            warehouseId: ra.warehouseId,
          })),
        },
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
        action: "USER_CREATED",
        entityType: "user",
        entityId: user.id,
        newValue: {
          email: user.email,
          fullName: user.fullName,
          isActive: user.isActive,
          isExternalVendor: user.isExternalVendor,
          hasPassword: Boolean(passwordHash),
          roleAssignments: resolvedAssignments.map((ra) => ({
            roleId: ra.roleId,
            siteId: ra.siteId,
            warehouseId: ra.warehouseId,
          })),
        },
      },
    });

    return user;
  });

  return NextResponse.json({ data: created }, { status: 201 });
}
