"use client";

import Link from "next/link";
import { Lozenge } from "@/components/ui/badge";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { TableSkeleton } from "@/components/ui/skeleton";
import { ZeroState } from "@/components/ui/zero-state";
import { useApprovalsQuery } from "@/hooks/use-module-queries";

export default function ApprovalsInboxPage() {
  const query = useApprovalsQuery();
  const rows = query.data ?? [];

  return (
    <div className="space-y-ds-space-250">
      <PageHeader
        title="Approvals Inbox"
        description="Chargeable work orders awaiting commercial review. Priced lines are required before approval."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Approvals" }]}
      />

      {query.isLoading ? (
        <TableSkeleton rows={5} columns={6} />
      ) : query.isError ? (
        <ErrorState
          title="Could not load approvals"
          message={query.error instanceof Error ? query.error.message : "Failed to load pending approvals."}
          onRetry={() => void query.refetch()}
        />
      ) : rows.length === 0 ? (
        <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface">
          <ZeroState title="All caught up" description="No chargeable work orders awaiting approval." />
        </div>
      ) : (
        <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface overflow-x-auto shadow-[var(--token--ds-shadow-raised)]">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-ds-border bg-ds-surface-sunken text-[12px] font-semibold text-ds-text-subtle">
                <th className="px-ds-space-200 py-ds-space-100">WO #</th>
                <th className="px-ds-space-200 py-ds-space-100">Date</th>
                <th className="px-ds-space-200 py-ds-space-100">WH</th>
                <th className="px-ds-space-200 py-ds-space-100">Problem</th>
                <th className="px-ds-space-200 py-ds-space-100">Pricing</th>
                <th className="px-ds-space-200 py-ds-space-100">Review</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ds-border">
              {rows.map((wo) => {
                const priced = wo.lines.length > 0 && wo.lines.every((l) => l.hasPrice);
                return (
                  <tr key={wo.id} className="hover:bg-ds-surface-hovered">
                    <td className="px-ds-space-200 py-ds-space-150 font-mono font-semibold">{wo.woNumber}</td>
                    <td className="px-ds-space-200 py-ds-space-150 tabular-nums">{wo.reportedOn.slice(0, 10)}</td>
                    <td className="px-ds-space-200 py-ds-space-150 font-mono">{wo.warehouse.code}</td>
                    <td className="px-ds-space-200 py-ds-space-150">{wo.problemText ?? "—"}</td>
                    <td className="px-ds-space-200 py-ds-space-150">
                      <Lozenge appearance={priced ? "success" : "moved"}>
                        {priced ? "PRICED" : "MISSING PRICE"}
                      </Lozenge>
                    </td>
                    <td className="px-ds-space-200 py-ds-space-150">
                      <Link href={`/work-orders/${wo.id}`} className="text-ds-link font-medium hover:underline">
                        Open &amp; Review →
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
