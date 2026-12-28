"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { Lozenge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { SectionMessage } from "@/components/ui/section-message";
import {
  ServiceStatusBadge,
  serviceStatusSelectClass,
  serviceStatusSurfaceClass,
} from "@/components/ui/service-status-badge";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";
import { ZeroState } from "@/components/ui/zero-state";
import { cn } from "@/lib/cn";

type ServiceStatus = "NOT_SET" | "OK" | "DUE";

interface CompareCell {
  warehouseId: string;
  equipmentTypeId: string;
  presence: string;
  quantity: number | null;
  intervalDays: number | null;
  frequencyLabel: string | null;
  serviceStatus: ServiceStatus;
  nextDueDate: string | null;
  dueBasis: "LAST_SERVICE" | "CONFIGURED_AT" | null;
  daysRemaining: number | null;
  lastServicedOn: string | null;
  canEditFrequency: boolean;
}

interface ComparePayload {
  warehouses: Array<{ id: string; code: string; occupant: string; isDemo: boolean; listedSum: number }>;
  types: Array<{ code: string; name: string }>;
  frequencies: Array<{ code: string; label: string; days: number }>;
  matrix: Record<string, Record<string, CompareCell>>;
  totals: { listedTotal: number; deduplicatedTotal: number; sharedDeduction: number };
  frequencySummary: { setOkCount: number; dueCount: number; unsetCount: number };
  openFlags: Array<{ id: string; flagCode: string; severity: string; message: string }>;
}

