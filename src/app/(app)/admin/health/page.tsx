"use client";

import { useQuery } from "@tanstack/react-query";
import { Activity, Database } from "lucide-react";
import { Lozenge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";

interface HealthPayload {
  status: string;
  db: string;
  latencyMs?: number;
  timestamp: string;
  error?: string;
}

export default function SystemHealthPage() {
  const query = useQuery({
    queryKey: ["system-health"],
    queryFn: async () => {
      const res = await fetch("/api/v1/health");
      return (await res.json()) as HealthPayload;
    },
    refetchInterval: 15_000,
  });

  const healthy = query.data?.status === "ok";

  return (
    <div className="space-y-ds-space-250">
      <PageHeader
        title="System Health"
        description="Live database connectivity and runtime status."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "System Health" }]}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-ds-space-200">
        <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface p-ds-space-250 shadow-[var(--token--ds-shadow-raised)]">
          <div className="flex items-center justify-between mb-ds-space-100">
            <span className="flex items-center gap-ds-space-075 text-[13px] font-semibold text-ds-text">
              <Activity className="h-4 w-4 text-ds-icon-brand" />
              API Status
            </span>
            <Lozenge appearance={query.isLoading ? "default" : healthy ? "success" : "removed"}>
              {query.isLoading ? "CHECKING" : healthy ? "OK" : "DEGRADED"}
            </Lozenge>
          </div>
          <p className="text-[12px] text-ds-text-subtle">
            Last checked: {query.data?.timestamp ? new Date(query.data.timestamp).toLocaleString() : "—"}
          </p>
        </div>

        <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface p-ds-space-250 shadow-[var(--token--ds-shadow-raised)]">
          <div className="flex items-center justify-between mb-ds-space-100">
            <span className="flex items-center gap-ds-space-075 text-[13px] font-semibold text-ds-text">
              <Database className="h-4 w-4 text-ds-icon-brand" />
              PostgreSQL Database
            </span>
            <Lozenge appearance={query.data?.db === "connected" ? "success" : "removed"}>
              {query.data?.db?.toUpperCase() ?? "UNKNOWN"}
            </Lozenge>
          </div>
          <p className="text-[12px] text-ds-text-subtle">
            {query.data?.latencyMs !== undefined ? `Latency: ${query.data.latencyMs} ms` : query.data?.error ?? "—"}
          </p>
        </div>
      </div>
    </div>
  );
}
