import { Building2, ClipboardCheck, ShieldAlert, Warehouse } from "lucide-react";
import Link from "next/link";
import { Lozenge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { SectionMessage } from "@/components/ui/section-message";
import { WarehouseServiceSummaryBadges } from "@/components/ui/service-status-badge";
import { ZeroState } from "@/components/ui/zero-state";
import { getAuthContextFromCookie, resolveAllowedScope, warehouseScopeWhere } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { loadServiceStatusLookup, summarizeFrequencyLines } from "@/modules/equipment-lists/service-status";

export default async function SiteDashboardPage() {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return null;

  const scope = resolveAllowedScope(ctx, "org.view");
  const warehouses = await prisma.warehouse.findMany({
    where: {
      companyId: ctx.companyId,
      deletedAt: null,
      ...warehouseScopeWhere(scope),
    },
    include: {
      occupancies: { where: { endDate: null }, take: 1, orderBy: { startDate: "desc" } },
      equipmentLists: {
        where: { status: "PUBLISHED", deletedAt: null },
        take: 1,
        include: { lines: true },
      },
    },
    orderBy: { code: "asc" },
  });

  const [workspace, workOrderCount, doneSlots, totalSlots, openFlagsCount, statusLookup] = await Promise.all([
    prisma.company.findUnique({ where: { id: ctx.companyId }, select: { name: true } }),
    prisma.workOrder.count({ where: { companyId: ctx.companyId, deletedAt: null } }),
    prisma.scheduleSlot.count({ where: { companyId: ctx.companyId, statusCode: "DONE" } }),
    prisma.scheduleSlot.count({ where: { companyId: ctx.companyId } }),
    prisma.dataQualityFlag.count({ where: { companyId: ctx.companyId, status: "OPEN" } }),
    loadServiceStatusLookup(
      prisma,
      ctx.companyId,
      warehouses.map((w) => w.id),
    ),
  ]);

  const now = new Date();
  const warehouseSummaries = new Map(
    warehouses.map((w) => [w.id, summarizeFrequencyLines(statusLookup, w.id, w.equipmentLists[0]?.lines ?? [], now)]),
  );
  let totalOk = 0;
  let totalDue = 0;
  for (const s of warehouseSummaries.values()) {
    totalOk += s.setOkCount;
    totalDue += s.dueCount;
  }

  const listedTotal = warehouses.reduce(
    (sum, w) =>
      sum +
      (w.equipmentLists[0]?.lines ?? []).reduce(
        (s, l) => s + (l.presence === "PRESENT" && l.quantity ? l.quantity : 0),
        0,
      ),
    0,
  );

  return (
    <div className="space-y-ds-space-300">
      <PageHeader
        title="Dashboard"
        description="Overview of accessible warehouses, equipment counts, AMC slots, and open data flags."
        breadcrumbs={[{ label: workspace?.name ?? "Workspace" }, { label: "Dashboard" }]}
      />

      {warehouses.length === 0 ? (
        <SectionMessage appearance="information" title="Your workspace is ready">
          Add warehouses under <Link href="/warehouses" className="font-semibold text-ds-link underline">Warehouses</Link> or
          use <Link href="/imports" className="font-semibold text-ds-link underline">Import / Export</Link> to bulk-load data from an Excel workbook.
        </SectionMessage>
      ) : (
        openFlagsCount > 0 && (
          <SectionMessage appearance="warning" title={`${openFlagsCount} open data quality flags require confirmation`}>
            Imported conflicts, missing references, or unverified records are flagged in{" "}
            <Link href="/compare" className="font-semibold text-ds-link underline">Compare Matrix</Link>.
          </SectionMessage>
        )
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-ds-space-200">
        <KpiCard
          label="Accessible Warehouses"
          value={String(warehouses.length)}
          icon={<Warehouse className="h-4 w-4 text-ds-icon-brand" />}
          hint={`Listed equipment: ${listedTotal}`}
        />
        <KpiCard
          label="Schedule Slots Done"
          value={totalSlots > 0 ? `${doneSlots} / ${totalSlots}` : "0"}
          icon={<Building2 className="h-4 w-4 text-ds-icon-success" />}
          hint={totalSlots > 0 ? "Imported unverified (trailing-space fixed)" : "Generate in import/Phase 4"}
        />
        <KpiCard
          label="Service Frequency"
          value={`${totalOk} OK / ${totalDue} Due`}
          icon={<ClipboardCheck className={`h-4 w-4 ${totalDue > 0 ? "text-ds-icon-danger" : "text-ds-icon-success"}`} />}
          hint="Green = set & OK, Red = due"
          tone={totalDue > 0 ? "danger" : totalOk > 0 ? "success" : undefined}
        />
        <KpiCard
          label="Work Orders Logged"
          value={String(workOrderCount)}
          icon={<ClipboardCheck className="h-4 w-4 text-ds-icon-information" />}
          hint="Dated records only (340 undated quarantined)"
        />
        <KpiCard
          label="Open Data Flags"
          value={String(openFlagsCount)}
          icon={<ShieldAlert className="h-4 w-4 text-ds-icon-warning" />}
          hint="Pump sharing, FACP & missing data"
        />
      </div>

      <section className="space-y-ds-space-150">
        <div className="flex items-center justify-between">
          <h2 className="text-ds-font-heading-small text-ds-text">Warehouses</h2>
          <Link href="/compare" className="text-[13px] font-medium text-ds-link hover:underline">
            Compare Matrix →
          </Link>
        </div>

        {warehouses.length === 0 ? (
          <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface shadow-[var(--token--ds-shadow-raised)]">
            <ZeroState
              title="No warehouses added yet"
              description="Create warehouses or import an Excel workbook to populate this workspace."
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-ds-space-200">
            {warehouses.map((w) => {
              const count = (w.equipmentLists[0]?.lines ?? []).reduce(
                (s, l) => s + (l.presence === "PRESENT" && l.quantity ? l.quantity : 0),
                0,
              );
              const summary = warehouseSummaries.get(w.id) ?? { setOkCount: 0, dueCount: 0, unsetCount: 0 };
              return (
                <Link
                  key={w.id}
                  href={`/warehouses/${w.id}`}
                  className={`block rounded-ds-border-radius-200 border p-ds-space-200 shadow-[var(--token--ds-shadow-raised)] hover:opacity-95 transition-colors duration-small ${
                    summary.dueCount > 0
                      ? "border-ds-border-danger bg-ds-background-danger"
                      : summary.setOkCount > 0
                        ? "border-ds-border-success bg-ds-background-success"
                        : "border-ds-border bg-ds-surface hover:bg-ds-surface-hovered"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-ds-space-100">
                    <span className="text-[13px] font-bold text-ds-text font-mono">{w.code}</span>
                    <Lozenge appearance={w.isDemo ? "moved" : "default"}>
                      {w.isDemo ? "DEMO" : `${count} items`}
                    </Lozenge>
                  </div>
                  <p className="text-[14px] font-semibold text-ds-text truncate">{w.displayName}</p>
                  <p className="mt-ds-space-050 text-[12px] text-ds-text-subtle truncate">
                    Occupant: {w.occupancies[0]?.occupantName ?? "—"}
                  </p>
                  <div className="mt-ds-space-100">
                    <WarehouseServiceSummaryBadges setOkCount={summary.setOkCount} dueCount={summary.dueCount} />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function KpiCard({
  label,
  value,
  hint,
  icon,
  tone,
}: {
  label: string;
  value: string;
  hint: string;
  icon: React.ReactNode;
  tone?: "success" | "danger";
}) {
  const surface =
    tone === "success"
      ? "border-ds-border-success bg-ds-background-success"
      : tone === "danger"
        ? "border-ds-border-danger bg-ds-background-danger"
        : "border-ds-border bg-ds-surface";
  return (
    <div className={`rounded-ds-border-radius-200 border p-ds-space-200 shadow-[var(--token--ds-shadow-raised)] ${surface}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-semibold text-ds-text-subtle">{label}</span>
        {icon}
      </div>
      <p className="mt-ds-space-100 text-ds-font-metric-medium text-ds-text tabular-nums">{value}</p>
      <p className="mt-ds-space-050 text-[12px] text-ds-text-subtlest">{hint}</p>
    </div>
  );
}