export default function CompareWarehousesPage() {
  const qc = useQueryClient();
  const { showToast } = useToast();

  const query = useQuery({
    queryKey: ["compare-matrix"],
    queryFn: async () => {
      const res = await fetch("/api/v1/compare");
      if (!res.ok) throw new Error("Failed to load comparison matrix.");
      return ((await res.json()) as { data: ComparePayload }).data;
    },
  });

  const setFrequency = useMutation({
    mutationFn: async (params: { warehouseId: string; equipmentTypeId: string; intervalDays: number | null }) => {
      const res = await fetch(`/api/v1/warehouses/${params.warehouseId}/equipment-frequency`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          equipmentTypeId: params.equipmentTypeId,
          intervalDays: params.intervalDays,
        }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Failed to update frequency.");
      return json;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["compare-matrix"] });
      showToast({ kind: "success", title: "Service frequency updated" });
    },
    onError: (err) => {
      showToast({ kind: "error", title: "Update failed", description: err instanceof Error ? err.message : "Could not save." });
    },
  });

  const data = query.data;

  return (
    <div className="space-y-ds-space-250">
      <PageHeader
        title="Compare Warehouses"
        description="Equipment type × warehouse matrix with service frequency tracking (Monthly / Quarterly / Half Yearly / Yearly)."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Compare Warehouses" }]}
      />

      {query.isError && <SectionMessage appearance="error">{query.error.message}</SectionMessage>}

      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-ds-space-200">
          <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface p-ds-space-200 shadow-[var(--token--ds-shadow-raised)]">
            <p className="text-[12px] font-semibold text-ds-text-subtle">Total As Listed (K13)</p>
            <p className="mt-1 text-ds-font-metric-medium text-ds-text tabular-nums">{data.totals.listedTotal}</p>
          </div>
          <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface p-ds-space-200 shadow-[var(--token--ds-shadow-raised)]">
            <p className="text-[12px] font-semibold text-ds-text-subtle">Deduplicated Total</p>
            <p className="mt-1 text-ds-font-metric-medium text-ds-text-brand tabular-nums">
              {data.totals.deduplicatedTotal}
            </p>
          </div>
          <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface p-ds-space-200 shadow-[var(--token--ds-shadow-raised)]">
            <p className="text-[12px] font-semibold text-ds-text-subtle">Shared Deduction</p>
            <p className="mt-1 text-ds-font-metric-medium text-ds-text-warning tabular-nums">
              -{data.totals.sharedDeduction}
            </p>
          </div>
          <div className="rounded-ds-border-radius-200 border border-ds-border-success bg-ds-background-success p-ds-space-200 shadow-[var(--token--ds-shadow-raised)]">
            <p className="text-[12px] font-semibold text-ds-text-success">Frequency Set (OK)</p>
            <p className="mt-1 text-ds-font-metric-medium text-ds-text-success tabular-nums">
              {data.frequencySummary.setOkCount}
            </p>
          </div>
          <div className="rounded-ds-border-radius-200 border border-ds-border-danger bg-ds-background-danger p-ds-space-200 shadow-[var(--token--ds-shadow-raised)]">
            <p className="text-[12px] font-semibold text-ds-text-danger">Service Due</p>
            <p className="mt-1 text-ds-font-metric-medium text-ds-text-danger tabular-nums">
              {data.frequencySummary.dueCount}
            </p>
          </div>
        </div>
      )}

      {(data?.openFlags ?? []).map((f) => (
        <SectionMessage key={f.id} appearance="warning" title={f.flagCode}>
          {f.message}
        </SectionMessage>
      ))}

      {query.isLoading ? (
        <div className="flex items-center justify-center py-12 rounded-ds-border-radius-200 border border-ds-border bg-ds-surface">
          <Spinner size="md" />
        </div>
      ) : !data || data.types.length === 0 ? (
        <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface">
          <ZeroState
            title="No published equipment lists yet"
            description="Add warehouses or run the workbook importer on the Import / Export page to compare equipment across locations."
          />
        </div>
      ) : (
        <div className="space-y-ds-space-100">
          <div className="flex flex-wrap items-center gap-ds-space-150 text-[12px] text-ds-text-subtle">
            <span className="inline-flex items-center gap-2">
              <Lozenge appearance="success">Set / OK</Lozenge> Frequency set &amp; not yet due
            </span>
            <span className="inline-flex items-center gap-2">
              <Lozenge appearance="removed">Due</Lozenge> Service due or overdue
            </span>
            <span className="inline-flex items-center gap-2">
              <Lozenge appearance="default">Not Set</Lozenge> No frequency configured
            </span>
          </div>

          <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface overflow-x-auto shadow-[var(--token--ds-shadow-raised)]">
            <table className="w-full border-collapse text-left text-[12px]">
              <thead>
                <tr className="border-b border-ds-border bg-ds-surface-sunken">
                  <th className="px-ds-space-200 py-ds-space-100 font-semibold text-ds-text-subtle sticky left-0 bg-ds-surface-sunken z-10">
                    Equipment Type
                  </th>
                  {data.warehouses.map((w) => (
                    <th key={w.id} className="px-ds-space-150 py-ds-space-100 text-center whitespace-nowrap">
                      <Link href={`/warehouses/${w.id}`} className="font-mono font-bold text-ds-link hover:underline block">
                        {w.code}
                      </Link>
                      <span className="text-[10px] text-ds-text-subtlest font-normal">{w.occupant || w.code}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-ds-border">
                {data.types.map((t) => (
                  <tr key={t.code}>
                    <td className="px-ds-space-200 py-ds-space-100 font-medium text-ds-text sticky left-0 bg-ds-surface whitespace-nowrap z-10">
                      {t.name}
                    </td>
                    {data.warehouses.map((w) => {
                      const cell = data.matrix[t.code]?.[w.code];
                      const isPresent = cell?.presence === "PRESENT";
                      const cellBg = isPresent ? serviceStatusSurfaceClass(cell.serviceStatus) : "";
                      const dueTitle = cell?.nextDueDate
                        ? `Due: ${cell.nextDueDate}${cell.dueBasis === "CONFIGURED_AT" ? " (from set date; no service logged yet)" : ` (last service: ${cell.lastServicedOn})`}`
                        : "Set a service frequency";

                      return (
                        <td
                          key={w.id}
                          title={isPresent ? dueTitle : undefined}
                          className={cn("px-ds-space-100 py-ds-space-100 text-center align-top", cellBg)}
                        >
                          {!cell ? (
                            <span className="text-ds-text-subtlest">—</span>
                          ) : isPresent ? (
                            <div className="flex flex-col items-center gap-1 min-w-[104px]">
                              <div className="flex items-center gap-1">
                                <span className="font-semibold text-ds-text tabular-nums">{cell.quantity}</span>
                                {cell.serviceStatus !== "NOT_SET" && <ServiceStatusBadge status={cell.serviceStatus} />}
                              </div>
                              {cell.canEditFrequency ? (
                                <select
                                  aria-label={`Service frequency for ${t.name} at ${w.code}`}
                                  value={cell.intervalDays === null ? "" : String(cell.intervalDays)}
                                  disabled={setFrequency.isPending}
                                  onChange={(e) =>
                                    setFrequency.mutate({
                                      warehouseId: cell.warehouseId,
                                      equipmentTypeId: cell.equipmentTypeId,
                                      intervalDays: e.target.value === "" ? null : Number(e.target.value),
                                    })
                                  }
                                  className={cn(
                                    "h-6 rounded-ds-border-radius-100 border px-1 text-[10px] font-medium bg-ds-surface",
                                    serviceStatusSelectClass(cell.serviceStatus),
                                  )}
                                >
                                  <option value="">Frequency…</option>
                                  {data.frequencies.map((f) => (
                                    <option key={f.code} value={String(f.days)}>
                                      {f.label}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                cell.frequencyLabel && (
                                  <span className="text-[10px] text-ds-text-subtle">{cell.frequencyLabel}</span>
                                )
                              )}
                              {cell.nextDueDate && (
                                <span
                                  className={cn(
                                    "text-[10px] tabular-nums whitespace-nowrap",
                                    cell.serviceStatus === "DUE" ? "text-ds-text-danger font-semibold" : "text-ds-text-subtlest",
                                  )}
                                >
                                  Due {cell.nextDueDate}
                                </span>
                              )}
                            </div>
                          ) : cell.presence === "NONE" ? (
                            <Lozenge appearance="default">0</Lozenge>
                          ) : cell.presence === "EXCLUDED_PRIVATE" ? (
                            <Lozenge appearance="moved">Excluded</Lozenge>
                          ) : (
                            <Lozenge appearance="default">Not Surveyed</Lozenge>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
                <tr className="bg-ds-surface-sunken font-bold border-t border-ds-border">
                  <td className="px-ds-space-200 py-ds-space-100 sticky left-0 bg-ds-surface-sunken z-10">
                    Warehouse Listed Total
                  </td>
                  {data.warehouses.map((w) => (
                    <td key={w.id} className="px-ds-space-150 py-ds-space-100 text-center tabular-nums">
                      {w.listedSum}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
