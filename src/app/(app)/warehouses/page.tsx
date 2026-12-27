"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Lozenge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { WarehouseServiceSummaryBadges } from "@/components/ui/service-status-badge";
import { TextField } from "@/components/ui/text-field";
import { useDebounce } from "@/hooks/use-debounce";
import { useWarehousesQuery, type WarehouseRow } from "@/hooks/use-module-queries";
import { formatWarehouseStatus } from "@/lib/display-labels";

export default function WarehousesPage() {
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);

  const query = useWarehousesQuery();

  const filtered = useMemo(() => {
    const rows = query.data ?? [];
    const term = debouncedSearch.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter(
      (r) =>
        r.code.toLowerCase().includes(term) ||
        r.displayName.toLowerCase().includes(term) ||
        (r.currentOccupant ?? "").toLowerCase().includes(term),
    );
  }, [query.data, debouncedSearch]);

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
        <div className="mb-ds-space-200">
          <ErrorState
            title="Could not load warehouses"
            message={query.error instanceof Error ? query.error.message : "Failed to load warehouse register."}
            onRetry={() => void query.refetch()}
          />
        </div>
      )}

      <DataTable
        columns={columns}
        data={filtered}
        isLoading={query.isLoading}
        emptyTitle="No warehouses available"
        emptyDescription="Add a warehouse or import an Excel workbook to get started."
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
