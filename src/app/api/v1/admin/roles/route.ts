import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/api";

export async function GET() {
  const { ctx, error } = await requireAuth("users.view", "You do not have permission to view roles.");
  if (error) return error;

  const roles = await prisma.role.findMany({
    where: { companyId: ctx.companyId },
    select: {
      id: true,
      code: true,
      name: true,
      description: true,
      isSystem: true,
      rolePermissions: {
        select: { permission: { select: { code: true } } },
      },
    },
    orderBy: { name: "asc" },
  });

  return NextResponse.json({
    data: roles.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      description: r.description,
      isSystem: r.isSystem,
      permissions: r.rolePermissions.map((rp) => rp.permission.code).sort(),
    })),
  });
}
