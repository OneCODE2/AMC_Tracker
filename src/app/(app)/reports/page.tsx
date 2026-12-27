"use client";

import { useQuery } from "@tanstack/react-query";
import { Download, Printer } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { SectionMessage } from "@/components/ui/section-message";

interface ReportsPayload {
  warehouses: Array<{ id: string; code: string; displayName: string }>;
  kpis: {
    warehouseCount: number;
    totalSlots: number;
    doneSlots: number;
    visitCompliancePct: number;
    totalWorkOrders: number;
    openWorkOrders: number;
    chargeableWorkOrders: number;
    coveredWorkOrders: number;
    approvedSpendInr: number | null;
    complianceTotal: number;
    complianceFiled: number;
    frequencySetOk: number;
    frequencyDue: number;
  };
  monthly: Array<{ month: string; workOrders: number; chargeable: number; covered: number; approvedInr: number }>;
  canViewPrices: boolean;
}

export default function ReportsPage() {
  const query = useQuery({
    queryKey: ["reports-summary"],
    queryFn: async () => {
      const res = await fetch("/api/v1/reports");
      if (!res.ok) throw new Error("Could not load reports.");
      return ((await res.json()) as { data: ReportsPayload }).data;
    },
  });

  const data = query.data;

  return (
    <div className="space-y-ds-space-250">
      <PageHeader
        title="Reports & Exports"
        description="Live KPIs, monthly AMC summary (replaces Yearly Summary & Cost sheet), Excel exports, and printable registers."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Reports" }]}
      />

      <SectionMessage appearance="warning" title="Exports are NOT backups">
        Downloaded Excel files are strictly for reporting and sharing (scoped to your allowed warehouses). They exclude
        uploaded attachments, password hashes, and RBAC assignments.
      </SectionMessage>

      {data && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-ds-space-200">
            <Kpi label="Visit Compliance" value={`${data.kpis.visitCompliancePct}%`} hint={`${data.kpis.doneSlots} / ${data.kpis.totalSlots} slots done`} />
            <Kpi label="Frequency Set (OK)" value={String(data.kpis.frequencySetOk)} hint="Green — not yet due" tone="success" />
            <Kpi label="Service Due" value={String(data.kpis.frequencyDue)} hint="Red — due or overdue" tone="danger" />
            <Kpi label="Open Work Orders" value={String(data.kpis.openWorkOrders)} hint={`of ${data.kpis.totalWorkOrders} total`} />
            <Kpi label="Chargeable vs Covered" value={`${data.kpis.chargeableWorkOrders} / ${data.kpis.coveredWorkOrders}`} hint="Line/WO billing split" />
            <Kpi
              label="Approved Chargeable Spend"
              value={data.canViewPrices ? `₹${(data.kpis.approvedSpendInr ?? 0).toLocaleString("en-IN")}` : "Restricted"}
              hint={data.canViewPrices ? "Approved lines only" : "Requires prices.view"}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-ds-space-200">
            <ExportCard
              title="Equipment Register (.xlsx)"
              description="All published lines with presence status (PRESENT, NONE, EXCLUDED_PRIVATE, NOT_SURVEYED)."
              href="/api/v1/reports/export?type=equipment"
            />
            <ExportCard
              title="Work Orders Summary (.xlsx)"
              description="All work orders within your assigned warehouse scope."
              href="/api/v1/reports/export?type=summary"
            />
            <ExportCard
              title="Chargeable Statement (.xlsx)"
              description="Extra Chargeable lines and approved INR totals (respects prices.view)."
              href="/api/v1/reports/export?type=chargeable"
            />
          </div>

          <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface overflow-x-auto shadow-[var(--token--ds-shadow-raised)]">
            <div className="px-ds-space-200 py-ds-space-150 border-b border-ds-border font-semibold text-[13px] text-ds-text">
              Monthly Work Order &amp; Spend Summary
            </div>
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-ds-border bg-ds-surface-sunken text-[12px] font-semibold text-ds-text-subtle">
                  <th className="px-ds-space-200 py-ds-space-100">Month</th>
                  <th className="px-ds-space-200 py-ds-space-100">Work Orders</th>
                  <th className="px-ds-space-200 py-ds-space-100">Extra Chargeable</th>
                  <th className="px-ds-space-200 py-ds-space-100">Covered in AMC</th>
                  {data.canViewPrices && <th className="px-ds-space-200 py-ds-space-100 text-right">Approved (INR)</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-ds-border">
                {data.monthly.map((m) => (
                  <tr key={m.month}>
                    <td className="px-ds-space-200 py-ds-space-150 font-mono font-medium">{m.month}</td>
                    <td className="px-ds-space-200 py-ds-space-150 tabular-nums">{m.workOrders}</td>
                    <td className="px-ds-space-200 py-ds-space-150 tabular-nums">{m.chargeable}</td>
                    <td className="px-ds-space-200 py-ds-space-150 tabular-nums">{m.covered}</td>
                    {data.canViewPrices && (
                      <td className="px-ds-space-200 py-ds-space-150 text-right tabular-nums">
                        ₹{m.approvedInr.toLocaleString("en-IN")}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface p-ds-space-200 shadow-[var(--token--ds-shadow-raised)]">
            <h2 className="text-ds-font-heading-small text-ds-text mb-ds-space-150">Printable Warehouse Equipment Registers</h2>
            <div className="flex flex-wrap gap-ds-space-100">
              {data.warehouses.map((w) => (
                <Link
                  key={w.id}
                  href={`/warehouses/${w.id}/print`}
                  className="inline-flex items-center gap-2 px-ds-space-150 h-8 rounded-ds-border-radius-100 border border-ds-border bg-ds-surface hover:bg-ds-surface-hovered text-[13px] font-medium text-ds-text"
                >
                  <Printer className="h-3.5 w-3.5 text-ds-icon-brand" />
                  {w.code} Print View
                </Link>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Kpi({ label, value, hint, tone }: { label: string; value: string; hint: string; tone?: "success" | "danger" }) {
  const surface =
    tone === "success"
      ? "border-ds-border-success bg-ds-background-success"
      : tone === "danger"
        ? "border-ds-border-danger bg-ds-background-danger"
        : "border-ds-border bg-ds-surface";
  return (
    <div className={`rounded-ds-border-radius-200 border p-ds-space-200 shadow-[var(--token--ds-shadow-raised)] flex flex-col gap-1 ${surface}`}>
      <p className="text-[12px] font-semibold text-ds-text-subtle">{label}</p>
      <p className="text-ds-font-metric-medium text-ds-text tabular-nums">{value}</p>
      <p className="text-[11px] text-ds-text-subtlest">{hint}</p>
    </div>
  );
}

function ExportCard({ title, description, href }: { title: string; description: string; href: string }) {
  return (
    <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface p-ds-space-200 flex flex-col justify-between gap-ds-space-150 shadow-[var(--token--ds-shadow-raised)]">
      <div>
        <h3 className="text-[14px] font-semibold text-ds-text">{title}</h3>
        <p className="mt-1 text-[12px] text-ds-text-subtle">{description}</p>
      </div>
      <a
        href={href}
        className="inline-flex items-center justify-center gap-2 h-8 px-ds-space-150 rounded-ds-border-radius-100 bg-ds-background-brand-bold text-ds-text-inverse text-[13px] font-medium hover:bg-ds-background-brand-bold-hovered"
      >
        <Download className="h-3.5 w-3.5" />
        Download Excel
      </a>
    </div>
  );
}
