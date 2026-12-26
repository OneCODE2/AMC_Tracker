import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { getAuthContextFromCookie } from "@/lib/authz";
import { prisma } from "@/lib/db";

export default async function AuthenticatedAppLayout({ children }: { children: ReactNode }) {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) {
    redirect("/login");
  }

  const site = await prisma.site.findFirst({
    where: { companyId: ctx.companyId, deletedAt: null },
    select: { name: true },
    orderBy: { createdAt: "asc" },
  });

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
      }}
      siteName={site?.name ?? "Orange City Logistic Park, Nagpur"}
    >
      {children}
    </AppShell>
  );
}
