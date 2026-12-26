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
    },
    orderBy: { code: "asc" },
  });

  const openFlagsCount = await prisma.dataQualityFlag.count({
    where: { companyId: ctx.companyId, status: "OPEN" },
  });

  return (
    <div className="space-y-ds-space-300">
      <PageHeader
        title="Site Dashboard"
        description="Overview of accessible warehouses, AMC status, and compliance alerts."
        breadcrumbs={[{ label: "Orange City Logistic Park" }, { label: "Dashboard" }]}
      />

      <SectionMessage appearance="information" title="Phase 2 foundation active — Workbook import is scheduled in Phase 3">
        Sign-in, RBAC scoping, 42-table PostgreSQL schema, and the Vesta-matched design system are live.
        Real workbook records from <code>docs/source/AMC_Tracker_OCLP.xlsx</code> will load in Phase 3 with full
        quarantine reporting (340 undated rows isolated, 25 dated rows reviewed).
      </SectionMessage>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-ds-space-200">
        <KpiCard
          label="Accessible Warehouses"
          value={String(warehouses.length)}
          icon={<Warehouse className="h-4 w-4 text-ds-icon-brand" />}
          hint="Scoped by your role assignment"
        />
        <KpiCard
          label="Active Work Orders"
          value="0"
          icon={<ClipboardCheck className="h-4 w-4 text-ds-icon-information" />}
          hint="Populated in Phase 3 & 4"
        />
        <KpiCard
          label="Open Data Flags"
          value={String(openFlagsCount)}
          icon={<ShieldAlert className="h-4 w-4 text-ds-icon-warning" />}
          hint="Unconfirmed notes & missing data"
        />
        <KpiCard
          label="Jan / Jul Cert Rule"
          value="Unconfirmed"
          icon={<Building2 className="h-4 w-4 text-ds-icon-subtle" />}
          hint="Configurable in Compliance (OQ-12)"
        />
      </div>

      {/* Warehouse Cards Grid */}
      <section className="space-y-ds-space-150">
        <div className="flex items-center justify-between">
          <h2 className="text-ds-font-heading-small text-ds-text">Warehouses</h2>
          <Link href="/warehouses" className="text-[13px] font-medium text-ds-link hover:underline">
            View table →
          </Link>
        </div>

        {warehouses.length === 0 ? (
          <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface shadow-[var(--token--ds-shadow-raised)]">
            <ZeroState
              title="No warehouses imported yet"
              description="Phase 3 will import WH-01 through WH-08 from docs/source/AMC_Tracker_OCLP.xlsx. To test multi-warehouse RBAC immediately, run the separate demo seed."
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-ds-space-200">
            {warehouses.map((w) => (
              <div
                key={w.id}
                className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface p-ds-space-200 shadow-[var(--token--ds-shadow-raised)] hover:bg-ds-surface-hovered transition-colors duration-small"
              >
                <div className="flex items-center justify-between gap-2 mb-ds-space-100">
                  <span className="text-[13px] font-bold text-ds-text font-mono">{w.code}</span>
                  <Lozenge appearance={w.isDemo ? "moved" : "success"}>
                    {w.isDemo ? "DEMO" : w.statusCode}
                  </Lozenge>
                </div>
                <p className="text-[14px] font-semibold text-ds-text truncate">{w.displayName}</p>
                <p className="mt-ds-space-050 text-[12px] text-ds-text-subtle truncate">
                  Occupant: {w.occupancies[0]?.occupantName ?? "—"}
                </p>
              </div>
            ))}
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
