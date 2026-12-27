"use client";

import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { useMemo, useState } from "react";
import { Lozenge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { SectionMessage } from "@/components/ui/section-message";
import { WarehouseServiceSummaryBadges } from "@/components/ui/service-status-badge";
import { formatWarehouseStatus } from "@/lib/display-labels";
import { TextField } from "@/components/ui/text-field";
import Link from "next/link";
import { Search } from "lucide-react";

interface WarehouseRow {
  id: string;
  code: string;
  displayName: string;
  statusCode: string;
  isDemo: boolean;
  site: { code: string; name: string };
  currentOccupant: string | null;
  serviceSummary?: { setOkCount: number; dueCount: number; unsetCount: number };
}

export default function WarehousesPage() {
  const [search, setSearch] = useState("");

  const query = useQuery({
    queryKey: ["warehouses"],
    queryFn: async () => {
      const res = await fetch("/api/v1/warehouses");
      if (!res.ok) throw new Error("Failed to load warehouses.");
      const json = (await res.json()) as { data: WarehouseRow[] };
      return json.data;
    },
  });

  const filtered = useMemo(() => {
    const rows = query.data ?? [];
    const term = search.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter(
      (r) =>
        r.code.toLowerCase().includes(term) ||
        r.displayName.toLowerCase().includes(term) ||
        (r.currentOccupant ?? "").toLowerCase().includes(term),
    );
  }, [query.data, search]);

  const columns = useMemo<ColumnDef<WarehouseRow, unknown>[]>(
    () => [
      {
        accessorKey: "code",
        header: "WH Code",
        cell: ({ row }) => (
          <Link href={`/warehouses/${row.original.id}`} className="font-mono font-semibold text-ds-link hover:underline">
            {row.original.code}
          </Link>
        ),
      },
      { accessorKey: "displayName", header: "Warehouse Name" },
      {
        accessorKey: "currentOccupant",
        header: "Current Occupant",
        cell: ({ getValue }) => (getValue() as string | null) ?? "—",
      },
      {
        accessorFn: (row) => row.site.name,
        id: "site",
        header: "Site",
      },
      {
        accessorKey: "statusCode",
        header: "Status",
        cell: ({ row }) => (
          <div className="flex flex-wrap items-center gap-ds-space-050">
            <Lozenge appearance={row.original.statusCode === "ACTIVE" ? "success" : "default"}>
              {formatWarehouseStatus(row.original.statusCode)}
            </Lozenge>
            {row.original.isDemo && <Lozenge appearance="moved">Demo</Lozenge>}
            {row.original.serviceSummary && (
              <WarehouseServiceSummaryBadges
                setOkCount={row.original.serviceSummary.setOkCount}
                dueCount={row.original.serviceSummary.dueCount}
              />
            )}
          </div>
        ),
      },
    ],
    [],
  );

  return (
    <div>
      <PageHeader
        title="Warehouses"
        description="Warehouse register scoped strictly to your role assignments."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Warehouses" }]}
      />

      {query.isError && (
        <SectionMessage appearance="error" className="mb-ds-space-200">
          {query.error instanceof Error ? query.error.message : "Could not load warehouses."}
        </SectionMessage>
      )}

      <DataTable
        columns={columns}
        data={filtered}
        emptyTitle={query.isLoading ? "Loading warehouses..." : "No warehouses available"}
        emptyDescription="Phase 3 will import WH-01 to WH-08 from the OCLP workbook."
        toolbar={
          <TextField
            appearance="standard"
            isCompact
            isClearable
            placeholder="Filter by code, name, or occupant"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            elemBeforeInput={<Search className="h-3.5 w-3.5" />}
            className="w-full sm:w-80"
          />
        }
      />
    </div>
  );
}
