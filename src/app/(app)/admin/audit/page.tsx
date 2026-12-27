"use client";

import { useQuery } from "@tanstack/react-query";
import { Download, Search } from "lucide-react";
import { useState } from "react";
import { Lozenge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { TextField } from "@/components/ui/text-field";
import { formatAuditAction, formatEntityType } from "@/lib/display-labels";

interface AuditRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  newValue: unknown;
  createdAt: string;
  actor: { fullName: string; email: string } | null;
  warehouse: { code: string } | null;
}

export default function AuditLogPage() {
  const [actionFilter, setActionFilter] = useState("");

  const query = useQuery({
    queryKey: ["audit-logs", actionFilter],
    queryFn: async () => {
      const qs = actionFilter.trim() ? `?action=${encodeURIComponent(actionFilter.trim())}` : "";
      const res = await fetch(`/api/v1/audit${qs}`);
      if (!res.ok) throw new Error("Permission audit.view required.");
      return (await res.json()) as { data: AuditRow[]; meta: { total: number } };
    },
  });

  return (
    <div className="space-y-ds-space-250">
      <PageHeader
        title="Audit Log"
        description="Append-only record of logins, imports, approvals, register publications, and settings changes (enforced by PostgreSQL trigger)."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Audit Log" }]}
        actions={
          <a
            href="/api/v1/reports/export?type=audit"
            className="inline-flex items-center gap-2 h-8 px-ds-space-150 rounded-ds-border-radius-100 border border-ds-border bg-ds-surface hover:bg-ds-surface-hovered text-[13px] font-medium text-ds-text"
          >
            <Download className="h-3.5 w-3.5" />
            Export Excel
          </a>
        }
      />

      <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface overflow-hidden shadow-[var(--token--ds-shadow-raised)]">
        <div className="px-ds-space-200 py-ds-space-150 border-b border-ds-border flex items-center justify-between gap-4">
          <TextField
            isCompact
            isClearable
            placeholder="Filter by action (e.g. LOGIN, IMPORT, APPROVED)"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            elemBeforeInput={<Search className="h-3.5 w-3.5" />}
            className="w-full sm:w-80"
          />
          <span className="text-[12px] text-ds-text-subtle tabular-nums">
            {query.data?.meta.total ?? 0} total events
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[12px]">
            <thead>
              <tr className="border-b border-ds-border bg-ds-surface-sunken font-semibold text-ds-text-subtle">
                <th className="px-ds-space-200 py-ds-space-100">Timestamp</th>
                <th className="px-ds-space-200 py-ds-space-100">Actor</th>
                <th className="px-ds-space-200 py-ds-space-100">WH</th>
                <th className="px-ds-space-200 py-ds-space-100">Action</th>
                <th className="px-ds-space-200 py-ds-space-100">Entity</th>
                <th className="px-ds-space-200 py-ds-space-100">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ds-border">
              {(query.data?.data ?? []).map((l) => (
                <tr key={l.id} className="hover:bg-ds-surface-hovered">
                  <td className="px-ds-space-200 py-ds-space-100 tabular-nums whitespace-nowrap text-ds-text-subtle">
                    {new Date(l.createdAt).toLocaleString()}
                  </td>
                  <td className="px-ds-space-200 py-ds-space-100">{l.actor?.email ?? "system"}</td>
                  <td className="px-ds-space-200 py-ds-space-100 font-mono">{l.warehouse?.code ?? "Company-Wide"}</td>
                  <td className="px-ds-space-200 py-ds-space-100" title={l.action}>
                    <Lozenge appearance="inprogress">{formatAuditAction(l.action)}</Lozenge>
                  </td>
                  <td className="px-ds-space-200 py-ds-space-100 text-ds-text-subtle" title={l.entityType}>{formatEntityType(l.entityType)}</td>
                  <td className="px-ds-space-200 py-ds-space-100 max-w-xs truncate font-mono text-[11px] text-ds-text-subtlest">
                    {JSON.stringify(l.newValue ?? {})}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
