"use client";

import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { useMemo } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Lozenge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { SectionMessage } from "@/components/ui/section-message";
import { formatRoleCode } from "@/lib/display-labels";

interface UserRow {
  id: string;
  email: string;
  fullName: string;
  isActive: boolean;
  isDemo: boolean;
  roleAssignments: Array<{
    id: string;
    role: { code: string; name: string };
    site: { code: string } | null;
    warehouse: { code: string } | null;
  }>;
}

export default function AdminUsersPage() {
  const query = useQuery({
    queryKey: ["admin-users"],
    queryFn: async () => {
      const res = await fetch("/api/v1/admin/users");
      if (!res.ok) throw new Error("You do not have permission to view users.");
      const json = (await res.json()) as { data: UserRow[] };
      return json.data;
    },
  });

  const columns = useMemo<ColumnDef<UserRow, unknown>[]>(
    () => [
      {
        accessorKey: "fullName",
        header: "User",
        cell: ({ row }) => (
          <div className="flex items-center gap-ds-space-100">
            <Avatar name={row.original.fullName} size="sm" />
            <div>
              <p className="font-medium text-ds-text">{row.original.fullName}</p>
              <p className="text-[12px] text-ds-text-subtle">{row.original.email}</p>
            </div>
          </div>
        ),
      },
      {
        id: "roles",
        header: "Role & Scope",
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-ds-space-050">
            {row.original.roleAssignments.map((ra) => (
              <Lozenge key={ra.id} appearance="inprogress">
                {`${formatRoleCode(ra.role.code)}${ra.warehouse ? ` · ${ra.warehouse.code}` : ra.site ? ` · ${ra.site.code}` : " · Company-Wide"}`}
              </Lozenge>
            ))}
          </div>
        ),
      },
      {
        accessorKey: "isActive",
        header: "Status",
        cell: ({ row }) => (
          <div className="flex items-center gap-ds-space-050">
            <Lozenge appearance={row.original.isActive ? "success" : "removed"}>
              {row.original.isActive ? "ACTIVE" : "INACTIVE"}
            </Lozenge>
            {row.original.isDemo && <Lozenge appearance="moved">Demo</Lozenge>}
          </div>
        ),
      },
    ],
    [],
  );

  return (
    <div>
      <PageHeader
        title="Users & Roles"
        description="Data-driven RBAC assignments scoped by company, site, and warehouse."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Users & Roles" }]}
      />

      {query.isError && (
        <SectionMessage appearance="error" className="mb-ds-space-200">
          {query.error instanceof Error ? query.error.message : "Could not load users."}
        </SectionMessage>
      )}

      <DataTable
        columns={columns}
        data={query.data ?? []}
        emptyTitle={query.isLoading ? "Loading users..." : "No users found"}
      />
    </div>
  );
}
