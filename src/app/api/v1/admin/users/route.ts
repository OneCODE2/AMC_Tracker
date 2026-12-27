import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/api";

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
          role: { select: { code: true, name: true } },
          site: { select: { code: true } },
          warehouse: { select: { code: true } },
        },
      },
    },
    orderBy: { fullName: "asc" },
  });

  return NextResponse.json({ data: users, meta: { total: users.length } });
}
