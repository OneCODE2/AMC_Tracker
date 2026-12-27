import { NextResponse } from "next/server";
import { getAccessibleWorkspaces, getAuthContextFromCookie, isSuperAdminContext } from "@/lib/authz";

export async function GET() {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Sign in required." } },
      { status: 401 },
    );
  }

  const permissions = Array.from(new Set(ctx.assignments.flatMap((a) => a.permissions)));
  const roles = Array.from(new Set(ctx.assignments.map((a) => a.roleCode)));
  const workspaces = await getAccessibleWorkspaces(ctx);
  const activeWorkspace = workspaces.find((w) => w.id === ctx.companyId) ?? null;

  return NextResponse.json({
    data: {
      id: ctx.userId,
      email: ctx.email,
      fullName: ctx.fullName,
      companyId: ctx.companyId,
      isSuperAdmin: isSuperAdminContext(ctx),
      activeWorkspace,
      workspaces,
      roles,
      permissions,
    },
  });
}
