import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContextFromCookie, hasPermission } from "@/lib/authz";

export async function GET() {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Sign in required." } },
      { status: 401 },
    );
  }

  if (!hasPermission(ctx, "users.view", { companyId: ctx.companyId })) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "You do not have permission to view users." } },
      { status: 403 },
    );
  }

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
