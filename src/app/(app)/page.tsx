import { Building2, ClipboardCheck, ShieldAlert, Warehouse } from "lucide-react";
import Link from "next/link";
import { Lozenge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { SectionMessage } from "@/components/ui/section-message";
import { ZeroState } from "@/components/ui/zero-state";
import { getAuthContextFromCookie, resolveAllowedScope } from "@/lib/authz";
import { prisma } from "@/lib/db";

export default async function SiteDashboardPage() {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return null;

  const scope = resolveAllowedScope(ctx, "org.view");
  const warehouses = await prisma.warehouse.findMany({
    where: scope.allInCompany
      ? { companyId: ctx.companyId, deletedAt: null }
      : {
          companyId: ctx.companyId,
          deletedAt: null,
          OR: [
            ...(scope.siteIds.length > 0 ? [{ siteId: { in: scope.siteIds } }] : []),
            ...(scope.warehouseIds.length > 0 ? [{ id: { in: scope.warehouseIds } }] : []),
          ],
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

  const [workOrderCount, doneSlots, totalSlots, openFlagsCount] = await Promise.all([
    prisma.workOrder.count({ where: { companyId: ctx.companyId, deletedAt: null } }),
    prisma.scheduleSlot.count({ where: { companyId: ctx.companyId, statusCode: "DONE" } }),
    prisma.scheduleSlot.count({ where: { companyId: ctx.companyId } }),
    prisma.dataQualityFlag.count({ where: { companyId: ctx.companyId, status: "OPEN" } }),
  ]);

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
        title="Site Dashboard"
        description="Overview of accessible warehouses, equipment counts, AMC slots, and open data flags."
        breadcrumbs={[{ label: "Orange City Logistic Park" }, { label: "Dashboard" }]}
      />

      {warehouses.length === 0 ? (
        <SectionMessage appearance="information" title="Ready for Phase 3 workbook import">
          Go to <Link href="/imports" className="font-semibold text-ds-link underline">Import / Export</Link> to
          preview and import <code>docs/source/AMC_Tracker_OCLP.xlsx</code> in one transaction.
        </SectionMessage>
      ) : (
        openFlagsCount > 0 && (
          <SectionMessage appearance="warning" title={`${openFlagsCount} open data quality flags require site confirmation`}>
            Pump-house sharing conflicts (WH-03/04 notes vs. formula), WH-08 detectors with 0 FACP, and imported
            &quot;Done&quot; slots without dated visit logs are flagged in{" "}
            <Link href="/compare" className="font-semibold text-ds-link underline">Compare Matrix</Link>.
          </SectionMessage>
        )
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-ds-space-200">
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
              title="No warehouses imported yet"
              description="Open Import / Export to load WH-01 through WH-08 from the OCLP workbook."
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-ds-space-200">
            {warehouses.map((w) => {
              const count = (w.equipmentLists[0]?.lines ?? []).reduce(
                (s, l) => s + (l.presence === "PRESENT" && l.quantity ? l.quantity : 0),
                0,
              );
              return (
                <Link
                  key={w.id}
                  href={`/warehouses/${w.id}`}
                  className="block rounded-ds-border-radius-200 border border-ds-border bg-ds-surface p-ds-space-200 shadow-[var(--token--ds-shadow-raised)] hover:bg-ds-surface-hovered transition-colors duration-small"
                >
                  <div className="flex items-center justify-between gap-2 mb-ds-space-100">
                    <span className="text-[13px] font-bold text-ds-text font-mono">{w.code}</span>
                    <Lozenge appearance={w.isDemo ? "moved" : "success"}>
                      {w.isDemo ? "DEMO" : `${count} items`}
                    </Lozenge>
                  </div>
                  <p className="text-[14px] font-semibold text-ds-text truncate">{w.displayName}</p>
                  <p className="mt-ds-space-050 text-[12px] text-ds-text-subtle truncate">
                    Occupant: {w.occupancies[0]?.occupantName ?? "—"}
                  </p>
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
}: {
  label: string;
  value: string;
  hint: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface p-ds-space-200 shadow-[var(--token--ds-shadow-raised)]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-semibold text-ds-text-subtle">{label}</span>
        {icon}
      </div>
      <p className="mt-ds-space-100 text-ds-font-metric-medium text-ds-text tabular-nums">{value}</p>
      <p className="mt-ds-space-050 text-[12px] text-ds-text-subtlest">{hint}</p>
    </div>
  );
}
