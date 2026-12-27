"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Lozenge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { SectionMessage } from "@/components/ui/section-message";
import { ZeroState } from "@/components/ui/zero-state";

interface ComparePayload {
  warehouses: Array<{ id: string; code: string; occupant: string; isDemo: boolean; listedSum: number }>;
  types: Array<{ code: string; name: string }>;
  matrix: Record<string, Record<string, { presence: string; quantity: number | null }>>;
  totals: { listedTotal: number; deduplicatedTotal: number; sharedDeduction: number };
  openFlags: Array<{ id: string; flagCode: string; severity: string; message: string }>;
}

export default function CompareWarehousesPage() {
  const query = useQuery({
    queryKey: ["compare-matrix"],
    queryFn: async () => {
      const res = await fetch("/api/v1/compare");
      if (!res.ok) throw new Error("Failed to load comparison matrix.");
      return ((await res.json()) as { data: ComparePayload }).data;
    },
  });

  const data = query.data;

  return (
    <div className="space-y-ds-space-250">
      <PageHeader
        title="Compare Warehouses"
        description="Equipment type × warehouse matrix highlighting zero, blank, excluded, and shared pump counts."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Compare Warehouses" }]}
      />

      {data && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-ds-space-200">
          <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface p-ds-space-200 shadow-[var(--token--ds-shadow-raised)]">
            <p className="text-[12px] font-semibold text-ds-text-subtle">Total As Listed (Workbook K13)</p>
            <p className="mt-1 text-ds-font-metric-medium text-ds-text tabular-nums">{data.totals.listedTotal}</p>
          </div>
          <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface p-ds-space-200 shadow-[var(--token--ds-shadow-raised)]">
            <p className="text-[12px] font-semibold text-ds-text-subtle">Deduplicated Site Total (Shared Pumps Once)</p>
            <p className="mt-1 text-ds-font-metric-medium text-ds-text-brand tabular-nums">
              {data.totals.deduplicatedTotal}
            </p>
          </div>
          <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface p-ds-space-200 shadow-[var(--token--ds-shadow-raised)]">
            <p className="text-[12px] font-semibold text-ds-text-subtle">Shared Deduction (UNCONFIRMED)</p>
            <p className="mt-1 text-ds-font-metric-medium text-ds-text-warning tabular-nums">
              -{data.totals.sharedDeduction}
            </p>
          </div>
        </div>
      )}

      {(data?.openFlags ?? []).map((f) => (
        <SectionMessage key={f.id} appearance="warning" title={f.flagCode}>
          {f.message}
        </SectionMessage>
      ))}

      {!data || data.types.length === 0 ? (
        <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface">
          <ZeroState
            title="No published equipment lists yet"
            description="Run the OCLP Workbook Importer on the Import / Export page to populate WH-01 through WH-08."
          />
        </div>
      ) : (
        <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface overflow-x-auto shadow-[var(--token--ds-shadow-raised)]">
          <table className="w-full border-collapse text-left text-[12px]">
            <thead>
              <tr className="border-b border-ds-border bg-ds-surface-sunken">
                <th className="px-ds-space-200 py-ds-space-100 font-semibold text-ds-text-subtle sticky left-0 bg-ds-surface-sunken">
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
                <tr key={t.code} className="hover:bg-ds-surface-hovered">
                  <td className="px-ds-space-200 py-ds-space-100 font-medium text-ds-text sticky left-0 bg-ds-surface whitespace-nowrap">
                    {t.name}
                  </td>
                  {data.warehouses.map((w) => {
                    const cell = data.matrix[t.code]?.[w.code];
                    return (
                      <td key={w.id} className="px-ds-space-150 py-ds-space-100 text-center">
                        {!cell ? (
                          <span className="text-ds-text-subtlest">—</span>
                        ) : cell.presence === "PRESENT" ? (
                          <span className="font-semibold text-ds-text tabular-nums">{cell.quantity}</span>
                        ) : cell.presence === "NONE" ? (
                          <Lozenge appearance="default">0</Lozenge>
                        ) : cell.presence === "EXCLUDED_PRIVATE" ? (
                          <Lozenge appearance="moved">EXCLUDED</Lozenge>
                        ) : (
                          <Lozenge appearance="default">UNSURVEYED</Lozenge>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr className="bg-ds-surface-sunken font-bold border-t border-ds-border">
                <td className="px-ds-space-200 py-ds-space-100 sticky left-0 bg-ds-surface-sunken">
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
      )}
    </div>
  );
}
