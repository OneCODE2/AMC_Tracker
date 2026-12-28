import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { getAccessibleWorkspaces, getAuthContextFromCookie, isSuperAdminContext } from "@/lib/authz";

export default async function AuthenticatedAppLayout({ children }: { children: ReactNode }) {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) {
    redirect("/login");
  }

  const workspaces = await getAccessibleWorkspaces(ctx);
  const activeWorkspace = workspaces.find((w) => w.id === ctx.companyId) ?? workspaces[0] ?? null;
  const isSuperAdmin = isSuperAdminContext(ctx);

  const roleLabels = Array.from(new Set(ctx.assignments.map((a) => a.roleCode)));
  const permissions = Array.from(new Set(ctx.assignments.flatMap((a) => a.permissions)));

  return (
    <AppShell
      user={{
        id: ctx.userId,
        email: ctx.email,
        fullName: ctx.fullName,
        roleLabels,
        permissions,
        isSuperAdmin,
      }}
      activeWorkspace={activeWorkspace}
      workspaces={workspaces}
    >
      {children}
    </AppShell>
  );
}
